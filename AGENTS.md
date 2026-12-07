# AGENTS.md

Guidance for AI coding agents working **on this repo** (`@bigstack-oss/i18n-kit`).
The rules agents follow in **product repos** are in `templates/AGENTS.i18n.md`.

## What this repo is

- `glossary.yaml`: the shared term list. The single most important file here.
- `src/`: the CLI and library (TypeScript, ES modules, no runtime dependencies).
- `templates/`: files copied into product repos by `i18n-kit init` (agent rules, config schema).
- `skills/i18n-add-key/`: the skill product repos install.
- `test/`: vitest. `test/helpers.ts` loads the real `glossary.yaml`.

## Commands

```sh
pnpm install
pnpm test      # must pass
pnpm tsc       # type-check src and test
pnpm build     # tsc to dist/, then validates glossary.yaml and writes dist/glossary.json
pnpm prettier  # formatting
```

Try the CLI against a product repo without publishing: `node dist/cli.js check --config <path>` or
`--en <file> --zh <file>`.

## Rules

- **Glossary changes need a human decision.** Never add, remove or change a term, a forbidden
  variant or a `status` on your own. Propose it in the PR description and let the glossary owner
  decide. You may fix typos and comments.
- A new term starts as `status: proposed` (warnings only). Moving it to `approved` turns violations
  into errors in every product's CI, so it ships as a minor version with a changeset.
- Every behaviour change to a rule needs a test in `test/check.test.ts`, including the false
  positive it avoids.
- Prefer precision over recall: a rule that blocks a correct PR costs more than one that misses a
  rare mistake. Before making a rule stricter, run `report` on real locale files from cube-cos-ui,
  cubecmp and cube-ui and check every new error by hand.
- No runtime dependencies. `yaml` is a dev dependency used only at build time.
- Keep `templates/AGENTS.i18n.md`, `skills/i18n-add-key/SKILL.md` and the README rule table in sync
  with the code.
- English for all files, commits and PRs. Conventional commits (`feat:`, `fix:`, `docs:`).
- Every user-facing change needs a changeset: `pnpm changeset`.
