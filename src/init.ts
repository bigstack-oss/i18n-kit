import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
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

const PACKAGE = '@bigstack-oss/i18n-kit'

const readPackage = (dir: string): Record<string, unknown> | undefined => {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  } catch {
    return undefined
  }
}

/** True when the package.json in dir lists this package. */
const declares = (dir: string) => {
  const pkg = readPackage(dir) as { dependencies?: object; devDependencies?: object } | undefined
  return [pkg?.dependencies, pkg?.devDependencies].some((deps) => deps && PACKAGE in deps)
}

/**
 * How the repo at cwd runs the CLI it installed. A bare `npx i18n-kit` is never the answer: with
 * no local bin, npx fetches the unrelated npm package named `i18n-kit`. The answer comes from the
 * folders that list the package and have its bin linked, not from where the package's files are,
 * which may be a pnpm store at the root, a Yarn cache or an npx cache.
 * - cwd lists it and has the bin: `npx --no-install i18n-kit`
 * - a folder below lists it and has the bin (e.g. web-app/): the path to that bin; the shallowest
 *   such folder, first by name
 * - Yarn Plug'n'Play (`.pnp.cjs`, no node_modules): `yarn i18n-kit` when cwd lists it; when only a
 *   workspace below lists it, `yarn workspace <name> i18n-kit` (Yarn runs only the bins of the
 *   current workspace's dependencies)
 * - none: `npx --no-install i18n-kit`, which refuses to download and asks for an install.
 * Folders are searched as for locale files: node_modules and dot folders (caches) are skipped.
 */
export const installedCli = (cwd: string, maxDepth = 4) => {
  const linked = (dir: string) =>
    declares(dir) && existsSync(join(dir, 'node_modules', '.bin', 'i18n-kit'))
  if (linked(cwd)) return { command: 'npx --no-install i18n-kit', folder: '' }
  /** Folders below cwd that match, shallowest first, then by name. */
  const below = (match: (dir: string) => boolean) => {
    const found: string[] = []
    const walk = (dir: string, depth: number) => {
      if (depth > maxDepth) return
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory() || SKIP_DIRS.has(entry.name) || entry.name.startsWith('.'))
          continue
        const child = join(dir, entry.name)
        if (match(child)) found.push(relative(cwd, child).split(sep).join('/'))
        else walk(child, depth + 1)
      }
    }
    walk(cwd, 1)
    return found.sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
  }
  const [bin] = below(linked)
  if (bin) {
    const folder = `${bin}/`
    return { command: `${folder}node_modules/.bin/i18n-kit`, folder }
  }
  if (existsSync(join(cwd, '.pnp.cjs'))) {
    if (declares(cwd)) return { command: 'yarn i18n-kit', folder: '' }
    for (const folder of below(declares)) {
      const name = readPackage(join(cwd, folder))?.name
      if (typeof name === 'string' && name)
        return { command: `yarn workspace ${name} i18n-kit`, folder: '' }
    }
  }
  return { command: 'npx --no-install i18n-kit', folder: '' }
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
}

/** Set up a repo: config file, agent rules and the i18n-add-key skill. Returns what it did. */
export const init = ({
  cwd = process.cwd(),
  agents = true,
  skill = true,
}: InitOptions = {}): string[] => {
  const done: string[] = []
  const cli = installedCli(cwd)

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
    const target =
      ['AGENTS.md', 'CLAUDE.md'].map((name) => join(cwd, name)).find(existsSync) ??
      join(cwd, 'AGENTS.md')
    const name = relative(cwd, target)
    const current = existsSync(target) ? readFileSync(target, 'utf8') : ''
    // Keep the file's own line endings (a Windows checkout may have CRLF).
    const eol = current.includes('\r\n') ? '\r\n' : '\n'
    const body = snippet.replace(/\r?\n/g, eol)
    // A blank line inside each marker keeps the block as Prettier writes Markdown: the end marker
    // would otherwise continue the last list item, and Prettier would move it.
    const block = `${AGENTS_MARKER}${eol}${eol}${body.replace(/(\r?\n)+$/, '')}${eol}${eol}${AGENTS_END}${eol}`
    const start = current.indexOf(AGENTS_MARKER)
    const end = current.indexOf(AGENTS_END, start)
    if (start < 0) {
      writeFileSync(
        target,
        `${current}${current && !current.endsWith('\n') ? eol : ''}${current ? eol : ''}${block}`,
      )
      done.push(`added i18n rules to ${name}`)
    } else if (end < 0) {
      // Written by 0.1.x, which left no end marker, so the block's end is not known.
      done.push(
        `kept i18n rules in ${name}: they have no ${AGENTS_END}; replace them by hand with templates/AGENTS.i18n.md, using \`${cli.command}\` for {{i18n-kit}}, and end them with ${AGENTS_END}`,
      )
    } else {
      const updated =
        current.slice(0, start) +
        block +
        current.slice(end + AGENTS_END.length).replace(/^\r?\n/, '')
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
