import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validateGlossary } from '../src/glossary.ts'
import { detectLocaleSets } from '../src/init.ts'
import { findKeyLine, flatten } from '../src/locales.ts'
import { lookup } from '../src/lookup.ts'
import { termRegExp } from '../src/text.ts'
import { realGlossary, set, testGlossary } from './helpers.ts'

describe('glossary.yaml', () => {
  it('is valid', () => {
    expect(validateGlossary(realGlossary())).toEqual([])
  })

  it('catches duplicates and self-contradicting forbidden variants', () => {
    const problems = validateGlossary({
      version: 1,
      terms: [
        { en: 'Image', 'zh-TW': '映像檔', forbidden: ['映像'] },
        { en: 'image', 'zh-TW': '影像' },
      ],
      doNotTranslate: ['IP', 'IP'],
    })
    expect(problems).toEqual([
      'Image: forbidden "映像" is part of the approved "映像檔"',
      '"image" is defined by both "Image" and "image"',
      'doNotTranslate lists "IP" twice',
    ])
  })
})

describe('termRegExp', () => {
  it('matches whole words with plurals, case-insensitively', () => {
    expect(termRegExp('Instance').test('3 instances')).toBe(true)
    expect(termRegExp('Image').test('Images')).toBe(true)
    expect(termRegExp('Port').test('Support')).toBe(false)
    expect(termRegExp('Key pair').test('key  pair')).toBe(true)
  })
})

describe('locales', () => {
  it('flattens nested resources', () => {
    expect(flatten({ a: { b: 'x', c: { d: 'y' } } })).toEqual({ 'a.b': 'x', 'a.c.d': 'y' })
  })

  it('finds the line of flat and nested keys', () => {
    const flat = '{\n  "page.a.one": "One",\n  "page.a.two": "Two"\n}'
    expect(findKeyLine(flat, 'page.a.two')).toBe(3)
    const nested =
      '{\n  "page": {\n    "a": {\n      "one": "One",\n      "two": "Two"\n    }\n  }\n}'
    expect(findKeyLine(nested, 'page.a.two')).toBe(5)
  })
})

describe('lookup', () => {
  it('returns glossary terms, English-only words and existing translations', () => {
    const result = lookup('Delete instance', testGlossary, [
      set({
        'page.a.delete': ['Delete instance', '刪除虛擬機'],
        'page.b.delete': ['Delete instance and IP', '刪除虛擬機與 IP'],
      }),
    ])
    expect(result.terms.map((term) => term.en)).toEqual(['Instance'])
    expect(result.exact.map((item) => item.zh)).toEqual(['刪除虛擬機'])
    expect(result.similar.map((item) => item.key)).toEqual(['page.b.delete'])
  })

  it('finds a term from a partial word', () => {
    expect(lookup('flav', testGlossary).terms.map((term) => term.en)).toEqual(['Flavor'])
  })
})

describe('init', () => {
  it('detects en-US / zh-TW pairs and skips node_modules', () => {
    const root = mkdtempSync(join(tmpdir(), 'i18n-kit-'))
    const write = (path: string) => {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), '{}')
    }
    write('packages/ui/src/i18n/resources/en-US.json')
    write('packages/ui/src/i18n/resources/zh-TW.json')
    write('node_modules/x/en-US.json')
    write('node_modules/x/zh-TW.json')
    expect(detectLocaleSets(root)).toEqual([
      {
        name: 'ui',
        en: 'packages/ui/src/i18n/resources/en-US.json',
        zhTW: 'packages/ui/src/i18n/resources/zh-TW.json',
      },
    ])
  })
})
