# @bigstack-oss/i18n-kit

## 0.2.1

### Patch Changes

- def3a6d: `init` writes the agent rules with a blank line inside each marker, so Prettier leaves the block as it is. Before, a repo that checks Markdown with Prettier failed after every `init`. A block already reformatted by Prettier is updated in place.

## 0.2.0

### Minor Changes

- 54da92e: Add `i18n-kit fix`: preview, then with `--write` apply, safe replacements of forbidden zh-TW variants with the approved term. Strings where the swap could be wrong (the variant is another term's approved translation, the approved term is already present, or the counts differ) are listed for a person instead. `--include-proposed` previews what approving proposed terms would change.

### Patch Changes

- 3ac2c63: Propose 14 CubeCMP terms (Cluster, Site, Spine, External network, Security group, Server group, Bucket, Storage class, Billing account, Price list, Statement, Adjustment, API token, Drift). They are `proposed`, so they only warn.
- 54da92e: `forbidden-term`: a forbidden variant that contains the approved term (虛擬機器 for 虛擬機) is now an error again. Before, the approved term inside the variant counted as "also present" and downgraded it to a warning.
- bbd8bde: The agent rules and the `i18n-add-key` skill no longer say `npx i18n-kit`: in a repo whose root has no local install, that fetched and ran the unrelated npm package named `i18n-kit`. `init` now writes the command for how the repo installed the CLI, found from the folders that list the package and link its bin, not from where its files are (`npx --no-install i18n-kit`; the path to its bin when a folder below the root lists it, as in a pnpm workspace; `yarn i18n-kit` under Plug'n'Play, or `yarn workspace <name> i18n-kit` when only a workspace lists it), points `$schema` at that install, ends the `AGENTS.md` section with `<!-- /i18n-kit:agents -->`, and on a later run updates that section in place, keeping the file's line endings. A section written by 0.1.x is left as it is, with a note to replace it once by hand.

## 0.1.1

### Patch Changes

- b5dac14: The agent template and the `i18n-add-key` skill now say to run `lookup` and `check` from the folder with `i18n-kit.config.json` (usually the repo root, or pass `--config`), and to keep a locale file's existing plural style.
- f69c409: Agent rules and the `i18n-add-key` skill now include two translation rules: status labels (a
  past-participle status starts with 已, such as Failed 已失敗; Success and Succeeded are 成功; ongoing
  states end in 中) and measure words after a number (`{{count}} 個錯誤`). The README adds
  "Staying up to date": upgrade i18n-kit through its own Dependabot pull request.

## 0.1.0

### Minor Changes

- 30fb036: First release: shared glossary (15 terms, do-not-translate list), `check`, `lookup`, `report`,
  `glossary` and `init` commands, agent rules template and the `i18n-add-key` skill.
