import { useState } from 'react'
import type { Routine, TaskCategory } from '../../db/types'
import type { RoutineDraft } from '../../domain/planning/types'
import { RoutineFormDialog, ConfirmDialog } from './PlanningDialogs'
import { formatDuration } from '../../domain/planning/timeCalculations'

export function RoutineManagement({ routines, categories, onSave, onToggle, onDelete }: { routines: Routine[]; categories: TaskCategory[]; onSave: (draft: RoutineDraft, id?: string) => Promise<void>; onToggle: (id: string, active: boolean) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [editing, setEditing] = useState<Routine | null>(null)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<Routine | null>(null)
  const [error, setError] = useState('')
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]))
  async function save(draft: RoutineDraft) {
    await onSave(draft, editing?.id)
    setEditing(null)
    setAdding(false)
  }
  async function deleteSelected() {
    if (!deleting) return
    try { await onDelete(deleting.id); setDeleting(null); setError('') } catch (cause) { setError(cause instanceof Error ? cause.message : 'Routine could not be deleted.') }
  }
  return <section className="surface-card planning-section"><div className="planning-section-heading"><div><p className="eyebrow">RECURRING ACTIVITIES</p><h2>Routines</h2><p className="muted">Routines appear virtually in planning views. Viewing dates never creates tasks.</p></div><button className="button primary" onClick={() => setAdding(true)}>Add routine</button></div>
    {error && <p role="alert" className="field-error">{error}</p>}
    {routines.length === 0 ? <div className="planning-empty"><h3>No routines yet</h3><p>Add an optional recurring activity when it suits your week.</p></div> : <div className="planning-rows">{routines.map((routine) => <article className={`planning-row routine-row${routine.isActive ? '' : ' is-inactive'}`} key={routine.id}><div className="planning-row-main"><strong>{routine.title}</strong><span className="muted">{categoryNames.get(routine.categoryId) ?? 'Archived category'} · {recurrenceLabel(routine)} · {formatDuration(routine.defaultDurationMinutes)}</span><span className="muted">Weekly target: {formatDuration(routine.minWeeklyMinutes)} minimum / {formatDuration(routine.desiredWeeklyMinutes)} desired</span></div><button className="button secondary compact" onClick={() => setEditing(routine)}>Edit</button><button className="button secondary compact" onClick={() => void onToggle(routine.id, !routine.isActive)}>{routine.isActive ? 'Deactivate' : 'Activate'}</button><button className="button secondary compact" onClick={() => setDeleting(routine)}>Delete</button></article>)}</div>}
    {(adding || editing) && <RoutineFormDialog key={editing?.id ?? 'new'} categories={categories.filter((category) => !category.isArchived || category.id === editing?.categoryId)} initial={editing ? draftFromRoutine(editing) : emptyDraft(categories.filter((category) => !category.isArchived))} onSubmit={save} onCancel={() => { setAdding(false); setEditing(null) }} />}
    {deleting && <ConfirmDialog title="Delete routine?" message={`“${deleting.title}” will stop projecting. Previously completed or changed occurrences will remain as task history.`} confirmLabel="Delete routine" onConfirm={() => void deleteSelected()} onCancel={() => setDeleting(null)} />}
  </section>
}

function emptyDraft(categories: TaskCategory[]): RoutineDraft { return { title: '', description: '', categoryId: categories[0]?.id ?? '', activityType: 'flexible_task', recurrenceType: 'weekly', daysOfWeek: [], preferredStartMinutes: null, defaultDurationMinutes: 30, minWeeklyMinutes: 0, desiredWeeklyMinutes: 0, isActive: true } }
function draftFromRoutine(routine: Routine): RoutineDraft {
  return { title: routine.title, description: routine.description, categoryId: routine.categoryId, activityType: routine.activityType, recurrenceType: routine.recurrenceType, daysOfWeek: [...routine.daysOfWeek], preferredStartMinutes: routine.preferredStartMinutes, defaultDurationMinutes: routine.defaultDurationMinutes, minWeeklyMinutes: routine.minWeeklyMinutes, desiredWeeklyMinutes: routine.desiredWeeklyMinutes, isActive: routine.isActive }
}
function recurrenceLabel(routine: Routine): string {
  if (routine.recurrenceType === 'daily') return 'Daily'
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return routine.daysOfWeek.map((day) => days[day]).join(', ')
}
