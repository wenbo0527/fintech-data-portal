/** create_time 统一目标格式：只有 YYYYMMDD 与 yyyy-MM-dd HH:mm:ss 两种 */
export type DateCleanTargetFormat = 'yyyyMMdd' | 'yyyy-MM-dd HH:mm:ss'

/** 提取分组的方式：命名分组/顺序分组，或时间戳（仅用于前端预览，落库以 Hive SQL 为准） */
type DateCleanGroupMode = 'named' | 'timestampMs' | 'timestampS'

/** 一条可配置的清洗规则（落库记录与任务续做上下文都会留档） */
export interface DateCleanRule {
  presetId: string
  /** 前端预览用的等价 JS 正则；自定义 Hive SQL 无法预览时为空 */
  pattern: string
  targetFormat: DateCleanTargetFormat
  /** 可直接放在 SELECT 后的 Hive SQL 表达式，已带入实际字段名 */
  hiveExpression: string
}

/** 预置清洗方案 */
export interface DateCleanPreset {
  id: string
  label: string
  description: string
  /** 前端预览用的等价 JS 正则 */
  pattern: string
  targetFormat: DateCleanTargetFormat
  sample: string
  groupMode: DateCleanGroupMode
  /** Hive 正则（Java 正则语法，数字用 [0-9] 避免转义歧义） */
  hivePattern: string
  /** Hive 正则是否含时分秒分组；false 时目标为完整时间则补 00:00:00 */
  hasTime: boolean
}

/** 目标格式下拉项（统一为两种） */
export const DATE_CLEAN_TARGET_OPTIONS: { label: string; value: DateCleanTargetFormat }[] = [
  { label: 'YYYYMMDD', value: 'yyyyMMdd' },
  { label: 'yyyy-MM-dd HH:mm:ss', value: 'yyyy-MM-dd HH:mm:ss' },
]

interface DateSqlParts {
  year: string
  month: string
  day: string
  hour: string
  minute: string
  second: string
}

const rx = (source: string, pattern: string, group: number) => `regexp_extract(${source}, '${pattern}', ${group})`
const pad2 = (expr: string) => `lpad(${expr}, 2, '0')`

const dateSql = (parts: DateSqlParts): string =>
  `concat_ws('-', ${parts.year}, ${pad2(parts.month)}, ${pad2(parts.day)})`

const timeSql = (parts: DateSqlParts): string =>
  `concat_ws(':', ${pad2(parts.hour)}, ${pad2(parts.minute)}, ${pad2(parts.second)})`

const formatSql = (parts: DateSqlParts, target: DateCleanTargetFormat): string =>
  target === 'yyyyMMdd'
    ? `concat(${parts.year}, ${pad2(parts.month)}, ${pad2(parts.day)})`
    : `concat_ws(' ', ${dateSql(parts)}, ${timeSql(parts)})`

/**
 * 用 regexp_extract 提取分组后拼接目标格式。
 * 提取不到时保留原值，避免脏数据被拼成 0000-00-00。
 */
const fromNamedPattern = (
  source: string,
  pattern: string,
  target: DateCleanTargetFormat,
  hasTime: boolean
): string => {
  const group = (idx: number) => rx(source, pattern, idx)
  const output = formatSql({
    year: group(1),
    month: group(2),
    day: group(3),
    hour: hasTime ? group(4) : "'0'",
    minute: hasTime ? group(5) : "'0'",
    second: hasTime ? group(6) : "'0'",
  }, target)
  return `CASE WHEN ${group(1)} = '' THEN ${source} ELSE ${output} END`
}

/** 时间戳转目标格式，非纯数字时保留原值 */
const fromUnixTime = (
  source: string,
  seconds: string,
  target: DateCleanTargetFormat,
  digits: number
): string => {
  const format = target === 'yyyyMMdd' ? 'yyyyMMdd' : 'yyyy-MM-dd HH:mm:ss'
  return `CASE WHEN ${source} RLIKE '^[0-9]{${digits}}$' THEN from_unixtime(${seconds}, '${format}') ELSE ${source} END`
}

const HIVE_PATTERN = {
  compactDate: '^([0-9]{4})([0-9]{2})([0-9]{2})$',
  separatorDate: '^([0-9]{4})[-/.]([0-9]{1,2})[-/.]([0-9]{1,2})$',
  chineseDate: '^([0-9]{4})年([0-9]{1,2})月([0-9]{1,2})日?$',
  dateTime: '^([0-9]{4})[-/.年]([0-9]{1,2})[-/.月]([0-9]{1,2})日?[ T]([0-9]{1,2}):([0-9]{1,2})(?::([0-9]{1,2}))?$',
  isoDateTime: '^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2}).*$',
  compactDateTime: '^([0-9]{4})([0-9]{2})([0-9]{2})([0-9]{2})([0-9]{2})([0-9]{2})$',
  timestampMs: '^([0-9]{13})$',
  timestampS: '^([0-9]{10})$',
}

/**
 * create_time 预置清洗方案。
 * 目标格式统一两种：YYYYMMDD 与 yyyy-MM-dd HH:mm:ss。
 * 生成的 hiveExpression 可直接写在 SELECT 后；pattern 仅用于前端等价预览。
 */
export const DATE_CLEAN_PRESETS: DateCleanPreset[] = [
  {
    id: 'raw',
    label: '原样保留',
    description: '不做清洗，等同出参字段直接写入 create_time',
    pattern: '',
    targetFormat: 'yyyyMMdd',
    sample: '2026-10-12 08:30:45',
    groupMode: 'named',
    hivePattern: '',
    hasTime: false,
  },
  {
    id: 'compact-date',
    label: '8 位日期 → YYYYMMDD',
    description: 'CASE + regexp_extract + concat，从 20261012 提取年月日',
    pattern: /^(?<year>\d{4})(?<month>\d{2})(?<day>\d{2})$/.source,
    targetFormat: 'yyyyMMdd',
    sample: '20261012',
    groupMode: 'named',
    hivePattern: HIVE_PATTERN.compactDate,
    hasTime: false,
  },
  {
    id: 'dash-date',
    label: '分隔符日期 → YYYYMMDD',
    description: 'CASE + regexp_extract + lpad，兼容 -、/、. 三种分隔符',
    pattern: /^(?<year>\d{4})[-/.](?<month>\d{1,2})[-/.](?<day>\d{1,2})$/.source,
    targetFormat: 'yyyyMMdd',
    sample: '2026-1-2',
    groupMode: 'named',
    hivePattern: HIVE_PATTERN.separatorDate,
    hasTime: false,
  },
  {
    id: 'chinese-date',
    label: '中文日期 → YYYYMMDD',
    description: 'CASE + regexp_extract，提取 2026年10月12日 中的年月日',
    pattern: /^(?<year>\d{4})年(?<month>\d{1,2})月(?<day>\d{1,2})日?$/.source,
    targetFormat: 'yyyyMMdd',
    sample: '2026年10月12日',
    groupMode: 'named',
    hivePattern: HIVE_PATTERN.chineseDate,
    hasTime: false,
  },
  {
    id: 'datetime',
    label: '日期时间 → yyyy-MM-dd HH:mm:ss',
    description: 'CASE + regexp_extract + lpad，兼容 2026-10-12 8:05:9 / 2026/10/12 08:30:45',
    pattern: /^(?<year>\d{4})[-/.年](?<month>\d{1,2})[-/.月](?<day>\d{1,2})日?[ T]?(?<hour>\d{1,2}):(?<minute>\d{1,2})(?::(?<second>\d{1,2}))?$/.source,
    targetFormat: 'yyyy-MM-dd HH:mm:ss',
    sample: '2026-10-12 8:05:9',
    groupMode: 'named',
    hivePattern: HIVE_PATTERN.dateTime,
    hasTime: true,
  },
  {
    id: 'iso-datetime',
    label: 'ISO 时间 → yyyy-MM-dd HH:mm:ss',
    description: 'CASE + regexp_extract，提取 2026-10-12T08:30:45.000+08:00 的前 6 组',
    pattern: /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})T(?<hour>\d{2}):(?<minute>\d{2}):(?<second>\d{2}).*$/.source,
    targetFormat: 'yyyy-MM-dd HH:mm:ss',
    sample: '2026-10-12T08:30:45.000+08:00',
    groupMode: 'named',
    hivePattern: HIVE_PATTERN.isoDateTime,
    hasTime: true,
  },
  {
    id: 'compact-datetime',
    label: '14 位时间 → yyyy-MM-dd HH:mm:ss',
    description: 'CASE + regexp_extract，从 20261012083045 提取 6 组时间',
    pattern: /^(?<year>\d{4})(?<month>\d{2})(?<day>\d{2})(?<hour>\d{2})(?<minute>\d{2})(?<second>\d{2})$/.source,
    targetFormat: 'yyyy-MM-dd HH:mm:ss',
    sample: '20261012083045',
    groupMode: 'named',
    hivePattern: HIVE_PATTERN.compactDateTime,
    hasTime: true,
  },
  {
    id: 'timestamp-ms',
    label: '13 位毫秒时间戳 → yyyy-MM-dd HH:mm:ss',
    description: 'CASE + RLIKE + from_unixtime(cast(... as bigint) div 1000, ...)',
    pattern: /^(?<timestamp>\d{13})$/.source,
    targetFormat: 'yyyy-MM-dd HH:mm:ss',
    sample: '1791760245000',
    groupMode: 'timestampMs',
    hivePattern: HIVE_PATTERN.timestampMs,
    hasTime: false,
  },
  {
    id: 'timestamp-s',
    label: '10 位秒级时间戳 → yyyy-MM-dd HH:mm:ss',
    description: 'CASE + RLIKE + from_unixtime(cast(... as bigint), ...)',
    pattern: /^(?<timestamp>\d{10})$/.source,
    targetFormat: 'yyyy-MM-dd HH:mm:ss',
    sample: '1791760245',
    groupMode: 'timestampS',
    hivePattern: HIVE_PATTERN.timestampS,
    hasTime: false,
  },
  {
    id: 'custom',
    label: '自定义 Hive SQL',
    description: '直接写可放在 SELECT 后的 Hive SQL 表达式，例如 CASE WHEN col RLIKE ... THEN ... ELSE col END',
    pattern: '',
    targetFormat: 'yyyyMMdd',
    sample: '',
    groupMode: 'named',
    hivePattern: '',
    hasTime: false,
  },
]

/** 按 id 找预置方案，找不到时回退到自定义 */
export const findDateCleanPreset = (id: string): DateCleanPreset =>
  DATE_CLEAN_PRESETS.find((p) => p.id === id) ?? DATE_CLEAN_PRESETS[DATE_CLEAN_PRESETS.length - 1]

/**
 * 生成可直接放在 SELECT 后的 Hive SQL 表达式。
 * sourceField 会直接写进表达式，不再使用占位符。
 */
export const buildHiveCreateTimeExpression = (
  presetId: string,
  target: DateCleanTargetFormat,
  sourceField: string
): string => {
  const source = sourceField || 'create_time'
  const preset = findDateCleanPreset(presetId)
  if (preset.id === 'raw') {return source}
  if (preset.id === 'custom') {return ''}
  if (preset.groupMode === 'timestampMs') {
    return fromUnixTime(source, `cast(${source} as bigint) div 1000`, target, 13)
  }
  if (preset.groupMode === 'timestampS') {
    return fromUnixTime(source, `cast(${source} as bigint)`, target, 10)
  }
  return fromNamedPattern(source, preset.hivePattern, target, preset.hasTime)
}

/** 兼容旧规则；新规则本身已是直接可用的 SQL 表达式 */
export const resolveHiveCreateTimeExpression = (rule: DateCleanRule, sourceField: string): string => {
  if (rule.hiveExpression) {return rule.hiveExpression}
  return buildHiveCreateTimeExpression(rule.presetId, rule.targetFormat, sourceField)
}

/** 兼容旧记录：补齐缺失的预览正则与 Hive SQL 表达式 */
export const normalizeDateCleanRule = (rule: DateCleanRule, sourceField: string): DateCleanRule => {
  const preset = findDateCleanPreset(rule.presetId)
  const targetFormat = rule.targetFormat && DATE_CLEAN_TARGET_OPTIONS.some((o) => o.value === rule.targetFormat)
    ? rule.targetFormat
    : preset.targetFormat
  return {
    presetId: rule.presetId,
    pattern: rule.pattern ?? preset.pattern,
    targetFormat,
    hiveExpression: rule.hiveExpression || buildHiveCreateTimeExpression(rule.presetId, targetFormat, sourceField),
  }
}

/** 校验 Hive SQL 表达式 */
export const validateDateCleanRule = (rule: DateCleanRule): { valid: boolean; message: string } => {
  if (rule.presetId === 'raw') {return { valid: true, message: '' }}
  const expression = (rule.hiveExpression || '').trim()
  if (!expression) {return { valid: false, message: '请配置可直接放在 SELECT 后的 Hive SQL 表达式，或选择「原样保留」' }}
  if (expression.includes(';')) {return { valid: false, message: '清洗表达式只能是一条 Hive SQL 表达式，不能包含分号' }}
  return { valid: true, message: '' }
}

const pad = (value: string | number | undefined, length = 2) => String(value ?? '').padStart(length, '0')

const groupValue = (match: RegExpExecArray, name: string, index: number) =>
  (match.groups?.[name] ?? match[index] ?? '').trim()

const validDateParts = (year: string, month: string, day: string) => {
  const m = Number(month)
  const d = Number(day)
  return /^\d{4}$/.test(year) && m >= 1 && m <= 12 && d >= 1 && d <= 31
}

const validTimeParts = (hour: string, minute: string, second: string) => {
  const h = Number(hour)
  const mi = Number(minute)
  const s = Number(second)
  return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 && s >= 0 && s <= 59
}

interface DateParts {
  year: string
  month: string
  day: string
  hour: string
  minute: string
  second: string
}

const formatParts = (parts: DateParts, target: DateCleanTargetFormat): string => {
  const y = pad(parts.year, 4)
  const M = pad(parts.month)
  const d = pad(parts.day)
  if (target === 'yyyyMMdd') {return `${y}${M}${d}`}
  return `${y}-${M}-${d} ${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`
}

const execDatePattern = (text: string, pattern: string): RegExpExecArray | null => {
  try {
    return new RegExp(pattern).exec(text)
  } catch {
    return null
  }
}

const formatTimestamp = (
  text: string,
  match: RegExpExecArray,
  mode: DateCleanGroupMode,
  target: DateCleanTargetFormat
): string => {
  const value = Number(match.groups?.timestamp ?? match[1])
  const millis = mode === 'timestampMs' ? value : value * 1000
  if (!Number.isFinite(millis)) {return text}
  const d = new Date(millis)
  if (Number.isNaN(d.getTime())) {return text}
  return formatParts({
    year: String(d.getFullYear()),
    month: String(d.getMonth() + 1),
    day: String(d.getDate()),
    hour: String(d.getHours()),
    minute: String(d.getMinutes()),
    second: String(d.getSeconds()),
  }, target)
}

const formatNamedGroups = (text: string, match: RegExpExecArray, target: DateCleanTargetFormat): string => {
  const parts: DateParts = {
    year: groupValue(match, 'year', 1),
    month: groupValue(match, 'month', 2),
    day: groupValue(match, 'day', 3),
    hour: groupValue(match, 'hour', 4) || '00',
    minute: groupValue(match, 'minute', 5) || '00',
    second: groupValue(match, 'second', 6) || '00',
  }
  if (!validDateParts(parts.year, parts.month, parts.day)) {return text}
  if (!validTimeParts(parts.hour, parts.minute, parts.second)) {return text}
  return formatParts(parts, target)
}

/**
 * 前端等价预览：用 JS 正则模拟预置 Hive SQL 的输出。
 * 自定义 Hive SQL 无法在浏览器执行，此时返回原值，实际口径以 Hive SQL 为准。
 */
export const applyDateCleanExpression = (raw: unknown, rule: DateCleanRule): string => {
  const text = String(raw ?? '').trim()
  if (!text || rule.presetId === 'raw' || !rule.pattern) {return text}
  const preset = findDateCleanPreset(rule.presetId)
  const match = execDatePattern(text, rule.pattern)
  if (!match) {return text}
  if (preset.groupMode === 'timestampMs' || preset.groupMode === 'timestampS') {
    return formatTimestamp(text, match, preset.groupMode, rule.targetFormat)
  }
  return formatNamedGroups(text, match, rule.targetFormat)
}
