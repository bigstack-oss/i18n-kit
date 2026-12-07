// Validate glossary.yaml and write dist/glossary.json, the file the CLI reads at runtime.
// Runs after `tsc`, with Node's built-in type stripping (Node >= 22.18).
import { readFileSync, writeFileSync } from 'node:fs'
import { parse } from 'yaml'
import { validateGlossary } from '../dist/glossary.js'

const source = new URL('../glossary.yaml', import.meta.url)
const target = new URL('../dist/glossary.json', import.meta.url)

const glossary: unknown = parse(readFileSync(source, 'utf8'))
const problems: string[] = validateGlossary(glossary)
if (problems.length) {
  console.error(`glossary.yaml is invalid:\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
writeFileSync(target, `${JSON.stringify(glossary, null, 2)}\n`)
console.log('Wrote dist/glossary.json')
