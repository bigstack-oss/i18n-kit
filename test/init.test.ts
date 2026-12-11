import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { format } from 'prettier'
import { describe, expect, it } from 'vitest'
import { init, installedCli } from '../src/init.ts'

const write = (root: string, path: string, text = '') => {
  mkdirSync(join(root, path, '..'), { recursive: true })
  writeFileSync(join(root, path), text)
}
/** A folder that lists the package and has its bin linked, as npm, pnpm and Yarn (node_modules) do. */
const install = (root: string, folder: string) => {
  write(
    root,
    join(folder, 'package.json'),
    JSON.stringify({ devDependencies: { '@bigstack-oss/i18n-kit': '0.2.0' } }),
  )
  write(root, join(folder, 'node_modules/.bin/i18n-kit'))
}
const repo = () => {
  const root = mkdtempSync(join(tmpdir(), 'i18n-kit-init-'))
  write(root, 'web-app/src/i18n/en-US.json', '{}')
  write(root, 'web-app/src/i18n/zh-TW.json', '{}')
  return root
}
const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8')
const npx = { command: 'npx --no-install i18n-kit', folder: '' }
const webApp = { command: 'web-app/node_modules/.bin/i18n-kit', folder: 'web-app/' }

describe('installedCli', () => {
  it('in the root', () => {
    const root = repo()
    install(root, '.')
    expect(installedCli(root)).toEqual(npx)
  })

  it('in a workspace package, whatever holds the files (pnpm keeps them in the root store)', () => {
    const root = repo()
    write(root, 'package.json', '{"private":true}')
    write(
      root,
      'node_modules/.pnpm/@bigstack-oss+i18n-kit@0.2.0/node_modules/@bigstack-oss/i18n-kit/package.json',
      '{}',
    )
    install(root, 'web-app')
    expect(installedCli(root)).toEqual(webApp)
  })

  it('the shallowest of several packages, then by name', () => {
    const root = repo()
    install(root, 'packages/b/deep')
    install(root, 'web-app')
    install(root, 'docs')
    expect(installedCli(root)).toEqual({
      command: 'docs/node_modules/.bin/i18n-kit',
      folder: 'docs/',
    })
  })

  it('not in caches or node_modules below cwd', () => {
    const root = repo()
    install(root, '.npm/_npx/abc123')
    install(root, '.yarn/unplugged/x')
    install(root, 'node_modules/some-tool')
    expect(installedCli(root)).toEqual(npx)
  })

  it('not where a bin is linked but the package is not listed', () => {
    const root = repo()
    write(root, 'web-app/package.json', '{}')
    write(root, 'web-app/node_modules/.bin/i18n-kit')
    expect(installedCli(root)).toEqual(npx)
  })

  it("Yarn Plug'n'Play, which links no bin", () => {
    const root = repo()
    write(root, '.pnp.cjs')
    write(
      root,
      'package.json',
      JSON.stringify({ devDependencies: { '@bigstack-oss/i18n-kit': '0.2.0' } }),
    )
    expect(installedCli(root)).toEqual({ command: 'yarn i18n-kit', folder: '' })
  })

  it("Yarn Plug'n'Play with the package listed only in a workspace below", () => {
    const root = repo()
    write(root, '.pnp.cjs')
    write(root, 'package.json', JSON.stringify({ private: true, workspaces: ['web-app'] }))
    write(
      root,
      'web-app/package.json',
      JSON.stringify({
        name: '@acme/web-app',
        devDependencies: { '@bigstack-oss/i18n-kit': '0.2.0' },
      }),
    )
    expect(installedCli(root)).toEqual({
      command: 'yarn workspace @acme/web-app i18n-kit',
      folder: '',
    })
  })

  it("Yarn Plug'n'Play where no workspace that lists it has a name: refuse to download", () => {
    const root = repo()
    write(root, '.pnp.cjs')
    write(root, 'package.json', '{"private":true}')
    write(
      root,
      'web-app/package.json',
      JSON.stringify({ devDependencies: { '@bigstack-oss/i18n-kit': '0.2.0' } }),
    )
    expect(installedCli(root)).toEqual(npx)
  })
})

describe('init', () => {
  it('writes the command and schema path of a package installed below the root', () => {
    const root = repo()
    write(root, 'AGENTS.md', '# Repo\n')
    install(root, 'web-app')
    init({ cwd: root })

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
    write(root, 'AGENTS.md', '# Repo\n')
    install(root, 'web-app')
    init({ cwd: root })
    write(root, 'AGENTS.md', `${read(root, 'AGENTS.md')}\nRepo notes after the block.\n`)
    install(root, '.')

    const done = init({ cwd: root })

    const agents = read(root, 'AGENTS.md')
    expect(done).toContain('updated i18n rules in AGENTS.md')
    expect(agents).toContain('`npx --no-install i18n-kit lookup')
    expect(agents).not.toContain('web-app/node_modules/.bin/i18n-kit')
    expect(agents).toMatch(/<!-- \/i18n-kit:agents -->\n\nRepo notes after the block\.\n$/)
    expect(agents.match(/<!-- i18n-kit:agents -->/g)).toHaveLength(1)
    expect(init({ cwd: root })).toContain('kept i18n rules in AGENTS.md')
  })

  it('keeps CRLF line endings and does not add blank lines on later runs', () => {
    const root = repo()
    write(root, 'AGENTS.md', '# Repo\r\n')
    install(root, 'web-app')
    init({ cwd: root, skill: false })
    write(root, 'AGENTS.md', `${read(root, 'AGENTS.md')}\r\nRepo notes.\r\n`)
    const first = read(root, 'AGENTS.md')

    expect(init({ cwd: root, skill: false })).toContain('kept i18n rules in AGENTS.md')
    expect(init({ cwd: root, skill: false })).toContain('kept i18n rules in AGENTS.md')

    const agents = read(root, 'AGENTS.md')
    expect(agents).toBe(first)
    expect(agents.replace(/\r\n/g, '')).not.toContain('\n')
    expect(agents).toMatch(/<!-- \/i18n-kit:agents -->\r\n\r\nRepo notes\.\r\n$/)
  })

  it('leaves a 0.1 block, which has no end marker, and says how to replace it', () => {
    const root = repo()
    const old =
      '# Repo\n\n<!-- i18n-kit:agents -->\n## i18n\n- Run `npx i18n-kit check`.\n\nRepo notes.\n'
    write(root, 'AGENTS.md', old)
    install(root, '.')

    const done = init({ cwd: root })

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
    install(root, '.')
    init({ cwd: root, skill: false })
    expect(read(root, 'AGENTS.md').startsWith('<!-- i18n-kit:agents -->\n\n## i18n')).toBe(true)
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

  it('writes a block that Prettier leaves as it is, so a repo that checks Markdown stays green', async () => {
    const root = repo()
    write(root, 'AGENTS.md', '# Repo\n\nRepo notes.\n')
    install(root, '.')
    init({ cwd: root, skill: false })
    const written = read(root, 'AGENTS.md')
    expect(await format(written, { parser: 'markdown', printWidth: 100 })).toBe(written)

    // A block Prettier already reformatted is updated in place and comes out the same.
    init({ cwd: root, skill: false })
    expect(read(root, 'AGENTS.md')).toBe(written)
  })
})
