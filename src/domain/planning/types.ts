import type { ActivityType, Routine, Task, TaskCategory } from '../../db/types'

export interface DateRange { startDate: string; endDate: string }

export interface VirtualRoutineOccurrence {
  id: string
  routineId: string
  routineTitle: string
  occurrenceDate: string
  activityType: ActivityType
  categoryId: string
  categoryName: string
  description: string
  durationMinutes: number
  preferredStartMinutes: number | null
}

export interface PlanningTimeSummary {
  activeWindowMinutes: number
  scheduledMinutes: number
  completedRecordedMinutes: number
  unallocatedMinutes: number
  minimumWeeklyTargetMinutes: number
  desiredWeeklyTargetMinutes: number
  remainingMinimumMinutes: number
  remainingDesiredMinutes: number
  scheduledByActivity: Record<ActivityType, number>
  completedByActivity: Record<ActivityType, number>
  scheduledTaskCount: number
  completedTaskCount: number
}

export interface TaskDraft {
  title: string
  description: string
  status: Task['status']
  priority: Task['priority']
  activityType: ActivityType
  categoryId: string
  deadlineDate: string | null
  scheduledDate: string | null
  scheduledStartMinutes: number | null
  estimatedMinutes: number | null
  actualMinutes: number | null
}

export type RoutineDraft = Omit<Routine, 'id' | 'createdAt' | 'updatedAt'>

export interface TaskFilters {
  query?: string
  status?: Task['status'] | 'all'
  priority?: Task['priority'] | 'all'
  categoryId?: string | 'all'
  activityType?: ActivityType | 'all'
  date?: string
  deadlineDate?: string
}

export type CategoryColorToken = TaskCategory['colorToken']
