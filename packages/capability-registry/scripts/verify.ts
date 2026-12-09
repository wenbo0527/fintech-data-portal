/**
 * verify：CI 一致性守卫，防止能力与知识腐化。
 *
 * 检查项：
 * 1. 注册完整性：owner / whenToUse / scope / handler 缺一不可（schema 保证）
 * 2. 实现一致性：YAML 事实源与 generated/capabilities.json 一致
 * 3. 引用有效性：knowledgeRefs 指向的指标/资产引用格式合法
 * 4. 孤儿检测：generated 中有但 YAML 中没有的能力
 * 5. 破坏性变更：与基线比对，删除/版本回退/scope 移除必须审批
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'
import { capabilitySchema } from '../src/schema.js'
import type { Capability } from '../src/schema.js'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const CAPABILITIES_DIR = join(ROOT, 'capabilities')
const GENERATED_JSON = join(ROOT, 'generated', 'capabilities.json')
const BASELINE_JSON = join(ROOT, 'capabilities.baseline.json')

const issues: string[] = []

function loadYaml(): Capability[] {
  return readdirSync(CAPABILITIES_DIR)
    .filter(f => f.endsWith('.yaml'))
    .sort()
    .map(file => {
      const raw = readFileSync(join(CAPABILITIES_DIR, file), 'utf8')
      const parsed = capabilitySchema.safeParse(YAML.parse(raw))
      if (!parsed.success) {
        issues.push(`[注册完整性] ${file}: ${parsed.error.issues.map(i => i.message).join('; ')}`)
        return null
      }
      return parsed.data
    })
    .filter((c): c is Capability => c !== null)
}

function checkReferenceFormat(capabilities: Capability[]): void {
  for (const cap of capabilities) {
    for (const ref of cap.knowledgeRefs) {
      if (!/^(metric|asset|lineage|model|faq|doc|knowledge):\/\/[A-Za-z0-9_{}.-]+$/.test(ref)) {
        issues.push(`[引用有效性] ${cap.id}: 非法 knowledgeRef "${ref}"`)
      }
    }
  }
}

function checkGeneratedConsistency(capabilities: Capability[]): void {
  if (!existsSync(GENERATED_JSON)) {
    issues.push('[实现一致性] generated/capabilities.json 不存在，请先运行 generate')
    return
  }
  const generated = JSON.parse(readFileSync(GENERATED_JSON, 'utf8')) as Capability[]
  const yamlIds = new Set(capabilities.map(c => c.id))
  const genIds = new Set(generated.map(c => c.id))

  for (const id of genIds) {
    if (!yamlIds.has(id)) issues.push(`[孤儿检测] generated 中存在 YAML 未定义的能力: ${id}`)
  }
  for (const id of yamlIds) {
    if (!genIds.has(id)) issues.push(`[实现一致性] YAML 定义未生成产物: ${id}`)
  }

  const yamlMap = new Map(capabilities.map(c => [c.id, c]))
  for (const gen of generated) {
    const yaml = yamlMap.get(gen.id)
    if (yaml && JSON.stringify(yaml) !== JSON.stringify(gen)) {
      issues.push(`[实现一致性] ${gen.id} 的 YAML 与 generated 不一致，请重新运行 generate`)
    }
  }
}

function checkBreakingChanges(capabilities: Capability[]): void {
  if (!existsSync(BASELINE_JSON)) return
  const baseline = JSON.parse(readFileSync(BASELINE_JSON, 'utf8')) as Capability[]
  const current = new Map(capabilities.map(c => [c.id, c]))

  for (const old of baseline) {
    const now = current.get(old.id)
    if (!now) {
      issues.push(`[破坏性变更] 能力被删除: ${old.id}（应标记 deprecated 而非删除）`)
      continue
    }
    const [a1, a2] = old.version.split('.').map(Number)
    const [b1, b2] = now.version.split('.').map(Number)
    if (b1 < a1 || (b1 === a1 && b2 < a2)) {
      issues.push(`[破坏性变更] ${old.id} 版本回退: ${old.version} → ${now.version}`)
    }
    const missing = old.requiredScopes.filter(s => !now.requiredScopes.includes(s))
    if (missing.length > 0) {
      issues.push(`[破坏性变更] ${old.id} 移除 scope: ${missing.join(', ')}`)
    }
  }
}

function main(): void {
  const capabilities = loadYaml()
  checkReferenceFormat(capabilities)
  checkGeneratedConsistency(capabilities)
  checkBreakingChanges(capabilities)

  if (issues.length > 0) {
    console.error(`[verify] 发现 ${issues.length} 个问题：`)
    for (const issue of issues) console.error(`  - ${issue}`)
    process.exit(1)
  }
  console.log(`[verify] 通过：${capabilities.length} 个能力，完整性/一致性/引用/孤儿/破坏性变更检查全部通过`)
}

main()
