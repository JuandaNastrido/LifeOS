import { format, isValid, parseISO } from 'date-fns'
import { enUS, id } from 'date-fns/locale'
import type { Task, TaskCategory, UserSettings } from '../../db/types'
import { shiftDate } from '../../domain/planning/timeCalculations'

export function categoryName(categoryId: string, categories: TaskCategory[]): string { return categories.find((category) => category.id === categoryId)?.name ?? 'Archived category' }
export function labelStatus(status: Task['status']): string { return status.replace('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) }
export function labelPriority(priority: Task['priority']): string { return priority.charAt(0).toUpperCase() + priority.slice(1) }
export function labelActivity(activity: Task['activityType']): string { return ({ fixed_commitment: 'Fixed commitment', flexible_task: 'Flexible task', learning: 'Learning', personal: 'Personal', rest_leisure: 'Rest and leisure' })[activity] }
export function formatTime(minutes: number): string { return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` }
export function tomorrow(date: string): string { return shiftDate(date, 1) }
export function todayDate(): string { return format(new Date(), 'yyyy-MM-dd') }
export function formatPlanningDate(value: string, settings: Pick<UserSettings, 'dateFormat' | 'locale'>): string {
  const date = parseISO(value)
  if (!isValid(date)) return value
  const locale = settings.locale === 'id-ID' ? id : enUS
  return format(date, settings.dateFormat, { locale })
}
export function planningLocale(settings: Pick<UserSettings, 'locale'>) { return settings.locale === 'id-ID' ? id : enUS }
