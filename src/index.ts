export { checkLocales, countBySeverity, DEFAULT_KEY_PATTERN, DEFAULT_RULES } from './check.js'
export type { CheckOptions } from './check.js'
export { CONFIG_FILE, loadConfig } from './config.js'
export { applyFixes, planFixes } from './fix.js'
export type { Fix, FixOptions, FixPlan, SkippedFix } from './fix.js'
export { formatFixes, formatIssues, formatLookup, formatReport } from './format.js'
export { loadGlossary, validateGlossary } from './glossary.js'
export { detectLocaleSets, init } from './init.js'
export { changedKeysSince, findKeyLine, flatten, loadLocaleSet } from './locales.js'
export { lookup } from './lookup.js'
export type { LookupResult } from './lookup.js'
export { RULE_IDS } from './types.js'
export type {
  Glossary,
  GlossaryTerm,
  Issue,
  KitConfig,
  LocaleSet,
  LocaleSetConfig,
  RuleId,
  Severity,
} from './types.js'
