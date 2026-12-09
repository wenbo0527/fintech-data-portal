/**
 * generate：从 capabilities/*.yaml 单一事实源生成所有派生产物。
 *
 * 维护动作：改 YAML → pnpm generate → CI verify → 审批 → 发布 → SDK 生成
 * 禁止手改 generated/ 下任何文件。
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'
import { capabilitySchema } from '../src/schema.js'
import { generateSdk, generateToolIndex } from '../src/sdk.js'
import type { Capability } from '../src/schema.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const CAPABILITIES_DIR = join(ROOT, 'capabilities')
const GENERATED_DIR = join(ROOT, 'generated')

function loadCapabilities(): Capability[] {
  const files = readdirSync(CAPABILITIES_DIR).filter(f => f.endsWith('.yaml')).sort()
  if (files.length === 0) throw new Error('未找到任何 capabilities/*.yaml')
  return files.map(file => {
    const raw = readFileSync(join(CAPABILITIES_DIR, file), 'utf8')
    const parsed = capabilitySchema.safeParse(YAML.parse(raw))
    if (!parsed.success) {
      throw new Error(`${file} 校验失败: ${parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
    }
    return parsed.data
  })
}

function write(relative: string, content: string): void {
  const target = join(GENERATED_DIR, relative)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content, 'utf8')
  console.log(`  generated: ${relative}`)
}

function main(): void {
  const capabilities = loadCapabilities()
  console.log(`[generate] 读取 ${capabilities.length} 个能力定义`)

  if (!existsSync(GENERATED_DIR)) mkdirSync(GENERATED_DIR, { recursive: true })

  // 1. 能力清单（MCP Server 加载的唯一入口）
  write('capabilities.json', JSON.stringify(capabilities, null, 2) + '\n')

  // 2. TypeScript 类型常量
  write('types.ts', [
    '/** 自动生成：请勿手动修改 */',
    'export const CAPABILITIES = ' + JSON.stringify(capabilities, null, 2) + ' as const',
    `export type CapabilityId = typeof CAPABILITIES[number]['id']`,
    ''
  ].join('\n'))

  // 3. MCP tool schema（供传输层返回给客户端）
  const toolSchemas = capabilities.filter(c => !c.deprecated).map(c => ({
    name: c.id,
    description: `${c.description}\n\n何时使用：${c.whenToUse}`,
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries(
        Object.keys(c.examples[0]?.args ?? {}).map(k => [k, { type: 'string', description: `参数 ${k}` }])
      ),
      required: Object.keys(c.examples[0]?.args ?? {})
    }
  }))
  write('mcp-tools.json', JSON.stringify(toolSchemas, null, 2) + '\n')

  // 4. SDK 客户端
  write('sdk.ts', generateSdk(capabilities))
  write('tool-index.ts', generateToolIndex(capabilities))

  // 5. 文档清单
  const docLines = capabilities.map(c =>
    `| ${c.id} | ${c.title} | ${c.layer} | ${c.requiredScopes.join(', ')} | ${c.owner} | ${c.deprecated ? '已废弃' : '生效'} |`
  )
  write('CAPABILITIES.md', [
    '# MCP 能力清单（自动生成）',
    '',
    '> 本文件由 generate 脚本生成，请勿手动修改。事实源为 `capabilities/*.yaml`。',
    '',
    '| 工具名 | 标题 | 层级 | 所需 scope | Owner | 状态 |',
    '|---|---|---|---|---|---|',
    ...docLines,
    ''
  ].join('\n'))

  console.log(`[generate] 完成：${capabilities.length} 个能力 → 6 个产物`)
}

main()
