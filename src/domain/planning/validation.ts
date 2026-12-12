import type { Routine, Task, TaskPriority, TaskStatus } from '../../db/types'
import type { RoutineDraft, TaskDraft } from './types'

export type ValidationResult<T> = { valid: true; value: T } | { valid: false; errors: Record<string, string> }

const validActivityTypes = new Set(['fixed_commitment', 'flexible_task', 'learning', 'personal', 'rest_leisure'])
const validStatuses = new Set<TaskStatus>(['inbox', 'planned', 'in_progress', 'completed', 'deferred', 'cancelled'])
const validPriorities = new Set<TaskPriority>(['low', 'medium', 'high'])

export function isValidLocalDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year!, month! - 1, day!)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month! - 1 && date.getUTCDate() === day
}

export function isValidMinuteOfDay(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < 1440
}

export function validateTaskDraft(draft: TaskDraft, activeCategoryIds: ReadonlySet<string>): ValidationResult<TaskDraft> {
  const errors: Record<string, string> = {}
  const title = draft.title.trim()
  if (!title) errors.title = 'Enter a task title.'
  if (!activeCategoryIds.has(draft.categoryId)) errors.categoryId = 'Choose an active category.'
  if (!validStatuses.has(draft.status)) errors.status = 'Choose a valid status.'
  if (!validPriorities.has(draft.priority)) errors.priority = 'Choose a valid priority.'
  if (!validActivityTypes.has(draft.activityType)) errors.activityType = 'Choose a valid activity type.'
  if (draft.estimatedMinutes !== null && (!Number.isSafeInteger(draft.estimatedMinutes) || draft.estimatedMinutes <= 0)) errors.estimatedMinutes = 'Estimated duration must be a positive whole number of minutes.'
  if (draft.actualMinutes !== null && (!Number.isSafeInteger(draft.actualMinutes) || draft.actualMinutes <= 0)) errors.actualMinutes = 'Actual duration must be a positive whole number of minutes.'
  if (draft.scheduledStartMinutes !== null && !isValidMinuteOfDay(draft.scheduledStartMinutes)) errors.scheduledStartMinutes = 'Choose a valid time of day.'
  if (draft.scheduledDate !== null && !isValidLocalDate(draft.scheduledDate)) errors.scheduledDate = 'Choose a valid calendar date.'
  if (draft.deadlineDate !== null && !isValidLocalDate(draft.deadlineDate)) errors.deadlineDate = 'Choose a valid calendar date.'
  if (draft.status === 'inbox' && draft.scheduledDate) errors.scheduledDate = 'Inbox tasks cannot have a scheduled date.'
  if (Object.keys(errors).length) return { valid: false, errors }
  return { valid: true, value: { ...draft, title } }
}

export function validateRoutineDraft(draft: RoutineDraft, activeCategoryIds: ReadonlySet<string>): ValidationResult<RoutineDraft> {
  const errors: Record<string, string> = {}
  if (!draft.title.trim()) errors.title = 'Enter a routine title.'
  if (!activeCategoryIds.has(draft.categoryId)) errors.categoryId = 'Choose an active category.'
  if (!validActivityTypes.has(draft.activityType)) errors.activityType = 'Choose a valid activity type.'
  if (!['daily', 'weekly', 'custom_days'].includes(draft.recurrenceType)) errors.recurrenceType = 'Choose a recurrence pattern.'
  const weekdaysValid = draft.daysOfWeek.every((day) => Number.isInteger(day) && day >= 0 && day <= 6)
  if (!weekdaysValid) errors.daysOfWeek = 'Choose valid weekdays.'
  if (draft.recurrenceType === 'daily' && draft.daysOfWeek.length !== 0) errors.daysOfWeek = 'Daily routines do not use selected weekdays.'
  if ((draft.recurrenceType === 'weekly' || draft.recurrenceType === 'custom_days') && draft.daysOfWeek.length === 0) errors.daysOfWeek = 'Choose at least one weekday.'
  if (new Set(draft.daysOfWeek).size !== draft.daysOfWeek.length) errors.daysOfWeek = 'Each weekday can only be selected once.'
  if (!Number.isSafeInteger(draft.defaultDurationMinutes) || draft.defaultDurationMinutes <= 0) errors.defaultDurationMinutes = 'Default duration must be a positive whole number of minutes.'
  if (!Number.isSafeInteger(draft.minWeeklyMinutes) || draft.minWeeklyMinutes < 0) errors.minWeeklyMinutes = 'Minimum weekly minutes must be zero or more.'
  if (!Number.isSafeInteger(draft.desiredWeeklyMinutes) || draft.desiredWeeklyMinutes < draft.minWeeklyMinutes) errors.desiredWeeklyMinutes = 'Desired weekly minutes must be at least the minimum.'
  if (draft.preferredStartMinutes !== null && !isValidMinuteOfDay(draft.preferredStartMinutes)) errors.preferredStartMinutes = 'Choose a valid time of day.'
  if (Object.keys(errors).length) return { valid: false, errors }
  return { valid: true, value: { ...draft, title: draft.title.trim(), daysOfWeek: normalizeDays(draft.daysOfWeek) } }
}

export function normalizeDays(days: number[]): number[] {
  return [...new Set(days)].sort((left, right) => left - right)
}

export function taskCompletionPatch(task: Task, actualMinutes: number | null, now: string): Partial<Task> {
  return { status: 'completed', completedAt: now, actualMinutes: actualMinutes ?? task.actualMinutes }
}

export function taskReopenPatch(status: 'inbox' | 'planned' | 'in_progress' | 'deferred', scheduledDate: string | null, existingDeferredFromDate: string | null = null): Partial<Task> {
  return { status, completedAt: null, actualMinutes: null, scheduledDate, deferredFromDate: existingDeferredFromDate ?? (status === 'deferred' ? scheduledDate : null) }
}

export function preserveDeferredFromDate(
  currentDeferredFromDate: string | null,
  currentScheduledDate: string | null,
  nextScheduledDate: string | null,
  markAsDeferred = false,
): string | null {
  if (currentDeferredFromDate !== null) return currentDeferredFromDate
  if (currentScheduledDate !== null && (markAsDeferred || (nextScheduledDate !== null && currentScheduledDate !== nextScheduledDate))) return currentScheduledDate
  return null
}

export function routineDaysMatch(routine: Pick<Routine, 'recurrenceType' | 'daysOfWeek'>, weekday: number): boolean {
  if (routine.recurrenceType === 'daily') return true
  return routine.daysOfWeek.includes(weekday)
}
