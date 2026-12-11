import { randomBytes } from 'node:crypto'
import { GENAI_ATTRS } from './types.js'
import type { Span, SpanAttribute, SpanStatusCode, Tracer } from './types.js'

function hex(bytes: number): string {
  return randomBytes(bytes).toString('hex')
}

/** 内存 tracer：演示与测试用；生产可替换为 OTLP exporter 实现同一接口 */
export class InMemoryTracer implements Tracer {
  private readonly spans = new Map<string, Span>()
  private readonly finished: Span[] = []

  startSpan(name: string, attributes: SpanAttribute = {}, parentSpanId?: string): Span {
    const span: Span = {
      traceId: hex(16),
      spanId: hex(8),
      ...(parentSpanId ? { parentSpanId } : {}),
      name,
      startTime: Date.now(),
      status: 'UNSET',
      attributes: { ...attributes },
      events: []
    }
    this.spans.set(span.spanId, span)
    return span
  }

  endSpan(span: Span, status: SpanStatusCode = 'OK', attributes: SpanAttribute = {}): void {
    span.endTime = Date.now()
    span.status = status
    Object.assign(span.attributes, attributes)
    span.attributes[GENAI_ATTRS.DURATION_MS] = span.endTime - span.startTime
    if (this.finished.length < 1000) this.finished.push(span)
  }

  addEvent(span: Span, name: string, attributes: SpanAttribute = {}): void {
    span.events.push({ name, time: Date.now(), attributes })
  }

  getSpan(spanId: string): Span | undefined {
    return this.spans.get(spanId)
  }

  finishedSpans(): readonly Span[] {
    return [...this.finished]
  }
}
