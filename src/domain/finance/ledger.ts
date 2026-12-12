import { assertIdr, monthKeyForDate, safeAdd, safeSum } from './validation'
import type { FinanceAllocation, FinanceEnvelope, FinanceIncomeSource, FinanceSnapshotInput, FinanceTransaction } from './types'

export interface FinancialSnapshot {
  totalRecordedBalanceIdr: number
  unallocatedBalanceIdr: number
  envelopeBalances: Record<string, number>
  totalIncomeIdr: number
  totalExpensesIdr: number
  netCashFlowIdr: number
  expectedIncomeIdr: number
  reconciliationNetIdr: number
}

export function calculateFinancialSnapshot(input: FinanceSnapshotInput, monthKey?: string): FinancialSnapshot {
  assertIdr(input.startingBalanceIdr, 'Starting balance', true)
  const envelopeIds = new Set(input.envelopes.map(({ id }) => id))
  const balances = Object.fromEntries(input.envelopes.map(({ id }) => [id, 0])) as Record<string, number>
  for (const allocation of input.allocations) {
    assertIdr(allocation.amountIdr, 'Transfer amount')
    if (allocation.fromEnvelopeId !== null && !envelopeIds.has(allocation.fromEnvelopeId)) throw new Error('A transfer references an unknown source envelope.')
    if (allocation.toEnvelopeId !== null && !envelopeIds.has(allocation.toEnvelopeId)) throw new Error('A transfer references an unknown destination envelope.')
    if (allocation.fromEnvelopeId) balances[allocation.fromEnvelopeId] = safeAdd(balances[allocation.fromEnvelopeId]!, -allocation.amountIdr, 'Envelope balance')
    if (allocation.toEnvelopeId) balances[allocation.toEnvelopeId] = safeAdd(balances[allocation.toEnvelopeId]!, allocation.amountIdr, 'Envelope balance')
  }
  for (const transaction of input.transactions) {
    assertIdr(transaction.amountIdr, 'Transaction amount')
    if (transaction.type === 'expense' && transaction.sourceEnvelopeId) {
      if (!envelopeIds.has(transaction.sourceEnvelopeId)) throw new Error('An expense references an unknown source envelope.')
      balances[transaction.sourceEnvelopeId] = safeAdd(balances[transaction.sourceEnvelopeId]!, -transaction.amountIdr, 'Envelope balance')
    }
  }
  const totalRecordedBalanceIdr = safeSum([
    input.startingBalanceIdr,
    ...input.transactions.filter((transaction) => transaction.type === 'income' && transaction.incomeStatus === 'confirmed').map(({ amountIdr }) => amountIdr),
    ...input.transactions.filter(({ type }) => type === 'expense').map(({ amountIdr }) => -amountIdr),
  ], 'Total recorded balance')
  const envelopeTotal = safeSum(Object.values(balances), 'Total envelope balance')
  const unallocatedBalanceIdr = safeAdd(totalRecordedBalanceIdr, -envelopeTotal, 'Unallocated balance')
  const inMonth = (transaction: FinanceTransaction) => monthKey === undefined || transaction.monthKey === monthKey
  const operatingIncome = safeSum(input.transactions.filter((transaction) => inMonth(transaction) && transaction.type === 'income' && transaction.incomeStatus === 'confirmed' && !transaction.isReconciliation).map(({ amountIdr }) => amountIdr), 'Operating income')
  const operatingExpenses = safeSum(input.transactions.filter((transaction) => inMonth(transaction) && transaction.type === 'expense' && !transaction.isReconciliation).map(({ amountIdr }) => amountIdr), 'Operating expenses')
  return {
    totalRecordedBalanceIdr,
    unallocatedBalanceIdr,
    envelopeBalances: balances,
    totalIncomeIdr: operatingIncome,
    totalExpensesIdr: operatingExpenses,
    netCashFlowIdr: safeAdd(operatingIncome, -operatingExpenses, 'Net cash flow'),
    expectedIncomeIdr: safeSum(input.transactions.filter((transaction) => inMonth(transaction) && transaction.type === 'income' && transaction.incomeStatus === 'expected' && !transaction.isReconciliation).map(({ amountIdr }) => amountIdr), 'Expected income'),
    reconciliationNetIdr: safeSum(input.transactions.filter((transaction) => inMonth(transaction) && transaction.isReconciliation).map(({ amountIdr, type }) => type === 'income' ? amountIdr : -amountIdr), 'Reconciliation total'),
  }
}

export function assertEnvelopeBalancesNonNegative(snapshot: FinancialSnapshot): void {
  for (const [id, balance] of Object.entries(snapshot.envelopeBalances)) if (balance < 0) throw new Error(`This change would make envelope ${id} negative.`)
}

export function assertConservation(snapshot: FinancialSnapshot): boolean {
  return safeAdd(snapshot.unallocatedBalanceIdr, safeSum(Object.values(snapshot.envelopeBalances), 'Envelope balance sum'), 'Balance conservation') === snapshot.totalRecordedBalanceIdr
}

export function createSnapshotInput(startingBalanceIdr: number, transactions: readonly FinanceTransaction[], envelopes: readonly FinanceEnvelope[], allocations: readonly FinanceAllocation[]): FinanceSnapshotInput {
  return { startingBalanceIdr, transactions, envelopes, allocations }
}

export function calculateShortfall(unallocatedBalanceIdr: number): number { return Math.max(0, -unallocatedBalanceIdr) }

export function totalEnvelopeBalances(snapshot: FinancialSnapshot): number { return safeSum(Object.values(snapshot.envelopeBalances), 'Total envelope balance') }

export function deriveMonthKey(date: string): string { return monthKeyForDate(date) }

export function incomeBySource(transactions: readonly FinanceTransaction[], sources: readonly FinanceIncomeSource[], monthKey: string): Record<string, number> {
  const result: Record<string, number> = {}
  for (const transaction of transactions) {
    if (transaction.type !== 'income' || transaction.incomeStatus !== 'confirmed' || transaction.isReconciliation || transaction.monthKey !== monthKey || !transaction.incomeSourceId) continue
    result[transaction.incomeSourceId] = safeAdd(result[transaction.incomeSourceId] ?? 0, transaction.amountIdr, 'Income source total')
  }
  for (const source of sources) result[source.id] ??= 0
  return result
}

export function expenseByCategory(transactions: readonly FinanceTransaction[], monthKey: string): Record<string, number> {
  const result: Record<string, number> = {}
  for (const transaction of transactions) {
    if (transaction.type !== 'expense' || transaction.isReconciliation || transaction.monthKey !== monthKey || !transaction.expenseCategoryId) continue
    result[transaction.expenseCategoryId] = safeAdd(result[transaction.expenseCategoryId] ?? 0, transaction.amountIdr, 'Expense category total')
  }
  return result
}

export function isBalanceConserved(snapshot: FinancialSnapshot): boolean { return assertConservation(snapshot) }

export type { FinanceEnvelope }
