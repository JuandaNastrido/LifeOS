import { safeAdd, safeSum } from './validation'
import type { FinanceIncomeSource, FinanceTransaction } from './types'

export interface OjolSummary { confirmedIncomeIdr: number; expectedIncomeIdr: number; operationalExpensesIdr: number; netEarningsIdr: number }

export function calculateOjolEarnings(transactions: readonly FinanceTransaction[], sources: readonly FinanceIncomeSource[], filter?: { monthKey?: string; startDate?: string; endDate?: string }): OjolSummary {
  const ojolIds = new Set(sources.filter(({ systemKey }) => systemKey === 'ojol').map(({ id }) => id))
  const matchesDate = (transaction: FinanceTransaction) => (!filter?.monthKey || transaction.monthKey === filter.monthKey) && (!filter?.startDate || transaction.date >= filter.startDate) && (!filter?.endDate || transaction.date <= filter.endDate)
  const income = transactions.filter((transaction) => matchesDate(transaction) && transaction.type === 'income' && ojolIds.has(transaction.incomeSourceId ?? '') && !transaction.isReconciliation)
  const confirmedIncomeIdr = safeSum(income.filter(({ incomeStatus }) => incomeStatus === 'confirmed').map(({ amountIdr }) => amountIdr), 'Ojol income')
  const expectedIncomeIdr = safeSum(income.filter(({ incomeStatus }) => incomeStatus === 'expected').map(({ amountIdr }) => amountIdr), 'Expected Ojol income')
  const operationalExpensesIdr = safeSum(transactions.filter((transaction) => matchesDate(transaction) && transaction.type === 'expense' && transaction.isOjolOperational === true && !transaction.isReconciliation).map(({ amountIdr }) => amountIdr), 'Ojol operational expenses')
  return { confirmedIncomeIdr, expectedIncomeIdr, operationalExpensesIdr, netEarningsIdr: safeAdd(confirmedIncomeIdr, -operationalExpensesIdr, 'Ojol net earnings') }
}
