---
'@bigstack-oss/i18n-kit': minor
---

Add `i18n-kit fix`: preview, then with `--write` apply, safe replacements of forbidden zh-TW variants with the approved term. Strings where the swap could be wrong (the variant is another term's approved translation, the approved term is already present, or the counts differ) are listed for a person instead. `--include-proposed` previews what approving proposed terms would change.
