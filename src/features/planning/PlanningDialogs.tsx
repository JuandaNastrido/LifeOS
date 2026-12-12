import { useEffect, useState, type FormEvent } from 'react'
import type { TaskCategory } from '../../db/types'
import type { RoutineDraft, TaskDraft } from '../../domain/planning/types'
import { allowedCategoryColorTokens } from '../../db/repositories/taskCategories'

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function TaskFormDialog({ categories, initial, onSubmit, onCancel }: { categories: TaskCategory[]; initial: TaskDraft; onSubmit: (draft: TaskDraft) => Promise<void>; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function set<K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) { setDraft((current) => ({ ...current, [key]: value })) }
  function optionalMinutes(value: string): number | null { return value.trim() === '' ? null : Number(value) }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try { await onSubmit(draft) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Task could not be saved.') } finally { setBusy(false) }
  }
  return <Dialog title={initial.title ? 'Edit task' : 'New task'} onClose={onCancel}><form className="planning-form" onSubmit={(event) => void submit(event)}>
    <div><label htmlFor="task-title">Title</label><input id="task-title" value={draft.title} onChange={(event) => set('title', event.target.value)} autoFocus required /></div>
    <div><label htmlFor="task-description">Description <span className="muted">(optional)</span></label><textarea id="task-description" value={draft.description} onChange={(event) => set('description', event.target.value)} rows={3} /></div>
    <div className="planning-form-grid">
      <div><label htmlFor="task-category">Category</label><select id="task-category" value={draft.categoryId} onChange={(event) => set('categoryId', event.target.value)} required>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
      <div><label htmlFor="task-priority">Priority</label><select id="task-priority" value={draft.priority} onChange={(event) => set('priority', event.target.value as TaskDraft['priority'])}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
      <div><label htmlFor="task-activity">Activity type</label><select id="task-activity" value={draft.activityType} onChange={(event) => set('activityType', event.target.value as TaskDraft['activityType'])}><option value="fixed_commitment">Fixed commitment</option><option value="flexible_task">Flexible task</option><option value="learning">Learning</option><option value="personal">Personal</option><option value="rest_leisure">Rest and leisure</option></select></div>
      <div><label htmlFor="task-status">Status</label><select id="task-status" value={draft.status} onChange={(event) => { const status = event.target.value as TaskDraft['status']; setDraft((current) => ({ ...current, status, actualMinutes: current.status === 'completed' && status !== 'completed' ? null : current.actualMinutes })) }}><option value="inbox">Inbox</option><option value="planned">Planned</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="deferred">Deferred</option><option value="cancelled">Cancelled</option></select></div>
      <div><label htmlFor="task-date">Scheduled date <span className="muted">(optional)</span></label><input id="task-date" type="date" value={draft.scheduledDate ?? ''} onChange={(event) => { const scheduledDate = event.target.value || null; setDraft((current) => ({ ...current, scheduledDate, status: scheduledDate && current.status === 'inbox' ? 'planned' : !scheduledDate && current.status === 'planned' ? 'inbox' : current.status })) }} /></div>
      <div><label htmlFor="task-time">Start time <span className="muted">(optional)</span></label><input id="task-time" type="time" value={minutesToTime(draft.scheduledStartMinutes)} onChange={(event) => set('scheduledStartMinutes', event.target.value ? timeToMinutes(event.target.value) : null)} /></div>
      <div><label htmlFor="task-deadline">Deadline <span className="muted">(optional)</span></label><input id="task-deadline" type="date" value={draft.deadlineDate ?? ''} onChange={(event) => set('deadlineDate', event.target.value || null)} /></div>
      <div><label htmlFor="task-estimate">Estimated minutes <span className="muted">(optional)</span></label><input id="task-estimate" type="number" min="1" step="1" value={draft.estimatedMinutes ?? ''} onChange={(event) => set('estimatedMinutes', optionalMinutes(event.target.value))} /></div>
      <div><label htmlFor="task-actual">Actual minutes <span className="muted">(optional)</span></label><input id="task-actual" type="number" min="1" step="1" value={draft.actualMinutes ?? ''} onChange={(event) => set('actualMinutes', optionalMinutes(event.target.value))} /></div>
    </div>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="planning-dialog-actions"><button type="button" className="button secondary" onClick={onCancel}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save task'}</button></div>
  </form></Dialog>
}

export function RoutineFormDialog({ categories, initial, onSubmit, onCancel }: { categories: TaskCategory[]; initial: RoutineDraft; onSubmit: (draft: RoutineDraft) => Promise<void>; onCancel: () => void }) {
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function set<K extends keyof RoutineDraft>(key: K, value: RoutineDraft[K]) { setDraft((current) => ({ ...current, [key]: value })) }
  function toggleDay(day: number) { set('daysOfWeek', draft.daysOfWeek.includes(day) ? draft.daysOfWeek.filter((item) => item !== day) : [...draft.daysOfWeek, day].sort((a, b) => a - b)) }
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try { await onSubmit(draft) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Routine could not be saved.') } finally { setBusy(false) }
  }
  return <Dialog title={initial.title ? 'Edit routine' : 'New routine'} onClose={onCancel}><form className="planning-form" onSubmit={(event) => void submit(event)}>
    <div><label htmlFor="routine-title">Title</label><input id="routine-title" value={draft.title} onChange={(event) => set('title', event.target.value)} required autoFocus /></div>
    <div><label htmlFor="routine-description">Description <span className="muted">(optional)</span></label><textarea id="routine-description" rows={2} value={draft.description} onChange={(event) => set('description', event.target.value)} /></div>
    <div className="planning-form-grid">
      <div><label htmlFor="routine-category">Category</label><select id="routine-category" value={draft.categoryId} onChange={(event) => set('categoryId', event.target.value)} required>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
      <div><label htmlFor="routine-activity">Activity type</label><select id="routine-activity" value={draft.activityType} onChange={(event) => set('activityType', event.target.value as RoutineDraft['activityType'])}><option value="fixed_commitment">Fixed commitment</option><option value="flexible_task">Flexible task</option><option value="learning">Learning</option><option value="personal">Personal</option><option value="rest_leisure">Rest and leisure</option></select></div>
      <div><label htmlFor="routine-recurrence">Recurrence</label><select id="routine-recurrence" value={draft.recurrenceType} onChange={(event) => { const recurrenceType = event.target.value as RoutineDraft['recurrenceType']; set('recurrenceType', recurrenceType); if (recurrenceType === 'daily') set('daysOfWeek', []) }}><option value="daily">Every day</option><option value="weekly">Weekly</option><option value="custom_days">Custom days</option></select></div>
      <div><label htmlFor="routine-duration">Default duration (minutes)</label><input id="routine-duration" type="number" min="1" step="1" value={draft.defaultDurationMinutes} onChange={(event) => set('defaultDurationMinutes', Number(event.target.value))} required /></div>
      <div><label htmlFor="routine-start">Preferred start time <span className="muted">(optional)</span></label><input id="routine-start" type="time" value={minutesToTime(draft.preferredStartMinutes)} onChange={(event) => set('preferredStartMinutes', event.target.value ? timeToMinutes(event.target.value) : null)} /></div>
      <div><label htmlFor="routine-minimum">Minimum minutes per week</label><input id="routine-minimum" type="number" min="0" step="1" value={draft.minWeeklyMinutes} onChange={(event) => set('minWeeklyMinutes', Number(event.target.value))} required /></div>
      <div><label htmlFor="routine-desired">Desired minutes per week</label><input id="routine-desired" type="number" min="0" step="1" value={draft.desiredWeeklyMinutes} onChange={(event) => set('desiredWeeklyMinutes', Number(event.target.value))} required /></div>
    </div>
    {draft.recurrenceType !== 'daily' && <fieldset className="weekday-picker"><legend>Weekdays (0 Sunday through 6 Saturday)</legend>{weekdays.map((day, index) => <label key={day}><input type="checkbox" checked={draft.daysOfWeek.includes(index)} onChange={() => toggleDay(index)} />{day}</label>)}</fieldset>}
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="planning-dialog-actions"><button type="button" className="button secondary" onClick={onCancel}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save routine'}</button></div>
  </form></Dialog>
}

export function CategoryFormDialog({ initial, onSubmit, onCancel }: { initial: { id?: string; name: string; colorToken: string; sortOrder: number }; onSubmit: (value: typeof initial) => Promise<void>; onCancel: () => void }) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); try { await onSubmit(value) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Category could not be saved.') } }
  return <Dialog title={initial.id ? 'Edit category' : 'New category'} onClose={onCancel}><form className="planning-form" onSubmit={(event) => void submit(event)}>
    <div><label htmlFor="category-name">Category name</label><input id="category-name" value={value.name} onChange={(event) => setValue((current) => ({ ...current, name: event.target.value }))} required autoFocus /></div>
    <div className="planning-form-grid"><div><label htmlFor="category-color">Color token</label><select id="category-color" value={value.colorToken} onChange={(event) => setValue((current) => ({ ...current, colorToken: event.target.value }))}>{allowedCategoryColorTokens.map((token) => <option key={token} value={token}>{token}</option>)}</select></div><div><label htmlFor="category-order">Sort order</label><input id="category-order" type="number" min="0" step="1" value={value.sortOrder} onChange={(event) => setValue((current) => ({ ...current, sortOrder: Number(event.target.value) }))} /></div></div>
    {error && <p className="field-error" role="alert">{error}</p>}<div className="planning-dialog-actions"><button type="button" className="button secondary" onClick={onCancel}>Cancel</button><button className="button primary">Save category</button></div>
  </form></Dialog>
}

export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', onConfirm, onCancel }: { title: string; message: string; confirmLabel?: string; onConfirm: () => void; onCancel: () => void }) {
  return <Dialog title={title} onClose={onCancel}><p>{message}</p><div className="planning-dialog-actions"><button className="button secondary" onClick={onCancel}>Cancel</button><button className="button danger" onClick={onConfirm}>{confirmLabel}</button></div></Dialog>
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])
  return <div className="planning-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="planning-dialog surface-card" role="dialog" aria-modal="true" aria-label={title}><div className="planning-dialog-header"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}>×</button></div>{children}</section></div>
}

function minutesToTime(minutes: number | null): string { return minutes === null ? '' : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` }
function timeToMinutes(value: string): number { const [hour = '0', minute = '0'] = value.split(':'); return Number(hour) * 60 + Number(minute) }
