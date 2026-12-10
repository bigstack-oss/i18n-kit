import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { init, installedCli } from '../src/init.ts'

const pnpm = 'node_modules/.pnpm/@bigstack-oss+i18n-kit@0.2.0/node_modules/@bigstack-oss/i18n-kit'

describe('installedCli', () => {
  it.each([
    ['in the repo, npm', 'node_modules/@bigstack-oss/i18n-kit', 'npx --no-install i18n-kit', ''],
    ['in the repo, pnpm', pnpm, 'npx --no-install i18n-kit', ''],
    ['in a folder below', `web-app/${pnpm}`, 'web-app/node_modules/.bin/i18n-kit', 'web-app/'],
    ['above the repo', `../${pnpm}`, 'npx --no-install i18n-kit', ''],
    [
      'a dlx cache',
      '../../.cache/dlx/x/node_modules/@bigstack-oss/i18n-kit',
      'npx --no-install i18n-kit',
      '',
    ],
  ])('%s', (_, at, command, folder) => {
    expect(installedCli('/repo', join('/repo', at))).toEqual({ command, folder })
  })
})

const repo = () => {
  const root = mkdtempSync(join(tmpdir(), 'i18n-kit-init-'))
  mkdirSync(join(root, 'web-app/src/i18n'), { recursive: true })
  writeFileSync(join(root, 'web-app/src/i18n/en-US.json'), '{}')
  writeFileSync(join(root, 'web-app/src/i18n/zh-TW.json'), '{}')
  return root
}
const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8')

describe('init', () => {
  it('writes the command and schema path of a package installed below the root', () => {
    const root = repo()
    writeFileSync(join(root, 'AGENTS.md'), '# Repo\n')
    init({ cwd: root, installedAt: join(root, 'web-app', pnpm) })

    const agents = read(root, 'AGENTS.md')
    const skill = read(root, '.claude/skills/i18n-add-key/SKILL.md')
    for (const text of [agents, skill]) {
      expect(text).toContain('web-app/node_modules/.bin/i18n-kit lookup')
      expect(text).not.toContain('{{i18n-kit}}')
      // Only the warning may name a bare npx i18n-kit.
      expect(text.replace(/never run a bare\s+`npx i18n-kit`/g, '')).not.toMatch(
        /npx (?!--no-install)\S*i18n-kit/,
      )
    }
    expect(agents).toMatch(
      /^# Repo\n\n<!-- i18n-kit:agents -->\n[\s\S]*<!-- \/i18n-kit:agents -->\n$/,
    )
    expect(JSON.parse(read(root, 'i18n-kit.config.json')).$schema).toBe(
      './web-app/node_modules/@bigstack-oss/i18n-kit/templates/config.schema.json',
    )
  })

  it('updates its own block on a second run and keeps the rest of the file', () => {
    const root = repo()
    writeFileSync(join(root, 'AGENTS.md'), '# Repo\n')
    init({ cwd: root, installedAt: join(root, 'web-app', pnpm) })
    const first = read(root, 'AGENTS.md')
    writeFileSync(join(root, 'AGENTS.md'), `${first}\nRepo notes after the block.\n`)

    const done = init({ cwd: root, installedAt: join(root, pnpm) })

    const agents = read(root, 'AGENTS.md')
    expect(done).toContain('updated i18n rules in AGENTS.md')
    expect(agents).toContain('`npx --no-install i18n-kit lookup')
    expect(agents).not.toContain('web-app/node_modules/.bin/i18n-kit')
    expect(agents).toMatch(/<!-- \/i18n-kit:agents -->\n\nRepo notes after the block\.\n$/)
    expect(agents.match(/<!-- i18n-kit:agents -->/g)).toHaveLength(1)
    expect(init({ cwd: root, installedAt: join(root, pnpm) })).toContain(
      'kept i18n rules in AGENTS.md',
    )
  })

  it('leaves a 0.1 block, which has no end marker, and says how to replace it', () => {
    const root = repo()
    const old =
      '# Repo\n\n<!-- i18n-kit:agents -->\n## i18n\n- Run `npx i18n-kit check`.\n\nRepo notes.\n'
    writeFileSync(join(root, 'AGENTS.md'), old)

    const done = init({ cwd: root, installedAt: join(root, pnpm) })

    expect(read(root, 'AGENTS.md')).toBe(old)
    expect(done.join('\n')).toMatch(
      /kept i18n rules in AGENTS\.md: they have no <!-- \/i18n-kit:agents -->/,
    )
    expect(read(root, '.claude/skills/i18n-add-key/SKILL.md')).toContain(
      'npx --no-install i18n-kit check',
    )
  })

  it('creates AGENTS.md when the repo has neither it nor CLAUDE.md', () => {
    const root = repo()
    init({ cwd: root, installedAt: join(root, pnpm), skill: false })
    expect(read(root, 'AGENTS.md').startsWith('<!-- i18n-kit:agents -->\n## i18n')).toBe(true)
    expect(existsSync(join(root, '.claude'))).toBe(false)
  })
})

describe('shipped templates', () => {
  it.each(['templates/AGENTS.i18n.md', 'skills/i18n-add-key/SKILL.md'])(
    '%s runs the CLI only through the placeholder',
    (path) => {
      const text = readFileSync(join(import.meta.dirname, '..', path), 'utf8')
      expect(text).toContain('{{i18n-kit}} lookup')
      expect(text.replace(/never run a bare\s+`npx i18n-kit`/g, '')).not.toMatch(
        /\bnpx\b[^\n`]*i18n-kit/,
      )
    },
  )
})
