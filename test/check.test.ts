import { describe, expect, it } from 'vitest'
import { checkLocales } from '../src/check.ts'
import type { Issue, RuleId } from '../src/types.ts'
import { set, testGlossary } from './helpers.ts'

const rulesOf = (issues: Issue[]) =>
  issues.map((issue) => `${issue.severity}:${issue.rule}:${issue.key}`)
const only = (issues: Issue[], rule: RuleId) => issues.filter((issue) => issue.rule === rule)

describe('parity', () => {
  it('reports keys missing on either side as errors', () => {
    const issues = checkLocales(
      [{ name: 'app', en: { 'page.a.one': 'One' }, zh: { 'page.a.two': '二' } }],
      testGlossary,
    )
    expect(rulesOf(issues)).toEqual(['error:missing-key:page.a.one', 'error:extra-key:page.a.two'])
  })

  it('flags empty and MISSING values from the old sheet sync', () => {
    const issues = checkLocales(
      [set({ 'page.a.one': ['One', ''], 'page.a.two': ['Two', 'MISSING'] })],
      testGlossary,
    )
    expect(only(issues, 'empty-value').map((issue) => issue.key)).toEqual([
      'page.a.one',
      'page.a.two',
    ])
  })
})

describe('placeholders and tags', () => {
  it('requires the same interpolation names', () => {
    const issues = checkLocales(
      [set({ 'page.a.count': ['{{count}} roles', '{{cnt}} 個角色'] })],
      testGlossary,
    )
    expect(only(issues, 'placeholder-mismatch')).toHaveLength(1)
  })

  it('accepts reordered placeholders and formats', () => {
    const issues = checkLocales(
      [set({ 'page.a.move': ['Move {{a}} to {{b, uppercase}}', '將 {{b}} 移到 {{a}}'] })],
      testGlossary,
    )
    expect(only(issues, 'placeholder-mismatch')).toHaveLength(0)
  })

  it('requires the same Trans tags', () => {
    const issues = checkLocales(
      [set({ 'page.a.osd': ['Removed <bold>{{osd}}</bold>', '已移除 {{osd}}'] })],
      testGlossary,
    )
    expect(only(issues, 'tag-mismatch')).toHaveLength(1)
  })
})

describe('glossary terms', () => {
  it('errors on a forbidden variant of an approved term', () => {
    const issues = checkLocales(
      [set({ 'page.a.delete': ['Delete instance', '刪除雲端主機'] })],
      testGlossary,
    )
    expect(rulesOf(issues)).toContain('error:forbidden-term:page.a.delete')
  })

  it('passes the approved translation, plural included', () => {
    const issues = checkLocales(
      [set({ 'page.a.list': ['{{count}} Instances', '{{count}} 個虛擬機'] })],
      testGlossary,
    )
    expect(issues).toEqual([])
  })

  it('only warns when the approved term is also present', () => {
    const glossary = {
      ...testGlossary,
      terms: [{ en: 'Create', 'zh-TW': '建立', forbidden: ['新增'] }],
    }
    const issues = checkLocales(
      [
        set({
          'page.a.empty': [
            'Add an image to list it on the Create Instance page.',
            '新增映像檔後會列在建立虛擬機頁面。',
          ],
        }),
      ],
      glossary,
    )
    expect(rulesOf(issues)).toEqual(['warning:forbidden-term:page.a.empty'])
  })

  it('does not count the approved term inside a longer forbidden variant (虛擬機 in 虛擬機器)', () => {
    const glossary = {
      ...testGlossary,
      terms: [{ en: 'Instance', 'zh-TW': '虛擬機', forbidden: ['虛擬機器'] }],
    }
    const issues = checkLocales(
      [
        set({
          'page.a.stop': ['Stop instance', '停止虛擬機器'],
          'page.a.dup': ['Instance VM needs cloud-init', '虛擬機虛擬機器需要 cloud-init'],
        }),
      ],
      glossary,
    )
    expect(rulesOf(only(issues, 'forbidden-term'))).toEqual([
      'error:forbidden-term:page.a.stop',
      'warning:forbidden-term:page.a.dup',
    ])
  })

  it('only warns for a proposed term', () => {
    const issues = checkLocales(
      [set({ 'page.a.key': ['Create a new key pair', '建立新的密鑰對'] })],
      testGlossary,
    )
    expect(rulesOf(issues)).toEqual(['warning:forbidden-term:page.a.key'])
  })

  it('matches aliases', () => {
    const issues = checkLocales([set({ 'page.a.key': ['Keypair', '密鑰對'] })], testGlossary)
    expect(only(issues, 'forbidden-term')).toHaveLength(1)
  })

  it('uses the exception translation instead of the main term', () => {
    const ok = checkLocales(
      [set({ 'page.a.type': ['EC2 instance type', 'EC2 執行個體類型'] })],
      testGlossary,
    )
    expect(ok).toEqual([])
  })

  it('warns when the term is left in English', () => {
    const issues = checkLocales([set({ 'page.a.flavor': ['Flavor', 'flavor'] })], testGlossary)
    expect(only(issues, 'glossary-term')[0]?.message).toContain('left in English')
  })

  it('does not match terms inside interpolation names', () => {
    const issues = checkLocales(
      [set({ 'page.a.name': ['Name: {{instanceName}}', '名稱：{{instanceName}}'] })],
      testGlossary,
    )
    expect(issues).toEqual([])
  })
})

describe('do-not-translate and script', () => {
  it('requires brand and unit words verbatim', () => {
    const issues = checkLocales(
      [set({ 'page.a.ceph': ['Ceph cluster uses 4 vCPU', '儲存叢集使用 4 個虛擬 CPU'] })],
      testGlossary,
    )
    expect(only(issues, 'do-not-translate').map((issue) => issue.message)).toEqual([
      '"Ceph" must stay in English in zh-TW.',
      '"vCPU" must stay in English in zh-TW.',
    ])
  })

  it('does not treat vCPU as CPU', () => {
    const issues = checkLocales([set({ 'page.a.cpu': ['vCPU', 'vCPU'] })], testGlossary)
    expect(only(issues, 'do-not-translate')).toHaveLength(0)
    expect(only(issues, 'untranslated')).toHaveLength(0)
  })

  it('accepts an allowed short form', () => {
    const glossary = { ...testGlossary, doNotTranslate: [{ en: 'Kubernetes', allow: ['K8s'] }] }
    const ok = checkLocales([set({ 'page.a.k8s': ['Kubernetes cluster', 'K8s 叢集'] })], glossary)
    expect(only(ok, 'do-not-translate')).toHaveLength(0)
    const bad = checkLocales([set({ 'page.a.k8s': ['Kubernetes cluster', '容器叢集'] })], glossary)
    expect(only(bad, 'do-not-translate')[0]?.message).toBe(
      '"Kubernetes" (or "K8s") must stay in English in zh-TW.',
    )
  })

  it('treats acronyms as fine untranslated', () => {
    const issues = checkLocales(
      [
        set({
          'page.a.vram': ['VRAM', 'VRAM'],
          'page.a.mig': ['MIG vGPU', 'MIG vGPU'],
          'page.a.backed': ['MIG-backed vGPU', 'MIG-backed vGPU'],
        }),
      ],
      testGlossary,
    )
    // "backed" is an ordinary English word, so only that string is reported.
    expect(only(issues, 'untranslated').map((issue) => issue.key)).toEqual(['page.a.backed'])
  })

  it('catches Simplified Chinese', () => {
    const issues = checkLocales([set({ 'page.a.net': ['Network', '网络'] })], testGlossary)
    expect(only(issues, 'simplified-chinese')[0]?.message).toContain('网')
  })
})

describe('consistency and naming', () => {
  it('flags the minority translation of the same English', () => {
    const issues = checkLocales(
      [
        set({
          'page.a.details': ['Details', '詳細資訊'],
          'page.b.details': ['Details', '詳細資訊'],
          'page.c.details': ['Details.', '詳情'],
        }),
      ],
      testGlossary,
    )
    expect(only(issues, 'inconsistent-translation').map((issue) => issue.key)).toEqual([
      'page.c.details',
    ])
  })

  it('warns on keys outside the naming pattern', () => {
    const issues = checkLocales([set({ 'Some Key': ['Hello', '你好'] })], testGlossary)
    expect(rulesOf(issues)).toEqual(['warning:key-naming:Some Key'])
  })

  it('accepts i18next plural suffixes', () => {
    const issues = checkLocales([set({ 'page.a.role_other': ['Roles', '角色'] })], testGlossary)
    expect(issues).toEqual([])
  })

  it('warns when zh-TW equals en-US', () => {
    const issues = checkLocales(
      [set({ 'page.a.save': ['Save changes', 'Save changes'] })],
      testGlossary,
    )
    expect(only(issues, 'untranslated')).toHaveLength(1)
  })
})

describe('config', () => {
  it('turns rules off and changes severity', () => {
    const issues = checkLocales(
      [set({ 'Bad Key': ['Delete instance', '刪除雲端主機'] })],
      testGlossary,
      {
        rules: { 'key-naming': 'off', 'forbidden-term': 'warning' },
      },
    )
    expect(rulesOf(issues)).toEqual(['warning:forbidden-term:Bad Key'])
  })

  it('ignores listed keys, exactly or by prefix', () => {
    const issues = checkLocales(
      [
        set({
          'legacy.a.one': ['Delete instance', '刪除實例'],
          'page.a.two': ['Delete instance', '刪除實例'],
        }),
      ],
      testGlossary,
      { ignore: [{ key: 'legacy.*', rules: ['forbidden-term'] }] },
    )
    expect(issues.map((issue) => issue.key)).toEqual(['page.a.two'])
  })

  it('limits reporting to changed keys', () => {
    const issues = checkLocales(
      [
        set({
          'page.a.old': ['Delete instance', '刪除實例'],
          'page.a.new': ['Stop instance', '停止實例'],
        }),
      ],
      testGlossary,
      { onlyKeys: new Map([['app', new Set(['page.a.new'])]]) },
    )
    expect(issues.map((issue) => issue.key)).toEqual(['page.a.new'])
  })
})
