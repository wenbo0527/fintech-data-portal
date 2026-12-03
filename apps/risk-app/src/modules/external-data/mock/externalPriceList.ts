/**
 * 外数价格清单 · 当前有效签约价
 *
 * 价格条目由「合同 + 定价档案」派生，按合同签订时间倒序展示历史签约价；
 * 用户选定的当前有效价按产品持久化在 localStorage（人工副本优先）。
 */
export interface ExternalPriceItem {
  key: string
  productId: string
  contractId: string
  contractNo: string
  contractName: string
  signDate: string
  validUntil: string
  unitPrice: number
  billingType: string
  currency: string
  remark: string
  contractStatus: string
  /** 合同是否仍在有效期内 */
  inEffect: boolean
}

const ACTIVE_KEY = 'external_archive_active_price_v1'

function readActiveMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ACTIVE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function writeActiveMap(map: Record<string, string>) {
  try { localStorage.setItem(ACTIVE_KEY, JSON.stringify(map)) } catch { /* 忽略存储不可用 */ }
}

export function getActivePriceKey(productId: string): string {
  return String(readActiveMap()[productId] || '')
}

export function setActivePriceKey(productId: string, key: string): void {
  const map = readActiveMap()
  if (key) map[productId] = key
  else delete map[productId]
  writeActiveMap(map)
}

const BILLING_TYPE_LABEL: Record<string, string> = {
  fixed: '固定单价',
  tiered: '阶梯计价',
  volume: '按量计价',
  special: '特殊计费',
}
export const billingTypeLabel = (t?: string) => BILLING_TYPE_LABEL[String(t || '')] || t || '—'

/** 合同是否关联该产品：显式 ID 优先，存量合同按两轴兜底（与商务合同卡片口径一致） */
export function isContractOfProduct(c: any, productId: string, cooperationOrg: string, supplier: string): boolean {
  const ids = (c.externalProductIds || []).map((x: any) => String(x))
  if (ids.length) return ids.includes(String(productId))
  return (c.cooperationOrg || '') === cooperationOrg && (c.dataSupplier || '') === supplier
}

/**
 * 历史签约价：阶梯定价按档位回看，固定/按量价按签约顺序给一个确定性的历史下浮系数。
 * mock 阶段没有逐合同报价接口，这里保证同一合同每次刷新拿到同一个价格，不用 Math.random。
 */
function priceForIndex(pricing: any, idx: number, contract: any): number {
  if (Array.isArray(pricing?.tiers) && pricing.tiers.length) {
    return Number(pricing.tiers[Math.min(idx, pricing.tiers.length - 1)].price)
  }
  const base = Number(pricing?.unitPrice ?? 0)
  if (base > 0) {
    const factors = [1, 0.95, 0.9, 0.85, 0.8]
    return Number((base * factors[Math.min(idx, factors.length - 1)]).toFixed(4))
  }
  return contract.productCount ? Number((Number(contract.amount || 0) / Number(contract.productCount)).toFixed(4)) : 0
}

export function buildExternalPriceEntries(params: {
  productId: string
  productCode?: string
  cooperationOrg: string
  supplier: string
  contracts: any[]
  pricing?: { unitPrice?: number; tiers?: Array<{ price: number }>; billingType?: string; currency?: string; remark?: string } | null
}): ExternalPriceItem[] {
  const { productId, productCode, cooperationOrg, supplier, contracts, pricing } = params
  const now = Date.now()
  return contracts
    .map((c) => ({
      key: `${c.id}|${productCode || productId}`,
      productId,
      contractId: String(c.id),
      contractNo: String(c.contractNo || c.id),
      contractName: String(c.contractName || ''),
      signDate: String(c.startDate || '').slice(0, 10),
      validUntil: String(c.expireDate || c.endDate || '').slice(0, 10),
      unitPrice: 0,
      billingType: billingTypeLabel(pricing?.billingType),
      currency: String(pricing?.currency || 'CNY'),
      remark: String(pricing?.remark || ''),
      contractStatus: String(c.status || ''),
      inEffect: !c.expireDate && !c.endDate ? true : new Date(String(c.expireDate || c.endDate)).getTime() >= now,
    }))
    .sort((a, b) => b.signDate.localeCompare(a.signDate))
    .map((entry, idx) => ({ ...entry, unitPrice: priceForIndex(pricing, idx, contracts.find((c) => String(c.id) === entry.contractId)) }))
}
