import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import type { Glossary, LocaleSet } from '../src/types.ts'

/** The real glossary.yaml, so tests break if a glossary edit changes behaviour. */
export const realGlossary = (): Glossary =>
  parse(readFileSync(new URL('../glossary.yaml', import.meta.url), 'utf8')) as Glossary

/** A small glossary that tests control fully. */
export const testGlossary: Glossary = {
  version: 1,
  terms: [
    {
      en: 'Instance',
      'zh-TW': '虛擬機',
      forbidden: ['雲端主機', '實例'],
      exceptions: [{ en: 'instance type', 'zh-TW': '執行個體類型' }],
    },
    {
      en: 'Key pair',
      aliases: ['keypair'],
      'zh-TW': '金鑰對',
      forbidden: ['密鑰對'],
      status: 'proposed',
    },
    { en: 'Flavor', 'zh-TW': '規格' },
  ],
  doNotTranslate: ['Ceph', 'vCPU', 'CPU', 'IP'],
}

export const set = (
  entries: Record<string, [string, string | undefined]>,
  name = 'app',
): LocaleSet => {
  const en: Record<string, string> = {}
  const zh: Record<string, string> = {}
  for (const [key, [enValue, zhValue]] of Object.entries(entries)) {
    en[key] = enValue
    if (zhValue !== undefined) zh[key] = zhValue
  }
  return { name, en, zh }
}
