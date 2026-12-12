import { assertIdr, monthKeyForDate, safeAdd } from './validation'
import type { FinanceSnapshotInput, FinanceTransaction } from './types'
import { calculateFinancialSnapshot } from './ledger'

export function calculateReconciliationDelta(input: FinanceSnapshotInput, actualCountedBalanceIdr: number): number {
  assertIdr(actualCountedBalanceIdr, 'Counted balance', true)
  return safeAdd(actualCountedBalanceIdr, -calculateFinancialSnapshot(input).totalRecordedBalanceIdr, 'Reconciliation difference')
}

export function createReconciliationTransaction(input: FinanceSnapshotInput, actualCountedBalanceIdr: number, date: string, note: string, sourceEnvelopeId: string | null = null): Omit<FinanceTransaction, 'id'> | null {
  const delta = calculateReconciliationDelta(input, actualCountedBalanceIdr)
  if (delta === 0) return null
  if (!note.trim()) throw new Error('Add a note explaining this balance reconciliation.')
  const income = delta > 0
  const transaction: Omit<FinanceTransaction, 'id'> = {
    type: income ? 'income' : 'expense', amountIdr: Math.abs(delta), date, monthKey: monthKeyForDate(date), description: 'Balance reconciliation', notes: note.trim(),
    incomeStatus: income ? 'confirmed' : null, incomeSourceId: null, expenseCategoryId: null, sourceEnvelopeId: income ? null : sourceEnvelopeId, isOjolOperational: income ? null : false, isReconciliation: true,
  }
  if (!income) {
    const next = calculateFinancialSnapshot({ ...input, transactions: [...input.transactions, { ...transaction, id: '__reconciliation__' }] })
    if (sourceEnvelopeId && next.envelopeBalances[sourceEnvelopeId]! < 0) throw new Error('The selected envelope does not have enough available balance.')
  }
  return transaction
}

export function reconciliationHistory(transactions: readonly FinanceTransaction[]): FinanceTransaction[] { return transactions.filter(({ isReconciliation }) => isReconciliation).slice().sort((a, b) => b.date.localeCompare(a.date)) }
