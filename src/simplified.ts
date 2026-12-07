/**
 * Characters that exist only in Simplified Chinese and are common in UI copy.
 * Each has a different Traditional form (for example 这 -> 這, 网 -> 網).
 *
 * The list favours precision over recall: characters that also appear in
 * Taiwan usage (干 in 干擾, 后 in 皇后, 制 in 制度, 并, 叶, 强 ...) are left out,
 * so a hit is almost always a real mistake.
 */
const SIMPLIFIED_ONLY =
  '这个们说时对会来发过还没进与关应总现实开为设间区资网络储讯监计连选择删页账户数据项产务动态认证码错误载输显无请将从' +
  '节点类机镜盘规则级状条单击键运维护权组称执创属详细览变图标签样颜复导档报统齐亚东传伤侧债压厂历县参双号吗员响扩扫扬换录尽层带帮广庆库废归当忆怀恶惊惯战'

const SIMPLIFIED_SET = new Set(Array.from(SIMPLIFIED_ONLY))

/** Simplified-only characters found in the text, de-duplicated, in order of appearance. */
export const findSimplified = (value: string): string[] => {
  const found: string[] = []
  for (const char of value) {
    if (SIMPLIFIED_SET.has(char) && !found.includes(char)) found.push(char)
  }
  return found
}
