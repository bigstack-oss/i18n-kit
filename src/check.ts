import { dntAccepted, dntWord, hasApproved, spellingsOf } from './glossary.js'
import { findKeyLine } from './locales.js'
import { findSimplified } from './simplified.js'
import {
  normalizeEnglish,
  placeholdersOf,
  sameList,
  stripMarkup,
  tagsOf,
  termRegExp,
} from './text.js'
import type {
  Glossary,
  IgnoreEntry,
  Issue,
  KitConfig,
  LocaleSet,
  RuleId,
  RuleSetting,
  Severity,
} from './types.js'

/** Default key shape: dot-separated camelCase segments, optional i18next plural suffix. */
export const DEFAULT_KEY_PATTERN =
  '^[a-z][A-Za-z0-9]*(\\.[A-Za-z0-9][A-Za-z0-9-]*)+(_(zero|one|two|few|many|other))?$'

/** Severity of each rule when the repo config does not override it. */
export const DEFAULT_RULES: Record<RuleId, RuleSetting> = {
  'missing-key': 'error',
  'extra-key': 'error',
  'empty-value': 'error',
  'placeholder-mismatch': 'error',
  'tag-mismatch': 'error',
  'simplified-chinese': 'error',
  'do-not-translate': 'error',
  'forbidden-term': 'error',
  'glossary-term': 'warning',
  'key-naming': 'warning',
  'inconsistent-translation': 'warning',
  untranslated: 'warning',
}

export interface CheckOptions {
  rules?: KitConfig['rules']
  ignore?: IgnoreEntry[]
  keyPattern?: string
  /** Only report issues on these keys, per set name (from `--since`). Parity is still checked for them. */
  onlyKeys?: Map<string, Set<string>>
}

const isIgnored = (ignore: IgnoreEntry[], key: string, rule: RuleId): boolean =>
  ignore.some((entry) => {
    const keyMatches = entry.key.endsWith('*')
      ? key.startsWith(entry.key.slice(0, -1))
      : key === entry.key
    return keyMatches && (!entry.rules || entry.rules.includes(rule))
  })

const quote = (value: string) => `"${value}"`

/** Run every rule over the given locale sets and return the issues found. */
export const checkLocales = (
  sets: LocaleSet[],
  glossary: Glossary,
  options: CheckOptions = {},
): Issue[] => {
  const rules = { ...DEFAULT_RULES, ...options.rules }
  const ignore = options.ignore ?? []
  const keyPattern = new RegExp(options.keyPattern ?? DEFAULT_KEY_PATTERN)
  const issues: Issue[] = []

  for (const set of sets) {
    const only = options.onlyKeys?.get(set.name)
    const report = (rule: RuleId, key: string, message: string, severityOverride?: Severity) => {
      const setting = rules[rule]
      if (setting === 'off') return
      if (only && !only.has(key)) return
      if (isIgnored(ignore, key, rule)) return
      // A proposed glossary term never blocks: it downgrades the rule to a warning.
      const severity: Severity = severityOverride === 'warning' ? 'warning' : (setting as Severity)
      const inZh = key in set.zh
      issues.push({
        rule,
        severity,
        set: set.name,
        key,
        message,
        en: set.en[key],
        zh: set.zh[key],
        file: inZh ? set.zhFile : set.enFile,
        line: inZh ? findKeyLine(set.zhText, key) : findKeyLine(set.enText, key),
      })
    }

    // Parity
    for (const key of Object.keys(set.en)) {
      if (!(key in set.zh)) report('missing-key', key, `Key is in en-US but missing from zh-TW.`)
    }
    for (const key of Object.keys(set.zh)) {
      if (!(key in set.en)) report('extra-key', key, `Key is in zh-TW but missing from en-US.`)
    }

    const byEnglish = new Map<string, Map<string, string[]>>()

    for (const [key, en] of Object.entries(set.en)) {
      const zh = set.zh[key]
      if (zh === undefined) continue

      if (!keyPattern.test(key)) report('key-naming', key, `Key does not match ${keyPattern}.`)

      if (!zh.trim() || zh.trim() === 'MISSING') {
        report('empty-value', key, `zh-TW value is empty or "MISSING".`)
        continue
      }

      const enPlaceholders = placeholdersOf(en)
      const zhPlaceholders = placeholdersOf(zh)
      if (!sameList(enPlaceholders, zhPlaceholders)) {
        report(
          'placeholder-mismatch',
          key,
          `Placeholders differ: en-US [${enPlaceholders.join(', ')}], zh-TW [${zhPlaceholders.join(', ')}].`,
        )
      }
      const enTags = tagsOf(en)
      const zhTags = tagsOf(zh)
      if (!sameList(enTags, zhTags)) {
        report(
          'tag-mismatch',
          key,
          `Markup tags differ: en-US [${enTags.join(', ')}], zh-TW [${zhTags.join(', ')}].`,
        )
      }

      const simplified = findSimplified(zh)
      if (simplified.length) {
        report('simplified-chinese', key, `Simplified Chinese characters: ${simplified.join(' ')}.`)
      }

      const enText = stripMarkup(en)
      const zhText = stripMarkup(zh)

      for (const entry of glossary.doNotTranslate) {
        const word = dntWord(entry)
        const accepted = dntAccepted(entry)
        // The word itself must match exactly; allowed short forms (K8s, K8S) are compared case-insensitively.
        const zhLower = zhText.toLowerCase()
        const kept =
          zhText.includes(word) ||
          accepted.slice(1).some((form) => zhLower.includes(form.toLowerCase()))
        if (termRegExp(word, true).test(enText) && !kept) {
          const also =
            accepted.length > 1 ? ` (or ${accepted.slice(1).map(quote).join(' / ')})` : ''
          report('do-not-translate', key, `${quote(word)}${also} must stay in English in zh-TW.`)
        }
      }

      for (const term of glossary.terms) {
        if (!spellingsOf(term).some((spelling) => termRegExp(spelling).test(enText))) continue
        const proposed = term.status === 'proposed' ? 'warning' : undefined

        const exception = term.exceptions?.find((item) => termRegExp(item.en).test(enText))
        if (exception) {
          if (!zhText.includes(exception['zh-TW'])) {
            report(
              'glossary-term',
              key,
              `${quote(exception.en)} should be translated as ${quote(exception['zh-TW'])}.`,
              'warning',
            )
          }
          continue
        }

        const used = (term.forbidden ?? []).filter((variant) => zhText.includes(variant))
        if (used.length) {
          // Approved term also present ("新增映像檔後會列在建立虛擬機頁面" for "Add ... Create ..."):
          // the variant may translate another English word, so only warn.
          // 虛擬機 inside the forbidden 虛擬機器 does not count as the approved term.
          const alsoApproved = hasApproved(term, zhText)
          report(
            'forbidden-term',
            key,
            alsoApproved
              ? `${quote(term.en)} should be ${quote(term['zh-TW'])}; also found ${used.map(quote).join(' / ')}. Check it translates a different word.`
              : `${quote(term.en)} must be ${quote(term['zh-TW'])}, not ${used.map(quote).join(' / ')}.`,
            alsoApproved ? 'warning' : proposed,
          )
        } else if (!zhText.includes(term['zh-TW'])) {
          const leftInEnglish = termRegExp(term.en).test(zhText)
          report(
            'glossary-term',
            key,
            leftInEnglish
              ? `${quote(term.en)} is left in English; glossary says ${quote(term['zh-TW'])}.`
              : `${quote(term.en)} is usually ${quote(term['zh-TW'])}; zh-TW does not contain it.`,
            'warning',
          )
        }
      }

      if (zh === en) {
        // Acronyms and product-style tokens (VRAM, MIG, vGPU, IPv4) are fine untranslated.
        const remaining = glossary.doNotTranslate
          .reduce<string>(
            (text, entry) => text.replace(termRegExp(dntWord(entry), true), ' '),
            stripMarkup(en),
          )
          .replace(/(?<![A-Za-z0-9])[A-Z0-9][A-Z0-9-]+(?![A-Za-z0-9])/g, ' ')
          .replace(/(?<![A-Za-z0-9])[a-z]+[A-Z][A-Za-z0-9]*(?![A-Za-z0-9])/g, ' ')
        if (/[A-Za-z]{4,}/.test(remaining)) {
          report('untranslated', key, `zh-TW is identical to en-US.`)
        }
      }

      const normalized = normalizeEnglish(en)
      if (normalized.length > 1) {
        const variants = byEnglish.get(normalized) ?? new Map<string, string[]>()
        const keys = variants.get(zh.trim()) ?? []
        keys.push(key)
        variants.set(zh.trim(), keys)
        byEnglish.set(normalized, variants)
      }
    }

    // Flag the minority translations of the same English; the most common one is the reference.
    for (const [english, variants] of byEnglish) {
      if (variants.size < 2) continue
      const ranked = [...variants.entries()].sort((a, b) => b[1].length - a[1].length)
      const [majorityZh, majorityKeys] = ranked[0] as [string, string[]]
      for (const [zh, keys] of ranked.slice(1)) {
        for (const key of keys) {
          report(
            'inconsistent-translation',
            key,
            `${quote(english)} is ${quote(zh)} here but ${quote(majorityZh)} in ${majorityKeys.length} other key(s), e.g. ${majorityKeys[0]}.`,
          )
        }
      }
    }
  }

  return issues
}

export const countBySeverity = (issues: Issue[]) => ({
  errors: issues.filter((issue) => issue.severity === 'error').length,
  warnings: issues.filter((issue) => issue.severity === 'warning').length,
})
