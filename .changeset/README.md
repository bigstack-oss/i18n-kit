# Changesets

Add a changeset for every user-facing change: `pnpm changeset`.

- **minor**: a glossary term becomes `approved`, a new `forbidden` variant, or a stricter rule
  (product CI may start failing).
- **patch**: new `proposed` terms, notes, fixes that only reduce false positives, docs.

Merging to `main` opens a "Version Packages" PR; merging that PR publishes to npm.
