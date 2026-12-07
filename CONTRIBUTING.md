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

3. The glossary owner reviews the wording with design and PM, then merges. The release PR publishes
   a new version; product repos upgrade when they are ready.

### Choosing a translation

- Taiwan usage (映像檔, not 鏡像; 專案, not 項目 for "project").
- Follow the majority already shipped across products unless it is wrong; run
  `i18n-kit report` on the product repos to see it.
- Keep brands, services, units and acronyms in English (`doNotTranslate`).
- One half-width space between Chinese and Latin text: 浮動 IP.

## Changing the CLI

See [AGENTS.md](AGENTS.md) for the development rules. Every rule change needs a test, including the
false positive it avoids.

## Translating a product

Translations themselves live in each product repo. Open a PR there; its CI runs `i18n-kit check`.
