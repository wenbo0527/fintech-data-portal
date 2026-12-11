/**
 * stdio 传输层（P2 落地）：本地调试用，遵循 MCP JSON-RPC 2.0 帧格式。
 * 每行一条 JSON-RPC 消息，输出到 stdout。
 */
import { createInterface } from 'node:readline'
import type { McpServer } from '../server.js'

export interface JsonRpcRequest {
  jsonrpc: '2.0'
  id: string | number
  method: string
  params?: Record<string, unknown>
}

export interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: string | number | null
  result?: unknown
  error?: { code: number; message: string }
}

/** 将 JSON-RPC 请求路由到 McpServer */
export async function dispatchJsonRpc(server: McpServer, request: JsonRpcRequest): Promise<JsonRpcResponse> {
  const { id, method, params = {} } = request

  if (method === 'initialize') {
    const described = server.describe(
      {
        elicitation: params.elicitation === true,
        structuredOutput: params.structuredOutput === true
      },
      Array.isArray(params.protocolVersions) ? params.protocolVersions as string[] : []
    )
    return { jsonrpc: '2.0', id, result: described }
  }

  if (method === 'tools/list') {
    const described = server.describe()
    return { jsonrpc: '2.0', id, result: { tools: described.tools } }
  }

  if (method === 'tools/call') {
    const token = typeof params.token === 'string' ? params.token : ''
    const result = await server.callWithEnvelope(
      {
        toolName: String(params.name ?? ''),
        token,
        args: (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>,
        dryRun: params.dryRun === true,
        confirmed: params.confirmed === true
      },
      { structuredOutput: params.structuredOutput === true, elicitation: params.elicitation === true }
    )
    return { jsonrpc: '2.0', id, result }
  }

  if (method === 'resources/list') {
    const token = typeof params.token === 'string' ? params.token : ''
    try {
      const resources = await server.listResources(token)
      return { jsonrpc: '2.0', id, result: { resources } }
    } catch (error) {
      return { jsonrpc: '2.0', id, error: { code: -32002, message: error instanceof Error ? error.message : '认证失败' } }
    }
  }

  if (method === 'resources/read') {
    const token = typeof params.token === 'string' ? params.token : ''
    const result = await server.readResource(String(params.uri ?? ''), token)
    return { jsonrpc: '2.0', id, result }
  }

  if (method === 'prompts/list') {
    const token = typeof params.token === 'string' ? params.token : ''
    try {
      const prompts = server.listPrompts(token)
      return { jsonrpc: '2.0', id, result: { prompts } }
    } catch (error) {
      return { jsonrpc: '2.0', id, error: { code: -32002, message: error instanceof Error ? error.message : '认证失败' } }
    }
  }

  if (method === 'prompts/get') {
    const token = typeof params.token === 'string' ? params.token : ''
    const args = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, string>
    const result = server.getPrompt(String(params.name ?? ''), args, token)
    return { jsonrpc: '2.0', id, result }
  }

  return {
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `未知方法: ${method}` }
  }
}

/** 启动 stdio 循环 */
export function startStdioTransport(server: McpServer, input = process.stdin, output = process.stdout): void {
  const rl = createInterface({ input, crlfDelay: Infinity })

  rl.on('line', async line => {
    if (!line.trim()) return
    let response: JsonRpcResponse
    try {
      const request = JSON.parse(line) as JsonRpcRequest
      response = await dispatchJsonRpc(server, request)
    } catch (error) {
      response = {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: error instanceof Error ? error.message : '解析失败' }
      }
    }
    output.write(JSON.stringify(response) + '\n')
  })
}
