/** Escape a string for use inside a RegExp. */
export const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Remove i18next interpolation (`{{name}}`, `$t(key)`) and markup tags so they never match terms. */
export const stripMarkup = (value: string): string =>
  value
    .replace(/\{\{[^}]*\}\}/g, ' ')
    .replace(/\$t\([^)]*\)/g, ' ')
    .replace(/<\/?[A-Za-z0-9]+\s*\/?>/g, ' ')

/** Lower-case, collapse whitespace and drop a trailing period: used to group equal English strings. */
export const normalizeEnglish = (value: string): string =>
  value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.。]$/, '')
    .toLowerCase()

/**
 * Regex for an English term: case-insensitive, whole words, simple plurals,
 * any whitespace between words of a multi-word term.
 */
export const termRegExp = (term: string, caseSensitive = false): RegExp => {
  const words = term.trim().split(/\s+/).map(escapeRegExp).join('\\s+')
  return new RegExp(`(?<![A-Za-z0-9])${words}(?:e?s)?(?![A-Za-z0-9])`, caseSensitive ? '' : 'i')
}

/** Interpolation names used in a string, sorted, for multiset comparison. */
export const placeholdersOf = (value: string): string[] => {
  const names: string[] = []
  for (const match of value.matchAll(/\{\{\s*([^},\s]+)[^}]*\}\}/g)) {
    names.push(match[1] ?? '')
  }
  for (const match of value.matchAll(/\$t\(\s*([^),\s]+)[^)]*\)/g)) {
    names.push(`$t(${match[1] ?? ''})`)
  }
  return names.sort()
}

/** Markup tags used in a string (`<bold>`, `</bold>`, `<1/>`), sorted. */
export const tagsOf = (value: string): string[] => {
  const tags: string[] = []
  for (const match of value.matchAll(/<(\/?)([A-Za-z0-9]+)\s*(\/?)>/g)) {
    tags.push(`${match[1] ?? ''}${match[2] ?? ''}${match[3] ?? ''}`)
  }
  return tags.sort()
}

export const sameList = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((item, index) => item === b[index])
