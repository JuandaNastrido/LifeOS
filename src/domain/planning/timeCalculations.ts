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
  settings: Pick<UserSettings, 'dailyActiveStartMinutes' | 'dailyActiveEndMinutes'>,
  tasks: readonly Task[],
  occurrences: readonly VirtualRoutineOccurrence[] = [],
  activeRoutines: readonly Routine[] = [],
): PlanningTimeSummary {
  return calculateTimeSummary({ startDate: date, endDate: date }, getActiveWindowMinutes(settings), tasks, occurrences, activeRoutines)
}

export function calculateWeeklyTimeSummary(
  date: string,
  settings: Pick<UserSettings, 'dailyActiveStartMinutes' | 'dailyActiveEndMinutes' | 'weekStartsOn'>,
  tasks: readonly Task[],
  occurrences: readonly VirtualRoutineOccurrence[] = [],
  activeRoutines: readonly Routine[] = [],
): PlanningTimeSummary {
  const activeWindowMinutes = getActiveWindowMinutes(settings) * 7
  return calculateTimeSummary(getWeekDateRange(date, settings.weekStartsOn), activeWindowMinutes, tasks, occurrences, activeRoutines)
}

export function calculateTimeSummary(
  range: DateRange,
  activeWindowMinutes: number,
  tasks: readonly Task[],
  occurrences: readonly VirtualRoutineOccurrence[] = [],
  activeRoutines: readonly Routine[] = [],
): PlanningTimeSummary {
  const scheduledByActivity = zeroActivityRecord()
  const completedByActivity = zeroActivityRecord()
  const materialized = new Set(tasks
    .filter((task) => task.routineId !== null && task.occurrenceDate !== null)
    .map((task) => occurrenceKey(task.routineId!, task.occurrenceDate!)))
  const scopedTasks = tasks.filter((task) => task.scheduledDate !== null && inRange(task.scheduledDate, range) && task.status !== 'cancelled')
  const scopedOccurrences = occurrences.filter((occurrence) => inRange(occurrence.occurrenceDate, range) && !materialized.has(occurrence.id))
  let scheduledMinutes = 0
  let completedRecordedMinutes = 0
  let completedTaskCount = 0

  for (const task of scopedTasks) {
    const minutes = safeDuration(task.estimatedMinutes)
    scheduledMinutes += minutes
    scheduledByActivity[task.activityType] += minutes
    if (task.status === 'completed') {
      completedTaskCount += 1
      const actual = safeDuration(task.actualMinutes)
      completedRecordedMinutes += actual
      completedByActivity[task.activityType] += actual
    }
  }
  for (const occurrence of scopedOccurrences) {
    const minutes = safeDuration(occurrence.durationMinutes)
    scheduledMinutes += minutes
    scheduledByActivity[occurrence.activityType] += minutes
  }

  const minimumWeeklyTargetMinutes = activeRoutines.reduce((sum, routine) => sum + safeNonNegative(routine.minWeeklyMinutes), 0)
  const desiredWeeklyTargetMinutes = activeRoutines.reduce((sum, routine) => sum + safeNonNegative(routine.desiredWeeklyMinutes), 0)
  const active = safeNonNegative(activeWindowMinutes)
  const safeScheduled = safeNonNegative(scheduledMinutes)
  return {
    activeWindowMinutes: active,
    scheduledMinutes: safeScheduled,
    completedRecordedMinutes: safeNonNegative(completedRecordedMinutes),
    unallocatedMinutes: Math.max(0, active - safeScheduled),
    minimumWeeklyTargetMinutes,
    desiredWeeklyTargetMinutes,
    remainingMinimumMinutes: Math.max(0, minimumWeeklyTargetMinutes - completedRecordedMinutes),
    remainingDesiredMinutes: Math.max(0, desiredWeeklyTargetMinutes - completedRecordedMinutes),
    scheduledByActivity,
    completedByActivity,
    scheduledTaskCount: scopedTasks.length + scopedOccurrences.length,
    completedTaskCount,
  }
}

function zeroActivityRecord(): PlanningTimeSummary['scheduledByActivity'] {
  return Object.fromEntries(activityTypes.map((activityType) => [activityType, 0])) as PlanningTimeSummary['scheduledByActivity']
}

function inRange(date: string, range: DateRange): boolean { return date >= range.startDate && date <= range.endDate }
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
