import { afterEach, describe, expect, it } from 'vitest'
import { LifeOSDatabase } from '../database'
import type { Task } from '../types'
import { archiveTaskCategory, listTaskCategories, saveTaskCategory } from './taskCategories'
import { createTaskDraft, deferTask, materializeRoutineCancellation, materializeRoutineCompletion, materializeRoutineDeferral, materializeRoutineOverride, saveTask, scheduleTask, updateTaskStatus } from './tasks'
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

  it('allows editing historical task and routine references to archived categories without allowing new assignments', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const activeReplacement = (await database.taskCategories.toArray()).find((item) => item.id !== category.id && !item.isArchived)!
    const task = await saveTask(database, { ...createTaskDraft(category.id), title: 'Historical task' })
    const routineDraft = { ...createRoutineDraft(category.id), title: 'Historical routine', recurrenceType: 'daily' as const, daysOfWeek: [] }
    const routine = await saveRoutine(database, routineDraft)
    const renamed = await saveTaskCategory(database, { id: category.id, name: 'Campus', colorToken: 'accent-secondary', sortOrder: 0 })
    expect(await database.tasks.get(task.id)).toMatchObject({ categoryId: category.id })
    expect(renamed.name).toBe('Campus')
    await archiveTaskCategory(database, category.id)
    expect((await listTaskCategories(database)).find((item) => item.id === category.id)?.isArchived).toBe(true)
    const editedTask = await saveTask(database, { ...createTaskDraft(category.id), title: 'Edited historical task' }, task.id)
    expect(editedTask).toMatchObject({ id: task.id, title: 'Edited historical task', categoryId: category.id })
    await expect(saveTask(database, { ...createTaskDraft(category.id), title: 'New task' })).rejects.toThrow('active category')
    const editedRoutine = await saveRoutine(database, { ...routineDraft, title: 'Edited historical routine' }, routine.id)
    expect(editedRoutine).toMatchObject({ id: routine.id, title: 'Edited historical routine', categoryId: category.id })
    await expect(saveRoutine(database, { ...routineDraft, title: 'New routine' })).rejects.toThrow('active category')
    expect(await saveTask(database, { ...createTaskDraft(activeReplacement.id), title: 'Reassigned task' }, task.id)).toMatchObject({ categoryId: activeReplacement.id })
    expect(await saveRoutine(database, { ...routineDraft, categoryId: activeReplacement.id }, routine.id)).toMatchObject({ categoryId: activeReplacement.id })
  })

  it('clears completed metadata when reopening and never reuses an old duration on recompletion', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const created = await saveTask(database, { ...createTaskDraft(category.id), title: 'Reopen task', scheduledDate: '2026-12-10', status: 'planned' })
    await updateTaskStatus(database, created.id, 'completed', 60)
    const firstCompletion = await database.tasks.get(created.id)
    expect(firstCompletion?.completedAt).toBeTruthy()
    expect(firstCompletion?.actualMinutes).toBe(60)
    await updateTaskStatus(database, created.id, 'planned')
    expect(await database.tasks.get(created.id)).toMatchObject({ completedAt: null, actualMinutes: null, scheduledDate: '2026-12-10' })
    await updateTaskStatus(database, created.id, 'completed')
    expect(await database.tasks.get(created.id)).toMatchObject({ status: 'completed', actualMinutes: null })
    await updateTaskStatus(database, created.id, 'planned')
    await updateTaskStatus(database, created.id, 'completed', 25)
    expect(await database.tasks.get(created.id)).toMatchObject({ status: 'completed', actualMinutes: 25 })
  })

  it('preserves the original scheduled date when a manual task is moved through scheduleTask or saveTask', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const draft = { ...createTaskDraft(category.id), title: 'Move through schedule', status: 'planned' as const, scheduledDate: '2026-12-10' }
    const viaSchedule = await saveTask(database, draft)
    await scheduleTask(database, viaSchedule.id, '2026-12-11', null)
    expect(await database.tasks.get(viaSchedule.id)).toMatchObject({ scheduledDate: '2026-12-11', deferredFromDate: '2026-12-10' })

    const viaEdit = await saveTask(database, { ...draft, title: 'Move through edit' })
    const movedViaEdit = await saveTask(database, { ...draft, title: 'Move through edit', scheduledDate: '2026-12-11' }, viaEdit.id)
    expect(movedViaEdit).toMatchObject({ scheduledDate: '2026-12-11', deferredFromDate: '2026-12-10' })
  })

  it('keeps D1 through repeated deferrals, scheduleTask, unrelated edits, completion, and reopening', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const task = await saveTask(database, { ...createTaskDraft(category.id), title: 'Deferred provenance', status: 'planned', scheduledDate: '2026-12-10' })
    await deferTask(database, task.id, '2026-12-11', null)
    expect(await database.tasks.get(task.id)).toMatchObject({ scheduledDate: '2026-12-11', deferredFromDate: '2026-12-10' })
    await deferTask(database, task.id, '2026-12-12', null)
    expect(await database.tasks.get(task.id)).toMatchObject({ scheduledDate: '2026-12-12', deferredFromDate: '2026-12-10' })
    await scheduleTask(database, task.id, '2026-12-13', null)
    expect(await database.tasks.get(task.id)).toMatchObject({ scheduledDate: '2026-12-13', deferredFromDate: '2026-12-10' })

    const beforeEdit = await database.tasks.get(task.id)
    const edited = await saveTask(database, { ...createTaskDraft(category.id), title: 'Renamed without moving', status: 'planned', scheduledDate: beforeEdit!.scheduledDate }, task.id)
    expect(edited.deferredFromDate).toBe('2026-12-10')
    await updateTaskStatus(database, task.id, 'completed')
    expect(await database.tasks.get(task.id)).toMatchObject({ status: 'completed', deferredFromDate: '2026-12-10' })
    await updateTaskStatus(database, task.id, 'planned')
    expect(await database.tasks.get(task.id)).toMatchObject({ status: 'planned', scheduledDate: '2026-12-13', deferredFromDate: '2026-12-10' })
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

  it('rejects invalid dates, times, durations, and routine overrides before writing materialized tasks', async () => {
    const database = await freshDatabase()
    const category = (await database.taskCategories.toArray())[0]!
    const routine = await saveRoutine(database, { ...createRoutineDraft(category.id), title: 'Walk', recurrenceType: 'daily', daysOfWeek: [] })
    const occurrence = projectRoutineOccurrences([routine], [category], { startDate: '2026-12-10', endDate: '2026-12-10' })[0]!
    await expect(materializeRoutineCompletion(database, occurrence, 0)).rejects.toThrow('Actual duration')
    await expect(materializeRoutineDeferral(database, occurrence, '2026-02-30', null)).rejects.toThrow('calendar date')
    await expect(materializeRoutineDeferral(database, occurrence, '2026-12-11', 1440)).rejects.toThrow('time of day')
    await expect(materializeRoutineOverride(database, occurrence, { title: 'Invalid', preferredStartMinutes: -1, durationMinutes: 20 })).rejects.toThrow('invalid')
    await expect(materializeRoutineOverride(database, { ...occurrence, occurrenceDate: '2026-2-10' }, { title: 'Invalid date', preferredStartMinutes: null, durationMinutes: 20 })).rejects.toThrow('invalid')
    const task = await saveTask(database, { ...createTaskDraft(category.id), title: 'Schedule validation' })
    await expect(scheduleTask(database, task.id, '2026-04-31', 1500)).rejects.toThrow('calendar date')
    expect(await database.tasks.count()).toBe(1)
  })
})
