import { endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { useState } from 'react'
import type { Task } from '../../db/types'
import { db } from '../../db/database'
import { activeCategories } from '../../domain/planning/taskCalculations'
import { createTaskDraft, deferTask, deleteTask, materializeRoutineCancellation, materializeRoutineCompletion, materializeRoutineDeferral, materializeRoutineOverride, saveTask, scheduleTask, updateTaskStatus } from '../../db/repositories/tasks'
import { archiveTaskCategory, saveTaskCategory } from '../../db/repositories/taskCategories'
import { deleteRoutine, saveRoutine, setRoutineActive } from '../../db/repositories/routines'
import type { RoutineDraft, TaskDraft, VirtualRoutineOccurrence } from '../../domain/planning/types'
import { projectRoutineOccurrences } from '../../domain/planning/routineProjection'
import { ConfirmDialog, TaskFormDialog } from './PlanningDialogs'
import { CategoryManagement } from './CategoryManagement'
import { RoutineManagement } from './RoutineManagement'
import { CalendarView, DailyView, InboxView, TaskListView, WeeklyView, type PlanningActions } from './PlanningViews'
import { usePlanningData } from './usePlanningData'

type View = 'daily' | 'weekly' | 'calendar' | 'list' | 'inbox' | 'routines' | 'categories'
const views: Array<{ id: View; label: string }> = [
  { id: 'daily', label: 'Day' }, { id: 'weekly', label: 'Week' }, { id: 'calendar', label: 'Calendar' },
  { id: 'list', label: 'Tasks' }, { id: 'inbox', label: 'Inbox' }, { id: 'routines', label: 'Routines' }, { id: 'categories', label: 'Categories' },
]

export function PlanningPage() {
  const { tasks, categories, routines, settings, isLoading } = usePlanningData()
  const [view, setView] = useState<View>('daily')
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [taskForm, setTaskForm] = useState<{ draft: TaskDraft; id?: string } | null>(null)
  const [deleteConfirmation, setDeleteConfirmation] = useState<Task | null>(null)
  const [feedback, setFeedback] = useState('')
  const categoryOptions = activeCategories(categories)
  const activeRoutines = routines.filter((routine) => routine.isActive)
  const visibleRange = view === 'weekly' ? weeklyRange(date, settings?.weekStartsOn ?? 1) : view === 'calendar' ? calendarRange(date, settings?.weekStartsOn ?? 1) : { startDate: date, endDate: date }
  const occurrences = settings ? projectRoutineOccurrences(activeRoutines, categories, visibleRange, tasks) : []

  function run(action: () => Promise<unknown>) { void action().then(() => setFeedback('Saved.')).catch((cause: unknown) => setFeedback(cause instanceof Error ? cause.message : 'The change could not be saved.')) }
  function openNewTask() {
    if (!categoryOptions[0]) { setFeedback('Add or unarchive a task category before creating a task.'); setView('categories'); return }
    setTaskForm({ draft: createTaskDraft(categoryOptions[0].id) })
  }
  function openTask(task: Task) { setTaskForm({ draft: draftFromTask(task), id: task.id }) }
  const taskFormCategories = taskForm ? categoryOptions.concat(categories.filter((category) => category.id === taskForm.draft.categoryId && category.isArchived)) : categoryOptions
  async function saveTaskFromForm(draft: TaskDraft) { await saveTask(db, draft, taskForm?.id); setTaskForm(null); setFeedback('Task saved.') }
  async function confirmTaskDelete() { if (!deleteConfirmation) return; await deleteTask(db, deleteConfirmation.id); setDeleteConfirmation(null); setFeedback('Task deleted.') }

  const actions: PlanningActions = {
    onEditTask: openTask,
    onCompleteTask: (task) => run(() => updateTaskStatusForTask(task, 'completed')),
    onTaskStatus: (task, status) => run(() => updateTaskStatusForTask(task, status)),
    onDeleteTask: setDeleteConfirmation,
    onDeferTask: (task, target) => run(() => deferTaskForTask(task, target)),
    onScheduleTask: (task, target) => run(() => scheduleTaskForTask(task, target)),
    onRoutineComplete: (occurrence) => run(() => completeOccurrence(occurrence)),
    onRoutineDefer: (occurrence, target) => run(() => deferOccurrence(occurrence, target)),
    onRoutineSkip: (occurrence) => run(() => cancelOccurrence(occurrence)),
    onRoutineOverride: async (occurrence, override) => { await overrideOccurrence(occurrence, override); setFeedback('Occurrence override saved.') },
  }

  if (isLoading || !settings) return <div className="surface-card loading-card" role="status">Loading planning data…</div>
  return <div className="page-stack planning-page"><div className="section-heading planning-page-heading"><div><p className="eyebrow">MAKE SPACE FOR WHAT MATTERS</p><h2>Planning</h2><p className="muted">Plan responsibilities, learning, and rest at your pace.</p></div><button className="button primary" onClick={openNewTask}>New task</button></div>
    <div className="planning-tabs" role="tablist" aria-label="Planning views">{views.map((item) => <button key={item.id} role="tab" aria-selected={view === item.id} className={view === item.id ? 'planning-tab active' : 'planning-tab'} onClick={() => setView(item.id)}>{item.label}</button>)}</div>
    {feedback && <p className="planning-feedback" role="status">{feedback}</p>}
    {view === 'daily' && <DailyView date={date} settings={settings} tasks={tasks} occurrences={occurrences} routines={activeRoutines} categories={categories} actions={actions} onChangeDate={setDate} />}
    {view === 'weekly' && <WeeklyView date={date} settings={settings} tasks={tasks} occurrences={occurrences} routines={activeRoutines} actions={actions} onChangeDate={setDate} />}
    {view === 'calendar' && <CalendarView date={date} settings={settings} tasks={tasks} occurrences={occurrences} onChangeDate={setDate} onOpenDate={(target) => { setDate(target); setView('daily') }} />}
    {view === 'list' && <TaskListView tasks={tasks} categories={categories} settings={settings} actions={actions} />}
    {view === 'inbox' && <InboxView tasks={tasks} categories={categories} settings={settings} actions={actions} />}
    {view === 'routines' && <RoutineManagement routines={routines} categories={categories} onSave={saveRoutineHandler} onToggle={toggleRoutine} onDelete={deleteRoutineHandler} />}
    {view === 'categories' && <CategoryManagement categories={categories} onSave={saveCategory} onArchive={archiveCategory} />}
    {taskForm && <TaskFormDialog key={taskForm.id ?? 'new-task'} categories={taskFormCategories} initial={taskForm.draft} onSubmit={saveTaskFromForm} onCancel={() => setTaskForm(null)} />}
    {deleteConfirmation && <ConfirmDialog title="Delete task?" message={`“${deleteConfirmation.title}” and its recorded history will be permanently removed.`} confirmLabel="Delete task" onConfirm={() => run(confirmTaskDelete)} onCancel={() => setDeleteConfirmation(null)} />}
  </div>

  async function updateTaskStatusForTask(task: Task, status: Task['status']) { await updateTaskStatus(db, task.id, status) }
  async function deferTaskForTask(task: Task, targetDate: string) { await deferTask(db, task.id, targetDate, null) }
  async function scheduleTaskForTask(task: Task, targetDate: string) { await scheduleTask(db, task.id, targetDate, task.scheduledStartMinutes) }
  async function completeOccurrence(occurrence: VirtualRoutineOccurrence) { await materializeRoutineCompletion(db, occurrence) }
  async function deferOccurrence(occurrence: VirtualRoutineOccurrence, targetDate: string) { await materializeRoutineDeferral(db, occurrence, targetDate, occurrence.preferredStartMinutes) }
  async function cancelOccurrence(occurrence: VirtualRoutineOccurrence) { await materializeRoutineCancellation(db, occurrence) }
  async function overrideOccurrence(occurrence: VirtualRoutineOccurrence, value: { title: string; preferredStartMinutes: number | null; durationMinutes: number }) { await materializeRoutineOverride(db, occurrence, value) }
  async function saveRoutineHandler(draft: RoutineDraft, id?: string) { await saveRoutine(db, draft, id); setFeedback('Routine saved.') }
  async function toggleRoutine(id: string, isActive: boolean) { await setRoutineActive(db, id, isActive); setFeedback(isActive ? 'Routine activated.' : 'Routine deactivated.') }
  async function deleteRoutineHandler(id: string) { await deleteRoutine(db, id); setFeedback('Routine deleted. Existing task history was preserved.') }
  async function saveCategory(value: { id?: string; name: string; colorToken: string; sortOrder: number }) { await saveTaskCategory(db, value); setFeedback('Category saved.') }
  async function archiveCategory(id: string) { await archiveTaskCategory(db, id); setFeedback('Category archived. Historical task labels remain intact.') }
}

function draftFromTask(task: Task): TaskDraft {
  return { title: task.title, description: task.description, status: task.status, priority: task.priority, activityType: task.activityType, categoryId: task.categoryId, deadlineDate: task.deadlineDate, scheduledDate: task.scheduledDate, scheduledStartMinutes: task.scheduledStartMinutes, estimatedMinutes: task.estimatedMinutes, actualMinutes: task.actualMinutes }
}

function weeklyRange(date: string, weekStartsOn: 0 | 1) {
  const selected = parseISO(date)
  return { startDate: format(startOfWeek(selected, { weekStartsOn }), 'yyyy-MM-dd'), endDate: format(endOfWeek(selected, { weekStartsOn }), 'yyyy-MM-dd') }
}

function calendarRange(date: string, weekStartsOn: 0 | 1) {
  const selected = parseISO(date)
  return { startDate: format(startOfWeek(startOfMonth(selected), { weekStartsOn }), 'yyyy-MM-dd'), endDate: format(endOfWeek(endOfMonth(selected), { weekStartsOn }), 'yyyy-MM-dd') }
}
