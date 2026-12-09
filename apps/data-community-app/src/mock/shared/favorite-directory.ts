/**
 * 收藏 Directory 兼容层
 *
 * 2026-12 数据发现/数据管理对齐：收藏数据、类型、状态全部收敛到 favorite-data.ts，
 * 响应式操作收敛到 favorite-store.ts。本文件只保留历史导入路径与 HTTP mock。
 */
import type { MockMethod } from 'vite-plugin-mock'
import { FavoriteStore, FAVORITE_TYPES, FAVORITE_GROUP_LABEL, FAVORITE_GROUP_COLOR, FAVORITE_NOTIFICATION_LABEL, FAVORITE_NOTIFICATION_COLOR } from './favorite-store'

export {
  FavoriteStore,
  FAVORITE_TYPES,
  FAVORITE_GROUP_LABEL,
  FAVORITE_GROUP_COLOR,
  FAVORITE_NOTIFICATION_LABEL,
  FAVORITE_NOTIFICATION_COLOR
} from './favorite-store'
export { FAVORITES } from './favorite-data'
export type {
  FavoriteItem,
  FavoriteResourceType,
  FavoriteGroup,
  FavoriteNotification
} from './favorite-data'

export const favoriteMocks: MockMethod[] = [
  {
    url: '/api/favorites/list',
    method: 'get',
    response: ({ query }: { query: { userId?: string; group?: string; resourceType?: string; tag?: string } }) => {
      let result = FavoriteStore.getAll()
      if (query.userId) {result = result.filter(f => f.userId === query.userId)}
      if (query.group) {result = result.filter(f => f.group === query.group)}
      if (query.resourceType) {result = result.filter(f => f.resourceType === query.resourceType)}
      if (query.tag) {result = result.filter(f => f.tags.includes(query.tag!))}
      return { code: 0, data: result, total: result.length }
    }
  },
  {
    url: '/api/favorites/stats',
    method: 'get',
    response: ({ query }: { query: { userId?: string } }) => {
      return { code: 0, data: FavoriteStore.stats(query.userId) }
    }
  },
  {
    url: '/api/favorites/check',
    method: 'get',
    response: ({ query }: { query: { userId?: string; resourceType?: string; resourceId?: string } }) => {
      const exists = FavoriteStore.isFavorited(
        query.userId || '',
        (query.resourceType || 'table') as any,
        query.resourceId || ''
      )
      return { code: 0, data: { favorited: exists } }
    }
  },
  {
    url: '/api/favorites/toggle',
    method: 'post',
    response: ({ body }: { body: any }) => {
      const result = FavoriteStore.toggle(body)
      return { code: 0, data: result, message: result?.added ? '已收藏' : '已取消' }
    }
  }
]
