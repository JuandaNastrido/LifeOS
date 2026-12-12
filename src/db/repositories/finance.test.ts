import { afterEach, describe, expect, it } from 'vitest'
import { LifeOSDatabase } from '../database'
import { calculateFinancialSnapshot } from '../../domain/finance/ledger'
import { archiveExpenseCategory, archiveFinancialEnvelope, archiveIncomeSource, confirmFinanceExpectedIncome, copyMonthlyBudgets, createBalanceReconciliation, createEnvelopeTransfer, deleteFinanceTransaction, deleteMonthlyBudget, saveExpenseCategory, saveFinanceTransaction, saveFinancialEnvelope, saveIncomeSource, saveMonthlyBudget, saveStartingBalance } from './finance'
import type { Transaction } from '../types'

const databases: LifeOSDatabase[] = []
async function fresh() { const database = new LifeOSDatabase(`lifeos-finance-repo-${crypto.randomUUID()}`); databases.push(database); await database.open(); return database }
afterEach(async () => Promise.all(databases.splice(0).map(async (database) => { database.close(); await database.delete() })))
function draft(date: string, overrides: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>> = {}): Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'> {
  return { type: 'income', amountIdr: 500, date, monthKey: date.slice(0, 7), description: 'Test record', notes: '', incomeStatus: 'confirmed', incomeSourceId: '', expenseCategoryId: null, sourceEnvelopeId: null, isOjolOperational: null, isReconciliation: false, ...overrides }
}

describe('financial repositories', () => {
  it('creates expected income, confirms the same record exactly once, and reports actual balances', async () => {
    const database = await fresh()
    const kip = (await database.incomeSources.toArray())[0]!
    const item = await saveFinanceTransaction(database, { ...draft('2026-12-10', { incomeStatus: 'expected', incomeSourceId: kip.id }), isReconciliation: false })
    expect(await database.transactions.count()).toBe(1)
    expect(await database.transactions.get(item.id)).toMatchObject({ incomeStatus: 'expected' })
    expect(await database.userSettings.get('default')).toMatchObject({ startingBalanceIdr: 0 })
    expect(await confirmFinanceExpectedIncome(database, item.id)).toMatchObject({ incomeStatus: 'confirmed' })
    await expect(confirmFinanceExpectedIncome(database, item.id)).rejects.toThrow(/Only expected income/)
    expect(await database.transactions.count()).toBe(1)
    const nextExpected = await saveFinanceTransaction(database, { ...draft('2026-12-11', { incomeStatus: 'expected', incomeSourceId: kip.id }), isReconciliation: false })
    await deleteFinanceTransaction(database, nextExpected.id)
    expect(await database.transactions.count()).toBe(1)
    const setting = await database.userSettings.get('default')
    expect(setting).toBeTruthy()
  })

  it('validates A1 expense sources atomically, permits unallocated shortfall, and guards confirmed income reduction/deletion', async () => {
    const database = await fresh()
    const settings = await database.userSettings.get('default')
    const source = (await database.incomeSources.toArray())[0]!
    const category = (await database.expenseCategories.toArray())[0]!
    const customCategory = await saveExpenseCategory(database, { name: 'Pets', sortOrder: 20, isEssentialDefault: false })
    expect(customCategory).toMatchObject({ isDefault: false, isEssentialDefault: false })
    const customEnvelope = await saveFinancialEnvelope(database, { name: 'Travel', targetAmountIdr: 20_000, sortOrder: 8 })
    expect(customEnvelope).toMatchObject({ slug: 'custom', isSpendableForFreedom: false, targetAmountIdr: 20_000 })
    const living = (await database.financialEnvelopes.toArray()).find(({ slug }) => slug === 'living')!
    await saveStartingBalance(database, 1_000)
    const income = await saveFinanceTransaction(database, { ...draft('2026-12-10', { incomeSourceId: source.id }), isReconciliation: false })
    await expect(saveStartingBalance(database, 900)).rejects.toThrow(/Confirm that you understand/)
    const shortfall = await saveFinanceTransaction(database, { ...draft('2026-12-10', { type: 'expense', amountIdr: 2_500, incomeStatus: null, incomeSourceId: null, expenseCategoryId: category.id, sourceEnvelopeId: null, isOjolOperational: false }), isReconciliation: false })
    expect(shortfall.amountIdr).toBe(2_500)
    expect(await database.transactions.count()).toBe(2)
    await expect(saveFinanceTransaction(database, { ...draft('2026-12-10', { type: 'expense', amountIdr: 100_000, incomeStatus: null, incomeSourceId: null, expenseCategoryId: category.id, sourceEnvelopeId: living.id, isOjolOperational: false }), isReconciliation: false })).rejects.toThrow(/negative/)
    await expect(deleteFinanceTransaction(database, income.id)).rejects.toMatchObject({ resultingShortfallIdr: 1_500 })
    expect(await database.transactions.get(income.id)).toBeTruthy()
    await deleteFinanceTransaction(database, income.id, 1_500)
    expect(await database.transactions.get(income.id)).toBeUndefined()
    expect(settings?.startingBalanceIdr).toBe(0)
  })

  it('requires and revalidates confirmation before confirmed-income reductions, reversion, and deletion create a shortfall', async () => {
    const database = await fresh()
    const source = (await database.incomeSources.toArray())[0]!
    const category = (await database.expenseCategories.toArray())[0]!
    await saveStartingBalance(database, 1_000)
    const income = await saveFinanceTransaction(database, { ...draft('2026-12-10', { amountIdr: 500, incomeSourceId: source.id }), isReconciliation: false })
    const expense = await saveFinanceTransaction(database, { ...draft('2026-12-10', { type: 'expense', amountIdr: 1_600, incomeStatus: null, incomeSourceId: null, expenseCategoryId: category.id, sourceEnvelopeId: null, isOjolOperational: false }), isReconciliation: false })

    const lower = { ...income, amountIdr: 400, updatedAt: income.updatedAt }
    await expect(saveFinanceTransaction(database, lower, income.id)).rejects.toMatchObject({ resultingShortfallIdr: 200 })
    expect(await database.transactions.get(income.id)).toMatchObject({ amountIdr: 500, incomeStatus: 'confirmed' })

    const interveningExpense = await saveFinanceTransaction(database, { ...draft('2026-12-10', { type: 'expense', amountIdr: 25, incomeStatus: null, incomeSourceId: null, expenseCategoryId: category.id, sourceEnvelopeId: null, isOjolOperational: false }), isReconciliation: false })
    // A stale preview must not authorize a different, current shortfall.
    await expect(saveFinanceTransaction(database, lower, income.id, 200)).rejects.toMatchObject({ resultingShortfallIdr: 225 })
    await saveFinanceTransaction(database, lower, income.id, 225)
    expect(await database.transactions.get(income.id)).toMatchObject({ amountIdr: 400, incomeStatus: 'confirmed' })

    const reverted = { ...lower, incomeStatus: 'expected' as const }
    await expect(saveFinanceTransaction(database, reverted, income.id)).rejects.toMatchObject({ resultingShortfallIdr: 625 })
    await saveFinanceTransaction(database, reverted, income.id, 625)
    expect(await database.transactions.get(income.id)).toMatchObject({ incomeStatus: 'expected' })

    const secondIncome = await saveFinanceTransaction(database, { ...draft('2026-12-11', { amountIdr: 250, incomeSourceId: source.id }), isReconciliation: false })
    await expect(deleteFinanceTransaction(database, secondIncome.id)).rejects.toMatchObject({ resultingShortfallIdr: 625 })
    expect(await database.transactions.get(secondIncome.id)).toBeTruthy()
    await deleteFinanceTransaction(database, secondIncome.id, 625)
    expect(await database.transactions.get(secondIncome.id)).toBeUndefined()

    const [settings, transactions, envelopes, allocations] = await Promise.all([database.userSettings.get('default'), database.transactions.toArray(), database.financialEnvelopes.toArray(), database.envelopeAllocations.toArray()])
    const final = calculateFinancialSnapshot({ startingBalanceIdr: settings!.startingBalanceIdr, transactions, envelopes, allocations })
    expect(final.unallocatedBalanceIdr).toBe(-625)
    expect(final.totalRecordedBalanceIdr).toBe(-625)
    expect(Object.values(final.envelopeBalances).every((balance) => balance >= 0)).toBe(true)
    expect(final.unallocatedBalanceIdr + Object.values(final.envelopeBalances).reduce((sum, balance) => sum + balance, 0)).toBe(final.totalRecordedBalanceIdr)
    expect(await database.transactions.get(expense.id)).toBeTruthy()
    expect(await database.transactions.get(interveningExpense.id)).toBeTruthy()
  })

  it('allows confirmed-income reductions that leave Unallocated non-negative without confirmation', async () => {
    const database = await fresh()
    const source = (await database.incomeSources.toArray())[0]!
    await saveStartingBalance(database, 1_000)
    const income = await saveFinanceTransaction(database, { ...draft('2026-12-10', { amountIdr: 500, incomeSourceId: source.id }), isReconciliation: false })
    const updated = await saveFinanceTransaction(database, { ...income, amountIdr: 250 }, income.id)
    expect(updated.amountIdr).toBe(250)
    expect((await database.userSettings.get('default'))?.startingBalanceIdr).toBe(1_000)
  })

  it('creates a transfer above shortfall and preserves total balance and source envelope funds', async () => {
    const database = await fresh()
    const setting = (await database.userSettings.get('default'))!
    await database.userSettings.put({ ...setting, startingBalanceIdr: 0 })
    const ojol = (await database.incomeSources.toArray()).find(({ systemKey }) => systemKey === 'ojol')!
    const category = (await database.expenseCategories.toArray())[0]!
    const living = (await database.financialEnvelopes.toArray()).find(({ slug }) => slug === 'living')!
    await saveFinanceTransaction(database, { ...draft('2026-12-10', { amountIdr: 900_000, incomeSourceId: ojol.id }), isReconciliation: false })
    await createEnvelopeTransfer(database, { amountIdr: 500_000, date: '2026-12-10', fromEnvelopeId: null, toEnvelopeId: living.id })
    await saveFinanceTransaction(database, { ...draft('2026-12-10', { type: 'expense', amountIdr: 500_000, incomeStatus: null, incomeSourceId: null, expenseCategoryId: category.id, sourceEnvelopeId: null, isOjolOperational: false }), isReconciliation: false })
    await createEnvelopeTransfer(database, { amountIdr: 200_000, date: '2026-12-10', fromEnvelopeId: living.id, toEnvelopeId: null })
    const [settings, transactions, envelopes, allocations] = await Promise.all([database.userSettings.get('default'), database.transactions.toArray(), database.financialEnvelopes.toArray(), database.envelopeAllocations.toArray()])
    const snapshot = calculateFinancialSnapshot({ startingBalanceIdr: settings!.startingBalanceIdr, transactions, envelopes, allocations })
    expect(snapshot).toMatchObject({ totalRecordedBalanceIdr: 400_000, unallocatedBalanceIdr: 100_000 })
    expect(snapshot.envelopeBalances[living.id]).toBe(300_000)
  })

  it('preserves system source keys, archives historical categories, and keeps custom sources non-system', async () => {
    const database = await fresh()
    const ojol = (await database.incomeSources.toArray()).find(({ systemKey }) => systemKey === 'ojol')!
    const renamed = await saveIncomeSource(database, { id: ojol.id, name: 'Ride work', sortOrder: 0 })
    expect(renamed.systemKey).toBe('ojol')
    const custom = await saveIncomeSource(database, { name: 'Consulting', sortOrder: 5 })
    expect(custom.systemKey).toBeNull()
    await archiveIncomeSource(database, ojol.id)
    expect(await database.incomeSources.get(ojol.id)).toMatchObject({ systemKey: 'ojol', isArchived: true })
    const category = (await database.expenseCategories.toArray())[0]!
    const expense = await saveFinanceTransaction(database, { ...draft('2026-12-10', { type: 'expense', incomeStatus: null, incomeSourceId: null, expenseCategoryId: category.id, isOjolOperational: false }), isReconciliation: false })
    await archiveExpenseCategory(database, category.id)
    expect(await database.transactions.get(expense.id)).toMatchObject({ expenseCategoryId: category.id })
    expect(await database.expenseCategories.get(category.id)).toMatchObject({ isArchived: true })
    const edited = await saveFinanceTransaction(database, { ...draft('2026-12-10', { type: 'expense', incomeStatus: null, incomeSourceId: null, expenseCategoryId: category.id, description: 'Historical edit', isOjolOperational: false }), isReconciliation: false }, expense.id)
    expect(edited.expenseCategoryId).toBe(category.id)
  })

  it('protects envelope archiving and starting balance history, and persists reconciliation changes', async () => {
    const database = await fresh()
    const initial = (await database.userSettings.get('default'))!
    await saveStartingBalance(database, 10_000)
    const next = await database.userSettings.get('default')
    expect(next?.startingBalanceSetAt).toBeTruthy()
    expect(next?.startingBalanceSetAt).not.toBe(initial.startingBalanceSetAt)
    expect(next?.startingBalanceIdr).toBe(10_000)
    await saveStartingBalance(database, 11_000, true)
    expect((await database.userSettings.get('default'))?.startingBalanceSetAt).toBe(next?.startingBalanceSetAt)
    const envelope = (await database.financialEnvelopes.toArray()).find(({ slug }) => slug === 'living')!
    await createEnvelopeTransfer(database, { amountIdr: 2_000, date: '2026-12-10', fromEnvelopeId: null, toEnvelopeId: envelope.id })
    await expect(saveStartingBalance(database, 1_000, true)).rejects.toThrow(/lower than funds already allocated/)
    await expect(archiveFinancialEnvelope(database, envelope.id)).rejects.toThrow(/remaining envelope balance/)
    const positive = await createBalanceReconciliation(database, 12_000, '2026-12-10', 'Counted extra cash')
    expect(positive).toMatchObject({ type: 'income', isReconciliation: true, incomeSourceId: null })
    const negative = await createBalanceReconciliation(database, 11_000, '2026-12-11', 'Cash was used', envelope.id)
    expect(negative).toMatchObject({ type: 'expense', isReconciliation: true, sourceEnvelopeId: envelope.id })
    const zero = await createBalanceReconciliation(database, 11_000, '2026-12-12', 'Already matches')
    expect(zero).toBeNull()
  })

  it('enforces monthly budget identity, copy skip behavior, category archival and deletion', async () => {
    const database = await fresh()
    const category = (await database.expenseCategories.toArray())[0]!
    const archivedCategory = (await database.expenseCategories.toArray())[1]!
    const first = await saveMonthlyBudget(database, '2026-11', category.id, 12_000)
    expect(await saveMonthlyBudget(database, '2026-11', category.id, 15_000)).toMatchObject({ id: first.id, limitAmountIdr: 15_000 })
    await saveMonthlyBudget(database, '2026-11', archivedCategory.id, 8_000)
    await archiveExpenseCategory(database, archivedCategory.id)
    const copied = await copyMonthlyBudgets(database, '2026-12')
    expect(copied).toEqual({ copied: 1, skipped: 1 })
    expect(await copyMonthlyBudgets(database, '2026-12')).toEqual({ copied: 0, skipped: 2 })
    const target = await database.budgets.where('[monthKey+expenseCategoryId]').equals(['2026-12', category.id]).first()
    expect(target?.limitAmountIdr).toBe(15_000)
    expect(await database.budgets.where('[monthKey+expenseCategoryId]').equals(['2026-12', archivedCategory.id]).count()).toBe(0)
    await deleteMonthlyBudget(database, first.id)
    const archivedBudget = await database.budgets.where('[monthKey+expenseCategoryId]').equals(['2026-11', archivedCategory.id]).first()
    await deleteMonthlyBudget(database, archivedBudget!.id)
    expect(await database.budgets.where('monthKey').equals('2026-11').count()).toBe(0)
  })

  it('keeps failed edits atomic and archives empty envelopes without deleting history', async () => {
    const database = await fresh()
    const source = (await database.incomeSources.toArray())[0]!
    const created = await saveFinanceTransaction(database, { ...draft('2026-12-10', { incomeSourceId: source.id }), isReconciliation: false })
    await expect(saveFinanceTransaction(database, { ...draft('2026-12-10', { amountIdr: -1, incomeSourceId: source.id }), isReconciliation: false }, created.id)).rejects.toThrow()
    expect(await database.transactions.get(created.id)).toMatchObject({ amountIdr: 500, description: 'Test record' })
    const envelope = (await database.financialEnvelopes.toArray()).find(({ slug }) => slug === 'living')!
    await archiveFinancialEnvelope(database, envelope.id)
    expect(await database.financialEnvelopes.get(envelope.id)).toMatchObject({ isArchived: true })
  })
})
