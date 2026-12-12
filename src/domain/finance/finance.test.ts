import { describe, expect, it } from 'vitest'
import { calculateBudgetStatuses, copyPreviousMonthBudgets, validateBudgetLimit } from './budgetCalculations'
import { createBudgetIdentity, validateEnvelopeTransfer } from './envelopeCalculations'
import { assertConservation, assertEnvelopeBalancesNonNegative, calculateFinancialSnapshot, calculateShortfall, deriveMonthKey, expenseByCategory, incomeBySource, isBalanceConserved, totalEnvelopeBalances } from './ledger'
import { calculateOjolEarnings } from './ojolCalculations'
import { calculateReconciliationDelta, createReconciliationTransaction, reconciliationHistory } from './reconciliation'
import { balanceAfterTransaction, calculateExpenseAvailableBalance, confirmExpectedIncome, removeTransactionEffect, signedAmount, simulateTransaction, UnallocatedShortfallConfirmationRequired, updateTransactionMonth, validateProposedTransaction, validateTransaction, validateTransactionDeletion } from './transactionCalculations'
import { assertIdr, assertMonthKey, assertTransferPath, monthKeyForDate, safeAdd, safeSum } from './validation'
import type { BudgetRecord, FinanceAllocation, FinanceEnvelope, FinanceIncomeSource, FinanceSnapshotInput, FinanceTransaction } from './types'

const envelopes: FinanceEnvelope[] = [
  { id: 'living', name: 'Living Fund', isArchived: false, targetAmountIdr: null }, { id: 'emergency', name: 'Emergency Fund', isArchived: false, targetAmountIdr: null },
  { id: 'freedom', name: 'Freedom Fund', isArchived: false, targetAmountIdr: 1_000_000 }, { id: 'archived', name: 'Old envelope', isArchived: true, targetAmountIdr: null },
]
const sources: FinanceIncomeSource[] = [{ id: 'ojol', name: 'Renamed Ojol', systemKey: 'ojol' }, { id: 'kip', name: 'KIP', systemKey: 'kip' }, { id: 'custom', name: 'Custom', systemKey: null }]
function transaction(id: string, value: Partial<FinanceTransaction> = {}): FinanceTransaction {
  return { id, type: 'expense', amountIdr: 100, date: '2026-12-10', monthKey: '2026-12', description: id, notes: '', incomeStatus: null, incomeSourceId: null, expenseCategoryId: 'food', sourceEnvelopeId: null, isOjolOperational: false, isReconciliation: false, ...value }
}
const allocation = (id: string, amountIdr: number, fromEnvelopeId: string | null, toEnvelopeId: string | null): FinanceAllocation => ({ id, amountIdr, date: '2026-12-10', monthKey: '2026-12', fromEnvelopeId, toEnvelopeId, note: '' })
const input = (startingBalanceIdr = 0, transactions: FinanceTransaction[] = [], allocations: FinanceAllocation[] = []): FinanceSnapshotInput => ({ startingBalanceIdr, transactions, envelopes, allocations })

describe('integer IDR and calendar validation', () => {
  it('accepts safe positive and allowed zero values, rejecting all invalid money inputs', () => {
    expect(assertIdr(10)).toBe(10); expect(assertIdr(0, 'Limit', true)).toBe(0); expect(assertIdr(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER)
    for (const value of [-1, 0, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) expect(() => assertIdr(value)).toThrow()
    for (const value of [-1, 0.5, Number.NaN, Number.NEGATIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) expect(() => assertIdr(value, 'Budget', true)).toThrow()
  })
  it('guards safe integer sums and validates month/date keys', () => {
    expect(safeAdd(4, 5)).toBe(9); expect(safeSum([])).toBe(0); expect(safeSum([1, 2, 3])).toBe(6)
    expect(() => safeAdd(Number.MAX_SAFE_INTEGER, 1)).toThrow(/safe integer range/); expect(() => safeSum([Number.MAX_SAFE_INTEGER, 1])).toThrow(/safe integer range/)
    expect(assertMonthKey('2026-12')).toBe('2026-12'); expect(() => assertMonthKey('2026-13')).toThrow()
    expect(monthKeyForDate('2024-02-29')).toBe('2024-02'); expect(() => monthKeyForDate('2026-02-30')).toThrow(/calendar date/); expect(() => monthKeyForDate('2026-2-01')).toThrow(/YYYY-MM-DD/)
    expect(deriveMonthKey('2026-04-01')).toBe('2026-04')
  })
  it('rejects invalid transfer paths', () => {
    expect(() => assertTransferPath(null, null)).toThrow(/source or destination/); expect(() => assertTransferPath('living', 'living')).toThrow(/different destination/)
    expect(() => assertTransferPath(null, 'living')).not.toThrow(); expect(() => assertTransferPath('living', null)).not.toThrow(); expect(() => assertTransferPath('living', 'freedom')).not.toThrow()
  })
})

describe('ledger math, A1 funding and conservation', () => {
  it('keeps starting balance out of income and expected income out of actual balances', () => {
    const snapshot = calculateFinancialSnapshot(input(2_000_000, [
      transaction('expected', { type: 'income', amountIdr: 500_000, incomeStatus: 'expected', incomeSourceId: 'ojol' }),
    ]), '2026-12')
    expect(snapshot).toMatchObject({ totalRecordedBalanceIdr: 2_000_000, unallocatedBalanceIdr: 2_000_000, totalIncomeIdr: 0, totalExpensesIdr: 0, netCashFlowIdr: 0, expectedIncomeIdr: 500_000 })
  })
  it('tracks confirmed income, expenses, transfers and reconciliation separately in monthly metrics', () => {
    const tx = [transaction('confirmed', { type: 'income', amountIdr: 50_000, incomeStatus: 'confirmed', incomeSourceId: 'ojol' }), transaction('expected', { type: 'income', amountIdr: 40_000, incomeStatus: 'expected', incomeSourceId: 'ojol' }), transaction('expense', { amountIdr: 10_000 }), transaction('rec-income', { type: 'income', amountIdr: 3_000, incomeStatus: 'confirmed', isReconciliation: true }), transaction('other-month', { type: 'expense', monthKey: '2026-11' })]
    const month = calculateFinancialSnapshot(input(100_000, tx, [allocation('move', 20_000, null, 'freedom')]), '2026-12')
    expect(month).toMatchObject({ totalRecordedBalanceIdr: 142_900, unallocatedBalanceIdr: 122_900, totalIncomeIdr: 50_000, totalExpensesIdr: 10_000, netCashFlowIdr: 40_000, expectedIncomeIdr: 40_000, reconciliationNetIdr: 3_000 })
    const all = calculateFinancialSnapshot(input(100_000, tx))
    expect(all.totalExpensesIdr).toBe(10_100)
  })
  it('permits A1 unallocated shortfalls while envelope spending stays non-negative', () => {
    const start = calculateFinancialSnapshot(input(10_000))
    const small = calculateFinancialSnapshot(input(10_000, [transaction('small', { amountIdr: 4_000 })]))
    const exact = calculateFinancialSnapshot(input(10_000, [transaction('exact', { amountIdr: 10_000 })]))
    const short = calculateFinancialSnapshot(input(10_000, [transaction('short', { amountIdr: 15_000 })]))
    const funded = calculateFinancialSnapshot(input(0, [transaction('funded', { amountIdr: 500, sourceEnvelopeId: 'living' })], [allocation('in', 800, null, 'living')]))
    expect(start.unallocatedBalanceIdr).toBe(10_000); expect(small.unallocatedBalanceIdr).toBe(6_000); expect(exact.unallocatedBalanceIdr).toBe(0); expect(short.unallocatedBalanceIdr).toBe(-5_000)
    expect(calculateShortfall(short.unallocatedBalanceIdr)).toBe(5_000); expect(calculateShortfall(start.unallocatedBalanceIdr)).toBe(0)
    expect(funded.envelopeBalances.living).toBe(300); expect(assertConservation(short)).toBe(true); expect(isBalanceConserved(funded)).toBe(true)
    expect(() => assertEnvelopeBalancesNonNegative(funded)).not.toThrow()
    const overdraw = calculateFinancialSnapshot(input(0, [transaction('overdraw', { amountIdr: 2, sourceEnvelopeId: 'living' })], [allocation('tiny', 1, null, 'living')]))
    expect(() => assertEnvelopeBalancesNonNegative(overdraw)).toThrow(/negative/)
  })
  it('rejects unsafe starting totals and broken envelope references', () => {
    expect(() => calculateFinancialSnapshot(input(-1))).toThrow(/Starting balance/)
    expect(() => calculateFinancialSnapshot(input(Number.MAX_SAFE_INTEGER, [transaction('overflow', { type: 'income', incomeStatus: 'confirmed', amountIdr: 1 })]))).toThrow(/safe integer range/)
    expect(() => calculateFinancialSnapshot(input(0, [], [allocation('unknown', 10, 'missing', null)]))).toThrow(/unknown source/)
    expect(() => calculateFinancialSnapshot(input(0, [], [allocation('unknown', 10, null, 'missing')]))).toThrow(/unknown destination/)
    expect(() => calculateFinancialSnapshot(input(0, [transaction('unknown-expense', { sourceEnvelopeId: 'missing' })]))).toThrow(/unknown source envelope/)
  })
  it('builds monthly source and category reports without reconciliation rows', () => {
    const tx = [transaction('i', { type: 'income', incomeStatus: 'confirmed', incomeSourceId: 'ojol', amountIdr: 50 }), transaction('rec', { type: 'income', incomeStatus: 'confirmed', incomeSourceId: 'ojol', amountIdr: 200, isReconciliation: true }), transaction('e', { amountIdr: 30 }), transaction('e2', { amountIdr: 20, expenseCategoryId: null }), transaction('old', { type: 'income', incomeStatus: 'confirmed', incomeSourceId: 'ojol', monthKey: '2026-11' })]
    expect(incomeBySource(tx, sources, '2026-12')).toEqual({ ojol: 50, kip: 0, custom: 0 })
    expect(expenseByCategory(tx, '2026-12')).toEqual({ food: 30 })
    const snapshot = calculateFinancialSnapshot(input(100, tx))
    expect(totalEnvelopeBalances(snapshot)).toBe(0)
  })
})

describe('envelope transfer validation', () => {
  it('supports all transfer types, including transfers beyond an Unallocated shortfall', () => {
    const starting = input(0, [transaction('income', { type: 'income', amountIdr: 900_000, incomeStatus: 'confirmed' }), transaction('shortfall', { amountIdr: 500_000 })], [allocation('living-fund', 500_000, null, 'living')])
    const move = validateEnvelopeTransfer(starting, { amountIdr: 200_000, date: '2026-12-10', fromEnvelopeId: 'living', toEnvelopeId: null })
    const final = calculateFinancialSnapshot({ ...starting, allocations: [...starting.allocations, move] })
    expect(final).toMatchObject({ totalRecordedBalanceIdr: 400_000, unallocatedBalanceIdr: 100_000 }); expect(final.envelopeBalances.living).toBe(300_000); expect(assertConservation(final)).toBe(true)
    const fromFree = validateEnvelopeTransfer(input(1_000), { amountIdr: 500, date: '2026-12-10', fromEnvelopeId: null, toEnvelopeId: 'freedom' })
    expect(fromFree.toEnvelopeId).toBe('freedom')
    const envelopeMove = validateEnvelopeTransfer(input(0, [], [allocation('seed', 1_000, null, 'living')]), { amountIdr: 300, date: '2026-12-10', fromEnvelopeId: 'living', toEnvelopeId: 'emergency' })
    expect(envelopeMove.fromEnvelopeId).toBe('living')
    const returnTransfer = validateEnvelopeTransfer(input(0, [], [allocation('seed2', 1_000, null, 'emergency')]), { amountIdr: 1_000, date: '2026-12-10', fromEnvelopeId: 'emergency', toEnvelopeId: null })
    expect(returnTransfer.amountIdr).toBe(1_000)
  })
  it('blocks invalid, unavailable, and overdrawn transfer requests', () => {
    const base = input(0, [transaction('short', { amountIdr: 1 })])
    expect(() => validateEnvelopeTransfer(base, { amountIdr: 1, date: '2026-12-10', fromEnvelopeId: null, toEnvelopeId: 'living' })).toThrow(/negative/)
    expect(() => validateEnvelopeTransfer(input(10), { amountIdr: 11, date: '2026-12-10', fromEnvelopeId: null, toEnvelopeId: 'living' })).toThrow(/cannot exceed/)
    expect(() => validateEnvelopeTransfer(input(), { amountIdr: 1, date: '2026-12-10', fromEnvelopeId: 'living', toEnvelopeId: null })).toThrow(/source envelope balance/)
    expect(() => validateEnvelopeTransfer(input(10), { amountIdr: 1, date: '2026-12-10', fromEnvelopeId: null, toEnvelopeId: null })).toThrow(/source or destination/)
    expect(() => validateEnvelopeTransfer(input(10), { amountIdr: 1, date: '2026-12-10', fromEnvelopeId: 'living', toEnvelopeId: 'living' })).toThrow(/different destination/)
    expect(() => validateEnvelopeTransfer(input(10), { amountIdr: 1, date: '2026-12-10', fromEnvelopeId: 'missing', toEnvelopeId: null })).toThrow(/active source/)
    expect(() => validateEnvelopeTransfer(input(10), { amountIdr: 1, date: '2026-12-10', fromEnvelopeId: null, toEnvelopeId: 'archived' })).toThrow(/active destination/)
    expect(() => createBudgetIdentity('2026-12', '')).toThrow(/category/)
    expect(createBudgetIdentity('2026-12', 'food')).toBe('2026-12:food')
  })
})

describe('transaction validation and income guards', () => {
  const incomeDraft = { ...transaction('draft', { type: 'income', incomeStatus: 'confirmed', incomeSourceId: 'ojol', expenseCategoryId: null, isOjolOperational: null }), isReconciliation: false }
  const expenseDraft = { ...transaction('draft'), isReconciliation: false }
  it('validates required type fields and confirms expected income once', () => {
    expect(() => validateTransaction(incomeDraft)).not.toThrow(); expect(() => validateTransaction(expenseDraft)).not.toThrow()
    expect(() => validateTransaction({ ...incomeDraft, monthKey: '2026-11' })).toThrow(/match its date/)
    expect(() => validateTransaction({ ...incomeDraft, description: ' ' })).toThrow(/Description/)
    expect(() => validateTransaction({ ...incomeDraft, incomeStatus: null })).toThrow(/confirmed or expected/)
    expect(() => validateTransaction({ ...incomeDraft, incomeSourceId: null })).toThrow(/income source/)
    expect(() => validateTransaction({ ...incomeDraft, expenseCategoryId: 'food' })).toThrow(/expense-only fields/)
    expect(() => validateTransaction({ ...expenseDraft, incomeStatus: 'confirmed' })).toThrow(/income-only fields/)
    expect(() => validateTransaction({ ...expenseDraft, expenseCategoryId: null })).toThrow(/expense category/)
    expect(() => validateTransaction({ ...expenseDraft, isOjolOperational: null })).toThrow(/Ojol operational/)
    const expected = transaction('expected', { type: 'income', incomeStatus: 'expected', incomeSourceId: 'ojol', expenseCategoryId: null, isOjolOperational: null })
    expect(confirmExpectedIncome(expected).incomeStatus).toBe('confirmed')
    expect(() => confirmExpectedIncome(transaction('bad'))).toThrow(/Only expected income/)
    expect(() => confirmExpectedIncome(transaction('bad-expected', { type: 'income', incomeStatus: 'expected', isReconciliation: true }))).toThrow(/Only expected income/)
  })
  it('validates replacement effects before mutation and preserves IDR balance math', () => {
    const original = transaction('old', { type: 'income', incomeStatus: 'confirmed', incomeSourceId: 'ojol', expenseCategoryId: null, isOjolOperational: null, amountIdr: 200 })
    const state = input(100, [original, transaction('use', { amountIdr: 250 })])
    expect(() => validateProposedTransaction(state, { ...incomeDraft, amountIdr: 150 }, 'old')).not.toThrow()
    expect(() => validateProposedTransaction(state, incomeDraft)).not.toThrow()
    expect(() => validateProposedTransaction(state, { ...incomeDraft, amountIdr: 50 }, 'old')).toThrow(UnallocatedShortfallConfirmationRequired)
    expect(() => validateProposedTransaction(state, { ...incomeDraft, amountIdr: 50 }, 'old', 101)).toThrow(UnallocatedShortfallConfirmationRequired)
    expect(() => validateProposedTransaction(state, { ...incomeDraft, amountIdr: 50 }, 'old', 100)).not.toThrow()
    const reverted = { ...original, incomeStatus: 'expected' as const }
    expect(() => validateProposedTransaction(state, reverted, 'old')).toThrow(UnallocatedShortfallConfirmationRequired)
    expect(() => validateProposedTransaction(state, reverted, 'old', 150)).not.toThrow()
    expect(() => validateTransactionDeletion(state, 'old')).toThrow(UnallocatedShortfallConfirmationRequired)
    expect(() => validateTransactionDeletion(state, 'old', 150)).not.toThrow()
    expect(() => validateTransactionDeletion(state, 'missing')).toThrow(/no longer exists/)
    expect(() => validateProposedTransaction(state, { ...incomeDraft, amountIdr: 300 }, 'missing')).toThrow(/no longer exists/)
    expect(() => validateProposedTransaction(input(0, [], [allocation('seed', 100, null, 'living')]), { ...expenseDraft, amountIdr: 101, sourceEnvelopeId: 'living' })).toThrow(/negative/)
    expect(calculateExpenseAvailableBalance(-20, null)).toBe(-20); expect(calculateExpenseAvailableBalance(-20, 5)).toBe(5)
    expect(signedAmount(original)).toBe(200); expect(balanceAfterTransaction(10, transaction('expense', { amountIdr: 3 }))).toBe(7)
    expect(updateTransactionMonth({ ...expenseDraft, date: '2026-11-01' }).monthKey).toBe('2026-11')
    expect(simulateTransaction(input(10), transaction('new', { type: 'income', amountIdr: 20, incomeStatus: 'confirmed' })).totalRecordedBalanceIdr).toBe(30)
    expect(removeTransactionEffect(input(10, [original]), 'old').transactions).toHaveLength(0)
    expect(() => removeTransactionEffect(input(), 'old')).toThrow(/no longer exists/)
  })
})

describe('Ojol calculations', () => {
  it('uses stable Ojol identity, confirmed income and explicitly tagged expenses only', () => {
    const tx = [
      transaction('confirmed', { type: 'income', amountIdr: 500, incomeStatus: 'confirmed', incomeSourceId: 'ojol' }), transaction('expected', { type: 'income', amountIdr: 100, incomeStatus: 'expected', incomeSourceId: 'ojol' }),
      transaction('no-source', { type: 'income', amountIdr: 1, incomeStatus: 'confirmed', incomeSourceId: null }),
      transaction('kip', { type: 'income', amountIdr: 900, incomeStatus: 'confirmed', incomeSourceId: 'kip' }), transaction('op', { amountIdr: 80, isOjolOperational: true }), transaction('fuel-personal', { amountIdr: 40, isOjolOperational: false }),
      transaction('recon', { type: 'income', amountIdr: 200, incomeStatus: 'confirmed', incomeSourceId: 'ojol', isReconciliation: true }), transaction('op-rec', { amountIdr: 5, isOjolOperational: true, isReconciliation: true }), transaction('old', { type: 'income', incomeStatus: 'confirmed', incomeSourceId: 'ojol', monthKey: '2026-11', date: '2026-11-30' }),
    ]
    expect(calculateOjolEarnings(tx, sources, { monthKey: '2026-12' })).toEqual({ confirmedIncomeIdr: 500, expectedIncomeIdr: 100, operationalExpensesIdr: 80, netEarningsIdr: 420 })
    expect(calculateOjolEarnings(tx, sources, { startDate: '2026-12-10', endDate: '2026-12-10' }).confirmedIncomeIdr).toBe(500)
    expect(calculateOjolEarnings(tx, [], {}).netEarningsIdr).toBe(-80)
  })
})

describe('reconciliation and budgets', () => {
  it('creates positive, negative and envelope-funded reconciliation adjustments', () => {
    const base = input(1_000)
    expect(calculateReconciliationDelta(base, 1_200)).toBe(200)
    expect(createReconciliationTransaction(base, 1_200, '2026-12-10', 'Found cash')).toMatchObject({ type: 'income', amountIdr: 200, incomeStatus: 'confirmed', isReconciliation: true })
    expect(createReconciliationTransaction(base, 1_000, '2026-12-10', 'No difference')).toBeNull()
    expect(() => createReconciliationTransaction(base, 800, '2026-12-10', '')).toThrow(/note/)
    expect(createReconciliationTransaction(base, 800, '2026-12-10', 'Counted less')).toMatchObject({ type: 'expense', amountIdr: 200, sourceEnvelopeId: null, expenseCategoryId: null })
    const allocated = input(1_000, [], [allocation('fund', 500, null, 'living')])
    expect(createReconciliationTransaction(allocated, 900, '2026-12-10', 'Counted less', 'living')?.sourceEnvelopeId).toBe('living')
    expect(() => createReconciliationTransaction(allocated, 400, '2026-12-10', 'Counted less', 'living')).toThrow(/enough available/)
    const history = [transaction('r1', { type: 'income', incomeStatus: 'confirmed', isReconciliation: true }), transaction('normal')]
    expect(reconciliationHistory(history).map(({ id }) => id)).toEqual(['r1'])
  })
  it('calculates budget states safely and copies only missing target categories', () => {
    const budgets: BudgetRecord[] = [{ monthKey: '2026-12', expenseCategoryId: 'food', limitAmountIdr: 0 }, { monthKey: '2026-12', expenseCategoryId: 'fuel', limitAmountIdr: 100 }, { monthKey: '2026-11', expenseCategoryId: 'food', limitAmountIdr: 999 }]
    const tx = [transaction('expense', { amountIdr: 100, expenseCategoryId: 'fuel' }), transaction('over', { amountIdr: 50, expenseCategoryId: 'fuel' }), transaction('rec', { amountIdr: 80, expenseCategoryId: 'fuel', isReconciliation: true }), transaction('next-month', { monthKey: '2026-11', amountIdr: 10, expenseCategoryId: 'food' })]
    expect(calculateBudgetStatuses(budgets, tx, '2026-12')).toEqual([
      { ...budgets[0], spentAmountIdr: 0, remainingAmountIdr: 0, utilizationPercent: null },
      { ...budgets[1], spentAmountIdr: 150, remainingAmountIdr: -50, utilizationPercent: 150 },
    ])
    expect(validateBudgetLimit(0)).toBe(0); expect(() => validateBudgetLimit(-1)).toThrow(/non-negative/)
    const copied = copyPreviousMonthBudgets([budgets[0]!, budgets[1]!], [{ monthKey: '2027-01', expenseCategoryId: 'food', limitAmountIdr: 700 }], '2027-01')
    expect(copied).toEqual({ copied: [{ ...budgets[1], monthKey: '2027-01' }], skippedCategoryIds: ['food'] })
    expect(copyPreviousMonthBudgets([], [], '2027-01')).toEqual({ copied: [], skippedCategoryIds: [] })
  })
})
