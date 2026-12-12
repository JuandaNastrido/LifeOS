import Dexie, { type Table } from 'dexie'
import type { Budget, EnvelopeAllocation, ExpenseCategory, FinancialEnvelope, FreedomPlan, Goal, IncomeSource, LearningResource, LearningTopic, LearningTrack, Milestone, Routine, StudySession, Task, TaskCategory, Transaction, UserSettings } from './types'
import { seedStructuralDefaults } from './seed'
import { migrateIncomeSourceSystemKeys } from './migrations/v2'

export class LifeOSDatabase extends Dexie {
  userSettings!: Table<UserSettings, string>; taskCategories!: Table<TaskCategory, string>; routines!: Table<Routine, string>; tasks!: Table<Task, string>;
  incomeSources!: Table<IncomeSource, string>; expenseCategories!: Table<ExpenseCategory, string>; financialEnvelopes!: Table<FinancialEnvelope, string>; transactions!: Table<Transaction, string>;
  envelopeAllocations!: Table<EnvelopeAllocation, string>; budgets!: Table<Budget, string>; learningTracks!: Table<LearningTrack, string>; learningTopics!: Table<LearningTopic, string>;
  learningResources!: Table<LearningResource, string>; studySessions!: Table<StudySession, string>; goals!: Table<Goal, string>; milestones!: Table<Milestone, string>; freedomPlans!: Table<FreedomPlan, string>;

  constructor(name = 'lifeos_db') {
    super(name)
    this.version(1).stores({
      userSettings: 'id',
      taskCategories: 'id, sortOrder, isArchived',
      routines: 'id, categoryId, activityType, isActive',
      tasks: 'id, status, categoryId, goalId, scheduledDate, deadlineDate, activityType, [scheduledDate+status], &[routineId+occurrenceDate]',
      incomeSources: 'id, sortOrder, isArchived',
      expenseCategories: 'id, sortOrder, isArchived',
      financialEnvelopes: 'id, slug, sortOrder, isArchived',
      transactions: 'id, type, date, monthKey, incomeStatus, incomeSourceId, expenseCategoryId, sourceEnvelopeId, [monthKey+type], [type+incomeStatus]',
      envelopeAllocations: 'id, date, monthKey, fromEnvelopeId, toEnvelopeId',
      budgets: 'id, monthKey, expenseCategoryId, &[monthKey+expenseCategoryId]',
      learningTracks: 'id, isActive, sortOrder',
      learningTopics: 'id, trackId, parentTopicId, status, [trackId+sortOrder]',
      learningResources: 'id, topicId, isCompleted',
      studySessions: 'id, trackId, topicId, date, monthKey, [trackId+date]',
      goals: 'id, category, status, deadlineDate',
      milestones: 'id, goalId, isCompleted, [goalId+sortOrder]',
      freedomPlans: 'id, isPrimary, updatedAt',
    })
    this.version(2).stores({
      userSettings: 'id',
      taskCategories: 'id, sortOrder, isArchived',
      routines: 'id, categoryId, activityType, isActive',
      tasks: 'id, status, categoryId, goalId, scheduledDate, deadlineDate, activityType, [scheduledDate+status], &[routineId+occurrenceDate]',
      incomeSources: 'id, sortOrder, isArchived, &systemKey',
      expenseCategories: 'id, sortOrder, isArchived',
      financialEnvelopes: 'id, slug, sortOrder, isArchived',
      transactions: 'id, type, date, monthKey, incomeStatus, incomeSourceId, expenseCategoryId, sourceEnvelopeId, [monthKey+type], [type+incomeStatus]',
      envelopeAllocations: 'id, date, monthKey, fromEnvelopeId, toEnvelopeId',
      budgets: 'id, monthKey, expenseCategoryId, &[monthKey+expenseCategoryId]',
      learningTracks: 'id, isActive, sortOrder',
      learningTopics: 'id, trackId, parentTopicId, status, [trackId+sortOrder]',
      learningResources: 'id, topicId, isCompleted',
      studySessions: 'id, trackId, topicId, date, monthKey, [trackId+date]',
      goals: 'id, category, status, deadlineDate',
      milestones: 'id, goalId, isCompleted, [goalId+sortOrder]',
      freedomPlans: 'id, isPrimary, updatedAt',
    }).upgrade((transaction) => migrateIncomeSourceSystemKeys(transaction))
    this.on('populate', () => seedStructuralDefaults(this))
  }
}

export const db = new LifeOSDatabase()
