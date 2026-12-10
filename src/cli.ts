#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { checkLocales, countBySeverity } from './check.js'
import { loadConfig } from './config.js'
import { applyFixes, planFixes } from './fix.js'
import { formatFixes, formatIssues, formatLookup, formatReport, type Format } from './format.js'
import { dntAccepted, loadGlossary } from './glossary.js'
import { init } from './init.js'
import { changedKeysSince, loadLocaleSet } from './locales.js'
import { lookup } from './lookup.js'
import type { KitConfig, LocaleSet } from './types.js'

const HELP = `i18n-kit: Bigstack shared i18n glossary and checks

Usage
  i18n-kit check   [--since <git-ref>] [--format text|json|github|markdown] [--no-fail] [--max-warnings <n>]
  i18n-kit lookup  "<English text>" [--format text|json]
  i18n-kit report  [--format text|markdown] [--sample <n>]
  i18n-kit fix     [--write] [--include-proposed] [--since <git-ref>] [--format text|json|markdown]
  i18n-kit init    [--no-agents] [--no-skill]
  i18n-kit glossary

Common options
  --config <file>     Config file (default: i18n-kit.config.json)
  --en <file> --zh <file>
                      Check one locale pair without a config file
  --glossary <file>   Use a local glossary.json instead of the bundled one
  -h, --help          Show this help
  -v, --version       Show the version

Exit code: 1 when check finds errors (or more warnings than --max-warnings), unless --no-fail.`

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    config: { type: 'string' },
    en: { type: 'string' },
    zh: { type: 'string' },
    glossary: { type: 'string' },
    since: { type: 'string' },
    format: { type: 'string' },
    sample: { type: 'string' },
    'max-warnings': { type: 'string' },
    'no-fail': { type: 'boolean' },
    write: { type: 'boolean' },
    'include-proposed': { type: 'boolean' },
    'no-agents': { type: 'boolean' },
    'no-skill': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean', short: 'v' },
  },
})

const [command, ...rest] = positionals

const readConfig = (): KitConfig => {
  if (values.en || values.zh) {
    if (!values.en || !values.zh) throw new Error('Pass both --en and --zh.')
    return { sets: [{ name: 'locale', en: values.en, zhTW: values.zh }] }
  }
  return loadConfig(values.config)
}

const run = (): number => {
  if (values.version) {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      version: string
    }
    console.log(pkg.version)
    return 0
  }
  if (values.help || !command) {
    console.log(HELP)
    return command || values.help ? 0 : 1
  }

  if (command === 'init') {
    for (const line of init({ agents: !values['no-agents'], skill: !values['no-skill'] }))
      console.log(`✓ ${line}`)
    console.log(
      `\nNext: add "i18n:check": "i18n-kit check" to package.json scripts and run it in CI.`,
    )
    return 0
  }

  const glossary = loadGlossary(values.glossary)

  if (command === 'glossary') {
    for (const term of glossary.terms) {
      const status = term.status === 'proposed' ? '  (proposed)' : ''
      console.log(`${term.en.padEnd(14)} ${term['zh-TW']}${status}`)
    }
    console.log(
      `\nKeep in English: ${glossary.doNotTranslate.map((entry) => dntAccepted(entry).join(' / ')).join(', ')}`,
    )
    return 0
  }

  const config = readConfig()
  const sets: LocaleSet[] = config.sets.map((set) => loadLocaleSet(set))

  if (command === 'lookup') {
    const query = rest.join(' ').trim()
    if (!query) throw new Error('Usage: i18n-kit lookup "<English text>"')
    console.log(
      formatLookup(lookup(query, glossary, sets), values.format === 'json' ? 'json' : 'text'),
    )
    return 0
  }

  const options = { rules: config.rules, ignore: config.ignore, keyPattern: config.keyPattern }

  if (command === 'report') {
    const issues = checkLocales(sets, glossary, options)
    const keyCount = sets.reduce((sum, set) => sum + Object.keys(set.en).length, 0)
    const sample = values.sample ? Number(values.sample) : 5
    console.log(
      formatReport(issues, keyCount, values.format === 'markdown' ? 'markdown' : 'text', sample),
    )
    return 0
  }

  if (command === 'fix') {
    const onlyKeys = values.since
      ? new Map(config.sets.map((set) => [set.name, changedKeysSince(set, values.since as string)]))
      : undefined
    const plan = planFixes(sets, glossary, {
      ...options,
      onlyKeys,
      includeProposed: Boolean(values['include-proposed']),
    })
    const failed = values.write ? applyFixes(plan.fixes) : []
    const format = values.format === 'json' || values.format === 'markdown' ? values.format : 'text'
    console.log(formatFixes(plan, format, { written: Boolean(values.write), failed }))
    return failed.length ? 1 : 0
  }

  if (command === 'check') {
    const onlyKeys = values.since
      ? new Map(config.sets.map((set) => [set.name, changedKeysSince(set, values.since as string)]))
      : undefined
    const issues = checkLocales(sets, glossary, { ...options, onlyKeys })
    const format = (values.format ?? (process.env.GITHUB_ACTIONS ? 'github' : 'text')) as Format
    console.log(formatIssues(issues, format))
    if (values['no-fail']) return 0
    const { errors, warnings } = countBySeverity(issues)
    const maxWarnings =
      values['max-warnings'] === undefined ? Infinity : Number(values['max-warnings'])
    return errors > 0 || warnings > maxWarnings ? 1 : 0
  }

  throw new Error(`Unknown command "${command}". Run i18n-kit --help.`)
}

try {
  process.exitCode = run()
} catch (error) {
  console.error(`i18n-kit: ${(error as Error).message}`)
  process.exitCode = 2
}
