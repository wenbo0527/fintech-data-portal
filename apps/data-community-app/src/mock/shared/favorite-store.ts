/**
 * favorite-store —— 发现 / 管理 / 探索共用的关注(收藏) store
 *
 * 2026-12 数据发现对齐数据管理：
 *   - 基础数据与类型拆到 favorite-data.ts，作为唯一事实源；
 *   - favorite-directory.ts 仅保留历史导入兼容与 HTTP mock；
 *   - 发现页与工作台共享同一个响应式实例，新增/取消收藏立即互相可见。
 */
import { ref } from 'vue'
import {
  FAVORITES,
  type FavoriteItem,
  type FavoriteResourceType,
  type FavoriteGroup,
  type FavoriteNotification
} from './favorite-data'

const _items = ref<FavoriteItem[]>(FAVORITES.map(f => ({ ...f, tags: [...f.tags] })))
const _currentUserId = ref<string>('user-yunying')

type FavoriteInput = Omit<FavoriteItem, 'id' | 'createTime' | 'visitCount' | 'lastVisitTime'>

export const FavoriteStore = {
  /** 全部收藏（响应式副本） */
  getAll(): FavoriteItem[] {return _items.value},
  list(): FavoriteItem[] {return _items.value},
  /** 按用户筛选 */
  byUser(userId: string): FavoriteItem[] {
    return _items.value.filter(f => f.userId === userId)
  },
  /** 当前用户收藏 */
  mine(): FavoriteItem[] {
    return _items.value.filter(f => f.userId === _currentUserId.value)
  },
  /** 按资源类型 */
  byType(t: FavoriteResourceType): FavoriteItem[] {
    return _items.value.filter(f => f.userId === _currentUserId.value && f.resourceType === t)
  },
  byResourceType(t: FavoriteResourceType): FavoriteItem[] {
    return _items.value.filter(f => f.resourceType === t)
  },
  byGroup(group: FavoriteGroup): FavoriteItem[] {
    return _items.value.filter(f => f.group === group)
  },
  byUserGroup(userId: string, group: FavoriteGroup): FavoriteItem[] {
    return _items.value.filter(f => f.userId === userId && f.group === group)
  },
  byTag(tag: string): FavoriteItem[] {
    return _items.value.filter(f => f.tags.includes(tag))
  },
  byResource(type: FavoriteResourceType, resourceId: string): FavoriteItem[] {
    return _items.value.filter(f => f.resourceType === type && f.resourceId === resourceId)
  },
  byId(id: string): FavoriteItem | undefined {
    return _items.value.find(f => f.id === id)
  },
  isFavorited(userId: string, type: FavoriteResourceType, resourceId: string): boolean {
    return _items.value.some(f =>
      f.userId === userId && f.resourceType === type && f.resourceId === resourceId
    )
  },
  /** 新增收藏 */
  add(input: FavoriteInput) {
    const now = new Date().toISOString().slice(0, 10)
    const newOne: FavoriteItem = {
      id: 'fav_' + Date.now(),
      createTime: now,
      visitCount: 0,
      lastVisitTime: '-',
      ...input
    }
    _items.value.unshift(newOne)
    return newOne
  },
  /** 取消收藏 */
  remove(id: string): boolean {
    const idx = _items.value.findIndex(f => f.id === id)
    if (idx === -1) {return false}
    _items.value.splice(idx, 1)
    return true
  },
  /** 已收藏则取消，否则添加 */
  toggle(input: FavoriteInput): { item: FavoriteItem, added: boolean } | null {
    const existed = _items.value.find(f =>
      f.userId === input.userId && f.resourceType === input.resourceType && f.resourceId === input.resourceId
    )
    if (existed) {
      this.remove(existed.id)
      return { item: existed, added: false }
    }
    return { item: this.add(input), added: true }
  },
  /** 访问 +1 */
  visit(id: string) {
    const f = _items.value.find(x => x.id === id)
    if (f) {
      f.visitCount++
      f.lastVisitTime = '刚刚'
    }
  },
  stats(userId?: string) {
    const list: FavoriteItem[] = userId
      ? _items.value.filter(f => f.userId === userId)
      : _items.value
    const byGroup: Record<FavoriteGroup, number> = { personal: 0, team: 0, shared: 0 }
    const byResourceType: Record<string, number> = {}
    list.forEach(f => {
      byGroup[f.group]++
      byResourceType[f.resourceType] = (byResourceType[f.resourceType] || 0) + 1
    })
    return {
      total: list.length,
      byGroup,
      byResourceType,
      topFavorites: [...list]
        .sort((a, b) => b.visitCount - a.visitCount)
        .slice(0, 5)
        .map(f => ({ id: f.id, name: f.resourceName, visitCount: f.visitCount }))
    }
  },
  /** 切当前用户(测试用) */
  setCurrentUser(userId: string) {_currentUserId.value = userId},
  getCurrentUser() {return _currentUserId.value}
}

/** 资源类型文案：与数据管理「数据要素」分类保持一致 */
export const FAVORITE_TYPES: { value: FavoriteResourceType; label: string; color: string }[] = [
  { value: 'metric', label: '指标', color: 'arcoblue' },
  { value: 'variable', label: '变量', color: 'green' },
  { value: 'feature', label: '特征', color: 'purple' },
  { value: 'api', label: 'API', color: 'orange' },
  { value: 'table', label: '表', color: 'arcoblue' },
  { value: 'field', label: '字段', color: 'cyan' },
  { value: 'dashboard', label: '看板', color: 'magenta' },
  { value: 'audience', label: '人群', color: 'red' },
  { value: 'tag', label: '标签', color: 'gold' },
  { value: 'service', label: '服务', color: 'arcoblue' },
  { value: 'report', label: '报表', color: 'green' }
]

export const FAVORITE_GROUP_LABEL: Record<FavoriteGroup, string> = {
  personal: '个人', team: '团队', shared: '共享'
}

export const FAVORITE_GROUP_COLOR: Record<FavoriteGroup, string> = {
  personal: 'gray', team: 'arcoblue', shared: 'purple'
}

export const FAVORITE_NOTIFICATION_LABEL: Record<FavoriteNotification, string> = {
  none: '不通知', on_change: '变更时', daily: '每日', weekly: '每周'
}

export const FAVORITE_NOTIFICATION_COLOR: Record<FavoriteNotification, string> = {
  none: 'gray', on_change: 'red', daily: 'orange', weekly: 'green'
}

export type {
  FavoriteItem,
  FavoriteResourceType,
  FavoriteGroup,
  FavoriteNotification
} from './favorite-data'
