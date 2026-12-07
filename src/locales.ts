import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, relative } from 'node:path'
import type { LocaleSet, LocaleSetConfig } from './types.js'

/** Flatten nested i18next resources to dot-notation keys. Non-string leaves are stringified. */
export const flatten = (input: unknown, prefix = ''): Record<string, string> => {
  const out: Record<string, string> = {}
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    if (prefix) out[prefix] = typeof input === 'string' ? input : JSON.stringify(input)
    return out
  }
  for (const [key, value] of Object.entries(input)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      Object.assign(out, flatten(value, path))
    } else {
      out[path] = typeof value === 'string' ? value : JSON.stringify(value)
    }
  }
  return out
}

const parse = (text: string, file: string): Record<string, string> => {
  try {
    return flatten(JSON.parse(text))
  } catch (error) {
    throw new Error(`Cannot parse ${file}: ${(error as Error).message}`)
  }
}

/** Read one en / zh-TW pair from disk. Paths are resolved against `cwd`. */
export const loadLocaleSet = (config: LocaleSetConfig, cwd = process.cwd()): LocaleSet => {
  const enFile = resolve(cwd, config.en)
  const zhFile = resolve(cwd, config.zhTW)
  const enText = readFileSync(enFile, 'utf8')
  const zhText = readFileSync(zhFile, 'utf8')
  return {
    name: config.name,
    en: parse(enText, config.en),
    zh: parse(zhText, config.zhTW),
    enFile: relative(cwd, enFile),
    zhFile: relative(cwd, zhFile),
    enText,
    zhText,
  }
}

/**
 * Keys whose en or zh-TW value differs from `ref` (added or changed).
 * Used by `check --since` so existing debt is reported but only new strings block.
 */
export const changedKeysSince = (
  config: LocaleSetConfig,
  ref: string,
  cwd = process.cwd(),
): Set<string> => {
  const atRef = (path: string): Record<string, string> => {
    const repoPath = relative(gitRoot(cwd), resolve(cwd, path)).split('\\').join('/')
    try {
      const text = execFileSync('git', ['show', `${ref}:${repoPath}`], {
        cwd,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 64 * 1024 * 1024,
      })
      return parse(text, `${ref}:${repoPath}`)
    } catch {
      return {}
    }
  }
  const current = loadLocaleSet(config, cwd)
  const oldEn = atRef(config.en)
  const oldZh = atRef(config.zhTW)
  const changed = new Set<string>()
  for (const key of new Set([...Object.keys(current.en), ...Object.keys(current.zh)])) {
    if (current.en[key] !== oldEn[key] || current.zh[key] !== oldZh[key]) changed.add(key)
  }
  return changed
}

const gitRoot = (cwd: string): string =>
  execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' }).trim()

/**
 * 1-based line of a key in a locale file. Works for flat files ("a.b.c": ...)
 * and nested ones (walks each segment in order). Returns undefined if not found.
 */
export const findKeyLine = (text: string | undefined, key: string): number | undefined => {
  if (!text) return undefined
  const lineAt = (index: number) => text.slice(0, index).split('\n').length
  const flat = text.indexOf(`${JSON.stringify(key)}:`)
  if (flat >= 0) return lineAt(flat)
  let index = 0
  for (const segment of key.split('.')) {
    const found = text.indexOf(`${JSON.stringify(segment)}:`, index)
    if (found < 0) return undefined
    index = found + 1
  }
  return lineAt(index - 1)
}
