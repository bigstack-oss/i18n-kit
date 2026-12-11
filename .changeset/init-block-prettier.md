---
'@bigstack-oss/i18n-kit': patch
---

`init` writes the agent rules with a blank line inside each marker, so Prettier leaves the block as it is. Before, a repo that checks Markdown with Prettier failed after every `init`. A block already reformatted by Prettier is updated in place.
