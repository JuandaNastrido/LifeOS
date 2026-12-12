import { addDays, endOfWeek, format, isValid, parseISO, startOfWeek } from 'date-fns'
import type { Routine, Task, UserSettings } from '../../db/types'
import type { DateRange, PlanningTimeSummary, VirtualRoutineOccurrence } from './types'
import { occurrenceKey } from './routineProjection'

const activityTypes = ['fixed_commitment', 'flexible_task', 'learning', 'personal', 'rest_leisure'] as const

export function getActiveWindowMinutes(settings: Pick<UserSettings, 'dailyActiveStartMinutes' | 'dailyActiveEndMinutes'>): number {
  const { dailyActiveStartMinutes: start, dailyActiveEndMinutes: end } = settings
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 1440 || start >= end) return 0
  return end - start
}

export function getWeekDateRange(date: string, weekStartsOn: 0 | 1): DateRange {
  const parsed = parseISO(date)
  if (!isValid(parsed)) return { startDate: date, endDate: date }
  const start = startOfWeek(parsed, { weekStartsOn })
  const end = endOfWeek(parsed, { weekStartsOn })
  return { startDate: format(start, 'yyyy-MM-dd'), endDate: format(end, 'yyyy-MM-dd') }
}

export function calculateDailyTimeSummary(
  date: string,
  settings: Pick<UserSettings, 'dailyActiveStartMinutes' | 'dailyActiveEndMinutes' | 'weekStartsOn'>,
  tasks: readonly Task[],
  occurrences: readonly VirtualRoutineOccurrence[] = [],
  activeRoutines: readonly Routine[] = [],
): PlanningTimeSummary {
  return calculateTimeSummary({ startDate: date, endDate: date }, getActiveWindowMinutes(settings), tasks, occurrences, activeRoutines, getWeekDateRange(date, settings.weekStartsOn))
}

export function calculateWeeklyTimeSummary(
  date: string,
  settings: Pick<UserSettings, 'dailyActiveStartMinutes' | 'dailyActiveEndMinutes' | 'weekStartsOn'>,
  tasks: readonly Task[],
  occurrences: readonly VirtualRoutineOccurrence[] = [],
  activeRoutines: readonly Routine[] = [],
): PlanningTimeSummary {
  const activeWindowMinutes = getActiveWindowMinutes(settings) * 7
  const range = getWeekDateRange(date, settings.weekStartsOn)
  return calculateTimeSummary(range, activeWindowMinutes, tasks, occurrences, activeRoutines, range)
}

export function calculateTimeSummary(
  range: DateRange,
  activeWindowMinutes: number,
  tasks: readonly Task[],
  occurrences: readonly VirtualRoutineOccurrence[] = [],
  activeRoutines: readonly Routine[] = [],
  targetRange: DateRange = range,
): PlanningTimeSummary {
  const scheduledByActivity = zeroActivityRecord()
  const completedByActivity = zeroActivityRecord()
  const materialized = new Set(tasks
    .filter((task) => task.routineId !== null && task.occurrenceDate !== null)
    .map((task) => occurrenceKey(task.routineId!, task.occurrenceDate!)))
  const scopedTasks = tasks.filter((task) => task.scheduledDate !== null && inRange(task.scheduledDate, range) && task.status !== 'cancelled')
  const scopedOccurrences = occurrences.filter((occurrence) => inRange(occurrence.occurrenceDate, range) && !materialized.has(occurrence.id))
  let scheduledMinutes = 0
  const completedTasks = tasks.filter((task) => task.status === 'completed' && task.completedAt !== null && inRange(localDate(task.completedAt), range))
  let completedRecordedMinutes = 0
  const completedTaskCount = completedTasks.length

  for (const task of scopedTasks) {
    const minutes = safeDuration(task.estimatedMinutes)
    scheduledMinutes += minutes
    scheduledByActivity[task.activityType] += minutes
  }
  for (const task of completedTasks) {
    const actual = safeDuration(task.actualMinutes)
    completedRecordedMinutes += actual
    completedByActivity[task.activityType] += actual
  }
  for (const occurrence of scopedOccurrences) {
    const minutes = safeDuration(occurrence.durationMinutes)
    scheduledMinutes += minutes
    scheduledByActivity[occurrence.activityType] += minutes
  }

  const targets = activeRoutines.filter((routine) => routine.isActive).map((routine) => {
    const completedForRoutine = tasks.filter((task) => task.routineId === routine.id && task.occurrenceDate !== null && task.status === 'completed' && task.completedAt !== null && inRange(localDate(task.completedAt), targetRange))
      .reduce((sum, task) => sum + safeDuration(task.actualMinutes), 0)
    return { minimum: safeNonNegative(routine.minWeeklyMinutes), desired: safeNonNegative(routine.desiredWeeklyMinutes), completed: completedForRoutine }
  })
  const minimumWeeklyTargetMinutes = targets.reduce((sum, target) => sum + target.minimum, 0)
  const desiredWeeklyTargetMinutes = targets.reduce((sum, target) => sum + target.desired, 0)
  const remainingMinimumMinutes = targets.reduce((sum, target) => sum + Math.max(0, target.minimum - target.completed), 0)
  const remainingDesiredMinutes = targets.reduce((sum, target) => sum + Math.max(0, target.desired - target.completed), 0)
  const active = safeNonNegative(activeWindowMinutes)
  const safeScheduled = safeNonNegative(scheduledMinutes)
  return {
    activeWindowMinutes: active,
    scheduledMinutes: safeScheduled,
    completedRecordedMinutes: safeNonNegative(completedRecordedMinutes),
    unallocatedMinutes: Math.max(0, active - safeScheduled),
    minimumWeeklyTargetMinutes,
    desiredWeeklyTargetMinutes,
    remainingMinimumMinutes,
    remainingDesiredMinutes,
    scheduledByActivity,
    completedByActivity,
    scheduledTaskCount: scopedTasks.length + scopedOccurrences.length,
    completedTaskCount,
  }
}

export function getCompletedTasksOnDate(tasks: readonly Task[], date: string): Task[] {
  return tasks.filter((task) => task.status === 'completed' && task.completedAt !== null && localDate(task.completedAt) === date)
}

function zeroActivityRecord(): PlanningTimeSummary['scheduledByActivity'] {
  return Object.fromEntries(activityTypes.map((activityType) => [activityType, 0])) as PlanningTimeSummary['scheduledByActivity']
}

function inRange(date: string, range: DateRange): boolean { return date >= range.startDate && date <= range.endDate }
function localDate(timestamp: string): string {
  const parsed = new Date(timestamp)
  return Number.isNaN(parsed.getTime()) ? '' : format(parsed, 'yyyy-MM-dd')
}
function safeDuration(minutes: number | null): number { return Number.isSafeInteger(minutes) && (minutes ?? 0) > 0 ? minutes! : 0 }
function safeNonNegative(minutes: number): number { return Number.isSafeInteger(minutes) && minutes > 0 ? minutes : 0 }

export function formatDuration(minutes: number): string {
  const safe = safeNonNegative(minutes)
  const hours = Math.floor(safe / 60)
  const remainder = safe % 60
  return hours ? `${hours}h ${remainder}m` : `${remainder}m`
}

export function shiftDate(date: string, amount: number): string {
  const parsed = parseISO(date)
  return isValid(parsed) ? format(addDays(parsed, amount), 'yyyy-MM-dd') : date
}
