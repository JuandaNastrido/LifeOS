export type FinanceTransactionType = 'income' | 'expense'
export type FinanceIncomeStatus = 'confirmed' | 'expected' | null
export type FinanceSystemKey = 'kip' | 'ojol' | 'other_income'

export interface FinanceTransaction {
  id: string
  type: FinanceTransactionType
  amountIdr: number
  date: string
  monthKey: string
  description: string
  notes: string
  incomeStatus: FinanceIncomeStatus
  incomeSourceId: string | null
  expenseCategoryId: string | null
  sourceEnvelopeId: string | null
  isOjolOperational: boolean | null
  isReconciliation: boolean
}

export interface FinanceEnvelope { id: string; name: string; isArchived: boolean; targetAmountIdr: number | null }
export interface FinanceAllocation { id: string; amountIdr: number; date: string; monthKey: string; fromEnvelopeId: string | null; toEnvelopeId: string | null; note: string }
export interface FinanceIncomeSource { id: string; name: string; systemKey: FinanceSystemKey | null }
export interface FinanceSnapshotInput {
  startingBalanceIdr: number
  transactions: readonly FinanceTransaction[]
  envelopes: readonly FinanceEnvelope[]
  allocations: readonly FinanceAllocation[]
}
export interface EnvelopeTransferDraft {
  amountIdr: number
  date: string
  fromEnvelopeId: string | null
  toEnvelopeId: string | null
  note?: string
}
export interface BudgetRecord { monthKey: string; expenseCategoryId: string; limitAmountIdr: number }
export interface BudgetStatus extends BudgetRecord { spentAmountIdr: number; remainingAmountIdr: number; utilizationPercent: number | null }
