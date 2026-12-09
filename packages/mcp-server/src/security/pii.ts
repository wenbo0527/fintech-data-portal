/**
 * 输出 PII 脱敏：工具返回结果在交给模型前递归脱敏。
 * 规则可插拔；默认覆盖常见中国场景标识 + 凭据字段。
 */

export interface PiiRule {
  name: string
  pattern: RegExp
  mask: (value: string) => string
}

export const DEFAULT_PII_RULES: readonly PiiRule[] = [
  {
    name: 'mobile',
    pattern: /1[3-9]\d{9}/g,
    mask: v => `${v.slice(0, 3)}****${v.slice(7)}`
  },
  {
    name: 'idcard',
    pattern: /\d{17}[\dXx]/g,
    mask: v => `${v.slice(0, 6)}********${v.slice(-4)}`
  },
  {
    name: 'email',
    pattern: /[\w.+-]+@[\w-]+\.[\w.]+/g,
    mask: v => {
      const [local, domain] = v.split('@')
      return `${local?.slice(0, 1) ?? ''}***@${domain ?? ''}`
    }
  },
  {
    name: 'bankcard',
    pattern: /\d{16,19}/g,
    mask: v => `${v.slice(0, 4)}****${v.slice(-4)}`
  }
]

const SENSITIVE_KEYS = /^(authorization|token|api[_-]?key|password|secret|cookie)$/i

/**
 * 单串脱敏：各规则按数组顺序竞争同一段文本，先命中者优先。
 * 避免链式 replace 造成规则重叠误伤（如身份证被手机号/银行卡规则二次改写）。
 */
function maskString(input: string, rules: readonly PiiRule[]): string {
  type Match = { start: number; end: number; text: string; priority: number; rule: PiiRule }
  const matches: Match[] = []

  rules.forEach((rule, priority) => {
    const flags = rule.pattern.flags.includes('g') ? rule.pattern.flags : `${rule.pattern.flags}g`
    const regex = new RegExp(rule.pattern.source, flags)
    let match: RegExpExecArray | null
    while ((match = regex.exec(input)) !== null) {
      matches.push({ start: match.index, end: match.index + match[0].length, text: match[0], priority, rule })
      if (match[0].length === 0) regex.lastIndex += 1
    }
  })

  matches.sort((a, b) => a.start - b.start || a.priority - b.priority)

  let result = ''
  let cursor = 0
  for (const match of matches) {
    if (match.start < cursor) continue
    result += input.slice(cursor, match.start) + match.rule.mask(match.text)
    cursor = match.end
  }
  return result + input.slice(cursor)
}

/** 递归脱敏：字符串按规则替换，对象字段名命中凭据字段则整体遮蔽 */
export function maskPII<T>(value: T, rules: readonly PiiRule[] = DEFAULT_PII_RULES): T {
  const visit = (input: unknown): unknown => {
    if (typeof input === 'string') {
      return maskString(input, rules)
    }
    if (Array.isArray(input)) return input.map(visit)
    if (input && typeof input === 'object') {
      const result: Record<string, unknown> = {}
      for (const [key, item] of Object.entries(input)) {
        result[key] = SENSITIVE_KEYS.test(key) ? '***REDACTED***' : visit(item)
      }
      return result
    }
    return input
  }
  return visit(value) as T
}
