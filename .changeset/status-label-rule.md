---
'@bigstack-oss/i18n-kit': patch
---

Agent rules and the `i18n-add-key` skill now include two translation rules: status labels (a
past-participle status starts with 已, such as Failed 已失敗; Success and Succeeded are 成功; ongoing
states end in 中) and measure words after a number (`{{count}} 個錯誤`). The README adds
"Staying up to date": upgrade i18n-kit through its own Dependabot pull request.
