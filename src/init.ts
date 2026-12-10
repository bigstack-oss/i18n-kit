import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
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
const AGENTS_END = '<!-- /i18n-kit:agents -->'
const CLI_PLACEHOLDER = '{{i18n-kit}}'

/** The installed package root (one level above dist/). */
const packageRoot = () => new URL('..', import.meta.url)

/**
 * How the repo at cwd runs the CLI it installed, given where the package is (its real path; pnpm
 * links it from node_modules/.pnpm). A bare `npx i18n-kit` is never the answer: with no local bin,
 * npx fetches the unrelated npm package named `i18n-kit`.
 * - installed in cwd's node_modules: `npx --no-install i18n-kit`
 * - installed in a folder below cwd (e.g. web-app/): the path to that folder's bin
 * - anywhere else (above cwd, or a dlx cache): `npx --no-install i18n-kit`, which refuses to
 *   download and asks for the package to be installed.
 */
export const installedCli = (cwd: string, installedAt: string) => {
  const rel = relative(cwd, installedAt).split(sep).join('/')
  const at = rel.indexOf('node_modules/')
  if (rel.startsWith('..') || at < 0) return { command: 'npx --no-install i18n-kit', folder: '' }
  const folder = rel.slice(0, at)
  return {
    command: folder ? `${folder}node_modules/.bin/i18n-kit` : 'npx --no-install i18n-kit',
    folder,
  }
}

/** Write the CLI command into a template. */
export const renderTemplate = (template: string, command: string) =>
  template.split(CLI_PLACEHOLDER).join(command)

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
  /** Where the package is installed; defaults to this package's own folder. For tests. */
  installedAt?: string
}

/** Set up a repo: config file, agent rules and the i18n-add-key skill. Returns what it did. */
export const init = ({
  cwd = process.cwd(),
  agents = true,
  skill = true,
  installedAt = fileURLToPath(packageRoot()),
}: InitOptions = {}): string[] => {
  const done: string[] = []
  const cli = installedCli(cwd, installedAt)

  const configPath = join(cwd, CONFIG_FILE)
  if (existsSync(configPath)) {
    done.push(`kept existing ${CONFIG_FILE}`)
  } else {
    const sets = detectLocaleSets(cwd)
    if (!sets.length)
      throw new Error('No en-US.json + zh-TW.json pair found. Create i18n-kit.config.json by hand.')
    const config: KitConfig & { $schema: string } = {
      $schema: `./${cli.folder}node_modules/@bigstack-oss/i18n-kit/templates/config.schema.json`,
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
    const snippet = renderTemplate(
      readFileSync(new URL('templates/AGENTS.i18n.md', packageRoot()), 'utf8'),
      cli.command,
    )
    const block = `${AGENTS_MARKER}\n${snippet.endsWith('\n') ? snippet : `${snippet}\n`}${AGENTS_END}\n`
    const target =
      ['AGENTS.md', 'CLAUDE.md'].map((name) => join(cwd, name)).find(existsSync) ??
      join(cwd, 'AGENTS.md')
    const name = relative(cwd, target)
    const current = existsSync(target) ? readFileSync(target, 'utf8') : ''
    const start = current.indexOf(AGENTS_MARKER)
    const end = current.indexOf(AGENTS_END, start)
    if (start < 0) {
      writeFileSync(
        target,
        `${current}${current && !current.endsWith('\n') ? '\n' : ''}${current ? '\n' : ''}${block}`,
      )
      done.push(`added i18n rules to ${name}`)
    } else if (end < 0) {
      // Written by 0.1.x, which left no end marker, so the block's end is not known.
      done.push(
        `kept i18n rules in ${name}: they have no ${AGENTS_END}; replace them by hand with templates/AGENTS.i18n.md, using \`${cli.command}\` for {{i18n-kit}}, and end them with ${AGENTS_END}`,
      )
    } else {
      const updated =
        current.slice(0, start) + block + current.slice(end + AGENTS_END.length).replace(/^\n/, '')
      writeFileSync(target, updated)
      done.push(
        updated === current ? `kept i18n rules in ${name}` : `updated i18n rules in ${name}`,
      )
    }
  }

  if (skill) {
    const target = join(cwd, '.claude/skills/i18n-add-key/SKILL.md')
    mkdirSync(dirname(target), { recursive: true })
    const template = readFileSync(new URL('skills/i18n-add-key/SKILL.md', packageRoot()), 'utf8')
    writeFileSync(target, renderTemplate(template, cli.command))
    done.push(`installed skill ${relative(cwd, target)}`)
  }

  if (agents || skill) done.push(`agent rules run the CLI as \`${cli.command}\``)

  return done
}
