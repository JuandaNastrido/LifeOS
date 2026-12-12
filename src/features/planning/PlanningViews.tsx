import { addDays, eachDayOfInterval, endOfMonth, format, parseISO, startOfMonth, startOfWeek, endOfWeek } from 'date-fns'
import { useMemo, useState } from 'react'
import type { Routine, Task, TaskCategory, UserSettings } from '../../db/types'
import { calculateDailyTimeSummary, calculateWeeklyTimeSummary, formatDuration, getCompletedTasksOnDate, getWeekDateRange } from '../../domain/planning/timeCalculations'
import { filterTasks } from '../../domain/planning/taskCalculations'
import type { TaskFilters, VirtualRoutineOccurrence } from '../../domain/planning/types'
import { PlanningEmptyState, RoutineOccurrenceCard, TaskCard, TimeSummary } from './PlanningCards'
import { categoryName, formatPlanningDate, formatTime, planningLocale, todayDate, tomorrow } from './planningFormat'

export type PlanningActions = {
  onEditTask: (task: Task) => void
  onCompleteTask: (task: Task) => void
  onTaskStatus: (task: Task, status: Task['status']) => void
  onDeleteTask: (task: Task) => void
  onDeferTask: (task: Task, target: string) => void
  onScheduleTask: (task: Task, target: string) => void
  onRoutineComplete: (occurrence: VirtualRoutineOccurrence) => void
  onRoutineDefer: (occurrence: VirtualRoutineOccurrence, target: string) => void
  onRoutineSkip: (occurrence: VirtualRoutineOccurrence) => void
  onRoutineOverride: (occurrence: VirtualRoutineOccurrence, value: { title: string; preferredStartMinutes: number | null; durationMinutes: number }) => Promise<void>
}

export function DailyView({ date, settings, tasks, occurrences, routines, categories, actions, onChangeDate }: { date: string; settings: UserSettings; tasks: Task[]; occurrences: VirtualRoutineOccurrence[]; routines: Routine[]; categories: TaskCategory[]; actions: PlanningActions; onChangeDate: (date: string) => void }) {
  const summary = calculateDailyTimeSummary(date, settings, tasks, occurrences, routines.filter((routine) => routine.isActive))
  const todayTasks = tasks.filter((task) => task.scheduledDate === date && task.status !== 'cancelled').sort((a, b) => (a.scheduledStartMinutes ?? 1440) - (b.scheduledStartMinutes ?? 1440))
  const completedToday = getCompletedTasksOnDate(tasks, date)
  const todayOccurrences = occurrences.filter((item) => item.occurrenceDate === date)
  const deadlines = tasks.filter((task) => task.deadlineDate === date && task.scheduledDate !== date && task.status !== 'completed' && task.status !== 'cancelled')
  return <div className="planning-view-stack"><DateNavigator date={date} label="Daily view date" onChange={onChangeDate} step={1} /><h2 className="planning-date-title">{formatPlanningDate(date, settings)}</h2>
    <TimeSummary title="DAILY TIME" activeWindow={summary.activeWindowMinutes} scheduled={summary.scheduledMinutes} completed={summary.completedRecordedMinutes} free={summary.unallocatedMinutes} minimum={summary.minimumWeeklyTargetMinutes} desired={summary.desiredWeeklyTargetMinutes} remainingMinimum={summary.remainingMinimumMinutes} remainingDesired={summary.remainingDesiredMinutes} targetLabelPrefix="Weekly " />
    {deadlines.length > 0 && <section className="planning-section surface-card"><h2>Deadlines today</h2><PlanningItemList tasks={deadlines} categories={categories} settings={settings} actions={actions} /></section>}
    <section className="planning-section surface-card"><div className="planning-section-heading"><div><h2>Scheduled activities</h2><p className="muted">Free time remains unplanned and available to you.</p></div><span className="muted tabular-nums">{summary.scheduledTaskCount} scheduled</span></div>
      {todayTasks.length === 0 && todayOccurrences.length === 0 ? <PlanningEmptyState title="Nothing planned for this day" description="Add a task or let this time remain free. Active routines will appear here as virtual suggestions." /> : <div className="planning-items">{todayTasks.map((task) => <div key={task.id} className="task-time-row"><span className="planning-time tabular-nums">{task.scheduledStartMinutes === null ? '—' : formatTime(task.scheduledStartMinutes)}</span><TaskCard key={task.id} task={task} categoryName={categoryName(task.categoryId, categories)} settings={settings} {...taskActions(task, actions)} /></div>)}{todayOccurrences.map((occurrence) => <div key={occurrence.id} className="task-time-row"><span className="planning-time tabular-nums">{occurrence.preferredStartMinutes === null ? '—' : formatTime(occurrence.preferredStartMinutes)}</span><RoutineOccurrenceCard occurrence={occurrence} onComplete={() => actions.onRoutineComplete(occurrence)} onDefer={() => actions.onRoutineDefer(occurrence, tomorrow(date))} onSkip={() => actions.onRoutineSkip(occurrence)} onOverride={(value) => actions.onRoutineOverride(occurrence, value)} /></div>)}</div>}
    </section>
    <section className="planning-section surface-card"><h2>Completed activities</h2>{completedToday.length === 0 ? <PlanningEmptyState title="No completed activities recorded" description="Completed time includes only actual minutes you choose to record." /> : <PlanningItemList tasks={completedToday} categories={categories} settings={settings} actions={actions} />}</section>
  </div>
}

export function WeeklyView({ date, settings, tasks, occurrences, routines, actions, onChangeDate }: { date: string; settings: UserSettings; tasks: Task[]; occurrences: VirtualRoutineOccurrence[]; routines: Routine[]; actions: PlanningActions; onChangeDate: (date: string) => void }) {
  const range = getWeekDateRange(date, settings.weekStartsOn)
  const summary = calculateWeeklyTimeSummary(date, settings, tasks, occurrences, routines.filter((routine) => routine.isActive))
  const days = eachDayOfInterval({ start: parseISO(range.startDate), end: parseISO(range.endDate) })
  return <div className="planning-view-stack"><DateNavigator date={date} label="Weekly view date" onChange={onChangeDate} step={7} /><h2 className="planning-date-title">{formatPlanningDate(range.startDate, settings)} – {formatPlanningDate(range.endDate, settings)}</h2>
    <TimeSummary title="WEEKLY TIME" activeWindow={summary.activeWindowMinutes} scheduled={summary.scheduledMinutes} completed={summary.completedRecordedMinutes} free={summary.unallocatedMinutes} minimum={summary.minimumWeeklyTargetMinutes} desired={summary.desiredWeeklyTargetMinutes} remainingMinimum={summary.remainingMinimumMinutes} remainingDesired={summary.remainingDesiredMinutes} />
    <div className="week-grid">{days.map((day) => { const dateKey = format(day, 'yyyy-MM-dd'); const dayTasks = tasks.filter((task) => task.scheduledDate === dateKey && task.status !== 'cancelled'); const dayOccurrences = occurrences.filter((item) => item.occurrenceDate === dateKey); const daySummary = calculateDailyTimeSummary(dateKey, settings, tasks, occurrences, routines.filter((routine) => routine.isActive)); return <section className="surface-card week-day" key={dateKey}><button className="week-day-heading" onClick={() => onChangeDate(dateKey)}><span>{format(day, 'EEE', { locale: planningLocale(settings) })}</span><strong className="tabular-nums">{format(day, 'd')}</strong></button><p className="week-day-time tabular-nums">{formatDuration(daySummary.scheduledMinutes)} scheduled · {formatDuration(daySummary.unallocatedMinutes)} free</p>{dayTasks.length === 0 && dayOccurrences.length === 0 ? <span className="muted">No scheduled items</span> : <div className="week-day-items">{dayTasks.map((task) => <button key={task.id} className={`week-chip status-${task.status}`} onClick={() => actions.onEditTask(task)}><span>{task.scheduledStartMinutes === null ? '' : `${formatTime(task.scheduledStartMinutes)} · `}{task.title}</span><small>{task.status.replace('_', ' ')}</small></button>)}{dayOccurrences.map((item) => <span className="week-chip routine-chip" key={item.id}>{item.preferredStartMinutes === null ? '' : `${formatTime(item.preferredStartMinutes)} · `}{item.routineTitle}<small>Routine</small></span>)}</div>}</section> })}</div>
  </div>
}

export function CalendarView({ date, settings, tasks, occurrences, onChangeDate, onOpenDate }: { date: string; settings: UserSettings; tasks: Task[]; occurrences: VirtualRoutineOccurrence[]; onChangeDate: (date: string) => void; onOpenDate: (date: string) => void }) {
  const current = parseISO(date)
  const monthStart = startOfMonth(current)
  const monthEnd = endOfMonth(current)
  const gridStart = startOfWeek(monthStart, { weekStartsOn: settings.weekStartsOn })
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: settings.weekStartsOn })
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd })
  const weekdays = days.slice(0, 7)
  return <div className="planning-view-stack"><div className="calendar-toolbar"><DateNavigator date={date} label="Calendar month" onChange={onChangeDate} step="month" /><h2 className="planning-date-title">{format(current, 'MMMM yyyy', { locale: planningLocale(settings) })}</h2><div /></div>
    <div className="calendar-grid">{weekdays.map((day) => <div className="calendar-weekday" key={format(day, 'EEE', { locale: planningLocale(settings) })}>{format(day, 'EEE', { locale: planningLocale(settings) })}</div>)}{days.map((day) => { const dateKey = format(day, 'yyyy-MM-dd'); const dayTasks = tasks.filter((task) => task.scheduledDate === dateKey && task.status !== 'cancelled'); const dayOccurrences = occurrences.filter((item) => item.occurrenceDate === dateKey); const count = dayTasks.length + dayOccurrences.length; return <button className={`calendar-day${day.getMonth() !== current.getMonth() ? ' outside-month' : ''}`} key={dateKey} aria-label={formatPlanningDate(dateKey, settings)} onClick={() => onOpenDate(dateKey)}><strong className="tabular-nums">{format(day, 'd')}</strong>{dayTasks.slice(0, 3).map((task) => <span className={`calendar-entry status-${task.status}`} key={task.id}>{task.title}</span>)}{dayOccurrences.slice(0, Math.max(0, 3 - dayTasks.length)).map((item) => <span className="calendar-entry routine-entry" key={item.id}>{item.routineTitle}</span>)}{count > 3 && <small>+{count - 3} more</small>}</button> })}</div>
  </div>
}

export function TaskListView({ tasks, categories, settings, actions }: { tasks: Task[]; categories: TaskCategory[]; settings: UserSettings; actions: PlanningActions }) {
  const [filters, setFilters] = useState<TaskFilters>({ status: 'all', priority: 'all', categoryId: 'all', activityType: 'all' })
  const filtered = useMemo(() => filterTasks(tasks, filters), [tasks, filters])
  function set<K extends keyof TaskFilters>(key: K, value: TaskFilters[K]) { setFilters((current) => ({ ...current, [key]: value })) }
  return <div className="planning-view-stack"><section className="surface-card planning-section"><div className="planning-section-heading"><div><p className="eyebrow">TASK LIST</p><h2>Tasks</h2><p className="muted">Search and filter your recorded tasks.</p></div><span className="muted tabular-nums">{filtered.length} of {tasks.length}</span></div>
    <div className="task-filters"><div className="filter-search"><label htmlFor="task-search">Search tasks</label><input id="task-search" value={filters.query ?? ''} onChange={(event) => set('query', event.target.value)} placeholder="Title or description" /></div><div><label htmlFor="filter-status">Status</label><select id="filter-status" value={filters.status ?? 'all'} onChange={(event) => set('status', event.target.value as TaskFilters['status'])}><option value="all">All statuses</option>{['inbox', 'planned', 'in_progress', 'completed', 'deferred', 'cancelled'].map((status) => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}</select></div><div><label htmlFor="filter-priority">Priority</label><select id="filter-priority" value={filters.priority ?? 'all'} onChange={(event) => set('priority', event.target.value as TaskFilters['priority'])}><option value="all">All priorities</option>{['low', 'medium', 'high'].map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select></div><div><label htmlFor="filter-category">Category</label><select id="filter-category" value={filters.categoryId ?? 'all'} onChange={(event) => set('categoryId', event.target.value)}><option value="all">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div><div><label htmlFor="filter-activity">Activity type</label><select id="filter-activity" value={filters.activityType ?? 'all'} onChange={(event) => set('activityType', event.target.value as TaskFilters['activityType'])}><option value="all">All activity types</option>{['fixed_commitment', 'flexible_task', 'learning', 'personal', 'rest_leisure'].map((activity) => <option key={activity} value={activity}>{activity.replaceAll('_', ' ')}</option>)}</select></div><div><label htmlFor="filter-date">Scheduled date</label><input id="filter-date" type="date" value={filters.date ?? ''} onChange={(event) => set('date', event.target.value || undefined)} /></div><div><label htmlFor="filter-deadline">Deadline</label><input id="filter-deadline" type="date" value={filters.deadlineDate ?? ''} onChange={(event) => set('deadlineDate', event.target.value || undefined)} /></div></div>
    {filtered.length === 0 ? <PlanningEmptyState title={tasks.length === 0 ? 'No tasks yet' : 'No tasks match these filters'} description="Create a task when something needs a place in your plan." /> : <div className="planning-items">{filtered.map((task) => <TaskCard key={task.id} task={task} categoryName={categoryName(task.categoryId, categories)} settings={settings} {...taskActions(task, actions)} />)}</div>}
  </section></div>
}

export function InboxView({ tasks, categories, settings, actions }: { tasks: Task[]; categories: TaskCategory[]; settings: UserSettings; actions: PlanningActions }) {
  const [dates, setDates] = useState<Record<string, string>>({})
  const unscheduled = tasks.filter((task) => task.scheduledDate === null && task.status !== 'cancelled' && task.status !== 'completed')
  return <div className="planning-view-stack"><section className="surface-card planning-section"><div className="planning-section-heading"><div><p className="eyebrow">UNSCHEDULED</p><h2>Inbox</h2><p className="muted">Tasks stay here until you choose a date or leave them unscheduled.</p></div><span className="muted tabular-nums">{unscheduled.length} tasks</span></div>
    {unscheduled.length === 0 ? <PlanningEmptyState title="Your inbox is clear" description="Unscheduled tasks you add will appear here. No task is scheduled automatically." /> : <div className="planning-items">{unscheduled.map((task) => <div className="inbox-task" key={task.id}><TaskCard task={task} categoryName={categoryName(task.categoryId, categories)} settings={settings} {...taskActions(task, actions)} /><div className="quick-schedule"><label htmlFor={`inbox-date-${task.id}`}>Choose a date</label><input id={`inbox-date-${task.id}`} type="date" value={dates[task.id] ?? ''} onChange={(event) => setDates((current) => ({ ...current, [task.id]: event.target.value }))} /><button className="button secondary compact" disabled={!dates[task.id]} onClick={() => { const target = dates[task.id]; if (target) actions.onScheduleTask(task, target) }}>Schedule</button></div></div>)}</div>}
  </section></div>
}

export function DateNavigator({ date, label, onChange, step }: { date: string; label: string; onChange: (date: string) => void; step: number | 'month' }) {
  const parsed = parseISO(date)
  function shift(amount: number) { onChange(format(addDays(parsed, step === 'month' ? amount * 30 : amount * step), 'yyyy-MM-dd')) }
  function monthShift(amount: number) { const next = new Date(parsed.getFullYear(), parsed.getMonth() + amount, 1); onChange(format(next, 'yyyy-MM-dd')) }
  return <div className="date-navigator"><button className="button secondary compact" aria-label={`Previous ${step === 'month' ? 'month' : 'period'}`} onClick={() => step === 'month' ? monthShift(-1) : shift(-1)}>‹</button><label htmlFor={`date-control-${label.replaceAll(' ', '-')}`}>{label}</label><input id={`date-control-${label.replaceAll(' ', '-')}`} type="date" value={date} onChange={(event) => event.target.value && onChange(event.target.value)} /><button className="button secondary compact" aria-label={`Next ${step === 'month' ? 'month' : 'period'}`} onClick={() => step === 'month' ? monthShift(1) : shift(1)}>›</button></div>
}

function PlanningItemList({ tasks, categories, settings, actions }: { tasks: Task[]; categories: TaskCategory[]; settings: UserSettings; actions: PlanningActions }) { return <div className="planning-items">{tasks.map((task) => <TaskCard key={task.id} task={task} categoryName={categoryName(task.categoryId, categories)} settings={settings} {...taskActions(task, actions)} />)}</div> }
function taskActions(task: Task, actions: PlanningActions) { return { onComplete: () => actions.onCompleteTask(task), onEdit: () => actions.onEditTask(task), onDelete: () => actions.onDeleteTask(task), onStatus: (status: Task['status']) => actions.onTaskStatus(task, status), onDefer: () => actions.onDeferTask(task, tomorrow(task.scheduledDate ?? todayDate())) } }

