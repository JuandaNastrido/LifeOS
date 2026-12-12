import { assertIdr, monthKeyForDate, safeAdd } from './validation'
import { assertEnvelopeBalancesNonNegative, calculateFinancialSnapshot } from './ledger'
import type { FinanceAllocation, FinanceEnvelope, FinanceSnapshotInput, FinanceTransaction } from './types'

export interface TransactionDraft extends Omit<FinanceTransaction, 'id'> { id?: string }

export class UnallocatedShortfallConfirmationRequired extends Error {
  constructor(readonly resultingShortfallIdr: number) {
    super(`Confirm the resulting Unallocated shortfall of Rp ${new Intl.NumberFormat('id-ID').format(resultingShortfallIdr)}.`)
    this.name = 'UnallocatedShortfallConfirmationRequired'
  }
}

export function validateTransaction(draft: TransactionDraft): void {
  assertIdr(draft.amountIdr, 'Transaction amount')
  const monthKey = monthKeyForDate(draft.date)
  if (draft.monthKey !== monthKey) throw new Error('Transaction month must match its date.')
  if (!draft.description.trim()) throw new Error('Description is required.')
  if (draft.type === 'income') {
    if (draft.incomeStatus !== 'confirmed' && draft.incomeStatus !== 'expected') throw new Error('Choose whether income is confirmed or expected.')
    if (!draft.incomeSourceId && !draft.isReconciliation) throw new Error('Choose an income source.')
    if (draft.expenseCategoryId !== null || draft.sourceEnvelopeId !== null || draft.isOjolOperational !== null) throw new Error('Income cannot have expense-only fields.')
  } else {
    if (draft.incomeStatus !== null || draft.incomeSourceId !== null) throw new Error('Expense cannot have income-only fields.')
    if (!draft.expenseCategoryId && !draft.isReconciliation) throw new Error('Choose an expense category.')
    if (draft.isOjolOperational === null) throw new Error('Choose whether this expense is Ojol operational.')
  }
}

export function validateProposedTransaction(input: FinanceSnapshotInput, proposed: TransactionDraft, currentId?: string, confirmedShortfallIdr?: number): void {
  validateTransaction(proposed)
  const before = input.transactions
  const withoutOld = currentId ? before.filter(({ id }) => id !== currentId) : before
  if (currentId && withoutOld.length === before.length) throw new Error('Transaction no longer exists.')
  const transaction = { ...proposed, id: currentId ?? proposed.id ?? '__new__' }
  const after = [...withoutOld, transaction]
  const next = calculateFinancialSnapshot({ ...input, transactions: after })
  assertEnvelopeBalancesNonNegative(next)
  const old = currentId ? before.find(({ id }) => id === currentId) : undefined
  const reducesConfirmedIncome = old?.type === 'income' && old.incomeStatus === 'confirmed' && (
    transaction.type !== 'income' || transaction.incomeStatus !== 'confirmed' || transaction.amountIdr < old.amountIdr
  )
  if (reducesConfirmedIncome && next.unallocatedBalanceIdr < 0) {
    const resultingShortfallIdr = Math.abs(next.unallocatedBalanceIdr)
    if (confirmedShortfallIdr !== resultingShortfallIdr) throw new UnallocatedShortfallConfirmationRequired(resultingShortfallIdr)
  }
}

export function validateTransactionDeletion(input: FinanceSnapshotInput, id: string, confirmedShortfallIdr?: number): void {
  const old = input.transactions.find((transaction) => transaction.id === id)
  if (!old) throw new Error('Transaction no longer exists.')
  const next = calculateFinancialSnapshot({ ...input, transactions: input.transactions.filter((transaction) => transaction.id !== id) })
  assertEnvelopeBalancesNonNegative(next)
  if (old.type === 'income' && old.incomeStatus === 'confirmed' && next.unallocatedBalanceIdr < 0) {
    const resultingShortfallIdr = Math.abs(next.unallocatedBalanceIdr)
    if (confirmedShortfallIdr !== resultingShortfallIdr) throw new UnallocatedShortfallConfirmationRequired(resultingShortfallIdr)
  }
}

export function calculateExpenseAvailableBalance(unallocatedBalanceIdr: number, envelopeBalanceIdr: number | null): number {
  return envelopeBalanceIdr ?? unallocatedBalanceIdr
}

export function confirmExpectedIncome(transaction: FinanceTransaction): FinanceTransaction {
  if (transaction.type !== 'income' || transaction.incomeStatus !== 'expected' || transaction.isReconciliation) throw new Error('Only expected income can be confirmed.')
  return { ...transaction, incomeStatus: 'confirmed' }
}

export function removeTransactionEffect(input: FinanceSnapshotInput, id: string): FinanceSnapshotInput {
  if (!input.transactions.some((transaction) => transaction.id === id)) throw new Error('Transaction no longer exists.')
  return { ...input, transactions: input.transactions.filter((transaction) => transaction.id !== id) }
}

export function updateTransactionMonth(draft: Omit<TransactionDraft, 'monthKey'>): TransactionDraft {
  return { ...draft, monthKey: monthKeyForDate(draft.date) }
}

export function signedAmount(transaction: FinanceTransaction): number { return transaction.type === 'income' ? transaction.amountIdr : -transaction.amountIdr }

export function balanceAfterTransaction(current: number, transaction: FinanceTransaction): number { return safeAdd(current, signedAmount(transaction), 'Balance') }

export function simulateTransaction(input: FinanceSnapshotInput, transaction: FinanceTransaction): ReturnType<typeof calculateFinancialSnapshot> {
  return calculateFinancialSnapshot({ ...input, transactions: [...input.transactions, transaction] })
}

export type { FinanceAllocation, FinanceEnvelope }
