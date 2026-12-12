import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TaskCategory } from '../../db/types'
import { createRoutineDraft } from '../../db/repositories/routines'
import { createTaskDraft } from '../../db/repositories/tasks'
import { validateRoutineDraft } from '../../domain/planning/validation'
import { CategoryManagement } from './CategoryManagement'
import { RoutineManagement } from './RoutineManagement'
import { CategoryFormDialog, TaskFormDialog } from './PlanningDialogs'
import { TimeSummary } from './PlanningCards'

const category: TaskCategory = { id: 'cat-1', name: 'University', colorToken: 'accent-primary', isDefault: true, isArchived: false, sortOrder: 0, createdAt: '', updatedAt: '' }
afterEach(cleanup)

describe('planning forms and management controls', () => {
  it('labels Daily View routine targets as weekly values', () => {
    render(<TimeSummary title="DAILY TIME" activeWindow={1020} scheduled={60} completed={20} free={960} minimum={120} desired={240} remainingMinimum={100} remainingDesired={220} targetLabelPrefix="Weekly " />)
    expect(screen.getByText('Weekly minimum target')).toBeVisible()
    expect(screen.getByText('Weekly minimum remaining')).toBeVisible()
    expect(screen.getByText('Weekly desired target / remaining')).toBeVisible()
  })

  it('validates and submits accessible task fields with selected priority, activity, and duration', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => {})
    render(<TaskFormDialog categories={[category]} initial={createTaskDraft(category.id)} onSubmit={onSubmit} onCancel={() => {}} />)
    expect(screen.getByLabelText('Title')).toBeRequired()
    expect(screen.getByLabelText('Category')).toHaveValue(category.id)
    await user.type(screen.getByLabelText('Title'), 'Read chapter')
    await user.selectOptions(screen.getByLabelText('Priority'), 'high')
    await user.selectOptions(screen.getByLabelText('Activity type'), 'learning')
    await user.type(screen.getByLabelText('Estimated minutes (optional)'), '40')
    await user.click(screen.getByRole('button', { name: 'Save task' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Read chapter', priority: 'high', activityType: 'learning', estimatedMinutes: 40, status: 'inbox', scheduledDate: null }))
  })

  it('validates routine weekday choices and captures a weekly schedule', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async (draft: ReturnType<typeof createRoutineDraft>) => {
      const result = validateRoutineDraft(draft, new Set([category.id]))
      if (!result.valid) throw new Error(Object.values(result.errors)[0])
    })
    const draft = { ...createRoutineDraft(category.id), title: 'Study', recurrenceType: 'weekly' as const, daysOfWeek: [] }
    render(<RoutineManagement routines={[]} categories={[category]} onSave={onSubmit} onToggle={async () => {}} onDelete={async () => {}} />)
    await user.click(screen.getByRole('button', { name: 'Add routine' }))
    await user.type(screen.getByLabelText('Title'), draft.title)
    await user.click(screen.getByLabelText('Monday'))
    await user.click(screen.getByRole('button', { name: 'Save routine' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Study', recurrenceType: 'weekly', daysOfWeek: [1] }), undefined)
  })

  it('edits semantic category color and sort order', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn(async () => {})
    render(<CategoryFormDialog initial={{ name: '', colorToken: 'accent-primary', sortOrder: 8 }} onSubmit={onSubmit} onCancel={() => {}} />)
    await user.type(screen.getByLabelText('Category name'), 'Rest')
    await user.selectOptions(screen.getByLabelText('Color token'), 'accent-secondary')
    await user.clear(screen.getByLabelText('Sort order'))
    await user.type(screen.getByLabelText('Sort order'), '2')
    await user.click(screen.getByRole('button', { name: 'Save category' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Rest', colorToken: 'accent-secondary', sortOrder: 2 }))
  })

  it('requires confirmation before archiving a category and preserves its display label', async () => {
    const user = userEvent.setup()
    const onArchive = vi.fn(async () => {})
    render(<CategoryManagement categories={[category]} onSave={async () => {}} onArchive={onArchive} />)
    await user.click(screen.getByRole('button', { name: 'Archive' }))
    expect(screen.getByRole('dialog', { name: 'Archive category?' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onArchive).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Archive' }))
    await user.click(screen.getByRole('button', { name: 'Archive category' }))
    expect(onArchive).toHaveBeenCalledWith(category.id)
  })
})
