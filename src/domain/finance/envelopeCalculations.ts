import { assertIdr, assertMonthKey, assertTransferPath, monthKeyForDate } from './validation'
import { assertEnvelopeBalancesNonNegative, calculateFinancialSnapshot } from './ledger'
import type { EnvelopeTransferDraft, FinanceAllocation, FinanceSnapshotInput } from './types'

export function validateEnvelopeTransfer(input: FinanceSnapshotInput, draft: EnvelopeTransferDraft): FinanceAllocation {
  assertIdr(draft.amountIdr, 'Transfer amount')
  assertTransferPath(draft.fromEnvelopeId, draft.toEnvelopeId)
  const monthKey = monthKeyForDate(draft.date)
  if (draft.fromEnvelopeId !== null && !input.envelopes.some((envelope) => envelope.id === draft.fromEnvelopeId && !envelope.isArchived)) throw new Error('Choose an active source envelope.')
  if (draft.toEnvelopeId !== null && !input.envelopes.some((envelope) => envelope.id === draft.toEnvelopeId && !envelope.isArchived)) throw new Error('Choose an active destination envelope.')
  const current = calculateFinancialSnapshot(input)
  if (draft.fromEnvelopeId === null) {
    if (current.unallocatedBalanceIdr < 0) throw new Error('Transfer from Unallocated is unavailable while Unallocated is negative.')
    if (draft.amountIdr > current.unallocatedBalanceIdr) throw new Error('Transfer cannot exceed the current Unallocated balance.')
  } else if (current.envelopeBalances[draft.fromEnvelopeId]! < draft.amountIdr) {
    throw new Error('Transfer cannot exceed the source envelope balance.')
  }
  const allocation: FinanceAllocation = { id: '__new__', amountIdr: draft.amountIdr, date: draft.date, monthKey, fromEnvelopeId: draft.fromEnvelopeId, toEnvelopeId: draft.toEnvelopeId, note: draft.note?.trim() ?? '' }
  const next = calculateFinancialSnapshot({ ...input, allocations: [...input.allocations, allocation] })
  assertEnvelopeBalancesNonNegative(next)
  return allocation
}

export function createBudgetIdentity(monthKey: string, expenseCategoryId: string): string {
  assertMonthKey(monthKey)
  if (!expenseCategoryId) throw new Error('Choose an expense category for the budget.')
  return `${monthKey}:${expenseCategoryId}`
}
