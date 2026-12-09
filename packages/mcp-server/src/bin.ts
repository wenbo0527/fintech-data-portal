/**
 * 可运行的 MCP Server 入口
 *
 * 用法：
 *   tsx packages/mcp-server/src/bin.ts stdio
 *   tsx packages/mcp-server/src/bin.ts http 3001
 *
 * 关键：只从 capability-registry/generated/capabilities.json 加载能力，
 * 不手写工具定义，保证单一事实源。
 */
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { CapabilityRegistry } from '@app/capability-registry'
import type { CapabilityInput } from '@app/capability-registry'
import { KnowledgeRepository, knowledgeSeed } from '@app/knowledge-server'
import { LineageRepository, tableLineageSeed, columnLineageSeed, tableMetadataSeed } from '@app/lineage-server'
import { AssetLifecycleRepository, lifecycleSeed } from '@app/asset-lifecycle-server'
import { JwtVerifier } from './auth/token-verifier.js'
import { McpServer } from './server.js'
import { createHandlers } from './handlers.js'
import { startStdioTransport } from './transport/stdio.js'
import { createHttpHandler } from './transport/http.js'
import { InMemoryTracer } from './telemetry/tracer.js'

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))))

function loadCapabilities(): CapabilityInput[] {
  const path = join(ROOT, 'capability-registry', 'generated', 'capabilities.json')
  return JSON.parse(readFileSync(path, 'utf8')) as CapabilityInput[]
}

export function createRuntimeServer(): McpServer {
  const registry = new CapabilityRegistry(loadCapabilities())
  const verifier = new JwtVerifier({
    issuer: process.env.MCP_ISSUER ?? 'https://sso.example.com',
    audience: process.env.MCP_AUDIENCE ?? 'mcp://data-community',
    secret: process.env.MCP_SECRET ?? 'dev-only-secret'
  })
  const knowledge = new KnowledgeRepository(knowledgeSeed)
  const lineage = new LineageRepository(tableLineageSeed, columnLineageSeed, tableMetadataSeed)
  const lifecycle = new AssetLifecycleRepository(lifecycleSeed)

  return new McpServer({
    registry,
    verifier,
    tracer: new InMemoryTracer(),
    audit: entry => console.error('[audit]', JSON.stringify(entry)),
    knowledge,
    resourceReaders: [
      {
        uriPrefix: 'metric://',
        requiredScope: 'metric:read',
        description: '指标口径定义（来自语义层）',
        read: uri => ({ uri, note: 'demo metric reader — 替换为 semantic-server 读取' })
      },
      {
        uriPrefix: 'lineage://',
        requiredScope: 'lineage:read',
        description: '数据血缘（表级/字段级上下游 + 元数据）',
        read: uri => lineage.readResource(uri)
      }
    ],
    // 按 YAML handler 字段分发的真实实现；handler 拿不到原始 token，授权由 McpServer 统一处理
    handlers: createHandlers({ registry, knowledge, lineage, lifecycle })
  })
}

function main(): void {
  const mode = process.argv[2] ?? 'stdio'
  const server = createRuntimeServer()

  if (mode === 'stdio') {
    console.error('[mcp-server] stdio 模式启动')
    startStdioTransport(server)
    return
  }

  if (mode === 'http') {
    const port = Number.parseInt(process.argv[3] ?? '3001', 10)
    const handler = createHttpHandler(server, { requireBearer: true })
    createServer((req, res) => {
      if (req.url === '/health') {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ status: 'ok', tools: server.describe().tools.length }))
        return
      }
      if (req.url === '/mcp') {
        void handler(req, res)
        return
      }
      res.statusCode = 404
      res.end(JSON.stringify({ error: 'Not Found' }))
    }).listen(port, () => console.error(`[mcp-server] HTTP 模式启动 :${port}/mcp`))
    return
  }

  console.error(`未知模式: ${mode}（可选 stdio | http）`)
  process.exit(1)
}

if (process.argv[1] && fileURLToPath(import.meta.url).endsWith(process.argv[1].split('/').pop() ?? '')) {
  main()
}
