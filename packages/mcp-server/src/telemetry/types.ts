/**
 * OpenTelemetry GenAI 语义约定（简化版）
 * 用于端到端追踪：员工问法 → 工具选择 → 参数 → 执行 → 结果
 */

export type SpanStatusCode = 'UNSET' | 'OK' | 'ERROR'

export interface SpanAttribute {
  [key: string]: string | number | boolean | undefined
}

export interface Span {
  traceId: string
  spanId: string
  parentSpanId?: string
  name: string
  startTime: number
  endTime?: number
  status: SpanStatusCode
  attributes: SpanAttribute
  events: Array<{ name: string; time: number; attributes?: SpanAttribute }>
}

/** GenAI 标准属性键 */
export const GENAI_ATTRS = {
  TOOL_NAME: 'gen_ai.tool.name',
  TOOL_ARGS: 'gen_ai.tool.arguments',
  TOOL_RESULT: 'gen_ai.tool.result',
  SESSION_ID: 'gen_ai.session.id',
  USER_ID: 'gen_ai.user.id',
  OPERATION: 'gen_ai.operation.name',
  ERROR_CODE: 'error.code',
  DURATION_MS: 'duration.ms'
} as const

export interface Tracer {
  startSpan(name: string, attributes?: SpanAttribute, parentSpanId?: string): Span
  endSpan(span: Span, status?: SpanStatusCode, attributes?: SpanAttribute): void
  addEvent(span: Span, name: string, attributes?: SpanAttribute): void
  getSpan(spanId: string): Span | undefined
  finishedSpans(): readonly Span[]
}
