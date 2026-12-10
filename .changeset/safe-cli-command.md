---
'@bigstack-oss/i18n-kit': patch
---

The agent rules and the `i18n-add-key` skill no longer say `npx i18n-kit`: in a repo whose root has no local install, that fetched and ran the unrelated npm package named `i18n-kit`. `init` now writes the command for how the repo installed the CLI, found from the folders that list the package and link its bin, not from where its files are (`npx --no-install i18n-kit`; the path to its bin when a folder below the root lists it, as in a pnpm workspace; `yarn i18n-kit` under Plug'n'Play, or `yarn workspace <name> i18n-kit` when only a workspace lists it), points `$schema` at that install, ends the `AGENTS.md` section with `<!-- /i18n-kit:agents -->`, and on a later run updates that section in place, keeping the file's line endings. A section written by 0.1.x is left as it is, with a note to replace it once by hand.
