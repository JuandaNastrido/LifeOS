import type { TaskCategory } from '../types'
import type { LifeOSDatabase } from '../database'

const nowIso = () => new Date().toISOString()
const colorTokens = new Set(['accent-primary', 'accent-secondary', 'status-warning', 'status-error', 'text-secondary'])

export async function listTaskCategories(database: LifeOSDatabase): Promise<TaskCategory[]> {
  return (await database.taskCategories.toArray()).sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name))
}

export async function saveTaskCategory(database: LifeOSDatabase, input: { id?: string; name: string; colorToken: string; sortOrder: number }): Promise<TaskCategory> {
  const name = input.name.trim()
  if (!name) throw new Error('Category name is required.')
  if (!colorTokens.has(input.colorToken)) throw new Error('Choose a semantic design token for the category color.')
  if (!Number.isSafeInteger(input.sortOrder) || input.sortOrder < 0) throw new Error('Sort order must be a whole number of zero or more.')
  const duplicate = (await database.taskCategories.toArray()).find((category) => category.name.toLocaleLowerCase() === name.toLocaleLowerCase())
  if (duplicate && duplicate.id !== input.id) throw new Error('A category with this name already exists.')
  const existing = input.id ? await database.taskCategories.get(input.id) : undefined
  if (input.id && !existing) throw new Error('Category no longer exists.')
  const timestamp = nowIso()
  const category: TaskCategory = { id: existing?.id ?? crypto.randomUUID(), name, colorToken: input.colorToken, isDefault: existing?.isDefault ?? false, isArchived: existing?.isArchived ?? false, sortOrder: input.sortOrder, createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp }
  await database.taskCategories.put(category)
  return category
}

export async function archiveTaskCategory(database: LifeOSDatabase, categoryId: string): Promise<void> {
  const category = await database.taskCategories.get(categoryId)
  if (!category) throw new Error('Category no longer exists.')
  await database.taskCategories.update(categoryId, { isArchived: true, updatedAt: nowIso() })
}

export async function reorderTaskCategory(database: LifeOSDatabase, categoryId: string, sortOrder: number): Promise<void> {
  if (!Number.isSafeInteger(sortOrder) || sortOrder < 0) throw new Error('Sort order must be a whole number of zero or more.')
  const category = await database.taskCategories.get(categoryId)
  if (!category || category.isArchived) throw new Error('Choose an active category.')
  await database.taskCategories.update(categoryId, { sortOrder, updatedAt: nowIso() })
}

export const allowedCategoryColorTokens = [...colorTokens]
