# Contributing

## Proposing or changing a term

1. **In your product PR**, translate with the closest existing wording and list the new term under
   **Glossary candidates** in the PR description:

   ```md
   ### Glossary candidates

   - "Load balancer" → 負載平衡器 (used in createLoadBalancer.*)
   ```

2. **Here**, open a PR that edits `glossary.yaml`:
   - New terms start as `status: proposed`; they only produce warnings.
   - Give `forbidden` only for variants you have seen in real UI copy.
   - Add a `note` when the meaning is not obvious (for example, OpenStack-specific terms).
   - Run `pnpm test` and `pnpm build`; the build rejects an invalid glossary.
   - Add a changeset (`pnpm changeset`): **minor** when a term becomes `approved` or a new
     `forbidden` variant is added (product CI may start failing), **patch** otherwise.

   Before approving a term, preview its effect: build, then run
   `i18n-kit fix --include-proposed --glossary dist/glossary.json` in each product repo (without
   `--write`). Strings it lists under
   "Needs a person" show where the new rule would be ambiguous; a forbidden variant that is another
   term's approved zh-TW (恢復 for Restore and Resume) needs a `note` or an `exceptions` entry.

3. The glossary owner reviews the wording with design and PM, then merges. The release PR publishes
   a new version; product repos upgrade when they are ready.

### Choosing a translation

- Taiwan usage (映像檔, not 鏡像; 專案, not 項目 for "project").
- Follow the majority already shipped across products unless it is wrong; run
  `i18n-kit report` on the product repos to see it.
- Keep brands, services, units and acronyms in English (`doNotTranslate`).
- One half-width space between Chinese and Latin text: 浮動 IP.
- Keep a measure word after a number: `{{count}} errors` → `{{count}} 個錯誤`.
  When the code renders the number outside the string (`{n} {t('panel.error')}`, where en-US is just
  `error`), the zh-TW is `個錯誤` and `inconsistent-translation` warns because the same English is
  錯誤 elsewhere. Add an `ignore` entry for that key with this reason; do not drop the measure word.
  A string with `{{count}}` inside is compared as a whole, so it needs no `ignore`.
- Status labels: a status in the past participle starts with 已 (Failed 已失敗, Stopped 已停止,
  Finished 已完成, Completed 已完成), so it stays distinct from a base-form status in the same set
  (Fail 失敗). The exception is success: Success and Succeeded are both 成功. Ongoing states end in
  中 (啟動中). This is a style rule, not a glossary term: in sentences, "Failed to create …" is still
  建立…失敗.

## Changing the CLI

See [AGENTS.md](AGENTS.md) for the development rules. Every rule change needs a test, including the
false positive it avoids.

## Translating a product

Translations themselves live in each product repo. Open a PR there; its CI runs `i18n-kit check`.
