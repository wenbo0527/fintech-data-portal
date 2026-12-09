import { describe, expect, it, vi } from 'vitest'
import { CapabilityRegistry, exampleCapabilities } from '@app/capability-registry'
import { JwtVerifier } from '../src/auth/token-verifier.js'
import { signDevToken } from '../src/auth/dev-token.js'
import { McpServer } from '../src/server.js'
import { dispatchJsonRpc, extractBearer } from '../src/transport/index.js'
import type { JsonRpcRequest } from '../src/transport/index.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHttpHandler } from '../src/transport/index.js'

const ISSUER = 'https://sso.example.com'
const AUDIENCE = 'mcp://data-community'
const SECRET = 'test-secret'
const verifier = new JwtVerifier({ issuer: ISSUER, audience: AUDIENCE, secret: SECRET })
const token = signDevToken({
  issuer: ISSUER, audience: AUDIENCE, secret: SECRET,
  subject: 'u-6006', roles: ['data_admin'], scopes: ['metric:read', 'search:read']
})

function makeServer() {
  const registry = new CapabilityRegistry(exampleCapabilities)
  return new McpServer({
    registry, verifier, audit: vi.fn(),
    handlers: { get_metric_definition: () => ({ code: 'active_user' }) }
  })
}

const req = (method: string, params: Record<string, unknown> = {}): JsonRpcRequest => ({
  jsonrpc: '2.0', id: 1, method, params
})

describe('JSON-RPC dispatch', () => {
  it('initialize 返回能力协商结果', async () => {
    const response = await dispatchJsonRpc(makeServer(), req('initialize', { structuredOutput: true }))
    expect(response.result).toMatchObject({ capabilities: { structuredOutput: { enabled: true } } })
  })

  it('tools/list 返回工具描述', async () => {
    const response = await dispatchJsonRpc(makeServer(), req('tools/list'))
    const result = response.result as { tools: Array<{ name: string }> }
    expect(result.tools.some(t => t.name === 'get_metric_definition')).toBe(true)
  })

  it('tools/call 调用能力并返回结构化输出', async () => {
    const response = await dispatchJsonRpc(makeServer(), req('tools/call', {
      name: 'get_metric_definition', token, arguments: { code: 'active_user' }, structuredOutput: true
    }))
    const result = response.result as { isError: boolean; structuredContent?: unknown }
    expect(result.isError).toBe(false)
    expect(result.structuredContent).toBeDefined()
  })

  it('未知方法返回错误', async () => {
    const response = await dispatchJsonRpc(makeServer(), req('unknown/method'))
    expect(response.error?.code).toBe(-32601)
  })
})

describe('HTTP 传输层', () => {
  it('从 Authorization 头提取 Bearer token', () => {
    const fakeReq = { headers: { authorization: 'Bearer abc123' } } as IncomingMessage
    expect(extractBearer(fakeReq)).toBe('abc123')
    expect(extractBearer({ headers: {} } as IncomingMessage)).toBeUndefined()
  })

  it('requireBearer 开启时缺失 token 返回 401', async () => {
    const handler = createHttpHandler(makeServer(), { requireBearer: true })
    const chunks: string[] = []
    const res = {
      setHeader: vi.fn(),
      statusCode: 200,
      end: (body: string) => chunks.push(body)
    } as unknown as ServerResponse

    const fakeReq = {
      method: 'POST',
      headers: {},
      on: (event: string, cb: (chunk?: string) => void) => {
        if (event === 'data') cb('{}')
        if (event === 'end') cb()
        return fakeReq
      }
    } as unknown as IncomingMessage

    await handler(fakeReq, res)
    expect(res.statusCode).toBe(401)
  })
})
