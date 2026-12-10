import { countBySeverity } from './check.js'
import type { Fix, FixPlan } from './fix.js'
import type { LookupResult } from './lookup.js'
import type { Issue, RuleId } from './types.js'

export type Format = 'text' | 'json' | 'github' | 'markdown'

const location = (issue: Issue) =>
  issue.file ? `${issue.file}${issue.line ? `:${issue.line}` : ''}` : issue.set

const escapeGithub = (value: string) =>
  value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')

const escapeCell = (value: string | undefined) =>
  (value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')

/** Render check results for a terminal, a machine, GitHub annotations or a PR comment. */
export const formatIssues = (issues: Issue[], format: Format): string => {
  const { errors, warnings } = countBySeverity(issues)
  const summary = `${errors} error(s), ${warnings} warning(s)`

  if (format === 'json') return JSON.stringify({ errors, warnings, issues }, null, 2)

  if (format === 'github') {
    const lines = issues.map((issue) => {
      const level = issue.severity === 'error' ? 'error' : 'warning'
      const props = [
        issue.file ? `file=${issue.file}` : '',
        issue.line ? `line=${issue.line}` : '',
        `title=i18n-kit ${issue.rule}`,
      ]
        .filter(Boolean)
        .join(',')
      return `::${level} ${props}::${escapeGithub(`${issue.key}: ${issue.message}`)}`
    })
    return [...lines, `i18n-kit: ${summary}`].join('\n')
  }

  if (format === 'markdown') {
    if (!issues.length) return `**i18n-kit**: no issues.`
    const rows = issues.map(
      (issue) =>
        `| ${issue.severity === 'error' ? '❌' : '⚠️'} | \`${issue.rule}\` | \`${escapeCell(issue.key)}\` | ${escapeCell(issue.en)} | ${escapeCell(issue.zh)} | ${escapeCell(issue.message)} |`,
    )
    return [
      `**i18n-kit**: ${summary}`,
      '',
      '| | Rule | Key | en-US | zh-TW | Problem |',
      '| --- | --- | --- | --- | --- | --- |',
      ...rows,
    ].join('\n')
  }

  if (!issues.length) return `i18n-kit: no issues.`
  const lines = issues.map((issue) => {
    const tag = issue.severity === 'error' ? 'error  ' : 'warning'
    return `${tag} ${location(issue)}  ${issue.key}\n        ${issue.message}  [${issue.rule}]`
  })
  return [...lines, '', `i18n-kit: ${summary}`].join('\n')
}

/** Group issues per rule and severity, for `report`. */
export const summarizeIssues = (issues: Issue[]) => {
  const byRule = new Map<RuleId, { errors: number; warnings: number }>()
  for (const issue of issues) {
    const entry = byRule.get(issue.rule) ?? { errors: 0, warnings: 0 }
    if (issue.severity === 'error') entry.errors += 1
    else entry.warnings += 1
    byRule.set(issue.rule, entry)
  }
  return [...byRule.entries()].sort(
    (a, b) => b[1].errors + b[1].warnings - (a[1].errors + a[1].warnings),
  )
}

export const formatReport = (
  issues: Issue[],
  keyCount: number,
  format: 'text' | 'markdown',
  sample = 5,
): string => {
  const { errors, warnings } = countBySeverity(issues)
  const rows = summarizeIssues(issues)
  const examples = (rule: RuleId) =>
    issues
      .filter((issue) => issue.rule === rule)
      .slice(0, sample)
      .map((issue) => ({
        key: issue.key,
        en: issue.en ?? '',
        zh: issue.zh ?? '',
        message: issue.message,
      }))

  if (format === 'markdown') {
    const out = [
      `## i18n-kit report`,
      '',
      `${keyCount} keys checked · **${errors} errors** · ${warnings} warnings`,
      '',
      '| Rule | Errors | Warnings |',
      '| --- | ---: | ---: |',
      ...rows.map(([rule, count]) => `| \`${rule}\` | ${count.errors} | ${count.warnings} |`),
    ]
    for (const [rule] of rows) {
      out.push(
        '',
        `### \`${rule}\``,
        '',
        '| Key | en-US | zh-TW | Problem |',
        '| --- | --- | --- | --- |',
      )
      for (const item of examples(rule)) {
        out.push(
          `| \`${escapeCell(item.key)}\` | ${escapeCell(item.en)} | ${escapeCell(item.zh)} | ${escapeCell(item.message)} |`,
        )
      }
    }
    return out.join('\n')
  }

  const out = [
    `i18n-kit report: ${keyCount} keys checked, ${errors} errors, ${warnings} warnings`,
    '',
  ]
  for (const [rule, count] of rows) {
    out.push(
      `${rule.padEnd(26)} ${String(count.errors).padStart(5)} errors ${String(count.warnings).padStart(5)} warnings`,
    )
  }
  for (const [rule] of rows) {
    out.push('', `── ${rule}`)
    for (const item of examples(rule)) {
      out.push(`  ${item.key}`, `    en: ${item.en}`, `    zh: ${item.zh}`, `    → ${item.message}`)
    }
  }
  return out.join('\n')
}

export const formatLookup = (result: LookupResult, format: 'text' | 'json'): string => {
  if (format === 'json') return JSON.stringify(result, null, 2)
  const out = [`Lookup: "${result.query}"`, '']
  if (result.terms.length) {
    out.push('Glossary terms (use these):')
    for (const term of result.terms) {
      const status = term.status === 'proposed' ? ' [proposed]' : ''
      out.push(`  ${term.en} → ${term['zh-TW']}${status}`)
      if (term.forbidden?.length) out.push(`    not: ${term.forbidden.join(', ')}`)
      for (const exception of term.exceptions ?? []) {
        out.push(`    except "${exception.en}" → ${exception['zh-TW']}`)
      }
      if (term.note) out.push(`    note: ${term.note}`)
    }
  } else {
    out.push(
      'Glossary terms: none. If this is a product term, list it as a glossary candidate in your PR.',
    )
  }
  if (result.doNotTranslate.length) {
    out.push('', `Keep in English: ${result.doNotTranslate.join(', ')}`)
  }
  const list = (title: string, items: LookupResult['exact']) => {
    if (!items.length) return
    out.push('', title)
    for (const item of items)
      out.push(`  [${item.set}] ${item.key}`, `    ${item.en}`, `    ${item.zh}`)
  }
  list('Same English already translated (reuse it):', result.exact)
  list('Similar existing strings:', result.similar)
  if (!result.exact.length && !result.similar.length)
    out.push('', 'No existing translation found in this repo.')
  return out.join('\n')
}

const fixLocation = (item: { file?: string; line?: number; set: string }) =>
  item.file ? `${item.file}${item.line ? `:${item.line}` : ''}` : item.set

/** Render a `fix` plan: what was (or would be) changed, and what needs a person. */
export const formatFixes = (
  plan: FixPlan,
  format: 'text' | 'json' | 'markdown',
  { written, failed }: { written: boolean; failed: Fix[] },
): string => {
  const applied = plan.fixes.filter((fix) => !failed.includes(fix))
  if (format === 'json')
    return JSON.stringify({ written, fixes: applied, failed, skipped: plan.skipped }, null, 2)

  const verb = written ? 'Fixed' : 'Would fix'
  if (format === 'markdown') {
    const lines = [
      `**i18n-kit fix**: ${verb.toLowerCase()} ${applied.length}, needs a person ${plan.skipped.length + failed.length}`,
    ]
    if (applied.length)
      lines.push(
        '',
        '| Key | en-US | Before | After |',
        '| --- | --- | --- | --- |',
        ...applied.map(
          (fix) =>
            `| \`${escapeCell(fix.key)}\` | ${escapeCell(fix.en)} | ${escapeCell(fix.before)} | ${escapeCell(fix.after)} |`,
        ),
      )
    if (failed.length)
      lines.push(
        '',
        `Could not write ${failed.length} value(s); fix by hand:`,
        '',
        '| Key | File | en-US | zh-TW |',
        '| --- | --- | --- | --- |',
        ...failed.map(
          (fix) =>
            `| \`${escapeCell(fix.key)}\` | ${escapeCell(fixLocation(fix))} | ${escapeCell(fix.en)} | ${escapeCell(fix.before)} |`,
        ),
      )
    if (plan.skipped.length)
      lines.push(
        '',
        '| Key | en-US | zh-TW | Why not fixed |',
        '| --- | --- | --- | --- |',
        ...plan.skipped.map(
          (item) =>
            `| \`${escapeCell(item.key)}\` | ${escapeCell(item.en)} | ${escapeCell(item.zh)} | ${escapeCell(item.reason)} |`,
        ),
      )
    return lines.join('\n')
  }

  const lines: string[] = []
  for (const fix of applied)
    lines.push(
      `${fixLocation(fix)}  ${fix.key}  [${fix.changes.join(', ')}]`,
      `  - ${fix.before}`,
      `  + ${fix.after}`,
    )
  if (failed.length) {
    lines.push('', `Could not write ${failed.length} value(s); fix by hand:`)
    for (const fix of failed) lines.push(`  ${fixLocation(fix)}  ${fix.key}`)
  }
  if (plan.skipped.length) {
    lines.push('', `Needs a person (${plan.skipped.length}):`)
    for (const item of plan.skipped)
      lines.push(`  ${fixLocation(item)}  ${item.key}`, `    ${item.reason}  ${item.zh}`)
  }
  const tail = written ? '' : ' Run with --write to apply.'
  lines.push(
    '',
    `i18n-kit: ${verb.toLowerCase()} ${applied.length} string(s), ${plan.skipped.length + failed.length} need a person.${applied.length ? tail : ''}`,
  )
  return lines.join('\n')
}
