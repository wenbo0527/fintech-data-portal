/**
 * SDK 自动生成（P2）
 *
 * 从能力定义生成 TypeScript 客户端类型与调用方法签名。
 * 业务方 IDE 可直接获得工具列表与参数提示，无需手写重复定义。
 */
import type { Capability } from './schema.js'

function toPascalCase(id: string): string {
  return id.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('')
}

/** 生成单个工具的客户端方法签名 */
export function generateToolMethod(capability: Capability): string {
  const methodName = capability.id
  const typeName = `${toPascalCase(capability.id)}Args`
  const args = capability.examples[0]?.args ?? {}
  const argLines = Object.keys(args).map(key => `  ${key}: unknown`).join('\n')

  return [
    `/** ${capability.title} — ${capability.description} */`,
    `/** 何时使用：${capability.whenToUse} */`,
    `export interface ${typeName} {`,
    argLines,
    `}`,
    ``,
    `export async function ${methodName}(args: ${typeName}): Promise<ToolCallResult> {`,
    `  return client.call(${JSON.stringify(capability.id)}, args)`,
    `}`
  ].join('\n')
}

/** 生成完整 SDK 源文件（字符串），由 generate 脚本写入 packages/sdk/generated/ */
export function generateSdk(capabilities: readonly Capability[]): string {
  const header = [
    '/**',
    ' * 自动生成：请勿手动修改。',
    ' * 来源：@app/capability-registry capabilities/*.yaml',
    ' */',
    '',
    'export interface ToolCallResult {',
    '  ok: boolean',
    '  data?: unknown',
    '  code?: string',
    '  message?: string',
    '  effectiveDryRun?: boolean',
    '}',
    '',
    'export interface McpClient {',
    '  call(toolName: string, args: Record<string, unknown>): Promise<ToolCallResult>',
    '}',
    '',
    'let client: McpClient',
    'export function setClient(c: McpClient): void { client = c }',
    ''
  ].join('\n')

  const methods = capabilities
    .filter(c => !c.deprecated)
    .map(generateToolMethod)
    .join('\n\n')

  return `${header}${methods}\n`
}

/** 生成工具清单常量（供前端菜单/文档使用） */
export function generateToolIndex(capabilities: readonly Capability[]): string {
  const entries = capabilities
    .filter(c => !c.deprecated)
    .map(c => `  { name: ${JSON.stringify(c.id)}, title: ${JSON.stringify(c.title)}, layer: ${JSON.stringify(c.layer)} },`)
    .join('\n')
  return `export const TOOLS = [\n${entries}\n] as const\n`
}
