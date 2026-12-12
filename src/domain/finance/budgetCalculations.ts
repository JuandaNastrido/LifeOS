import { assertIdr, assertMonthKey, safeAdd, safeSum } from './validation'
import type { BudgetRecord, BudgetStatus, FinanceTransaction } from './types'

export function calculateBudgetStatuses(budgets: readonly BudgetRecord[], transactions: readonly FinanceTransaction[], monthKey: string): BudgetStatus[] {
  assertMonthKey(monthKey)
  return budgets.filter((budget) => budget.monthKey === monthKey).map((budget) => {
    assertIdr(budget.limitAmountIdr, 'Budget limit', true)
    const spentAmountIdr = safeSum(transactions.filter((transaction) => transaction.type === 'expense' && !transaction.isReconciliation && transaction.monthKey === monthKey && transaction.expenseCategoryId === budget.expenseCategoryId).map(({ amountIdr }) => amountIdr), 'Budget spending')
    return { ...budget, spentAmountIdr, remainingAmountIdr: safeAdd(budget.limitAmountIdr, -spentAmountIdr, 'Budget remaining'), utilizationPercent: budget.limitAmountIdr === 0 ? null : (spentAmountIdr / budget.limitAmountIdr) * 100 }
  })
}

export function validateBudgetLimit(value: number): number { return assertIdr(value, 'Budget limit', true) }

export function copyPreviousMonthBudgets(source: readonly BudgetRecord[], existingTarget: readonly BudgetRecord[], targetMonth: string): { copied: BudgetRecord[]; skippedCategoryIds: string[] } {
  assertMonthKey(targetMonth)
  const present = new Set(existingTarget.filter((budget) => budget.monthKey === targetMonth).map(({ expenseCategoryId }) => expenseCategoryId))
  const copied: BudgetRecord[] = []
  const skippedCategoryIds: string[] = []
  for (const budget of source) {
    if (present.has(budget.expenseCategoryId)) { skippedCategoryIds.push(budget.expenseCategoryId); continue }
    copied.push({ ...budget, monthKey: targetMonth })
  }
  return { copied, skippedCategoryIds }
}
