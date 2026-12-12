import type { LifeOSDatabase } from './database'
import type { ExpenseCategory, FinancialEnvelope, IncomeSource, LearningTopic, TaskCategory, UserSettings } from './types'

const timestamp = () => new Date().toISOString()
const id = () => crypto.randomUUID()

export async function seedStructuralDefaults(database: LifeOSDatabase): Promise<void> {
  const now = timestamp()
  const settings: UserSettings = {
    id: 'default', displayName: '', currency: 'IDR', locale: 'id-ID', dateFormat: 'dd/MM/yyyy', weekStartsOn: 1, theme: 'light',
    startingBalanceIdr: 0, startingBalanceSetAt: null, startingBalanceUpdatedAt: null,
    dailyActiveStartMinutes: 300, dailyActiveEndMinutes: 1320,
    visibleDashboardSections: { today: true, weekly: true, finance: true, learning: true, goals: true },
    onboardingCompleted: false, lastBackupAt: null, lastBackupRecordCount: null, createdAt: now, updatedAt: now,
  }
  await database.userSettings.put(settings)
  const categoryNames = ['University', 'Internship', 'Final Project', 'IT Infrastructure Learning', 'English Learning', 'Japanese Learning', 'Personal', 'Other']
  const categories: TaskCategory[] = categoryNames.map((name, sortOrder) => ({ id: id(), name, colorToken: 'accent-primary', isDefault: true, isArchived: false, sortOrder, createdAt: now, updatedAt: now }))
  const incomeNames = ['KIP', 'Ojol', 'Other income']
  const systemKeys: IncomeSource['systemKey'][] = ['kip', 'ojol', 'other_income']
  const incomes: IncomeSource[] = incomeNames.map((name, sortOrder) => ({ id: id(), name, systemKey: systemKeys[sortOrder]!, isDefault: true, isArchived: false, sortOrder, createdAt: now, updatedAt: now }))
  const expenseNames = ['Food', 'Transportation', 'Fuel', 'Ojol operational expenses', 'Education', 'Internet', 'Personal needs', 'Other']
  const essentials = new Set(['Food', 'Transportation', 'Fuel', 'Ojol operational expenses', 'Education', 'Internet', 'Personal needs'])
  const expenses: ExpenseCategory[] = expenseNames.map((name, sortOrder) => ({ id: id(), name, isEssentialDefault: essentials.has(name), isDefault: true, isArchived: false, sortOrder, createdAt: now, updatedAt: now }))
  const envelopeNames: Array<[FinancialEnvelope['slug'], string, boolean]> = [
    ['living', 'Living Fund', false], ['emergency', 'Emergency Fund', false], ['freedom', 'Freedom Fund', true], ['learning', 'Learning Fund', false],
  ]
  const envelopes: FinancialEnvelope[] = envelopeNames.map(([slug, name, isSpendableForFreedom], sortOrder) => ({ id: id(), slug, name, targetAmountIdr: null, isSpendableForFreedom, isDefault: true, isArchived: false, sortOrder, createdAt: now, updatedAt: now }))
  const trackId = id()
  const topics: LearningTopic[] = [
    'Computer Networking Fundamentals', 'TCP/IP and Subnetting', 'Linux Administration', 'Virtualization', 'Web Server Administration', 'Docker and Container Fundamentals', 'iSulad and openEuler', 'System Monitoring', 'Performance Testing', 'Infrastructure Troubleshooting', 'Scripting and Automation', 'Technical Documentation',
  ].map((title, sortOrder) => ({ id: id(), trackId, parentTopicId: null, title, categoryLabel: 'IT Infrastructure', notes: '', status: 'not_started', completedAt: null, sortOrder, createdAt: now, updatedAt: now }))
  await Promise.all([
    database.taskCategories.bulkAdd(categories), database.incomeSources.bulkAdd(incomes), database.expenseCategories.bulkAdd(expenses), database.financialEnvelopes.bulkAdd(envelopes),
    database.learningTracks.add({ id: trackId, title: 'IT Infrastructure', description: '', weeklyTargetMinutes: 0, isActive: true, sortOrder: 0, createdAt: now, updatedAt: now }),
    database.learningTopics.bulkAdd(topics),
  ])
}

export async function completeOnboarding(database: LifeOSDatabase, values: { displayName: string; dailyActiveStartMinutes: number; dailyActiveEndMinutes: number; startingBalanceIdr: number }): Promise<void> {
  const { displayName, dailyActiveStartMinutes, dailyActiveEndMinutes, startingBalanceIdr } = values
  if (!Number.isSafeInteger(startingBalanceIdr) || startingBalanceIdr < 0) throw new Error('Starting balance must be a non-negative whole number of Rupiah.')
  if (!Number.isInteger(dailyActiveStartMinutes) || !Number.isInteger(dailyActiveEndMinutes) || dailyActiveStartMinutes < 0 || dailyActiveStartMinutes > 1440 || dailyActiveEndMinutes < 0 || dailyActiveEndMinutes > 1440 || dailyActiveStartMinutes >= dailyActiveEndMinutes) throw new Error('The daily active window is invalid.')
  const now = timestamp()
  await database.transaction('rw', database.userSettings, async () => {
    const current = await database.userSettings.get('default')
    if (!current) throw new Error('LifeOS settings are not initialized.')
    await database.userSettings.put({ ...current, displayName: displayName.trim(), dailyActiveStartMinutes, dailyActiveEndMinutes, startingBalanceIdr, startingBalanceSetAt: now, onboardingCompleted: true, updatedAt: now })
  })
}

export async function skipOnboarding(database: LifeOSDatabase): Promise<void> {
  await database.transaction('rw', database.userSettings, async () => {
    const current = await database.userSettings.get('default')
    if (!current) throw new Error('LifeOS settings are not initialized.')
    await database.userSettings.put({ ...current, displayName: '', dailyActiveStartMinutes: 300, dailyActiveEndMinutes: 1320, startingBalanceIdr: 0, startingBalanceSetAt: null, startingBalanceUpdatedAt: null, onboardingCompleted: true, updatedAt: timestamp() })
  })
}
