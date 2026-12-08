## i18n

Translations are checked by [`@bigstack-oss/i18n-kit`](https://github.com/bigstack-oss/i18n-kit).
The locale JSON files listed in `i18n-kit.config.json` are the source of truth. There is no
Google Sheet to update and no sync script to run.

- Add or change a string in **en-US and zh-TW in the same change**. Never add a key to only one file.
- Before writing any zh-TW text, run `npx i18n-kit lookup "<English text>"` from the folder with
  `i18n-kit.config.json` (usually the repo root; otherwise pass `--config <path>`), so npx uses the
  installed version. It prints the glossary
  terms to use, the words to keep in English, and how the same English is already translated here.
  Reuse those translations; do not invent a new term.
- A product term the glossary does not have: use the closest existing translation, then list it under
  **Glossary candidates** in the PR description. Do not edit the glossary from a product repo.
- Keep brands, services, units and acronyms in English (OpenStack, Ceph, vCPU, GiB, IP, ...).
- Traditional Chinese (Taiwan) only. Put one half-width space between Chinese and Latin text or numbers.
- Keep a measure word after a number: `{{count}} errors` → `{{count}} 個錯誤`. If the number is
  rendered outside the string, the zh-TW is `個錯誤`; explain the `inconsistent-translation` warning.
- Status labels: a past-participle status starts with 已 (Failed 已失敗, Stopped 已停止, Finished 已完成);
  Success and Succeeded are 成功; ongoing states end in 中 (啟動中). This rule wins over an older
  失敗 that `lookup` shows; explain the `inconsistent-translation` warning in the PR. In sentences,
  "Failed to create …" is 建立…失敗.
- Keys follow `page.context.label`. Plurals use `key_one` / `key_other` with `{{count}}`; if the file
  already uses another plural style, keep it and explain the `key-naming` warning it causes.
  Keep every `{{placeholder}}` and `<tag>` from en-US in zh-TW.
- Run `npx i18n-kit check` from the same folder before committing and fix every error. Explain any
  warning you leave.
  For a step-by-step guide, use the `i18n-add-key` skill.
