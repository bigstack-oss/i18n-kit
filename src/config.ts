import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { RULE_IDS, type KitConfig } from './types.js'

export const CONFIG_FILE = 'i18n-kit.config.json'

const SETTINGS = new Set(['error', 'warning', 'off'])

/** Read and validate `i18n-kit.config.json`. Throws with every problem listed. */
export const loadConfig = (path = CONFIG_FILE, cwd = process.cwd()): KitConfig => {
  const file = resolve(cwd, path)
  if (!existsSync(file)) {
    throw new Error(`${path} not found. Run "i18n-kit init" or pass --en and --zh.`)
  }
  const config = JSON.parse(readFileSync(file, 'utf8')) as KitConfig
  const problems: string[] = []
  if (!Array.isArray(config.sets) || config.sets.length === 0) {
    problems.push('"sets" must list at least one { name, en, zhTW } pair')
  }
  for (const [index, set] of (config.sets ?? []).entries()) {
    if (!set.name || !set.en || !set.zhTW) problems.push(`sets[${index}] needs name, en and zhTW`)
  }
  for (const [rule, setting] of Object.entries(config.rules ?? {})) {
    if (!(RULE_IDS as readonly string[]).includes(rule)) problems.push(`unknown rule "${rule}"`)
    if (!SETTINGS.has(String(setting)))
      problems.push(`rule "${rule}" must be error, warning or off`)
  }
  for (const [index, entry] of (config.ignore ?? []).entries()) {
    if (!entry.key) problems.push(`ignore[${index}] needs a key`)
    for (const rule of entry.rules ?? []) {
      if (!(RULE_IDS as readonly string[]).includes(rule))
        problems.push(`ignore[${index}] has unknown rule "${rule}"`)
    }
  }
  if (problems.length) throw new Error(`Invalid ${path}:\n- ${problems.join('\n- ')}`)
  return config
}
