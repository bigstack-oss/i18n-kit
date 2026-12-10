import { readFileSync } from 'node:fs'
import type { DoNotTranslateEntry, Glossary, GlossaryTerm } from './types.js'

const STATUSES = new Set(['approved', 'proposed'])

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

/**
 * Check a parsed glossary for mistakes that would make every check misfire.
 * Returns a list of human-readable problems; empty means valid.
 */
export const validateGlossary = (input: unknown): string[] => {
  const problems: string[] = []
  if (typeof input !== 'object' || input === null) return ['glossary must be an object']
  const glossary = input as Partial<Glossary>
  if (glossary.version !== 1) problems.push('version must be 1')
  if (!Array.isArray(glossary.terms)) problems.push('terms must be a list')
  if (!Array.isArray(glossary.doNotTranslate)) problems.push('doNotTranslate must be a list')

  const seen = new Map<string, string>()
  const claim = (spelling: string, owner: string) => {
    const lower = spelling.toLowerCase()
    const previous = seen.get(lower)
    if (previous) problems.push(`"${spelling}" is defined by both "${previous}" and "${owner}"`)
    else seen.set(lower, owner)
  }

  for (const [index, raw] of (glossary.terms ?? []).entries()) {
    const term = raw as Partial<GlossaryTerm>
    const label = typeof term.en === 'string' ? term.en : `terms[${index}]`
    if (typeof term.en !== 'string' || !term.en.trim()) problems.push(`${label}: en is required`)
    const zh = term['zh-TW']
    if (typeof zh !== 'string' || !zh.trim()) problems.push(`${label}: zh-TW is required`)
    if (term.status !== undefined && !STATUSES.has(term.status))
      problems.push(`${label}: status must be approved or proposed`)
    if (term.aliases !== undefined && !isStringArray(term.aliases))
      problems.push(`${label}: aliases must be a list of strings`)
    if (term.forbidden !== undefined && !isStringArray(term.forbidden))
      problems.push(`${label}: forbidden must be a list of strings`)
    for (const variant of term.forbidden ?? []) {
      if (typeof zh === 'string' && (zh.includes(variant) || variant === zh))
        problems.push(`${label}: forbidden "${variant}" is part of the approved "${zh}"`)
    }
    for (const exception of term.exceptions ?? []) {
      if (!exception?.en || !exception['zh-TW'])
        problems.push(`${label}: every exception needs en and zh-TW`)
    }
    if (typeof term.en === 'string') claim(term.en, label)
    for (const alias of term.aliases ?? []) claim(alias, label)
  }

  const dnt = new Set<string>()
  for (const entry of glossary.doNotTranslate ?? []) {
    const valid =
      typeof entry === 'string' ||
      (typeof entry === 'object' &&
        entry !== null &&
        typeof entry.en === 'string' &&
        (entry.allow === undefined || isStringArray(entry.allow)))
    if (!valid) {
      problems.push(`doNotTranslate entries must be a word or { en, allow }`)
      continue
    }
    const word = dntWord(entry)
    if (dnt.has(word)) problems.push(`doNotTranslate lists "${word}" twice`)
    dnt.add(word)
  }
  return problems
}

/** The English word of a do-not-translate entry. */
export const dntWord = (entry: DoNotTranslateEntry): string =>
  typeof entry === 'string' ? entry : entry.en

/** Spellings accepted in zh-TW for a do-not-translate entry: the word itself plus allowed short forms. */
export const dntAccepted = (entry: DoNotTranslateEntry): string[] =>
  typeof entry === 'string' ? [entry] : [entry.en, ...(entry.allow ?? [])]

/** Load a glossary JSON file (the published `dist/glossary.json` by default). */
export const loadGlossary = (path?: string): Glossary => {
  const url = path ?? new URL('./glossary.json', import.meta.url)
  const glossary = JSON.parse(readFileSync(url, 'utf8')) as unknown
  const problems = validateGlossary(glossary)
  if (problems.length) throw new Error(`Invalid glossary:\n- ${problems.join('\n- ')}`)
  return glossary as Glossary
}

/** The English spellings a term is matched by. */
export const spellingsOf = (term: GlossaryTerm): string[] => [term.en, ...(term.aliases ?? [])]

/** Whether the approved zh-TW appears once the forbidden variants are taken out (虛擬機 inside 虛擬機器 does not count). */
export const hasApproved = (term: GlossaryTerm, zhText: string): boolean =>
  (term.forbidden ?? [])
    .slice()
    .sort((a, b) => b.length - a.length)
    .reduce((text, variant) => text.split(variant).join(' '), zhText)
    .includes(term['zh-TW'])
