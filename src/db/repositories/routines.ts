import type { Routine } from '../types'
import type { LifeOSDatabase } from '../database'
import { validateRoutineDraft } from '../../domain/planning/validation'
import type { RoutineDraft } from '../../domain/planning/types'

const nowIso = () => new Date().toISOString()

export async function listRoutines(database: LifeOSDatabase): Promise<Routine[]> {
  return database.routines.orderBy('id').toArray()
}

export async function saveRoutine(database: LifeOSDatabase, draft: RoutineDraft, routineId?: string): Promise<Routine> {
  return database.transaction('rw', database.routines, database.taskCategories, async () => {
    const categories = await database.taskCategories.toArray()
    const existing = routineId ? await database.routines.get(routineId) : undefined
    if (routineId && !existing) throw new Error('Routine no longer exists.')
    const allowedCategoryIds = new Set(categories.filter((category) => !category.isArchived || category.id === existing?.categoryId).map((category) => category.id))
    const validation = validateRoutineDraft(draft, allowedCategoryIds)
    if (!validation.valid) throw new Error(Object.values(validation.errors)[0])
    const timestamp = nowIso()
    const routine: Routine = { ...validation.value, id: existing?.id ?? crypto.randomUUID(), createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp }
    await database.routines.put(routine)
    return routine
  })
}

export async function setRoutineActive(database: LifeOSDatabase, routineId: string, isActive: boolean): Promise<void> {
  const routine = await database.routines.get(routineId)
  if (!routine) throw new Error('Routine no longer exists.')
  await database.routines.update(routineId, { isActive, updatedAt: nowIso() })
}

export async function deleteRoutine(database: LifeOSDatabase, routineId: string): Promise<void> {
  await database.transaction('rw', database.routines, database.tasks, async () => {
    const routine = await database.routines.get(routineId)
    if (!routine) return
    const historicalTasks = await database.tasks.where('routineId').equals(routineId).toArray()
    const timestamp = nowIso()
    for (const task of historicalTasks) await database.tasks.update(task.id, { routineId: null, occurrenceDate: null, updatedAt: timestamp })
    await database.routines.delete(routineId)
  })
}

export function createRoutineDraft(categoryId: string): RoutineDraft {
  return { title: '', description: '', categoryId, activityType: 'flexible_task', recurrenceType: 'weekly', daysOfWeek: [], preferredStartMinutes: null, defaultDurationMinutes: 30, minWeeklyMinutes: 0, desiredWeeklyMinutes: 0, isActive: true }
}

