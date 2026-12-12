import type { Task, TaskCategory } from '../../db/types'
import type { TaskFilters } from './types'

export function filterTasks(tasks: readonly Task[], filters: TaskFilters = {}): Task[] {
  const query = filters.query?.trim().toLocaleLowerCase() ?? ''
  return tasks.filter((task) => {
    if (query && !`${task.title} ${task.description}`.toLocaleLowerCase().includes(query)) return false
    if (filters.status && filters.status !== 'all' && task.status !== filters.status) return false
    if (filters.priority && filters.priority !== 'all' && task.priority !== filters.priority) return false
    if (filters.categoryId && filters.categoryId !== 'all' && task.categoryId !== filters.categoryId) return false
    if (filters.activityType && filters.activityType !== 'all' && task.activityType !== filters.activityType) return false
    if (filters.date && task.scheduledDate !== filters.date) return false
    if (filters.deadlineDate && task.deadlineDate !== filters.deadlineDate) return false
    return true
  }).sort((left, right) => (left.scheduledDate ?? '9999-12-31').localeCompare(right.scheduledDate ?? '9999-12-31') || left.title.localeCompare(right.title))
}

export function activeCategories(categories: readonly TaskCategory[]): TaskCategory[] {
  return categories.filter((category) => !category.isArchived).sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name))
}

export function scheduledTaskDuration(task: Pick<Task, 'estimatedMinutes'>): number {
  return Number.isSafeInteger(task.estimatedMinutes) && (task.estimatedMinutes ?? 0) > 0 ? task.estimatedMinutes! : 0
}

