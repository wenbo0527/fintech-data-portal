/**
 * Streamable HTTP 传输层：员工侧通过 HTTP POST 调用 MCP。
 * 无外部 HTTP 框架依赖，使用 Node 原生 http，可挂到现有 nginx /mcp 路径。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { McpServer } from '../server.js'
import { dispatchJsonRpc } from './stdio.js'
import type { JsonRpcRequest } from './stdio.js'

export interface HttpTransportOptions {
  /** 要求 Bearer token；关闭时 token 从请求体传入（仅本地调试） */
  requireBearer?: boolean
  /** 最大请求体字节数 */
  maxBodyBytes?: number
}

/** 从 Authorization 头提取 Bearer token */
export function extractBearer(req: IncomingMessage): string | undefined {
  const header = req.headers.authorization
  if (typeof header !== 'string') return undefined
  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match?.[1]
}

function readBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', chunk => {
      body += chunk.toString()
      if (Buffer.byteLength(body) > maxBytes) {
        reject(new Error('请求体过大'))
        req.destroy()
      }
    })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

/** 创建 HTTP 请求处理器，可直接传给 http.createServer */
export function createHttpHandler(
  server: McpServer,
  options: HttpTransportOptions = {}
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const maxBytes = options.maxBodyBytes ?? 1024 * 1024

  return async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')

    if (req.method !== 'POST') {
      res.statusCode = 405
      res.end(JSON.stringify({ error: '仅支持 POST' }))
      return
    }

    try {
      const body = await readBody(req, maxBytes)
      const request = JSON.parse(body) as JsonRpcRequest

      if (options.requireBearer) {
        const bearer = extractBearer(req)
        if (!bearer) {
          res.statusCode = 401
          res.end(JSON.stringify({ error: '缺少 Bearer token' }))
          return
        }
        request.params = { ...(request.params ?? {}), token: bearer }
      }

      const response = await dispatchJsonRpc(server, request)
      res.statusCode = 200
      res.end(JSON.stringify(response))
    } catch (error) {
      res.statusCode = 400
      res.end(JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: error instanceof Error ? error.message : '请求处理失败' }
      }))
    }
  }
}
