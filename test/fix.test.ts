import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyFixes, planFixes } from '../src/fix.ts'
import { loadLocaleSet } from '../src/locales.ts'
import type { Glossary } from '../src/types.ts'
import { set } from './helpers.ts'

const glossary: Glossary = {
  version: 1,
  terms: [
    {
      en: 'Instance',
      'zh-TW': '虛擬機',
      forbidden: ['雲端主機', '虛擬機器'],
      exceptions: [{ en: 'instance type', 'zh-TW': '執行個體類型' }],
    },
    { en: 'Create', 'zh-TW': '建立', forbidden: ['新增'] },
    { en: 'Restore', 'zh-TW': '還原', forbidden: ['恢復'] },
    { en: 'Resume', 'zh-TW': '恢復' },
    {
      en: 'Key pair',
      aliases: ['keypair'],
      'zh-TW': '金鑰對',
      forbidden: ['密鑰對'],
      status: 'proposed',
    },
  ],
  doNotTranslate: [],
}

const plan = (entries: Record<string, [string, string]>) => planFixes([set(entries)], glossary)

describe('planFixes', () => {
  it('replaces a one-to-one forbidden variant', () => {
    const { fixes, skipped } = plan({
      'a.create': ['Create instance', '新增雲端主機'],
      'a.many': ['Delete {{count}} instances', '刪除 {{count}} 台虛擬機器'],
    })
    expect(fixes.map((fix) => fix.after)).toEqual(['建立虛擬機', '刪除 {{count}} 台虛擬機'])
    expect(fixes[0]?.changes).toEqual(['雲端主機 → 虛擬機 (Instance)', '新增 → 建立 (Create)'])
    expect(skipped).toEqual([])
  })

  it('leaves a variant that another term approves (恢復 is Resume)', () => {
    const { fixes, skipped } = plan({ 'a.restore': ['Restore instance', '恢復虛擬機'] })
    expect(fixes).toEqual([])
    expect(skipped[0]?.reason).toContain('also used for "Resume"')
  })

  it('leaves a string that already has the approved term (Add … Create …)', () => {
    const { fixes, skipped } = plan({
      'a.hint': [
        'Add an image to list it on the Create Instance page',
        '新增映像檔後會列在建立虛擬機頁面',
      ],
    })
    expect(fixes).toEqual([])
    expect(skipped[0]?.reason).toContain('"建立" is already there')
  })

  it('does not count the approved term inside a longer forbidden one (虛擬機 in 虛擬機器)', () => {
    const { fixes } = plan({ 'a.state': ['Instance is stopped', '虛擬機器已停止'] })
    expect(fixes[0]?.after).toBe('虛擬機已停止')
  })

  it('leaves a duplicated or broken string for a person (虛擬機虛擬機器)', () => {
    const { fixes, skipped } = plan({
      'a.dup': ['Instance VM needs cloud-init', '虛擬機虛擬機器需要 cloud-init'],
    })
    expect(fixes).toEqual([])
    expect(skipped).toHaveLength(1)
  })

  it('leaves a variant used more often in zh-TW than the term in en-US', () => {
    const { fixes, skipped } = plan({ 'a.twice': ['Create a project', '新增專案並新增成員'] })
    expect(fixes).toEqual([])
    expect(skipped[0]?.reason).toContain('appears 2 time(s)')
  })

  it('skips proposed terms, exceptions, ignored keys and keys outside --since', () => {
    const sets = [
      set({
        'a.key': ['Key pair', '密鑰對'],
        'a.type': ['Create instance type', '新增雲端主機類型'],
        'legacy.create': ['Create', '新增'],
        'b.create': ['Create', '新增'],
      }),
    ]
    const result = planFixes(sets, glossary, {
      ignore: [{ key: 'legacy.*', rules: ['forbidden-term'] }],
      onlyKeys: new Map([['app', new Set(['a.key', 'a.type', 'legacy.create'])]]),
    })
    // a.type: the Instance exception applies, but Create is still fixed.
    expect(result.fixes.map((fix) => [fix.key, fix.after])).toEqual([
      ['a.type', '建立雲端主機類型'],
    ])
    expect(planFixes(sets, glossary, { rules: { 'forbidden-term': 'off' } }).fixes).toEqual([])
  })

  it('never edits inside placeholders or tags', () => {
    const { fixes } = plan({
      'a.tag': ['Create <bold>{{新增}}</bold>', '新增<bold>{{新增}}</bold>'],
    })
    expect(fixes[0]?.after).toBe('建立<bold>{{新增}}</bold>')
  })
})

describe('applyFixes', () => {
  const write = (en: unknown, zh: unknown) => {
    const dir = mkdtempSync(join(tmpdir(), 'i18n-kit-fix-'))
    writeFileSync(join(dir, 'en.json'), JSON.stringify(en, null, 2))
    writeFileSync(join(dir, 'zh.json'), JSON.stringify(zh, null, 2) + '\n')
    return dir
  }

  it('rewrites only the value, in flat and nested files', () => {
    for (const [en, zh] of [
      [
        { 'a.create': 'Create', 'a.other': 'Other' },
        { 'a.create': '新增', 'a.other': '其他' },
      ],
      [{ a: { create: 'Create', other: 'Other' } }, { a: { create: '新增', other: '其他' } }],
    ]) {
      const dir = write(en, zh)
      const loaded = loadLocaleSet({ name: 'app', en: 'en.json', zhTW: 'zh.json' }, dir)
      const { fixes } = planFixes([loaded], glossary)
      expect(applyFixes(fixes, dir)).toEqual([])
      const after = readFileSync(join(dir, 'zh.json'), 'utf8')
      expect(after).toBe(JSON.stringify(zh, null, 2).replace('新增', '建立') + '\n')
    }
  })

  it('reports a value it cannot find on the key line instead of guessing', () => {
    const dir = write({ 'a.create': 'Create' }, { 'a.create': '新增' })
    const fixes = [
      {
        set: 'app',
        key: 'a.create',
        en: 'Create',
        before: '不在這裡',
        after: 'x',
        changes: [],
        file: 'zh.json',
        line: 2,
      },
    ]
    expect(applyFixes(fixes, dir)).toEqual(fixes)
  })
})
