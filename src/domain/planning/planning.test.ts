import { describe, expect, it } from 'vitest'
import type { Routine, Task, TaskCategory, UserSettings } from '../../db/types'
import { calculateDailyTimeSummary, calculateWeeklyTimeSummary, formatDuration, getActiveWindowMinutes, getWeekDateRange, getCompletedTasksOnDate, shiftDate } from './timeCalculations'
import { projectRoutineOccurrences } from './routineProjection'
import { activeCategories, filterTasks, scheduledTaskDuration } from './taskCalculations'
import { isValidLocalDate, normalizeDays, preserveDeferredFromDate, routineDaysMatch, taskCompletionPatch, taskReopenPatch, validateRoutineDraft, validateTaskDraft } from './validation'
import type { RoutineDraft, TaskDraft } from './types'

const settings = { dailyActiveStartMinutes: 300, dailyActiveEndMinutes: 1320, weekStartsOn: 1 } as Pick<UserSettings, 'dailyActiveStartMinutes' | 'dailyActiveEndMinutes' | 'weekStartsOn'>
const category: TaskCategory = { id: 'cat', name: 'Personal', colorToken: 'accent-primary', isDefault: true, isArchived: false, sortOrder: 0, createdAt: '', updatedAt: '' }

function routine(overrides: Partial<Routine> = {}): Routine {
  return { id: 'r1', title: 'Read', description: 'Reading', categoryId: 'cat', activityType: 'learning', recurrenceType: 'daily', daysOfWeek: [], preferredStartMinutes: 480, defaultDurationMinutes: 30, minWeeklyMinutes: 60, desiredWeeklyMinutes: 120, isActive: true, createdAt: '', updatedAt: '', ...overrides }
}
function task(overrides: Partial<Task> = {}): Task {
  return { id: 't1', title: 'Task', description: '', status: 'planned', priority: 'medium', activityType: 'flexible_task', categoryId: 'cat', goalId: null, routineId: null, occurrenceDate: null, scheduledDate: '2026-12-07', scheduledStartMinutes: 600, deadlineDate: null, estimatedMinutes: 45, actualMinutes: null, completedAt: null, deferredFromDate: null, createdAt: '', updatedAt: '', ...overrides }
}

describe('planning time calculations', () => {
  it('uses a 1020-minute daily and 7140-minute weekly default window', () => {
    expect(getActiveWindowMinutes(settings)).toBe(1020)
    expect(calculateWeeklyTimeSummary('2026-12-09', settings, []).activeWindowMinutes).toBe(7140)
  })

  it('calculates scheduled, completed actual, routine targets, and unallocated time without filling it', () => {
    const routines = [routine()]
    const summary = calculateDailyTimeSummary('2026-12-07', settings, [task({ status: 'completed', completedAt: '2026-12-07T12:00:00', actualMinutes: 25 })], [], routines)
    expect(summary).toMatchObject({ activeWindowMinutes: 1020, scheduledMinutes: 45, completedRecordedMinutes: 25, unallocatedMinutes: 975, minimumWeeklyTargetMinutes: 60, desiredWeeklyTargetMinutes: 120, remainingMinimumMinutes: 60, remainingDesiredMinutes: 120, completedTaskCount: 1 })
    expect(summary.completedByActivity.flexible_task).toBe(25)
  })

  it('sums each activity type once and ignores cancelled tasks and invalid or missing durations', () => {
    const activityTypes: Task['activityType'][] = ['fixed_commitment', 'flexible_task', 'learning', 'personal', 'rest_leisure']
    const tasks = activityTypes.map((activityType, index) => task({ id: `t${index}`, activityType, estimatedMinutes: index === 0 ? null : index === 1 ? 0 : 10 }))
    tasks.push(task({ id: 'cancelled', status: 'cancelled', estimatedMinutes: 900 }))
    const summary = calculateDailyTimeSummary('2026-12-07', settings, tasks)
    expect(summary.scheduledMinutes).toBe(30)
    expect(summary.scheduledByActivity).toEqual({ fixed_commitment: 0, flexible_task: 0, learning: 10, personal: 10, rest_leisure: 10 })
    expect(summary.unallocatedMinutes).toBe(990)
    expect(Object.values(summary).some((value) => typeof value === 'number' && !Number.isFinite(value))).toBe(false)
  })

  it('clamps unallocated minutes to zero and respects Sunday and Monday week starts', () => {
    expect(calculateDailyTimeSummary('2026-12-07', settings, [task({ estimatedMinutes: 1400 })]).unallocatedMinutes).toBe(0)
    expect(getWeekDateRange('2026-12-09', 1)).toEqual({ startDate: '2026-12-07', endDate: '2026-12-13' })
    expect(getWeekDateRange('2026-12-09', 0)).toEqual({ startDate: '2026-12-06', endDate: '2026-12-12' })
    expect(getActiveWindowMinutes({ dailyActiveStartMinutes: 50, dailyActiveEndMinutes: 10 })).toBe(0)
  })

  it('rejects invalid active windows and safely handles invalid dates and durations', () => {
    expect(getActiveWindowMinutes({ dailyActiveStartMinutes: -1, dailyActiveEndMinutes: 50 })).toBe(0)
    expect(getActiveWindowMinutes({ dailyActiveStartMinutes: 1.5, dailyActiveEndMinutes: 50 })).toBe(0)
    expect(getActiveWindowMinutes({ dailyActiveStartMinutes: 10, dailyActiveEndMinutes: 1441 })).toBe(0)
    expect(getWeekDateRange('not-a-date', 1)).toEqual({ startDate: 'not-a-date', endDate: 'not-a-date' })
    expect(formatDuration(-5)).toBe('0m')
    expect(formatDuration(60)).toBe('1h 0m')
    expect(shiftDate('not-a-date', 1)).toBe('not-a-date')
    expect(shiftDate('2026-12-07', 1)).toBe('2026-12-08')
    expect(scheduledTaskDuration({ estimatedMinutes: 30 })).toBe(30)
    expect(scheduledTaskDuration({ estimatedMinutes: null })).toBe(0)
    expect(scheduledTaskDuration({ estimatedMinutes: Number.MAX_SAFE_INTEGER + 1 })).toBe(0)
  })

  it('avoids duplicate counting between a projected and persisted occurrence', () => {
    const projected = projectRoutineOccurrences([routine()], [category], { startDate: '2026-12-07', endDate: '2026-12-07' })
    const materialized = task({ id: 'instance', routineId: 'r1', occurrenceDate: '2026-12-07', estimatedMinutes: 30 })
    const summary = calculateDailyTimeSummary('2026-12-07', settings, [materialized], projected, [routine()])
    expect(summary.scheduledMinutes).toBe(30)
    expect(summary.scheduledTaskCount).toBe(1)
  })

  it('tracks weekly targets per routine and only uses each routine’s completed materialized actual minutes', () => {
    const routines = [routine({ id: 'japanese', minWeeklyMinutes: 60, desiredWeeklyMinutes: 100 }), routine({ id: 'reading', minWeeklyMinutes: 40, desiredWeeklyMinutes: 60 })]
    const completed = (id: string, routineId: string | null, actualMinutes: number) => task({ id, status: 'completed', completedAt: '2026-12-10T09:00:00.000Z', routineId, occurrenceDate: routineId ? '2026-12-10' : null, actualMinutes })
    const unrelated = calculateWeeklyTimeSummary('2026-12-09', settings, [completed('university', null, 80)], [], routines)
    expect(unrelated).toMatchObject({ minimumWeeklyTargetMinutes: 100, desiredWeeklyTargetMinutes: 160, remainingMinimumMinutes: 100, remainingDesiredMinutes: 160 })
    const progressed = calculateWeeklyTimeSummary('2026-12-09', settings, [completed('j-task', 'japanese', 70), completed('r-task', 'reading', 10)], [], routines)
    expect(progressed).toMatchObject({ remainingMinimumMinutes: 30, remainingDesiredMinutes: 80 })
    const daily = calculateDailyTimeSummary('2026-12-07', settings, [completed('j-task', 'japanese', 70)], [], routines)
    expect(daily).toMatchObject({ remainingMinimumMinutes: 40, remainingDesiredMinutes: 90 })
    expect(calculateWeeklyTimeSummary('2026-12-09', settings, [completed('j-task', 'japanese', 70)], [], [...routines, routine({ id: 'inactive', isActive: false, minWeeklyMinutes: 999, desiredWeeklyMinutes: 999 })])).toMatchObject({ minimumWeeklyTargetMinutes: 100, desiredWeeklyTargetMinutes: 160, remainingMinimumMinutes: 40 })
  })

  it('uses configured Sunday and Monday weeks for daily routine progress and completion attribution', () => {
    const sundayCompletion = task({ status: 'completed', completedAt: '2026-12-06T16:00:00.000Z', routineId: 'r1', occurrenceDate: '2026-12-06', actualMinutes: 30, scheduledDate: '2026-12-05' })
    const mondayStart = calculateDailyTimeSummary('2026-12-07', settings, [sundayCompletion], [], [routine()])
    const sundayStart = calculateDailyTimeSummary('2026-12-07', { ...settings, weekStartsOn: 0 }, [sundayCompletion], [], [routine()])
    expect(mondayStart.remainingMinimumMinutes).toBe(60)
    expect(sundayStart.remainingMinimumMinutes).toBe(30)
    expect(calculateDailyTimeSummary('2026-12-06', settings, [sundayCompletion]).completedRecordedMinutes).toBe(30)
  })

  it('attributes completion by local completedAt date, including unscheduled tasks, separately from scheduled time', () => {
    const completionDay = task({ id: 'shifted', status: 'completed', scheduledDate: '2026-12-07', completedAt: '2026-12-08T12:30:00', estimatedMinutes: 90, actualMinutes: 35 })
    const inbox = task({ id: 'inbox-done', status: 'completed', scheduledDate: null, completedAt: '2026-12-08T13:00:00', estimatedMinutes: 60, actualMinutes: 20 })
    const cancelled = task({ id: 'cancelled', status: 'cancelled', completedAt: '2026-12-08T14:00:00', actualMinutes: 70 })
    expect(calculateDailyTimeSummary('2026-12-07', settings, [completionDay]).scheduledMinutes).toBe(90)
    expect(calculateDailyTimeSummary('2026-12-08', settings, [completionDay, inbox, cancelled])).toMatchObject({ scheduledMinutes: 0, completedRecordedMinutes: 55, completedTaskCount: 2 })
    expect(getCompletedTasksOnDate([completionDay, inbox, cancelled], '2026-12-08').map(({ id }) => id)).toEqual(['shifted', 'inbox-done'])
  })

  it('ignores out-of-range, unscheduled, and cancelled tasks and counts only completed actual time', () => {
    const tasks = [
      task({ id: 'outside', scheduledDate: '2026-12-08' }),
      task({ id: 'inbox', scheduledDate: null }),
      task({ id: 'cancelled', status: 'cancelled' }),
      task({ id: 'zero-actual', status: 'completed', completedAt: '2026-12-07T12:00:00', actualMinutes: 0 }),
      task({ id: 'unsafe', estimatedMinutes: Number.MAX_SAFE_INTEGER + 1, status: 'completed', completedAt: '2026-12-07T12:00:00', actualMinutes: Number.MAX_SAFE_INTEGER + 1 }),
    ]
    const occurrences = [
      { id: 'r1:2026-12-08', routineId: 'r1', routineTitle: 'Read', occurrenceDate: '2026-12-08', title: 'Outside', description: '', categoryId: 'cat', categoryName: 'Personal', activityType: 'learning', preferredStartMinutes: null, durationMinutes: 20 },
      { id: 'r1:2026-12-07', routineId: 'r1', routineTitle: 'Read', occurrenceDate: '2026-12-07', title: 'Invalid duration', description: '', categoryId: 'cat', categoryName: 'Personal', activityType: 'learning', preferredStartMinutes: null, durationMinutes: Number.MAX_SAFE_INTEGER + 1 },
    ] as const
    const summary = calculateDailyTimeSummary('2026-12-07', settings, tasks, occurrences, [routine({ minWeeklyMinutes: -2, desiredWeeklyMinutes: Number.MAX_SAFE_INTEGER + 1 })])
    expect(summary).toMatchObject({ scheduledMinutes: 45, scheduledTaskCount: 3, completedTaskCount: 2, completedRecordedMinutes: 0, minimumWeeklyTargetMinutes: 0, desiredWeeklyTargetMinutes: 0 })
  })
})

describe('virtual routine projection', () => {
  it('projects deterministic in-memory occurrences for daily, weekly, and custom days only', () => {
    const daily = routine({ id: 'daily' })
    const weekly = routine({ id: 'weekly', recurrenceType: 'weekly', daysOfWeek: [1, 3] })
    const custom = routine({ id: 'custom', recurrenceType: 'custom_days', daysOfWeek: [2, 4] })
    const range = { startDate: '2026-12-07', endDate: '2026-12-13' }
    const first = projectRoutineOccurrences([daily, weekly, custom], [category], range)
    const again = projectRoutineOccurrences([daily, weekly, custom], [category], range)
    expect(first).toHaveLength(11)
    expect(first.map(({ id }) => id)).toEqual(again.map(({ id }) => id))
    expect(first.every((item) => item.categoryName === 'Personal' && item.durationMinutes === 30)).toBe(true)
    expect(projectRoutineOccurrences([{ ...daily, isActive: false }], [category], range)).toEqual([])
    expect(projectRoutineOccurrences([daily], [category], { startDate: '2026-12-08', endDate: '2026-12-07' })).toEqual([])
  })

  it.each(['completed', 'deferred', 'cancelled', 'planned'] as const)('suppresses an already materialized %s occurrence', (status) => {
    const persisted = task({ status, routineId: 'r1', occurrenceDate: '2026-12-07' })
    expect(projectRoutineOccurrences([routine()], [category], { startDate: '2026-12-07', endDate: '2026-12-07' }, [persisted])).toEqual([])
  })

  it('does not project a routine whose category no longer exists', () => {
    expect(projectRoutineOccurrences([routine()], [], { startDate: '2026-12-07', endDate: '2026-12-07' })).toEqual([])
  })
})

describe('planning validation and task filters', () => {
  const draft: TaskDraft = { title: ' Read ', description: '', status: 'inbox', priority: 'medium', activityType: 'learning', categoryId: 'cat', deadlineDate: null, scheduledDate: null, scheduledStartMinutes: null, estimatedMinutes: null, actualMinutes: null }
  const dailyDraft: RoutineDraft = { ...routine(), recurrenceType: 'daily', daysOfWeek: [] }

  it('validates positive task durations, title, and active category references', () => {
    expect(validateTaskDraft(draft, new Set(['cat']))).toMatchObject({ valid: true, value: { title: 'Read' } })
    expect(validateTaskDraft({ ...draft, estimatedMinutes: 0 }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, actualMinutes: -1 }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, title: '  ' }, new Set())).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, estimatedMinutes: -1, actualMinutes: 0, scheduledStartMinutes: 1440 }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, status: 'invalid' as Task['status'] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, priority: 'urgent' as Task['priority'] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, activityType: 'invalid' as Task['activityType'] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, scheduledStartMinutes: -1 }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateTaskDraft({ ...draft, scheduledDate: '2026-12-07' }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(isValidLocalDate('2024-02-29')).toBe(true)
    expect(isValidLocalDate('2026-02-29')).toBe(false)
    expect(isValidLocalDate('2026-2-09')).toBe(false)
    expect(validateTaskDraft({ ...draft, deadlineDate: '2026-13-01' }, new Set(['cat']))).toMatchObject({ valid: false })
  })

  it('validates daily and weekday recurrence rules and weekly targets', () => {
    expect(validateRoutineDraft(dailyDraft, new Set(['cat']))).toMatchObject({ valid: true })
    expect(validateRoutineDraft({ ...dailyDraft, daysOfWeek: [1] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, recurrenceType: 'weekly', daysOfWeek: [] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, recurrenceType: 'custom_days', daysOfWeek: [1, 8] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, desiredWeeklyMinutes: -1 }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, title: ' ', categoryId: 'missing', activityType: 'invalid' as Routine['activityType'], recurrenceType: 'monthly' as Routine['recurrenceType'] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, daysOfWeek: [1, 1] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, defaultDurationMinutes: 0, minWeeklyMinutes: -1, desiredWeeklyMinutes: 30 }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, preferredStartMinutes: 1440 }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, recurrenceType: 'weekly', daysOfWeek: [1, 7] }, new Set(['cat']))).toMatchObject({ valid: false })
    expect(validateRoutineDraft({ ...dailyDraft, recurrenceType: 'weekly', daysOfWeek: [1, 3] }, new Set(['cat']))).toMatchObject({ valid: true, value: { daysOfWeek: [1, 3] } })
  })

  it('filters task rows by text, status, priority, category, activity, scheduled date, and deadline', () => {
    const row = task({ title: 'Read chapter', deadlineDate: '2026-12-08' })
    expect(filterTasks([row], { query: 'chapter', status: 'planned', priority: 'medium', categoryId: 'cat', activityType: 'flexible_task', date: '2026-12-07', deadlineDate: '2026-12-08' })).toEqual([row])
    expect(filterTasks([row], { query: 'missing' })).toEqual([])
    expect(filterTasks([row], { status: 'completed' })).toEqual([])
    expect(filterTasks([row], { priority: 'high' })).toEqual([])
    expect(filterTasks([row], { categoryId: 'other' })).toEqual([])
    expect(filterTasks([row], { activityType: 'learning' })).toEqual([])
    expect(filterTasks([row], { date: '2026-12-08' })).toEqual([])
    expect(filterTasks([row], { deadlineDate: '2026-12-09' })).toEqual([])
    expect(filterTasks([task({ title: 'Z', scheduledDate: null }), task({ id: 'a', title: 'A', scheduledDate: null })])).toHaveLength(2)
    expect(filterTasks([row], { query: '  ', status: 'all', priority: 'all', categoryId: 'all', activityType: 'all' })).toHaveLength(1)
  })

  it('sorts active categories and covers task lifecycle helpers', () => {
    const categories = [
      { ...category, id: 'b', name: 'Beta', sortOrder: 1 },
      { ...category, id: 'archived', name: 'Archived', sortOrder: 0, isArchived: true },
      { ...category, id: 'a', name: 'Alpha', sortOrder: 1 },
    ]
    expect(activeCategories(categories).map(({ id }) => id)).toEqual(['a', 'b'])
    expect(normalizeDays([3, 1, 3, 0])).toEqual([0, 1, 3])
    expect(routineDaysMatch(routine(), 6)).toBe(true)
    expect(routineDaysMatch(routine({ recurrenceType: 'weekly', daysOfWeek: [2] }), 2)).toBe(true)
    expect(routineDaysMatch(routine({ recurrenceType: 'weekly', daysOfWeek: [2] }), 3)).toBe(false)
    expect(taskCompletionPatch(task(), null, 'now')).toEqual({ status: 'completed', completedAt: 'now', actualMinutes: null })
    expect(taskCompletionPatch(task({ actualMinutes: 20 }), 10, 'now')).toEqual({ status: 'completed', completedAt: 'now', actualMinutes: 10 })
    expect(taskCompletionPatch(task({ status: 'completed', actualMinutes: 20 }), null, 'later').actualMinutes).toBe(20)
    expect(taskReopenPatch('inbox', null)).toMatchObject({ completedAt: null, actualMinutes: null, scheduledDate: null, deferredFromDate: null })
    expect(taskReopenPatch('deferred', '2026-12-09')).toMatchObject({ scheduledDate: '2026-12-09', deferredFromDate: '2026-12-09' })
    expect(taskReopenPatch('planned', '2026-12-12', '2026-12-10')).toMatchObject({ scheduledDate: '2026-12-12', deferredFromDate: '2026-12-10' })
    expect(preserveDeferredFromDate(null, '2026-12-10', '2026-12-11')).toBe('2026-12-10')
    expect(preserveDeferredFromDate('2026-12-10', '2026-12-12', '2026-12-13')).toBe('2026-12-10')
    expect(preserveDeferredFromDate(null, '2026-12-10', '2026-12-10')).toBeNull()
    expect(preserveDeferredFromDate(null, '2026-12-10', '2026-12-10', true)).toBe('2026-12-10')
  })
})
