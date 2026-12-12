import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { LifeOSDatabase } from '../database'

const schemas = {
  userSettings: 'id', taskCategories: 'id, sortOrder, isArchived', routines: 'id, categoryId, activityType, isActive',
  tasks: 'id, status, categoryId, goalId, scheduledDate, deadlineDate, activityType, [scheduledDate+status], &[routineId+occurrenceDate]',
  incomeSources: 'id, sortOrder, isArchived', expenseCategories: 'id, sortOrder, isArchived', financialEnvelopes: 'id, slug, sortOrder, isArchived',
  transactions: 'id, type, date, monthKey, incomeStatus, incomeSourceId, expenseCategoryId, sourceEnvelopeId, [monthKey+type], [type+incomeStatus]',
  envelopeAllocations: 'id, date, monthKey, fromEnvelopeId, toEnvelopeId', budgets: 'id, monthKey, expenseCategoryId, &[monthKey+expenseCategoryId]',
  learningTracks: 'id, isActive, sortOrder', learningTopics: 'id, trackId, parentTopicId, status, [trackId+sortOrder]',
  learningResources: 'id, topicId, isCompleted', studySessions: 'id, trackId, topicId, date, monthKey, [trackId+date]',
  goals: 'id, category, status, deadlineDate', milestones: 'id, goalId, isCompleted, [goalId+sortOrder]', freedomPlans: 'id, isPrimary, updatedAt',
}
const tableNames = Object.keys(schemas)
const ids = { source: 'income-ojol', envelope: 'envelope-living', category: 'category-food' }
const sourceRecords = [
  { id: 'income-kip', name: 'KIP', isDefault: true, isArchived: false, sortOrder: 0, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: ids.source, name: 'Ojol', isDefault: true, isArchived: false, sortOrder: 1, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: 'income-other', name: 'Other income', isDefault: true, isArchived: false, sortOrder: 2, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: 'income-custom', name: 'Freelance', isDefault: false, isArchived: false, sortOrder: 3, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
]

const databases: Array<{ close: () => void; delete: () => Promise<void> }> = []
async function createV1(name: string, customizeSources = sourceRecords) {
  const legacy = new Dexie(name)
  legacy.version(1).stores(schemas)
  await legacy.open()
  const record: Record<string, unknown[]> = {
    userSettings: [{ id: 'default', startingBalanceIdr: 20_000, displayName: 'Juan' }], taskCategories: [{ id: 'task-category' }],
    routines: [{ id: 'routine' }], tasks: [{ id: 'task', routineId: 'routine', occurrenceDate: '2026-01-03' }], incomeSources: customizeSources,
    expenseCategories: [{ id: ids.category, name: 'Food' }], financialEnvelopes: [{ id: ids.envelope, name: 'Living Fund' }],
    transactions: [{ id: 'transaction', type: 'income', amountIdr: 100_000, incomeSourceId: ids.source }],
    envelopeAllocations: [{ id: 'allocation', amountIdr: 1_000, fromEnvelopeId: null, toEnvelopeId: ids.envelope }],
    budgets: [{ id: 'budget', monthKey: '2026-01', expenseCategoryId: ids.category, limitAmountIdr: 80_000 }],
    learningTracks: [{ id: 'track' }], learningTopics: [{ id: 'topic', trackId: 'track' }], learningResources: [{ id: 'resource', topicId: 'topic' }],
    studySessions: [{ id: 'study', trackId: 'track', topicId: 'topic' }], goals: [{ id: 'goal' }], milestones: [{ id: 'milestone', goalId: 'goal' }], freedomPlans: [{ id: 'freedom' }],
  }
  await Promise.all(tableNames.map((tableName) => legacy.table(tableName).bulkPut(record[tableName]!)))
  const before: Record<string, unknown[]> = {}
  for (const tableName of tableNames) before[tableName] = await legacy.table(tableName).toArray()
  legacy.close()
  databases.push(legacy)
  return before
}

afterEach(async () => Promise.all(databases.splice(0).map(async (database) => { database.close(); await database.delete() })))

describe('Dexie v1 to v2 non-destructive migration', () => {
  it('preserves records in all 17 tables and assigns stable keys without changing ids or references', async () => {
    const name = `lifeos-v2-preserve-${crypto.randomUUID()}`
    const before = await createV1(name)
    const upgraded = new LifeOSDatabase(name)
    databases.push(upgraded)
    await upgraded.open()
    expect(upgraded.tables).toHaveLength(17)
    for (const tableName of tableNames) expect(await upgraded.table(tableName).count()).toBe(before[tableName]!.length)
    for (const tableName of tableNames.filter((item) => item !== 'incomeSources')) expect(await upgraded.table(tableName).toArray()).toEqual(before[tableName])
    expect(await upgraded.incomeSources.orderBy('sortOrder').toArray()).toEqual([
      { ...sourceRecords[0], systemKey: 'kip' }, { ...sourceRecords[1], systemKey: 'ojol' }, { ...sourceRecords[2], systemKey: 'other_income' }, { ...sourceRecords[3], systemKey: null },
    ])
    expect(await upgraded.transactions.get('transaction')).toMatchObject({ id: 'transaction', incomeSourceId: ids.source })
    expect(await upgraded.envelopeAllocations.get('allocation')).toMatchObject({ id: 'allocation', toEnvelopeId: ids.envelope })
    expect(upgraded.incomeSources.schema.indexes.find((index) => index.name === 'systemKey')?.unique).toBe(true)
  })

  it('aborts when duplicate canonical default sources would claim the same system key', async () => {
    const name = `lifeos-v2-duplicate-${crypto.randomUUID()}`
    await createV1(name, [...sourceRecords, { ...sourceRecords[1]!, id: 'second-ojol' }])
    const upgraded = new LifeOSDatabase(name)
    databases.push(upgraded)
    await expect(upgraded.open()).rejects.toThrow(/duplicate default income sources named "ojol"/i)
    upgraded.close()
    const legacy = new Dexie(name)
    legacy.version(1).stores(schemas)
    await legacy.open()
    expect(await legacy.table('incomeSources').count()).toBe(5)
    expect(await legacy.table('incomeSources').get(ids.source)).not.toHaveProperty('systemKey')
    legacy.close(); databases.push(legacy)
  })

  it('does not guess Ojol identity from custom source names when its default record is missing', async () => {
    const name = `lifeos-v2-missing-ojol-${crypto.randomUUID()}`
    await createV1(name, sourceRecords.filter((source) => source.id !== ids.source).map((source) => source.id === 'income-custom' ? { ...source, name: 'Ojol' } : source))
    const upgraded = new LifeOSDatabase(name)
    databases.push(upgraded)
    await expect(upgraded.open()).rejects.toThrow(/original default Ojol income source could not be identified safely/i)
  })
})
