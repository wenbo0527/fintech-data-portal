import { defineStore } from 'pinia'
import type { BillLine } from '../utils/costing'

export interface CostingSnapshot {
  lines: BillLine[]
  confirmed: Record<string, boolean>
  excluded: Record<string, boolean>
  createdAt: string
}

export interface ReconcileItem {
  productCode: string
  productName?: string
  originalProductName?: string
  matchedProductCode?: string
  matchedProductName?: string
  /** 匹配记录阶段确认的关联合同与唯一单价/减免量 */
  matchedContractId?: string
  matchedContractNo?: string
  matchedContractName?: string
  confirmedUnitPrice?: number
  confirmedDiscount?: number
  systemAmount: number
  externalAmount: number
  externalUnitPrice?: number
  finalAmount: number
  finalDiscount?: number
  callMethod?: string
  reason?: string
}

export interface ReconcileSnapshot {
  items: ReconcileItem[]
  createdAt: string
}

/** 匹配记录：一条外数对应一条记录，展示近 3 条候选合同并确认唯一单价/减免量 */
export interface MatchRecord {
  key: string
  productCode: string
  productName: string
  billUnitPrice: number
  billDiscount: number
  usage: number
  selectedContractId: string
  confirmedUnitPrice: number
  confirmedDiscount: number
  candidates: Array<{
    contractId: string
    contractNo: string
    contractName: string
    signDate: string
    validUntil: string
    unitPrice: number
    billingType: string
    remainingFree: number
    inEffect: boolean
  }>
}

export interface MatchSnapshot {
  items: MatchRecord[]
  createdAt: string
}

export interface WriteoffRecord {
  id: string
  productCode: string
  contractId: string
  amount: number
  discountAmount?: number
  remainingAfter: number
  remark?: string
  createdAt: string
}

export interface WriteoffSnapshot {
  records: WriteoffRecord[]
  createdAt: string
}

export interface ReimbursementSnapshot {
  reimbursementNo: string
  paymentDate: string
  createdAt: string
}

function keyOf(supplierId: string, month: string) { return `${supplierId}-${month}` }

export const useSettlementFlowStore = defineStore('settlementFlow', {
  state: () => ({
    costingByKey: {} as Record<string, CostingSnapshot>,
    matchByKey: {} as Record<string, MatchSnapshot>,
    reconcileByKey: {} as Record<string, ReconcileSnapshot>,
    writeoffByKey: {} as Record<string, WriteoffSnapshot>,
    reimbursementByKey: {} as Record<string, ReimbursementSnapshot>,
    currentStepIndex: 0,
    costingCompletedByKey: {} as Record<string, boolean>,
    reconcileCompletedByKey: {} as Record<string, boolean>,
    writeoffCompletedByKey: {} as Record<string, boolean>,
    reimbursementCompletedByKey: {} as Record<string, boolean>
  }),
  getters: {
    currentStep(state) { return ['costing','reconcile','writeoff', 'reimbursement'][state.currentStepIndex] as 'costing'|'reconcile'|'writeoff'|'reimbursement' },
    getCosting: (state) => (supplierId: string, month: string) => state.costingByKey[keyOf(supplierId, month)],
    getMatch: (state) => (supplierId: string, month: string) => state.matchByKey[keyOf(supplierId, month)],
    getReconcile: (state) => (supplierId: string, month: string) => state.reconcileByKey[keyOf(supplierId, month)],
    getWriteoff: (state) => (supplierId: string, month: string) => state.writeoffByKey[keyOf(supplierId, month)],
    getReimbursement: (state) => (supplierId: string, month: string) => state.reimbursementByKey[keyOf(supplierId, month)],
    isCostingCompleted: (state) => (supplierId: string, month: string) => Boolean(state.costingCompletedByKey[keyOf(supplierId, month)]),
    isReconcileCompleted: (state) => (supplierId: string, month: string) => Boolean(state.reconcileCompletedByKey[keyOf(supplierId, month)]),
    isWriteoffCompleted: (state) => (supplierId: string, month: string) => Boolean(state.writeoffCompletedByKey[keyOf(supplierId, month)]),
    isReimbursementCompleted: (state) => (supplierId: string, month: string) => Boolean(state.reimbursementCompletedByKey[keyOf(supplierId, month)]),
    pendingAmountByProduct: (state) => (supplierId: string, month: string) => {
      const k = keyOf(supplierId, month)
      const recon = state.reconcileByKey[k]
      if (!recon) return {}
      const writeoff = state.writeoffByKey[k]
      const byProduct: Record<string, number> = {}
      for (const it of recon.items) {
        byProduct[it.productCode] = (byProduct[it.productCode] || 0) + (it.finalAmount || 0)
      }
      if (writeoff) {
        for (const r of writeoff.records) {
          byProduct[r.productCode] = Math.max(0, (byProduct[r.productCode] || 0) - r.amount)
        }
      }
      return byProduct
    },
    pendingDiscountByProduct: (state) => (supplierId: string, month: string) => {
      const k = keyOf(supplierId, month)
      const recon = state.reconcileByKey[k]
      if (!recon) return {}
      const writeoff = state.writeoffByKey[k]
      const byProduct: Record<string, number> = {}
      for (const it of recon.items) {
        byProduct[it.productCode] = (byProduct[it.productCode] || 0) + (it.finalDiscount || 0)
      }
      if (writeoff) {
        for (const r of writeoff.records) {
          byProduct[r.productCode] = Math.max(0, (byProduct[r.productCode] || 0) - (r.discountAmount || 0))
        }
      }
      return byProduct
    }
  },
  actions: {
    next() { if (this.currentStepIndex < 3) this.currentStepIndex++ },
    prev() { if (this.currentStepIndex > 0) this.currentStepIndex-- },
    setCostingSnapshot(supplierId: string, month: string, lines: BillLine[], confirmed: Record<string, boolean>, excluded: Record<string, boolean>) {
      const k = keyOf(supplierId, month)
      this.costingByKey[k] = { lines: [...lines], confirmed: { ...confirmed }, excluded: { ...excluded }, createdAt: new Date().toISOString() }
    },
    setMatchSnapshot(supplierId: string, month: string, items: MatchRecord[]) {
      const k = keyOf(supplierId, month)
      this.matchByKey[k] = {
        items: items.map(i => ({ ...i, candidates: i.candidates.map(c => ({ ...c })) })),
        createdAt: new Date().toISOString()
      }
    },
    setReconcileSnapshot(supplierId: string, month: string, items: ReconcileItem[]) {
      const k = keyOf(supplierId, month)
      this.reconcileByKey[k] = { items: items.map(i => ({ ...i })), createdAt: new Date().toISOString() }
    },
    setReimbursementSnapshot(supplierId: string, month: string, data: { reimbursementNo: string; paymentDate: string }) {
      // Set reimbursement snapshot data
      const k = keyOf(supplierId, month)
      this.reimbursementByKey[k] = { ...data, createdAt: new Date().toISOString() }
    },
    addWriteoffRecord(supplierId: string, month: string, record: Omit<WriteoffRecord, 'id'> & { id?: string }) {
      const k = keyOf(supplierId, month)
      const snap = this.writeoffByKey[k] || { records: [], createdAt: new Date().toISOString() }
      snap.records.push({ ...record, id: record.id || `WR-${Date.now()}-${Math.floor(Math.random() * 1000)}` })
      this.writeoffByKey[k] = snap
    },
    revokeWriteoffRecord(supplierId: string, month: string, recordId: string) {
      const k = keyOf(supplierId, month)
      const snap = this.writeoffByKey[k]
      if (snap) {
        snap.records = snap.records.filter(r => r.id !== recordId)
      }
    },
    markCostingCompleted(supplierId: string, month: string, completed = true) {
      const k = keyOf(supplierId, month)
      this.costingCompletedByKey[k] = completed
    },
    markReconcileCompleted(supplierId: string, month: string, completed = true) {
      const k = keyOf(supplierId, month)
      this.reconcileCompletedByKey[k] = completed
    },
    markWriteoffCompleted(supplierId: string, month: string, completed = true) {
      const k = keyOf(supplierId, month)
      this.writeoffCompletedByKey[k] = completed
    },
    markReimbursementCompleted(supplierId: string, month: string, completed = true) {
      const k = keyOf(supplierId, month)
      this.reimbursementCompletedByKey[k] = completed
    }
  }
})
