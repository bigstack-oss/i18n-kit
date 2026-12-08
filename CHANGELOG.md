# @bigstack-oss/i18n-kit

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
