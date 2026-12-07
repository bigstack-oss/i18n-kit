import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  appendFileSync,
  copyFileSync,
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { CONFIG_FILE } from './config.js'
import type { KitConfig, LocaleSetConfig } from './types.js'

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  'storybook-static',
  '.claude',
  '.next',
  '.turbo',
  'test',
  'tests',
  '__tests__',
])
const EN_NAMES = ['en-US.json', 'en.json']
const ZH_NAMES = ['zh-TW.json', 'zh-tw.json', 'zh-hant.json', 'zh_TW.json']
const AGENTS_MARKER = '<!-- i18n-kit:agents -->'

/** The installed package root (one level above dist/). */
const packageRoot = () => new URL('..', import.meta.url)

/** Find en / zh-TW locale pairs that sit in the same folder. */
export const detectLocaleSets = (cwd: string, maxDepth = 8): LocaleSetConfig[] => {
  const sets: LocaleSetConfig[] = []
  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth) return
    const entries = readdirSync(dir, { withFileTypes: true })
    const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name))
    const en = EN_NAMES.find((name) => files.has(name))
    const zh = ZH_NAMES.find((name) => files.has(name))
    if (en && zh) {
      const folder = relative(cwd, dir).split('\\').join('/') || '.'
      const parts = folder
        .split('/')
        .filter((part) => !['src', 'i18n', 'locales', 'resources', 'packages', '.'].includes(part))
      sets.push({
        name: parts.join('/') || 'app',
        en: `${folder}/${en}`.replace(/^\.\//, ''),
        zhTW: `${folder}/${zh}`.replace(/^\.\//, ''),
      })
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
        walk(join(dir, entry.name), depth + 1)
      }
    }
  }
  walk(cwd, 0)
  return sets
}

export interface InitOptions {
  cwd?: string
  agents?: boolean
  skill?: boolean
}

/** Set up a repo: config file, agent rules and the i18n-add-key skill. Returns what it did. */
export const init = ({
  cwd = process.cwd(),
  agents = true,
  skill = true,
}: InitOptions = {}): string[] => {
  const done: string[] = []

  const configPath = join(cwd, CONFIG_FILE)
  if (existsSync(configPath)) {
    done.push(`kept existing ${CONFIG_FILE}`)
  } else {
    const sets = detectLocaleSets(cwd)
    if (!sets.length)
      throw new Error('No en-US.json + zh-TW.json pair found. Create i18n-kit.config.json by hand.')
    const config: KitConfig & { $schema: string } = {
      $schema: './node_modules/@bigstack-oss/i18n-kit/templates/config.schema.json',
      sets,
      rules: {},
      ignore: [],
    }
    writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)
    done.push(
      `wrote ${CONFIG_FILE} with ${sets.length} locale set(s): ${sets.map((set) => set.name).join(', ')}`,
    )
  }

  if (agents) {
    const snippet = readFileSync(new URL('templates/AGENTS.i18n.md', packageRoot()), 'utf8')
    const target =
      ['AGENTS.md', 'CLAUDE.md'].map((name) => join(cwd, name)).find(existsSync) ??
      join(cwd, 'AGENTS.md')
    const current = existsSync(target) ? readFileSync(target, 'utf8') : ''
    if (current.includes(AGENTS_MARKER)) {
      done.push(`kept i18n rules already in ${relative(cwd, target)}`)
    } else {
      appendFileSync(
        target,
        `${current && !current.endsWith('\n') ? '\n' : ''}\n${AGENTS_MARKER}\n${snippet}`,
      )
      done.push(`added i18n rules to ${relative(cwd, target)}`)
    }
  }

  if (skill) {
    const target = join(cwd, '.claude/skills/i18n-add-key/SKILL.md')
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(new URL('skills/i18n-add-key/SKILL.md', packageRoot()), target)
    done.push(`installed skill ${relative(cwd, target)}`)
  }

  return done
}
