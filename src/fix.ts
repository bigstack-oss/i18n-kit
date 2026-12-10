import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { hasApproved, spellingsOf } from './glossary.js'
import { findKeyLine, flatten } from './locales.js'
import { stripMarkup, termRegExp } from './text.js'
import type { Glossary, GlossaryTerm, IgnoreEntry, KitConfig, LocaleSet } from './types.js'

/** One zh-TW string `fix` can rewrite safely. */
export interface Fix {
  set: string
  key: string
  en: string
  before: string
  after: string
  /** Each replacement made, e.g. `新增 → 建立 (Create)`. */
  changes: string[]
  file?: string
  line?: number
}

/** A forbidden variant `fix` left alone because a person has to decide. */
export interface SkippedFix {
  set: string
  key: string
  en: string
  zh: string
  term: string
  variant: string
  reason: string
  file?: string
  line?: number
}

export interface FixPlan {
  fixes: Fix[]
  skipped: SkippedFix[]
}

export interface FixOptions {
  rules?: KitConfig['rules']
  ignore?: IgnoreEntry[]
  /** Also fix `proposed` terms, to preview what approving them would change. */
  includeProposed?: boolean
  /** Only touch these keys, per set name (from `--since`). */
  onlyKeys?: Map<string, Set<string>>
}

const MARKUP = /(\{\{[^}]*\}\}|\$t\([^)]*\)|<\/?[A-Za-z0-9]+\s*\/?>)/

/** Replace text outside `{{placeholders}}`, `$t(...)` and tags, so markup is never touched. */
const replaceOutsideMarkup = (value: string, from: string, to: string): string =>
  value
    .split(MARKUP)
    .map((part, index) => (index % 2 === 1 ? part : part.split(from).join(to)))
    .join('')

const countOf = (text: string, part: string) => text.split(part).length - 1

/** How many times any spelling of the term appears in the English text. */
const englishCount = (term: GlossaryTerm, enText: string): number => {
  const pattern = spellingsOf(term)
    .map((spelling) => termRegExp(spelling).source)
    .join('|')
  return [...enText.matchAll(new RegExp(pattern, 'gi'))].length
}

/** A reason the variant cannot be replaced blindly, or undefined when it is safe. */
const unsafeReason = (
  term: GlossaryTerm,
  variant: string,
  enText: string,
  zhText: string,
  glossary: Glossary,
): string | undefined => {
  const other = glossary.terms.find(
    (candidate) =>
      candidate !== term &&
      (candidate['zh-TW'].includes(variant) ||
        (candidate.exceptions ?? []).some((item) => item['zh-TW'].includes(variant))),
  )
  if (other) return `"${variant}" is also used for "${other.en}" (${other['zh-TW']}).`
  // 實例 (Instance) inside 實例類型 (Flavor): which term owns the text depends on the order.
  const overlap = glossary.terms.find(
    (candidate) =>
      candidate !== term &&
      (candidate.forbidden ?? []).some(
        (word) => zhText.includes(word) && (word.includes(variant) || variant.includes(word)),
      ),
  )
  if (overlap) return `"${variant}" overlaps a forbidden variant of "${overlap.en}".`
  if (hasApproved(term, zhText))
    return `"${term['zh-TW']}" is already there; "${variant}" may translate another word.`
  const zhCount = countOf(zhText, variant)
  const enCount = englishCount(term, enText)
  if (zhCount > enCount)
    return `"${variant}" appears ${zhCount} time(s) but "${term.en}" ${enCount} time(s) in en-US.`
  return undefined
}

const isIgnored = (ignore: IgnoreEntry[], key: string): boolean =>
  ignore.some((entry) => {
    const keyMatches = entry.key.endsWith('*')
      ? key.startsWith(entry.key.slice(0, -1))
      : key === entry.key
    return keyMatches && (!entry.rules || entry.rules.includes('forbidden-term'))
  })

/**
 * Plan replacements of forbidden variants with the approved zh-TW. Only approved terms are fixed,
 * and only where the swap is one-to-one; everything else is returned in `skipped` for a person.
 */
export const planFixes = (
  sets: LocaleSet[],
  glossary: Glossary,
  options: FixOptions = {},
): FixPlan => {
  const plan: FixPlan = { fixes: [], skipped: [] }
  if (options.rules?.['forbidden-term'] === 'off') return plan
  const ignore = options.ignore ?? []

  for (const set of sets) {
    const only = options.onlyKeys?.get(set.name)
    for (const [key, en] of Object.entries(set.en)) {
      const zh = set.zh[key]
      if (zh === undefined || !zh.trim()) continue
      if (only && !only.has(key)) continue
      if (isIgnored(ignore, key)) continue

      const enText = stripMarkup(en)
      const zhText = stripMarkup(zh)
      const file = set.zhFile
      const line = findKeyLine(set.zhText, key)
      let after = zh
      const changes: string[] = []

      for (const term of glossary.terms) {
        if (term.status === 'proposed' && !options.includeProposed) continue
        if (!spellingsOf(term).some((spelling) => termRegExp(spelling).test(enText))) continue
        if (term.exceptions?.some((item) => termRegExp(item.en).test(enText))) continue
        // Longest first, so 虛擬機器 is handled before a shorter variant inside it.
        const variants = (term.forbidden ?? [])
          .filter((variant) => zhText.includes(variant))
          .sort((a, b) => b.length - a.length)
        for (const variant of variants) {
          const reason = unsafeReason(term, variant, enText, zhText, glossary)
          if (reason) {
            plan.skipped.push({
              set: set.name,
              key,
              en,
              zh,
              term: term.en,
              variant,
              reason,
              file,
              line,
            })
            continue
          }
          const next = replaceOutsideMarkup(after, variant, term['zh-TW'])
          if (next === after) continue
          after = next
          changes.push(`${variant} → ${term['zh-TW']} (${term.en})`)
        }
      }

      if (after !== zh)
        plan.fixes.push({ set: set.name, key, en, before: zh, after, changes, file, line })
    }
  }
  return plan
}

/**
 * Write the planned fixes into the zh-TW files, changing only the value on the key's line so
 * formatting and key order stay as they are. Each edit is checked by parsing the file again: if it
 * changed anything but that key (a same-named key elsewhere in a nested file), it is undone.
 * Returns fixes that could not be written.
 */
export const applyFixes = (fixes: Fix[], cwd = process.cwd()): Fix[] => {
  const failed: Fix[] = []
  const byFile = new Map<string, Fix[]>()
  for (const fix of fixes) {
    if (!fix.file || !fix.line) {
      failed.push(fix)
      continue
    }
    byFile.set(fix.file, [...(byFile.get(fix.file) ?? []), fix])
  }
  for (const [file, list] of byFile) {
    const path = resolve(cwd, file)
    const lines = readFileSync(path, 'utf8').split('\n')
    let current = flatten(JSON.parse(lines.join('\n')))
    for (const fix of list) {
      const index = (fix.line as number) - 1
      const text = lines[index] ?? ''
      const before = JSON.stringify(fix.before)
      if (countOf(text, before) !== 1) {
        failed.push(fix)
        continue
      }
      lines[index] = text.replace(before, () => JSON.stringify(fix.after))
      const next = flatten(JSON.parse(lines.join('\n')))
      const changed = Object.keys(next).filter((key) => next[key] !== current[key])
      if (changed.length !== 1 || changed[0] !== fix.key || next[fix.key] !== fix.after) {
        lines[index] = text
        failed.push(fix)
        continue
      }
      current = next
    }
    writeFileSync(path, lines.join('\n'))
  }
  return failed
}
