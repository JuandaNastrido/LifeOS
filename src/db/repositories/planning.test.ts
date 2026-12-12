import { afterEach, describe, expect, it } from 'vitest'
import { LifeOSDatabase } from '../database'
import type { Task } from '../types'
import { archiveTaskCategory, listTaskCategories, saveTaskCategory } from './taskCategories'
import { createTaskDraft, materializeRoutineCancellation, materializeRoutineCompletion, saveTask, updateTaskStatus } from './tasks'
import { createRoutineDraft, deleteRoutine, saveRoutine } from './routines'
import { projectRoutineOccurrences } from '../../domain/planning/routineProjection'

const databases: LifeOSDatabase[] = []
async function freshDatabase() {
  const database = new LifeOSDatabase(`lifeos-planning-repo-${crypto.randomUUID()}`)
  databases.push(database)
  await database.open()
  return database
}
afterEach(async () => Promise.all(databases.splice(0).map(async (database) => { database.close(); await database.delete() })))

describe('planning repositories', () => {
  it('creates, updates, completes, reopens, and deletes manual tasks with lifecycle metadata', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const draft = { ...createTaskDraft(category.id), title: 'Write report', scheduledDate: '2026-12-10', status: 'planned' as const, estimatedMinutes: 50 }
    const created = await saveTask(database, draft)
    expect(created).toMatchObject({ status: 'planned', scheduledDate: '2026-12-10', routineId: null, occurrenceDate: null })
    await updateTaskStatus(database, created.id, 'completed', 42)
    const completed = await database.tasks.get(created.id)
    expect(completed).toMatchObject({ status: 'completed', actualMinutes: 42 })
    expect(completed?.completedAt).toBeTruthy()
    await updateTaskStatus(database, created.id, 'planned')
    expect(await database.tasks.get(created.id)).toMatchObject({ status: 'planned', completedAt: null })
    await database.tasks.delete(created.id)
    expect(await database.tasks.get(created.id)).toBeUndefined()
  })

  it('prevents a task or routine from referencing an archived category while retaining historical category labels', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const task = await saveTask(database, { ...createTaskDraft(category.id), title: 'Historical task' })
    const renamed = await saveTaskCategory(database, { id: category.id, name: 'Campus', colorToken: 'accent-secondary', sortOrder: 0 })
    expect(await database.tasks.get(task.id)).toMatchObject({ categoryId: category.id })
    expect(renamed.name).toBe('Campus')
    await archiveTaskCategory(database, category.id)
    expect((await listTaskCategories(database)).find((item) => item.id === category.id)?.isArchived).toBe(true)
    await expect(saveTask(database, { ...createTaskDraft(category.id), title: 'New task' })).rejects.toThrow('active category')
    const routineDraft = { ...createRoutineDraft(category.id), title: 'Run', recurrenceType: 'daily' as const, daysOfWeek: [] }
    await expect(saveRoutine(database, routineDraft)).rejects.toThrow('active category')
  })

  it('creates routines without materializing future tasks and materializes a matching occurrence once', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const routine = await saveRoutine(database, { ...createRoutineDraft(category.id), title: 'Study', recurrenceType: 'daily', daysOfWeek: [] })
    expect(await database.tasks.count()).toBe(0)
    const projected = projectRoutineOccurrences([routine], [category], { startDate: '2026-12-10', endDate: '2026-12-10' })[0]!
    const first = await materializeRoutineCompletion(database, projected, 30)
    const repeated = await materializeRoutineCompletion(database, projected, 30)
    expect(repeated.id).toBe(first.id)
    expect(await database.tasks.where('[routineId+occurrenceDate]').equals([routine.id, '2026-12-10']).count()).toBe(1)
    expect(projectRoutineOccurrences([routine], [category], { startDate: '2026-12-10', endDate: '2026-12-10' }, await database.tasks.toArray())).toEqual([])
  })

  it('enforces the unique compound occurrence index and preserves task history when deleting a routine', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const routine = await saveRoutine(database, { ...createRoutineDraft(category.id), title: 'Walk', recurrenceType: 'daily', daysOfWeek: [] })
    const occurrence = projectRoutineOccurrences([routine], [category], { startDate: '2026-12-10', endDate: '2026-12-10' })[0]!
    const cancelled = await materializeRoutineCancellation(database, occurrence)
    const duplicate: Task = { ...cancelled, id: crypto.randomUUID() }
    await expect(database.tasks.add(duplicate)).rejects.toMatchObject({ name: 'ConstraintError' })
    await deleteRoutine(database, routine.id)
    expect(await database.routines.get(routine.id)).toBeUndefined()
    expect(await database.tasks.get(cancelled.id)).toMatchObject({ title: 'Walk', status: 'cancelled', routineId: null, occurrenceDate: null })
  })
})
