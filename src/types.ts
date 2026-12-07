export type TermStatus = 'approved' | 'proposed'

export interface GlossaryException {
  en: string
  'zh-TW': string
  note?: string
}

export interface GlossaryTerm {
  en: string
  'zh-TW': string
  aliases?: string[]
  forbidden?: string[]
  exceptions?: GlossaryException[]
  status?: TermStatus
  note?: string
}

/** A word kept in English. `allow` lists accepted short forms (Kubernetes → K8s). */
export type DoNotTranslateEntry = string | { en: string; allow?: string[]; note?: string }

export interface Glossary {
  version: 1
  terms: GlossaryTerm[]
  doNotTranslate: DoNotTranslateEntry[]
}

export type Severity = 'error' | 'warning'
export type RuleSetting = Severity | 'off'

export const RULE_IDS = [
  'missing-key',
  'extra-key',
  'empty-value',
  'placeholder-mismatch',
  'tag-mismatch',
  'simplified-chinese',
  'do-not-translate',
  'forbidden-term',
  'glossary-term',
  'key-naming',
  'inconsistent-translation',
  'untranslated',
] as const

export type RuleId = (typeof RULE_IDS)[number]

export interface Issue {
  rule: RuleId
  severity: Severity
  set: string
  key: string
  message: string
  en?: string
  zh?: string
  file?: string
  line?: number
}

/** One en-US / zh-TW pair of locale files, as written in i18n-kit.config.json. */
export interface LocaleSetConfig {
  name: string
  en: string
  zhTW: string
}

export interface IgnoreEntry {
  /** Exact key, or a prefix ending in `*` (for example `nodes.details.gpuList.*`). */
  key: string
  /** Rules to skip for this key. Omit to skip every rule. */
  rules?: RuleId[]
  /** Why the exception exists. Required in review, not enforced. */
  reason?: string
}

export interface KitConfig {
  sets: LocaleSetConfig[]
  rules?: Partial<Record<RuleId, RuleSetting>>
  ignore?: IgnoreEntry[]
  /** Regular expression every key must match (rule `key-naming`). */
  keyPattern?: string
}

/** A locale pair loaded from disk, flattened to dot-notation keys. */
export interface LocaleSet {
  name: string
  en: Record<string, string>
  zh: Record<string, string>
  enFile?: string
  zhFile?: string
  enText?: string
  zhText?: string
}
