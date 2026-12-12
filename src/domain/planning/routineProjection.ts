import { eachDayOfInterval, format, getDay, isValid, parseISO } from 'date-fns'
import type { Routine, Task, TaskCategory } from '../../db/types'
import type { DateRange, VirtualRoutineOccurrence } from './types'
import { routineDaysMatch } from './validation'

export function projectRoutineOccurrences(
  routines: readonly Routine[],
  categories: readonly TaskCategory[],
  range: DateRange,
  materializedTasks: readonly Task[] = [],
): VirtualRoutineOccurrence[] {
  const start = parseISO(range.startDate)
  const end = parseISO(range.endDate)
  if (!isValid(start) || !isValid(end) || start > end) return []
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const materializedKeys = new Set(materializedTasks
    .filter((task) => task.routineId !== null && task.occurrenceDate !== null)
    .map((task) => occurrenceKey(task.routineId!, task.occurrenceDate!)))
  const days = eachDayOfInterval({ start, end })
  const occurrences: VirtualRoutineOccurrence[] = []

  for (const routine of routines) {
    if (!routine.isActive) continue
    const category = categoryById.get(routine.categoryId)
    if (!category) continue
    for (const day of days) {
      const occurrenceDate = format(day, 'yyyy-MM-dd')
      if (!routineDaysMatch(routine, getDay(day))) continue
      if (materializedKeys.has(occurrenceKey(routine.id, occurrenceDate))) continue
      occurrences.push({
        id: occurrenceKey(routine.id, occurrenceDate),
        routineId: routine.id,
        routineTitle: routine.title,
        occurrenceDate,
        activityType: routine.activityType,
        categoryId: routine.categoryId,
        categoryName: category.name,
        description: routine.description,
        durationMinutes: routine.defaultDurationMinutes,
        preferredStartMinutes: routine.preferredStartMinutes,
      })
    }
  }
  return occurrences.sort((left, right) => left.occurrenceDate.localeCompare(right.occurrenceDate) || left.routineTitle.localeCompare(right.routineTitle) || left.routineId.localeCompare(right.routineId))
}

export function occurrenceKey(routineId: string, occurrenceDate: string): string {
  return `${routineId}:${occurrenceDate}`
}

