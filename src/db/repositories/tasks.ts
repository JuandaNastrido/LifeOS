import { format } from 'date-fns'
import type { Task, TaskStatus } from '../types'
import type { LifeOSDatabase } from '../database'
import { validateTaskDraft, taskCompletionPatch, taskReopenPatch } from '../../domain/planning/validation'
import type { TaskDraft, VirtualRoutineOccurrence } from '../../domain/planning/types'

const nowIso = () => new Date().toISOString()
const today = () => format(new Date(), 'yyyy-MM-dd')

export async function listTasks(database: LifeOSDatabase): Promise<Task[]> {
  return database.tasks.toArray()
}

export async function saveTask(database: LifeOSDatabase, draft: TaskDraft, taskId?: string): Promise<Task> {
  return database.transaction('rw', database.tasks, database.taskCategories, async () => {
    const categories = await database.taskCategories.toArray()
    const validation = validateTaskDraft(draft, new Set(categories.filter((category) => !category.isArchived).map((category) => category.id)))
    if (!validation.valid) throw new Error(Object.values(validation.errors)[0])
    const existing = taskId ? await database.tasks.get(taskId) : undefined
    if (taskId && !existing) throw new Error('Task no longer exists.')
    const timestamp = nowIso()
    const task: Task = {
      id: existing?.id ?? crypto.randomUUID(),
      title: validation.value.title,
      description: validation.value.description.trim(),
      status: !existing && validation.value.scheduledDate === null && validation.value.status !== 'completed' && validation.value.status !== 'cancelled' ? 'inbox' : validation.value.scheduledDate && validation.value.status === 'inbox' ? 'planned' : validation.value.status,
      priority: validation.value.priority,
      activityType: validation.value.activityType,
      categoryId: validation.value.categoryId,
      goalId: existing?.goalId ?? null,
      routineId: existing?.routineId ?? null,
      occurrenceDate: existing?.occurrenceDate ?? null,
      scheduledDate: validation.value.scheduledDate,
      scheduledStartMinutes: validation.value.scheduledStartMinutes,
      deadlineDate: validation.value.deadlineDate,
      estimatedMinutes: validation.value.estimatedMinutes,
      actualMinutes: validation.value.actualMinutes,
      completedAt: validation.value.status === 'completed' ? existing?.completedAt ?? timestamp : null,
      deferredFromDate: existing?.deferredFromDate ?? null,
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    }
    await database.tasks.put(task)
    return task
  })
}

export async function updateTaskStatus(database: LifeOSDatabase, taskId: string, status: TaskStatus, actualMinutes?: number | null): Promise<void> {
  const task = await database.tasks.get(taskId)
  if (!task) throw new Error('Task no longer exists.')
  if (status === 'completed') {
    if (actualMinutes !== undefined && actualMinutes !== null && (!Number.isSafeInteger(actualMinutes) || actualMinutes <= 0)) throw new Error('Actual duration must be a positive whole number of minutes.')
    await database.tasks.update(taskId, { ...taskCompletionPatch(task, actualMinutes ?? null, nowIso()), updatedAt: nowIso() })
    return
  }
  if (status === 'cancelled') {
    await database.tasks.update(taskId, { status, completedAt: null, updatedAt: nowIso() })
    return
  }
  const scheduledDate = status === 'inbox' ? null : task.scheduledDate ?? today()
  await database.tasks.update(taskId, { ...taskReopenPatch(status as 'inbox' | 'planned' | 'in_progress' | 'deferred', scheduledDate), updatedAt: nowIso() })
}

export async function scheduleTask(database: LifeOSDatabase, taskId: string, scheduledDate: string, scheduledStartMinutes: number | null): Promise<void> {
  const task = await database.tasks.get(taskId)
  if (!task) throw new Error('Task no longer exists.')
  if (task.status === 'completed' || task.status === 'cancelled') throw new Error('Completed or cancelled tasks cannot be scheduled.')
  const originalDate = task.scheduledDate ?? task.deferredFromDate
  await database.tasks.update(taskId, {
    scheduledDate,
    scheduledStartMinutes,
    status: task.status === 'inbox' ? 'planned' : task.status,
    deferredFromDate: originalDate && originalDate !== scheduledDate ? originalDate : task.deferredFromDate,
    completedAt: null,
    updatedAt: nowIso(),
  })
}

export async function deferTask(database: LifeOSDatabase, taskId: string, targetDate: string, targetStartMinutes: number | null): Promise<void> {
  const task = await database.tasks.get(taskId)
  if (!task) throw new Error('Task no longer exists.')
  const originalDate = task.deferredFromDate ?? task.scheduledDate ?? today()
  await database.tasks.update(taskId, { status: 'deferred', scheduledDate: targetDate, scheduledStartMinutes: targetStartMinutes, deferredFromDate: originalDate, completedAt: null, updatedAt: nowIso() })
}

export async function deleteTask(database: LifeOSDatabase, taskId: string): Promise<void> {
  await database.tasks.delete(taskId)
}

export async function materializeRoutineCompletion(database: LifeOSDatabase, occurrence: VirtualRoutineOccurrence, actualMinutes?: number | null): Promise<Task> {
  return materializeOccurrence(database, occurrence, (existing, timestamp) => ({
    ...existing,
    status: 'completed',
    scheduledDate: occurrence.occurrenceDate,
    scheduledStartMinutes: occurrence.preferredStartMinutes,
    estimatedMinutes: occurrence.durationMinutes,
    actualMinutes: actualMinutes ?? existing.actualMinutes,
    completedAt: existing.status === 'completed' ? existing.completedAt : timestamp,
    updatedAt: timestamp,
  }))
}

export async function materializeRoutineDeferral(database: LifeOSDatabase, occurrence: VirtualRoutineOccurrence, targetDate: string, targetStartMinutes: number | null, status: 'deferred' | 'planned' = 'deferred'): Promise<Task> {
  return materializeOccurrence(database, occurrence, (existing, timestamp) => ({ ...existing, status, scheduledDate: targetDate, scheduledStartMinutes: targetStartMinutes, estimatedMinutes: occurrence.durationMinutes, deferredFromDate: occurrence.occurrenceDate, completedAt: null, updatedAt: timestamp }))
}

export async function materializeRoutineCancellation(database: LifeOSDatabase, occurrence: VirtualRoutineOccurrence): Promise<Task> {
  return materializeOccurrence(database, occurrence, (existing, timestamp) => ({ ...existing, status: 'cancelled', scheduledDate: occurrence.occurrenceDate, scheduledStartMinutes: occurrence.preferredStartMinutes, estimatedMinutes: occurrence.durationMinutes, completedAt: null, updatedAt: timestamp }))
}

export async function materializeRoutineOverride(database: LifeOSDatabase, occurrence: VirtualRoutineOccurrence, override: { title: string; preferredStartMinutes: number | null; durationMinutes: number }): Promise<Task> {
  if (!override.title.trim() || !Number.isSafeInteger(override.durationMinutes) || override.durationMinutes <= 0 || (override.preferredStartMinutes !== null && (!Number.isInteger(override.preferredStartMinutes) || override.preferredStartMinutes < 0 || override.preferredStartMinutes >= 1440))) throw new Error('The occurrence override is invalid.')
  return materializeOccurrence(database, occurrence, (existing, timestamp) => ({ ...existing, title: override.title.trim(), scheduledStartMinutes: override.preferredStartMinutes, estimatedMinutes: override.durationMinutes, scheduledDate: occurrence.occurrenceDate, status: existing.status === 'cancelled' ? 'planned' : existing.status, updatedAt: timestamp }))
}

async function materializeOccurrence(database: LifeOSDatabase, occurrence: VirtualRoutineOccurrence, update: (existing: Task, timestamp: string) => Task): Promise<Task> {
  return database.transaction('rw', database.tasks, database.routines, database.taskCategories, async () => {
    const routine = await database.routines.get(occurrence.routineId)
    if (!routine) throw new Error('Routine no longer exists.')
    const category = await database.taskCategories.get(routine.categoryId)
    if (!category) throw new Error('Routine category no longer exists.')
    const existing = await database.tasks.where('[routineId+occurrenceDate]').equals([occurrence.routineId, occurrence.occurrenceDate]).first()
    const timestamp = nowIso()
    const base: Task = existing ?? {
      id: crypto.randomUUID(), title: occurrence.routineTitle, description: occurrence.description, status: 'planned', priority: 'medium',
      activityType: occurrence.activityType, categoryId: occurrence.categoryId, goalId: null, routineId: occurrence.routineId,
      occurrenceDate: occurrence.occurrenceDate, scheduledDate: occurrence.occurrenceDate, scheduledStartMinutes: occurrence.preferredStartMinutes,
      deadlineDate: null, estimatedMinutes: occurrence.durationMinutes, actualMinutes: null, completedAt: null, deferredFromDate: null,
      createdAt: timestamp, updatedAt: timestamp,
    }
    const task = update(base, timestamp)
    await database.tasks.put(task)
    return task
  })
}

export function createTaskDraft(categoryId: string): TaskDraft {
  return { title: '', description: '', status: 'inbox', priority: 'medium', activityType: 'flexible_task', categoryId, deadlineDate: null, scheduledDate: null, scheduledStartMinutes: null, estimatedMinutes: null, actualMinutes: null }
}

