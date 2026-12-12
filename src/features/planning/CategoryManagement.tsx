import { useState } from 'react'
import type { TaskCategory } from '../../db/types'
import { CategoryFormDialog, ConfirmDialog } from './PlanningDialogs'

export function CategoryManagement({ categories, onSave, onArchive }: { categories: TaskCategory[]; onSave: (value: { id?: string; name: string; colorToken: string; sortOrder: number }) => Promise<void>; onArchive: (id: string) => Promise<void> }) {
  const [editing, setEditing] = useState<TaskCategory | null>(null)
  const [adding, setAdding] = useState(false)
  const [archiving, setArchiving] = useState<TaskCategory | null>(null)
  const [error, setError] = useState('')
  const sortCategories = (left: TaskCategory, right: TaskCategory) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name)
  const active = categories.filter((category) => !category.isArchived).sort(sortCategories)
  const archived = categories.filter((category) => category.isArchived).sort(sortCategories)

  async function save(value: { id?: string; name: string; colorToken: string; sortOrder: number }) {
    await onSave(value)
    setEditing(null)
    setAdding(false)
  }
  async function archive() {
    if (!archiving) return
    try { await onArchive(archiving.id); setArchiving(null); setError('') } catch (cause) { setError(cause instanceof Error ? cause.message : 'Category could not be archived.') }
  }

  return <section className="surface-card planning-section"><div className="planning-section-heading"><div><p className="eyebrow">TASK SETUP</p><h2>Task categories</h2><p className="muted">Archived categories remain attached to historical tasks.</p></div><button className="button primary" onClick={() => setAdding(true)}>Add category</button></div>
    {error && <p role="alert" className="field-error">{error}</p>}
    <div className="planning-rows">{active.map((category) => <div className="planning-row category-row" key={category.id}><span className={`category-swatch token-${category.colorToken}`} aria-hidden="true" /><div className="planning-row-main"><strong>{category.name}</strong><span className="muted">Order {category.sortOrder}{category.isDefault ? ' · Default' : ''}</span></div><button className="button secondary compact" onClick={() => setEditing(category)}>Edit</button><button className="button secondary compact" onClick={() => setArchiving(category)}>Archive</button></div>)}</div>
    {archived.length > 0 && <details className="archived-categories"><summary>Archived categories ({archived.length})</summary><div className="planning-rows">{archived.map((category) => <div className="planning-row category-row" key={category.id}><span className={`category-swatch token-${category.colorToken}`} aria-hidden="true" /><div className="planning-row-main"><strong>{category.name}</strong><span className="muted">Historical category · order {category.sortOrder}</span></div></div>)}</div></details>}
    {(adding || editing) && <CategoryFormDialog key={editing?.id ?? 'new'} initial={editing ? { id: editing.id, name: editing.name, colorToken: editing.colorToken, sortOrder: editing.sortOrder } : { name: '', colorToken: 'accent-primary', sortOrder: categories.length }} onSubmit={save} onCancel={() => { setAdding(false); setEditing(null) }} />}
    {archiving && <ConfirmDialog title="Archive category?" message={`“${archiving.name}” will stay on existing tasks and be hidden from new tasks and routines.`} confirmLabel="Archive category" onConfirm={() => void archive()} onCancel={() => setArchiving(null)} />}
  </section>
}
