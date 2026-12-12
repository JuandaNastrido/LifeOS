import { afterEach, describe, expect, it } from 'vitest'
import { LifeOSDatabase } from './database'
import { skipOnboarding } from './seed'

const databases: LifeOSDatabase[] = []
function createDatabase(): LifeOSDatabase {
  const database = new LifeOSDatabase(`lifeos-test-${crypto.randomUUID()}`)
  databases.push(database)
  return database
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map(async (database) => { database.close(); await database.delete() }))
})

describe('LifeOS Dexie v1 foundation', () => {
  it('initializes all 17 stores with structural defaults only', async () => {
    const database = createDatabase()
    await database.open()
    expect(database.tables).toHaveLength(17)
    expect(await database.userSettings.get('default')).toMatchObject({ dailyActiveStartMinutes: 300, dailyActiveEndMinutes: 1320, startingBalanceIdr: 0, onboardingCompleted: false, theme: 'light' })
    expect(await database.taskCategories.count()).toBe(8)
    expect(await database.incomeSources.count()).toBe(3)
    expect((await database.incomeSources.toArray()).map(({ systemKey }) => systemKey).sort()).toEqual(['kip', 'ojol', 'other_income'])
    expect(await database.expenseCategories.count()).toBe(8)
    expect(await database.financialEnvelopes.count()).toBe(4)
    expect((await database.financialEnvelopes.toArray()).map(({ name }) => name).sort()).toEqual(['Emergency Fund', 'Freedom Fund', 'Learning Fund', 'Living Fund'])
    expect((await database.learningTopics.count())).toBe(12)
    expect((await database.learningTopics.toArray()).every(({ status }) => status === 'not_started')).toBe(true)
    for (const table of [database.transactions, database.studySessions, database.goals, database.tasks, database.budgets, database.envelopeAllocations]) expect(await table.count()).toBe(0)
    expect(database.tasks.schema.indexes.find((index) => index.name === '[routineId+occurrenceDate]')?.unique).toBe(true)
    const expectedIndexes: Record<string, string[]> = {
      userSettings: [], taskCategories: ['sortOrder', 'isArchived'], routines: ['categoryId', 'activityType', 'isActive'],
      tasks: ['status', 'categoryId', 'goalId', 'scheduledDate', 'deadlineDate', 'activityType', '[scheduledDate+status]', '&[routineId+occurrenceDate]'],
      incomeSources: ['sortOrder', 'isArchived', '&systemKey'], expenseCategories: ['sortOrder', 'isArchived'], financialEnvelopes: ['slug', 'sortOrder', 'isArchived'],
      transactions: ['type', 'date', 'monthKey', 'incomeStatus', 'incomeSourceId', 'expenseCategoryId', 'sourceEnvelopeId', '[monthKey+type]', '[type+incomeStatus]'],
      envelopeAllocations: ['date', 'monthKey', 'fromEnvelopeId', 'toEnvelopeId'], budgets: ['monthKey', 'expenseCategoryId', '&[monthKey+expenseCategoryId]'],
      learningTracks: ['isActive', 'sortOrder'], learningTopics: ['trackId', 'parentTopicId', 'status', '[trackId+sortOrder]'],
      learningResources: ['topicId', 'isCompleted'], studySessions: ['trackId', 'topicId', 'date', 'monthKey', '[trackId+date]'],
      goals: ['category', 'status', 'deadlineDate'], milestones: ['goalId', 'isCompleted', '[goalId+sortOrder]'], freedomPlans: ['isPrimary', 'updatedAt'],
    }
    expect(Object.fromEntries(database.tables.map((table) => [table.name, table.schema.indexes.map((index) => index.src)]))).toEqual(expectedIndexes)
    expect(database.tables.every((table) => table.schema.primKey.src === 'id')).toBe(true)
  })

  it('skip setup marks onboarding complete without creating fabricated data', async () => {
    const database = createDatabase()
    await database.open()
    await skipOnboarding(database)
    expect(await database.userSettings.get('default')).toMatchObject({ displayName: '', startingBalanceIdr: 0, onboardingCompleted: true, dailyActiveStartMinutes: 300, dailyActiveEndMinutes: 1320 })
    expect(await database.transactions.count()).toBe(0)
    expect(await database.studySessions.count()).toBe(0)
    expect(await database.goals.count()).toBe(0)
  })
})
