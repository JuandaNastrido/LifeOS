export type IsoDate = string
export type MonthKey = string
export type ActivityType = 'fixed_commitment' | 'flexible_task' | 'learning' | 'personal' | 'rest_leisure'
export type TaskStatus = 'inbox' | 'planned' | 'in_progress' | 'completed' | 'deferred' | 'cancelled'
export type TaskPriority = 'low' | 'medium' | 'high'
export type TransactionType = 'income' | 'expense'

export interface UserSettings {
  id: 'default'; displayName: string; currency: 'IDR'; locale: 'id-ID' | 'en-US'; dateFormat: 'dd/MM/yyyy' | 'yyyy-MM-dd' | 'dd MMM yyyy'; weekStartsOn: 0 | 1; theme: 'light' | 'dark' | 'system';
  startingBalanceIdr: number; startingBalanceSetAt: string | null; startingBalanceUpdatedAt: string | null;
  dailyActiveStartMinutes: number; dailyActiveEndMinutes: number;
  visibleDashboardSections: { today: boolean; weekly: boolean; finance: boolean; learning: boolean; goals: boolean };
  onboardingCompleted: boolean; lastBackupAt: string | null; lastBackupRecordCount: number | null; createdAt: string; updatedAt: string;
}
export interface TaskCategory { id: string; name: string; colorToken: string; isDefault: boolean; isArchived: boolean; sortOrder: number; createdAt: string; updatedAt: string }
export interface Routine { id: string; title: string; description: string; categoryId: string; activityType: ActivityType; recurrenceType: 'daily' | 'weekly' | 'custom_days'; daysOfWeek: number[]; preferredStartMinutes: number | null; defaultDurationMinutes: number; minWeeklyMinutes: number; desiredWeeklyMinutes: number; isActive: boolean; createdAt: string; updatedAt: string }
export interface Task { id: string; title: string; description: string; status: TaskStatus; priority: TaskPriority; activityType: ActivityType; categoryId: string; goalId: string | null; routineId: string | null; occurrenceDate: string | null; scheduledDate: string | null; scheduledStartMinutes: number | null; deadlineDate: string | null; estimatedMinutes: number | null; actualMinutes: number | null; completedAt: string | null; deferredFromDate: string | null; createdAt: string; updatedAt: string }
export type IncomeSystemKey = 'kip' | 'ojol' | 'other_income'
export interface IncomeSource { id: string; name: string; systemKey: IncomeSystemKey | null; isDefault: boolean; isArchived: boolean; sortOrder: number; createdAt: string; updatedAt: string }
export interface ExpenseCategory { id: string; name: string; isEssentialDefault: boolean; isDefault: boolean; isArchived: boolean; sortOrder: number; createdAt: string; updatedAt: string }
export interface FinancialEnvelope { id: string; slug: 'living' | 'emergency' | 'freedom' | 'learning' | 'custom'; name: string; targetAmountIdr: number | null; isSpendableForFreedom: boolean; isDefault: boolean; isArchived: boolean; sortOrder: number; createdAt: string; updatedAt: string }
export interface Transaction { id: string; type: TransactionType; amountIdr: number; date: IsoDate; monthKey: MonthKey; description: string; notes: string; incomeStatus: 'confirmed' | 'expected' | null; incomeSourceId: string | null; expenseCategoryId: string | null; sourceEnvelopeId: string | null; isOjolOperational: boolean | null; isReconciliation: boolean; createdAt: string; updatedAt: string }
export interface EnvelopeAllocation { id: string; amountIdr: number; date: IsoDate; monthKey: MonthKey; fromEnvelopeId: string | null; toEnvelopeId: string | null; note: string; createdAt: string; updatedAt: string }
export interface Budget { id: string; monthKey: MonthKey; expenseCategoryId: string; limitAmountIdr: number; createdAt: string; updatedAt: string }
export interface LearningTrack { id: string; title: string; description: string; weeklyTargetMinutes: number; isActive: boolean; sortOrder: number; createdAt: string; updatedAt: string }
export type CompetencyStatus = 'not_started' | 'in_progress' | 'completed'
export interface LearningTopic { id: string; trackId: string; parentTopicId: string | null; title: string; categoryLabel: string; notes: string; status: CompetencyStatus; completedAt: string | null; sortOrder: number; createdAt: string; updatedAt: string }
export interface LearningResource { id: string; topicId: string; title: string; url: string; resourceType: 'article' | 'video' | 'documentation' | 'book' | 'lab' | 'other'; notes: string; isCompleted: boolean; createdAt: string; updatedAt: string }
export interface StudySession { id: string; trackId: string; topicId: string; resourceId: string | null; date: IsoDate; monthKey: MonthKey; durationMinutes: number; description: string; notes: string; topicMarkedCompleted: boolean; createdAt: string; updatedAt: string }
export interface Goal { id: string; title: string; category: 'academic' | 'career' | 'financial' | 'personal'; expectedOutcome: string; status: 'active' | 'completed' | 'paused' | 'archived'; deadlineDate: IsoDate | null; completedAt: string | null; createdAt: string; updatedAt: string }
export interface Milestone { id: string; goalId: string; title: string; description: string; targetDate: IsoDate | null; isCompleted: boolean; completedAt: string | null; sortOrder: number; createdAt: string; updatedAt: string }
export interface FreedomPlan { id: string; title: string; plannedRestDays: number; monthlyEssentialExpenseIdr: number; additionalCostsIdr: number; safetyBufferIdr: number; useLiveFreedomFund: boolean; manualCurrentFreedomFundIdr: number; reservedAmountIdr: number; notes: string; isPrimary: boolean; createdAt: string; updatedAt: string }
