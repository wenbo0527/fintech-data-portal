import { describe, expect, it } from 'vitest'
import { CapabilityRegistry, exampleCapabilities } from '../src/index.js'
import { CapabilityPortal, validateRegistration } from '../src/portal.js'
import { generateSdk, generateToolIndex } from '../src/sdk.js'

describe('自助能力注册门户', () => {
  const newCapability = {
    ...exampleCapabilities[0]!,
    id: 'new_metric_tool',
    title: '新指标工具'
  }

  it('校验不通过时拒绝提交', () => {
    expect(validateRegistration({ ...newCapability, whenToUse: '' }).valid).toBe(false)
  })

  it('完整流程：提交 → 审批 → 发布', () => {
    const registry = new CapabilityRegistry()
    const portal = new CapabilityPortal(registry)

    const request = portal.submit(newCapability, 'u-alice')
    expect(request.status).toBe('pending')

    portal.review('new_metric_tool', 'approve', 'owner-bob', '口径已确认')
    expect(portal.get('new_metric_tool')?.status).toBe('approved')

    const published = portal.publish('new_metric_tool')
    expect(published.id).toBe('new_metric_tool')
    expect(registry.find('new_metric_tool')).toBeDefined()
    expect(portal.get('new_metric_tool')?.status).toBe('published')
  })

  it('未审批不允许发布', () => {
    const registry = new CapabilityRegistry()
    const portal = new CapabilityPortal(registry)
    portal.submit(newCapability, 'u-alice')
    expect(() => portal.publish('new_metric_tool')).toThrow('未审批通过')
  })

  it('拒绝重复提交', () => {
    const registry = new CapabilityRegistry()
    const portal = new CapabilityPortal(registry)
    portal.submit(newCapability, 'u-alice')
    expect(() => portal.submit(newCapability, 'u-eve')).toThrow()
  })
})

describe('SDK 自动生成', () => {
  it('从能力定义生成带注释的客户端方法', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const sdk = generateSdk(registry.list())
    expect(sdk).toContain('export interface GetMetricDefinitionArgs')
    expect(sdk).toContain('export async function get_metric_definition')
    expect(sdk).toContain('何时使用')
    expect(sdk).toContain('自动生成：请勿手动修改')
  })

  it('废弃能力不生成 SDK', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const sdk = generateSdk(registry.list())
    expect(sdk).not.toContain('old_metric_query')
  })

  it('生成工具索引常量', () => {
    const registry = new CapabilityRegistry(exampleCapabilities)
    const index = generateToolIndex(registry.list())
    expect(index).toContain('export const TOOLS')
    expect(index).toContain('search_assets')
  })
})
