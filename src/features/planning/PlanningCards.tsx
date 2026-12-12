import { useEffect, useState, type FormEvent } from 'react'
import type { Task, UserSettings } from '../../db/types'
import type { VirtualRoutineOccurrence } from '../../domain/planning/types'
import { formatDuration } from '../../domain/planning/timeCalculations'
import { formatTime, labelActivity, labelPriority, labelStatus } from './planningFormat'
import { formatPlanningDate } from './planningFormat'

export function TimeSummary({ title, activeWindow, scheduled, completed, free, minimum, desired, remainingMinimum, remainingDesired, targetLabelPrefix = '' }: { title: string; activeWindow: number; scheduled: number; completed: number; free: number; minimum?: number; desired?: number; remainingMinimum?: number; remainingDesired?: number; targetLabelPrefix?: string }) {
  const labels = targetLabelPrefix ? { minimum: 'Weekly minimum target', remaining: 'Weekly minimum remaining', desired: 'Weekly desired target / remaining' } : { minimum: 'Minimum target', remaining: 'Minimum remaining', desired: 'Desired target / remaining' }
  return <section className="surface-card time-summary"><div><p className="eyebrow">{title}</p><h2>{formatDuration(scheduled)} <span>scheduled</span></h2></div><div className="time-summary-grid"><Metric label="Active window" value={formatDuration(activeWindow)} /><Metric label="Completed · recorded" value={formatDuration(completed)} /><Metric label="Unallocated / free" value={formatDuration(free)} /><Metric label={labels.minimum} value={minimum === undefined ? '—' : formatDuration(minimum)} /><Metric label={labels.remaining} value={remainingMinimum === undefined ? '—' : formatDuration(remainingMinimum)} /><Metric label={labels.desired} value={desired === undefined ? '—' : `${formatDuration(desired)} / ${formatDuration(remainingDesired ?? 0)}`} /></div></section>
}

function Metric({ label, value }: { label: string; value: string }) { return <div className="time-metric"><span>{label}</span><strong className="tabular-nums">{value}</strong></div> }

export function TaskCard({ task, categoryName, settings, onComplete, onEdit, onDelete, onStatus, onDefer }: { task: Task; categoryName: string; settings: Pick<UserSettings, 'dateFormat' | 'locale'>; onComplete: () => void; onEdit: () => void; onDelete: () => void; onStatus: (status: Task['status']) => void; onDefer: () => void }) {
  return <article className={`planning-item task-item status-${task.status}`}><div className="planning-item-marker" aria-hidden="true" /><div className="planning-item-body"><div className="planning-item-title"><strong>{task.title}</strong><span className={`status-label status-${task.status}`}>{labelStatus(task.status)}</span></div>{task.description && <p>{task.description}</p>}<div className="planning-item-meta"><span>{categoryName}</span><span>{labelPriority(task.priority)} priority</span><span>{labelActivity(task.activityType)}</span>{task.estimatedMinutes !== null && <span className="tabular-nums">{formatDuration(task.estimatedMinutes)} estimated</span>}{task.actualMinutes !== null && <span className="tabular-nums">{formatDuration(task.actualMinutes)} recorded</span>}{task.deadlineDate && <span>Due {formatPlanningDate(task.deadlineDate, settings)}</span>}</div></div><div className="planning-item-actions">
    {task.status !== 'completed' && task.status !== 'cancelled' && <button className="button secondary compact" onClick={onComplete}>Complete</button>}
    {task.status === 'planned' && <button className="button secondary compact" onClick={() => onStatus('in_progress')}>Start</button>}
    {task.status === 'in_progress' && <button className="button secondary compact" onClick={() => onStatus('planned')}>Mark planned</button>}
    {task.status === 'completed' && <button className="button secondary compact" onClick={() => onStatus(task.scheduledDate ? 'planned' : 'inbox')}>Reopen</button>}
    {task.status === 'cancelled' && <button className="button secondary compact" onClick={() => onStatus(task.scheduledDate ? 'planned' : 'inbox')}>Reopen</button>}
    {task.status !== 'cancelled' && task.status !== 'completed' && <button className="button secondary compact" onClick={onDefer}>Defer</button>}
    <button className="button secondary compact" onClick={onEdit}>Edit</button><button className="button secondary compact" onClick={onDelete}>Delete</button>
  </div></article>
}

export function RoutineOccurrenceCard({ occurrence, onComplete, onDefer, onSkip, onOverride }: { occurrence: VirtualRoutineOccurrence; onComplete: () => void; onDefer: () => void; onSkip: () => void; onOverride: (value: { title: string; preferredStartMinutes: number | null; durationMinutes: number }) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!editing) return
    function onKeyDown(event: KeyboardEvent) { if (event.key === 'Escape') setEditing(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editing])
  return <article className="planning-item routine-occurrence"><div className="planning-item-marker" aria-hidden="true" /><div className="planning-item-body"><div className="planning-item-title"><strong>{occurrence.routineTitle}</strong><span className="status-label status-routine">Routine · virtual</span></div><div className="planning-item-meta"><span>{occurrence.categoryName}</span><span>{labelActivity(occurrence.activityType)}</span><span className="tabular-nums">{formatDuration(occurrence.durationMinutes)}</span><span>{occurrence.preferredStartMinutes === null ? 'No preferred time' : formatTime(occurrence.preferredStartMinutes)}</span></div></div><div className="planning-item-actions"><button className="button secondary compact" onClick={onComplete}>Complete</button><button className="button secondary compact" onClick={onDefer}>Defer to tomorrow</button><button className="button secondary compact" onClick={onSkip}>Skip occurrence</button><button className="button secondary compact" onClick={() => setEditing(true)}>Override</button></div>
    {editing && <div className="planning-dialog-backdrop" role="presentation"><section className="planning-dialog surface-card" role="dialog" aria-modal="true" aria-label="Override routine occurrence"><div className="planning-dialog-header"><h2>Override this occurrence</h2><button className="icon-button" aria-label="Close dialog" onClick={() => setEditing(false)}>×</button></div><OverrideForm occurrence={occurrence} error={error} onSubmit={async (value) => { try { await onOverride(value); setEditing(false) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Override could not be saved.') } }} onCancel={() => setEditing(false)} /></section></div>}
  </article>
}

function OverrideForm({ occurrence, error, onSubmit, onCancel }: { occurrence: VirtualRoutineOccurrence; error: string; onSubmit: (value: { title: string; preferredStartMinutes: number | null; durationMinutes: number }) => Promise<void>; onCancel: () => void }) {
  const [title, setTitle] = useState(occurrence.routineTitle)
  const [start, setStart] = useState(toTimeInput(occurrence.preferredStartMinutes))
  const [duration, setDuration] = useState(String(occurrence.durationMinutes))
  function parseTime(value: string): number | null { if (!value) return null; const [hour = '0', minute = '0'] = value.split(':'); return Number(hour) * 60 + Number(minute) }
  function submit(event: FormEvent) { event.preventDefault(); void onSubmit({ title, preferredStartMinutes: parseTime(start), durationMinutes: Number(duration) }) }
  return <form className="planning-form" onSubmit={submit}><div><label htmlFor="override-title">Title for this date</label><input id="override-title" value={title} onChange={(event) => setTitle(event.target.value)} required /></div><div className="planning-form-grid"><div><label htmlFor="override-time">Start time</label><input id="override-time" type="time" value={start} onChange={(event) => setStart(event.target.value)} /></div><div><label htmlFor="override-duration">Duration in minutes</label><input id="override-duration" type="number" min="1" step="1" value={duration} onChange={(event) => setDuration(event.target.value)} required /></div></div>{error && <p role="alert" className="field-error">{error}</p>}<div className="planning-dialog-actions"><button type="button" className="button secondary" onClick={onCancel}>Cancel</button><button className="button primary">Save override</button></div></form>
}

export function PlanningEmptyState({ title, description }: { title: string; description: string }) { return <div className="planning-empty"><h3>{title}</h3><p>{description}</p></div> }

function toTimeInput(minutes: number | null): string { return minutes === null ? '' : formatTime(minutes) }
