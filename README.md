# @bigstack-oss/i18n-kit

One glossary and one set of checks for every Bigstack product's translations.

- **`glossary.yaml`**: one English product term → one Traditional Chinese (zh-TW) term, shared by
  CubeCOS UI, CubeCMP, Cube UI and Skyline Console.
- **`i18n-kit` CLI**: checks a repo's locale JSON against the glossary in CI, and tells people and
  AI agents how to translate a string before they write it.
- **Agent rules and skill**: a ready-made `AGENTS.md` section and an `i18n-add-key` skill, so coding
  agents follow the glossary instead of inventing translations.

> **TL;DR** Each product's locale JSON in git is the source of truth. This package does not store UI
> sentences; it stores the **terms** those sentences must use, and fails CI when they don't.

## Why

Translations used to live in one Google Sheet per product, synced into JSON by a script. AI agents
never read the sheet, the sync overwrote hand-added keys, and the same English got different Chinese
across and within products (for example _Instance_ as 虛擬機, 雲端主機, 執行個體 and 虛擬機器).
`i18n-kit` moves the rules next to the code, where reviewers, CI and agents all see them.

## Glossary vs locale files

|            | `glossary.yaml` (this repo)           | Locale JSON (each product repo)          |
| ---------- | ------------------------------------- | ---------------------------------------- |
| Holds      | Terms and rules                       | Every UI string                          |
| Example    | `Instance → 虛擬機`, never `雲端主機` | `"instances.delete.title": "刪除虛擬機"` |
| Size       | Tens to a few hundred entries         | Thousands of keys                        |
| Shared     | Across all products                   | Per product; keys are never shared       |
| Changed by | Glossary owner, through a PR here     | Every feature PR                         |

## Quick start

```sh
pnpm add -D @bigstack-oss/i18n-kit     # or npm i -D / yarn add -D
pnpm exec i18n-kit init                # writes i18n-kit.config.json, agent rules and the skill
pnpm exec i18n-kit check               # run the checks
```

`init` finds every `en-US.json` / `zh-TW.json` pair in the repo, writes `i18n-kit.config.json`, adds
the i18n section to `AGENTS.md` (or `CLAUDE.md`), and installs `.claude/skills/i18n-add-key`. Review
what it wrote, then add a script and a CI step:

```json
{ "scripts": { "i18n:check": "i18n-kit check" } }
```

Run `init` from the repo root, where the config goes. The agent rules and the skill run the CLI the
way this repo installed it: `npx --no-install i18n-kit` when the root lists it, the path to its bin
when a folder below lists it (`web-app/node_modules/.bin/i18n-kit`, as in a pnpm workspace), and
`yarn i18n-kit` under Yarn Plug'n'Play when the root lists it (`yarn workspace <name> i18n-kit`
when only a workspace below does). An existing `AGENTS.md` keeps its line endings (LF or CRLF).
Never a bare `npx i18n-kit`: with nothing installed, npx fetches the unrelated npm package of that
name and runs it.

## Commands

| Command                             | What it does                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| `i18n-kit check`                    | Run every rule. Exit code 1 on errors.                                       |
| `i18n-kit check --since <ref>`      | Report only keys added or changed since a git ref (for repos with old debt). |
| `i18n-kit lookup "Delete instance"` | Glossary terms, words to keep in English, and existing translations.         |
| `i18n-kit report`                   | Counts per rule with examples. `--format markdown` for a PR or ticket.       |
| `i18n-kit fix`                      | Preview safe forbidden → approved swaps. `--write` applies them.             |
| `i18n-kit glossary`                 | Print the glossary.                                                          |
| `i18n-kit init`                     | Set up a repo (`--no-agents`, `--no-skill` to skip parts).                   |

Options: `--config <file>`, `--en <file> --zh <file>` (no config needed), `--glossary <file.json>`,
`--format text|json|github|markdown`, `--no-fail`, `--max-warnings <n>`. In GitHub Actions `check`
prints annotations by default, so problems show on the PR's changed lines.

## Rules

| Rule                       | Default | Catches                                                |
| -------------------------- | ------- | ------------------------------------------------------ |
| `missing-key`, `extra-key` | error   | A key in only one of en-US / zh-TW                     |
| `empty-value`              | error   | Empty zh-TW, or `MISSING` left by the old sheet sync   |
| `placeholder-mismatch`     | error   | `{{count}}` in en-US but `{{cnt}}` or nothing in zh-TW |
| `tag-mismatch`             | error   | `<bold>`, `<hyperlink1>` dropped or renamed            |
| `simplified-chinese`       | error   | Simplified characters (这, 网, 设…)                    |
| `do-not-translate`         | error   | A brand, unit or acronym translated (Ceph, vCPU, GiB…) |
| `forbidden-term`           | error   | A variant the glossary forbids (雲端主機 for Instance) |
| `glossary-term`            | warning | The approved term is missing or left in English        |
| `key-naming`               | warning | Key not shaped like `page.context.label`               |
| `inconsistent-translation` | warning | The same English translated differently in this repo   |
| `untranslated`             | warning | zh-TW identical to en-US (acronyms excepted)           |

A term with `status: proposed` only ever warns. `forbidden-term` also only warns when the approved
term is present too (新增 may translate "Add" in "Add … Create …").

## Config

```json
{
  "$schema": "./node_modules/@bigstack-oss/i18n-kit/templates/config.schema.json",
  "sets": [{ "name": "web-app", "en": "src/locales/en-US.json", "zhTW": "src/locales/zh-TW.json" }],
  "rules": { "key-naming": "off" },
  "ignore": [{ "key": "billing.legacy.*", "rules": ["forbidden-term"], "reason": "Removed in 4.0" }]
}
```

Locale files may be flat (`"a.b.c": "…"`) or nested; both are flattened to dot-notation keys.

## Adopting in a repo with existing translations

1. `i18n-kit report --format markdown` to see the current state.
2. In CI, run `i18n-kit check --since origin/<base-branch>`: new and changed strings must pass;
   old ones are only reported.
3. Clean up one area per PR, then drop `--since`.

## Changing the glossary

Product PRs list new terms under **Glossary candidates**. The glossary owner opens a PR here; see
[CONTRIBUTING.md](CONTRIBUTING.md). Each release bumps the package version, so product repos pick up
new rules when they upgrade, never by surprise.

## Staying up to date

Upgrade through a pull request, not silently: a release can move a term to `approved`, so CI may
start failing on existing strings. In that pull request, run `i18n-kit check` without `--since` (an
upgrade changes no locale keys, so `--since` reports nothing) and `i18n-kit fix --write` for the
safe swaps. With Dependabot, keep i18n-kit out of grouped updates so each
release gets its own pull request and its CI result shows what the new glossary changes:

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    groups:
      minor-and-patch:
        applies-to: version-updates
        update-types: [minor, patch]
        exclude-patterns: ['@bigstack-oss/i18n-kit']
```

After an upgrade, run `i18n-kit init` again: it rewrites the skill and the i18n section of
`AGENTS.md` between its markers, and keeps the config. A section written by 0.1.x has no end marker,
so `init` leaves it and says so; replace it by hand once.

If the npm entry already has groups, add the `exclude-patterns` line to **every** group whose
patterns match the package (a catch-all `patterns: ['*']` does), or i18n-kit is still bundled.

## Fixing forbidden terms

`i18n-kit fix` replaces a forbidden variant with the approved zh-TW (雲端主機 → 虛擬機). It previews
by default; `--write` changes the zh-TW files, touching only the value on each key's line. Use it in
the upgrade pull request after a release approves new terms, then review the diff like any other.

It only fixes approved terms, never edits `{{placeholders}}` or tags, and leaves these for a person:

| Left alone when                                      | Example                                            |
| ---------------------------------------------------- | -------------------------------------------------- |
| The variant is another term's approved zh-TW         | 恢復 is forbidden for Restore but right for Resume |
| The approved term is already in the string           | "Add … Create …" → 新增…建立: 新增 translates Add  |
| The variant appears more often than the English term | Two 恢復 for one "restore"                         |
| It overlaps another term's forbidden variant         | 實例 (Instance) inside 實例類型 (Flavor)           |

Matching is by characters, not words, so review the diff: a variant inside an unrelated word
(新增 in 更新增量) would be replaced too.

Options: `--since <ref>`, `--format text|json|markdown`, `--include-proposed` (also fix proposed
terms, to preview approving them), plus the common ones. Exit code 1 when a value could not be
written in place (for example a minified file); those are listed to fix by hand.

## Development

```sh
pnpm install
pnpm test        # vitest
pnpm build       # tsc + glossary.yaml → dist/glossary.json
pnpm lint        # tsc + prettier
```

Releases use [Changesets](https://github.com/changesets/changesets): add one with `pnpm changeset`;
merging the generated "Version Packages" PR publishes to npm.

## License

[Apache-2.0](LICENSE)
