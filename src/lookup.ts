import { dntAccepted, dntWord, spellingsOf } from './glossary.js'
import { normalizeEnglish, stripMarkup, termRegExp } from './text.js'
import type { Glossary, GlossaryTerm, LocaleSet } from './types.js'

export interface ExistingTranslation {
  set: string
  key: string
  en: string
  zh: string
}

export interface LookupResult {
  query: string
  terms: GlossaryTerm[]
  doNotTranslate: string[]
  exact: ExistingTranslation[]
  similar: ExistingTranslation[]
}

/**
 * What a translator (or an AI agent) needs before writing a zh-TW string:
 * the glossary terms it contains, words to keep in English, and how the
 * same or similar English is already translated in this repo.
 */
export const lookup = (
  query: string,
  glossary: Glossary,
  sets: LocaleSet[] = [],
  limit = 8,
): LookupResult => {
  const text = stripMarkup(query)
  const normalized = normalizeEnglish(query)
  const lowered = query.trim().toLowerCase()

  const terms = glossary.terms.filter((term) =>
    spellingsOf(term).some(
      (spelling) =>
        termRegExp(spelling).test(text) ||
        (lowered.length >= 3 && spelling.toLowerCase().includes(lowered)),
    ),
  )
  const doNotTranslate = glossary.doNotTranslate
    .filter((entry) => termRegExp(dntWord(entry), true).test(text))
    .map((entry) => dntAccepted(entry).join(' / '))

  const exact: ExistingTranslation[] = []
  const similar: ExistingTranslation[] = []
  for (const set of sets) {
    for (const [key, en] of Object.entries(set.en)) {
      const zh = set.zh[key]
      if (zh === undefined) continue
      const entry = { set: set.name, key, en, zh }
      if (normalizeEnglish(en) === normalized) exact.push(entry)
      else if (lowered.length >= 3 && en.toLowerCase().includes(lowered)) similar.push(entry)
    }
  }
  similar.sort((a, b) => a.en.length - b.en.length)

  return {
    query,
    terms,
    doNotTranslate,
    exact: exact.slice(0, limit),
    similar: similar.slice(0, limit),
  }
}
