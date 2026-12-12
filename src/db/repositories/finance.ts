import type { LifeOSDatabase } from '../database'
import type { Budget, ExpenseCategory, FinancialEnvelope, IncomeSource, Transaction, UserSettings } from '../types'
import { assertEnvelopeBalancesNonNegative, calculateFinancialSnapshot, totalEnvelopeBalances } from '../../domain/finance/ledger'
import { copyPreviousMonthBudgets, validateBudgetLimit } from '../../domain/finance/budgetCalculations'
import { validateEnvelopeTransfer } from '../../domain/finance/envelopeCalculations'
import { createReconciliationTransaction } from '../../domain/finance/reconciliation'
import { confirmExpectedIncome, validateProposedTransaction, type TransactionDraft } from '../../domain/finance/transactionCalculations'
import { assertIdr, monthKeyForDate } from '../../domain/finance/validation'
import type { BudgetRecord, FinanceAllocation, FinanceEnvelope, FinanceSnapshotInput, FinanceTransaction } from '../../domain/finance/types'

const now = () => new Date().toISOString()
const newId = () => crypto.randomUUID()

async function loadSnapshot(database: LifeOSDatabase): Promise<{ settings: UserSettings; input: FinanceSnapshotInput }> {
  const [settings, transactions, envelopes, allocations] = await Promise.all([
    database.userSettings.get('default'), database.transactions.toArray(), database.financialEnvelopes.toArray(), database.envelopeAllocations.toArray(),
  ])
  if (!settings) throw new Error('LifeOS settings are not initialized.')
  return { settings, input: { startingBalanceIdr: settings.startingBalanceIdr, transactions: transactions as FinanceTransaction[], envelopes: envelopes as FinanceEnvelope[], allocations: allocations as FinanceAllocation[] } }
}

export async function saveFinanceTransaction(database: LifeOSDatabase, draft: TransactionDraft, id?: string): Promise<Transaction> {
  return database.transaction('rw', [database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations, database.incomeSources, database.expenseCategories], async () => {
    const { input } = await loadSnapshot(database)
    const existing = id ? await database.transactions.get(id) : undefined
    if (id && !existing) throw new Error('Transaction no longer exists.')
    if (!draft.isReconciliation) {
      if (draft.type === 'income') {
        const source = draft.incomeSourceId ? await database.incomeSources.get(draft.incomeSourceId) : undefined
        if (!source || (source.isArchived && source.id !== existing?.incomeSourceId)) throw new Error('Choose an active income source for new or reassigned income.')
      } else {
        const category = draft.expenseCategoryId ? await database.expenseCategories.get(draft.expenseCategoryId) : undefined
        if (!category || (category.isArchived && category.id !== existing?.expenseCategoryId)) throw new Error('Choose an active expense category for new or reassigned expenses.')
      }
      if (draft.sourceEnvelopeId) {
        const envelope = await database.financialEnvelopes.get(draft.sourceEnvelopeId)
        if (!envelope || (envelope.isArchived && envelope.id !== existing?.sourceEnvelopeId)) throw new Error('Choose an active funding envelope for new or reassigned expenses.')
      }
    }
    validateProposedTransaction(input, { ...draft, isReconciliation: false }, id)
    const transaction: Transaction = { ...draft, id: id ?? newId(), createdAt: existing?.createdAt ?? now(), updatedAt: now(), isReconciliation: false }
    await database.transactions.put(transaction)
    return transaction
  })
}

export async function deleteFinanceTransaction(database: LifeOSDatabase, id: string): Promise<void> {
  await database.transaction('rw', database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations, async () => {
    const { input } = await loadSnapshot(database)
    const old = input.transactions.find((transaction) => transaction.id === id)
    if (!old) throw new Error('Transaction no longer exists.')
    const nextTransactions = input.transactions.filter((transaction) => transaction.id !== id)
    const next = calculateFinancialSnapshot({ ...input, transactions: nextTransactions })
    assertEnvelopeBalancesNonNegative(next)
    if (old.type === 'income' && old.incomeStatus === 'confirmed' && next.unallocatedBalanceIdr < 0) throw new Error('Deleting this confirmed income would make Unallocated negative. Transfer available money from an envelope first, or record a Balance Reconciliation.')
    await database.transactions.delete(id)
  })
}

export async function confirmFinanceExpectedIncome(database: LifeOSDatabase, id: string): Promise<Transaction> {
  return database.transaction('rw', database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations, async () => {
    const { input } = await loadSnapshot(database)
    const existing = await database.transactions.get(id)
    if (!existing) throw new Error('Transaction no longer exists.')
    const confirmed = confirmExpectedIncome(existing)
    const next = calculateFinancialSnapshot({ ...input, transactions: input.transactions.map((transaction) => transaction.id === id ? confirmed : transaction) })
    assertEnvelopeBalancesNonNegative(next)
    const updated: Transaction = { ...existing, incomeStatus: confirmed.incomeStatus, updatedAt: now() }
    await database.transactions.put(updated)
    return updated
  })
}

export async function createEnvelopeTransfer(database: LifeOSDatabase, draft: { amountIdr: number; date: string; fromEnvelopeId: string | null; toEnvelopeId: string | null; note?: string }) {
  return database.transaction('rw', database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations, async () => {
    const { input } = await loadSnapshot(database)
    const allocation = validateEnvelopeTransfer(input, draft)
    const record = { ...allocation, id: newId(), createdAt: now(), updatedAt: now() }
    await database.envelopeAllocations.add(record)
    return record
  })
}

export async function saveStartingBalance(database: LifeOSDatabase, amountIdr: number, confirmedHistoricalChange = false): Promise<UserSettings> {
  assertIdr(amountIdr, 'Starting balance', true)
  return database.transaction('rw', [database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations], async () => {
    const { settings, input } = await loadSnapshot(database)
    const historical = input.transactions.length > 0 || input.allocations.length > 0
    if (historical && !confirmedHistoricalChange) throw new Error('Confirm that you understand this changes the historical starting balance.')
    const before = calculateFinancialSnapshot(input)
    const currentRecorded = before.totalRecordedBalanceIdr
    const nextRecorded = currentRecorded + amountIdr - settings.startingBalanceIdr
    const envelopeTotal = totalEnvelopeBalances(before)
    if (!Number.isSafeInteger(nextRecorded) || nextRecorded < envelopeTotal) throw new Error('This starting balance would be lower than funds already allocated to envelopes. Use Balance Reconciliation if actual cash differs.')
    const updated: UserSettings = { ...settings, startingBalanceIdr: amountIdr, startingBalanceSetAt: settings.startingBalanceSetAt ?? now(), startingBalanceUpdatedAt: historical ? now() : settings.startingBalanceUpdatedAt, updatedAt: now() }
    await database.userSettings.put(updated)
    return updated
  })
}

export async function createBalanceReconciliation(database: LifeOSDatabase, actualCountedBalanceIdr: number, date: string, note: string, sourceEnvelopeId: string | null = null): Promise<Transaction | null> {
  return database.transaction('rw', database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations, async () => {
    const { input } = await loadSnapshot(database)
    if (sourceEnvelopeId) {
      const envelope = await database.financialEnvelopes.get(sourceEnvelopeId)
      if (!envelope || envelope.isArchived) throw new Error('Choose an active envelope for this reconciliation expense.')
    }
    const draft = createReconciliationTransaction(input, actualCountedBalanceIdr, date, note, sourceEnvelopeId)
    if (!draft) return null
    const next = calculateFinancialSnapshot({ ...input, transactions: [...input.transactions, { ...draft, id: '__new__' }] })
    assertEnvelopeBalancesNonNegative(next)
    const transaction: Transaction = { ...draft, id: newId(), createdAt: now(), updatedAt: now() }
    await database.transactions.add(transaction)
    return transaction
  })
}

export async function saveIncomeSource(database: LifeOSDatabase, values: { id?: string; name: string; sortOrder: number }): Promise<IncomeSource> {
  const name = values.name.trim()
  if (!name) throw new Error('Income source name is required.')
  if (!Number.isSafeInteger(values.sortOrder) || values.sortOrder < 0) throw new Error('Sort order must be a non-negative whole number.')
  return database.transaction('rw', database.incomeSources, async () => {
    const existing = values.id ? await database.incomeSources.get(values.id) : undefined
    if (values.id && !existing) throw new Error('Income source no longer exists.')
    const duplicate = await database.incomeSources.filter((source) => source.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase() && source.id !== existing?.id).first()
    if (duplicate) throw new Error('An income source with this name already exists.')
    const record: IncomeSource = { id: existing?.id ?? newId(), name, systemKey: existing?.systemKey ?? null, isDefault: existing?.isDefault ?? false, isArchived: existing?.isArchived ?? false, sortOrder: values.sortOrder, createdAt: existing?.createdAt ?? now(), updatedAt: now() }
    await database.incomeSources.put(record)
    return record
  })
}

export async function archiveIncomeSource(database: LifeOSDatabase, id: string): Promise<void> {
  await database.transaction('rw', database.incomeSources, async () => {
    const existing = await database.incomeSources.get(id)
    if (!existing) throw new Error('Income source no longer exists.')
    await database.incomeSources.put({ ...existing, isArchived: true, updatedAt: now() })
  })
}

export async function saveExpenseCategory(database: LifeOSDatabase, values: { id?: string; name: string; sortOrder: number; isEssentialDefault: boolean }): Promise<ExpenseCategory> {
  const name = values.name.trim()
  if (!name) throw new Error('Expense category name is required.')
  if (!Number.isSafeInteger(values.sortOrder) || values.sortOrder < 0) throw new Error('Sort order must be a non-negative whole number.')
  return database.transaction('rw', database.expenseCategories, async () => {
    const existing = values.id ? await database.expenseCategories.get(values.id) : undefined
    if (values.id && !existing) throw new Error('Expense category no longer exists.')
    const duplicate = await database.expenseCategories.filter((category) => category.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase() && category.id !== existing?.id).first()
    if (duplicate) throw new Error('An expense category with this name already exists.')
    const record: ExpenseCategory = { id: existing?.id ?? newId(), name, isEssentialDefault: values.isEssentialDefault, isDefault: existing?.isDefault ?? false, isArchived: existing?.isArchived ?? false, sortOrder: values.sortOrder, createdAt: existing?.createdAt ?? now(), updatedAt: now() }
    await database.expenseCategories.put(record)
    return record
  })
}

export async function archiveExpenseCategory(database: LifeOSDatabase, id: string): Promise<void> {
  await database.transaction('rw', database.expenseCategories, async () => {
    const existing = await database.expenseCategories.get(id)
    if (!existing) throw new Error('Expense category no longer exists.')
    await database.expenseCategories.put({ ...existing, isArchived: true, updatedAt: now() })
  })
}

export async function saveFinancialEnvelope(database: LifeOSDatabase, values: { id?: string; name: string; targetAmountIdr: number | null; sortOrder: number }): Promise<FinancialEnvelope> {
  const name = values.name.trim()
  if (!name) throw new Error('Envelope name is required.')
  if (values.targetAmountIdr !== null) assertIdr(values.targetAmountIdr, 'Envelope target', true)
  if (!Number.isSafeInteger(values.sortOrder) || values.sortOrder < 0) throw new Error('Sort order must be a non-negative whole number.')
  return database.transaction('rw', database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations, async () => {
    const existing = values.id ? await database.financialEnvelopes.get(values.id) : undefined
    if (values.id && !existing) throw new Error('Envelope no longer exists.')
    const duplicate = await database.financialEnvelopes.filter((envelope) => envelope.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase() && envelope.id !== existing?.id).first()
    if (duplicate) throw new Error('An envelope with this name already exists.')
    const record: FinancialEnvelope = { id: existing?.id ?? newId(), slug: existing?.slug ?? 'custom', name, targetAmountIdr: values.targetAmountIdr, isSpendableForFreedom: existing?.isSpendableForFreedom ?? false, isDefault: existing?.isDefault ?? false, isArchived: existing?.isArchived ?? false, sortOrder: values.sortOrder, createdAt: existing?.createdAt ?? now(), updatedAt: now() }
    await database.financialEnvelopes.put(record)
    return record
  })
}

export async function archiveFinancialEnvelope(database: LifeOSDatabase, id: string): Promise<void> {
  await database.transaction('rw', database.userSettings, database.transactions, database.financialEnvelopes, database.envelopeAllocations, async () => {
    const { input } = await loadSnapshot(database)
    const envelope = input.envelopes.find(({ id: envelopeId }) => envelopeId === id)
    if (!envelope) throw new Error('Envelope no longer exists.')
    const balance = calculateFinancialSnapshot(input).envelopeBalances[id] ?? 0
    if (balance !== 0) throw new Error('Transfer the remaining envelope balance before archiving it.')
    const record = await database.financialEnvelopes.get(id)
    if (record) await database.financialEnvelopes.put({ ...record, isArchived: true, updatedAt: now() })
  })
}

export async function saveMonthlyBudget(database: LifeOSDatabase, monthKey: string, expenseCategoryId: string, limitAmountIdr: number, id?: string): Promise<Budget> {
  validateBudgetLimit(limitAmountIdr)
  monthKeyForDate(`${monthKey}-01`)
  return database.transaction('rw', database.budgets, database.expenseCategories, async () => {
    const category = await database.expenseCategories.get(expenseCategoryId)
    if (!category || category.isArchived) throw new Error('Choose an active expense category for the budget.')
    const existing = await database.budgets.where('[monthKey+expenseCategoryId]').equals([monthKey, expenseCategoryId]).first()
    if (id && existing && existing.id !== id) throw new Error('Budget identity does not match the selected month and category.')
    const record: Budget = { id: existing?.id ?? id ?? newId(), monthKey, expenseCategoryId, limitAmountIdr, createdAt: existing?.createdAt ?? now(), updatedAt: now() }
    await database.budgets.put(record)
    return record
  })
}

export async function deleteMonthlyBudget(database: LifeOSDatabase, id: string): Promise<void> { await database.budgets.delete(id) }

export async function copyMonthlyBudgets(database: LifeOSDatabase, targetMonth: string): Promise<{ copied: number; skipped: number }> {
  const previous = new Date(`${targetMonth}-01T00:00:00.000Z`)
  previous.setUTCMonth(previous.getUTCMonth() - 1)
  const sourceMonth = previous.toISOString().slice(0, 7)
  return database.transaction('rw', database.budgets, database.expenseCategories, async () => {
    const [source, existing, categories] = await Promise.all([database.budgets.where('monthKey').equals(sourceMonth).toArray(), database.budgets.where('monthKey').equals(targetMonth).toArray(), database.expenseCategories.toArray()])
    const active = new Set(categories.filter(({ isArchived }) => !isArchived).map(({ id }) => id))
    const eligible = source.filter(({ expenseCategoryId }) => active.has(expenseCategoryId)) as BudgetRecord[]
    const result = copyPreviousMonthBudgets(eligible, existing as BudgetRecord[], targetMonth)
    await database.budgets.bulkAdd(result.copied.map((budget) => ({ ...budget, id: newId(), createdAt: now(), updatedAt: now() })))
    return { copied: result.copied.length, skipped: result.skippedCategoryIds.length + source.length - eligible.length }
  })
}

export async function getFinancialSnapshot(database: LifeOSDatabase) {
  const { input } = await loadSnapshot(database)
  return calculateFinancialSnapshot(input)
}

export function dateToMonthKey(date: string): string { return monthKeyForDate(date) }
