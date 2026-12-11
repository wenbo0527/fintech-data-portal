/**
 * Resources 原语：知识条目（静态）+ 动态资源（metric:// 等 URI）。
 *
 * 关键决策：
 * - 知识资源只暴露"已发布"条目，草稿/归档不可见
 * - 动态资源必须声明 requiredScope，读取前做 scope 校验
 * - 输出统一走 PII 脱敏
 */
import type { KnowledgeRepository } from '@app/knowledge-server'

export interface ResourceDescriptor {
  uri: string
  name: string
  description: string
  mimeType: string
  /** 动态资源必需的 scope；知识资源仅需认证 */
  requiredScope?: string
}

/** 动态资源读取器：由业务注册（metric:// / asset:// / lineage:// ...） */
export interface ResourceReader {
  uriPrefix: string
  requiredScope: string
  description: string
  read: (uri: string) => unknown | Promise<unknown>
}

export class ResourceError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'ResourceError'
  }
}

export class ResourceManager {
  constructor(
    private readonly knowledge: KnowledgeRepository | undefined,
    private readonly readers: readonly ResourceReader[] = []
  ) {}

  list(): readonly ResourceDescriptor[] {
    const knowledgeResources: ResourceDescriptor[] = (this.knowledge?.list('published') ?? []).map(entry => ({
      uri: `knowledge://${entry.id}`,
      name: entry.title,
      description: `[${entry.kind}] ${entry.content.slice(0, 60)}`,
      mimeType: 'text/markdown'
    }))

    const dynamicResources: ResourceDescriptor[] = this.readers.map(reader => ({
      uri: `${reader.uriPrefix}{id}`,
      name: reader.uriPrefix,
      description: reader.description,
      mimeType: 'application/json',
      requiredScope: reader.requiredScope
    }))

    return [...knowledgeResources, ...dynamicResources]
  }

  /** 读取资源：返回 kind 与数据，调用方负责脱敏与审计 */
  async read(uri: string, scopes: readonly string[]): Promise<{ kind: 'knowledge' | 'dynamic'; data: unknown }> {
    if (uri.startsWith('knowledge://')) {
      const id = uri.slice('knowledge://'.length)
      const entry = this.knowledge?.get(id)
      if (!entry) {
        throw new ResourceError('RESOURCE_NOT_FOUND', `知识资源不存在: ${uri}`)
      }
      if (entry.status === 'archived') {
        throw new ResourceError('RESOURCE_ARCHIVED',
          `知识已归档，替代资源: knowledge://${entry.replacement ?? '未指定'}`)
      }
      if (entry.status !== 'published') {
        throw new ResourceError('RESOURCE_NOT_FOUND', `知识尚未发布: ${uri}`)
      }
      return { kind: 'knowledge', data: entry }
    }

    const reader = this.readers.find(r => uri.startsWith(`${r.uriPrefix}`))
    if (!reader) {
      throw new ResourceError('RESOURCE_NOT_FOUND', `未注册的资源类型: ${uri}`)
    }
    if (!scopes.includes(reader.requiredScope)) {
      throw new ResourceError('FORBIDDEN', `缺少资源读取权限: ${reader.requiredScope}`)
    }
    return { kind: 'dynamic', data: await reader.read(uri) }
  }
}
