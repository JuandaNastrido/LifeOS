import { useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Laptop, Moon, Sun } from 'lucide-react'
import { db } from '../db/database'
import type { ThemePreference } from '../lib/storagePreferences'
import { applyTheme } from '../lib/storagePreferences'

export function SettingsPage() {
  const settings = useLiveQuery(() => db.userSettings.get('default'), [])
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  if (!settings) return <div className="surface-card loading-card" role="status">Loading settings…</div>

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings) return
    const form = new FormData(event.currentTarget)
    const start = timeToMinutes(String(form.get('dailyActiveStartMinutes') ?? ''))
    const end = timeToMinutes(String(form.get('dailyActiveEndMinutes') ?? ''))
    const displayName = String(form.get('displayName') ?? '').trim()
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 1440 || start >= end) { setSaveError('The planning day must end after it starts.'); return }
    setSaveError('')
    await db.userSettings.put({ ...settings, displayName, dailyActiveStartMinutes: start, dailyActiveEndMinutes: end, locale: form.get('locale') as 'id-ID' | 'en-US', dateFormat: form.get('dateFormat') as typeof settings.dateFormat, weekStartsOn: Number(form.get('weekStartsOn')) as 0 | 1, updatedAt: new Date().toISOString() })
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }

  async function setTheme(theme: ThemePreference) {
    if (!settings) return
    await db.userSettings.put({ ...settings, theme, updatedAt: new Date().toISOString() })
    applyTheme(theme)
  }

  return <div className="page-stack settings-page"><div className="section-heading"><div><p className="eyebrow">MAKE LIFEOS YOURS</p><h2>Settings</h2><p className="muted">Your preferences and personal data stay on this device.</p></div></div>
    <section className="surface-card settings-section"><div className="settings-section-title"><h3>General preferences</h3><p>Choose how LifeOS displays your information.</p></div><form onSubmit={save} className="settings-form">
      <div className="settings-field"><label htmlFor="settings-name">Display name</label><input id="settings-name" name="displayName" defaultValue={settings.displayName} autoComplete="given-name" /><span className="hint">Optional. Leave blank if you prefer.</span></div>
      <div className="settings-field"><label htmlFor="settings-locale">Language and number format</label><select id="settings-locale" name="locale" defaultValue={settings.locale}><option value="id-ID">Bahasa Indonesia · 1.234,56</option><option value="en-US">English · 1,234.56</option></select></div>
      <div className="settings-field"><label htmlFor="settings-date">Date format</label><select id="settings-date" name="dateFormat" defaultValue={settings.dateFormat}><option value="dd/MM/yyyy">DD/MM/YYYY</option><option value="yyyy-MM-dd">YYYY-MM-DD</option><option value="dd MMM yyyy">DD MMM YYYY</option></select></div>
      <div className="settings-field"><label htmlFor="settings-week">Week starts on</label><select id="settings-week" name="weekStartsOn" defaultValue={settings.weekStartsOn}><option value="1">Monday</option><option value="0">Sunday</option></select></div>
      <div className="settings-field"><label htmlFor="settings-start">Daily planning starts</label><input id="settings-start" name="dailyActiveStartMinutes" type="time" defaultValue={minutesToTime(settings.dailyActiveStartMinutes)} aria-invalid={Boolean(saveError)} aria-describedby={saveError ? 'settings-window-error' : undefined} /><span className="hint">Default 05:00. Your free time remains unplanned.</span></div>
      <div className="settings-field"><label htmlFor="settings-end">Daily planning ends</label><input id="settings-end" name="dailyActiveEndMinutes" type="time" defaultValue={minutesToTime(settings.dailyActiveEndMinutes)} aria-invalid={Boolean(saveError)} aria-describedby={saveError ? 'settings-window-error' : undefined} /><span className="hint">Default 22:00.</span></div>
      <div className="settings-footer"><span role="status" className="save-status">{saved && <><Check size={15} /> Changes saved</>}</span><button className="button primary" type="submit">Save preferences</button></div>
      {saveError && <p id="settings-window-error" role="alert" className="field-error settings-error">{saveError}</p>}
    </form></section>
    <section className="surface-card settings-section"><div className="settings-section-title"><h3>Appearance</h3><p>Choose a theme that feels comfortable.</p></div><div className="theme-options" role="group" aria-label="Color theme"><ThemeButton selected={settings.theme === 'light'} icon={<Sun />} label="Light" onClick={() => void setTheme('light')} /><ThemeButton selected={settings.theme === 'dark'} icon={<Moon />} label="Dark" onClick={() => void setTheme('dark')} /><ThemeButton selected={settings.theme === 'system'} icon={<Laptop />} label="System" onClick={() => void setTheme('system')} /></div></section>
    <section className="surface-card settings-section about-section"><div className="settings-section-title"><h3>About LifeOS</h3><p>A local-first personal life management workspace.</p></div><span className="about-version">Version 1.0 · Milestone 1</span><span className="hint">All personal data is stored in this browser. LifeOS does not use accounts or cloud sync.</span></section>
  </div>
}

function ThemeButton({ selected, icon, label, onClick }: { selected: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return <button type="button" className={`theme-option${selected ? ' selected' : ''}`} aria-pressed={selected} onClick={onClick}>{icon}<span>{label}</span></button>
}
function minutesToTime(minutes: number): string { return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` }
function timeToMinutes(value: string): number { const [hours = '', minutes = ''] = value.split(':'); return Number(hours) * 60 + Number(minutes) }
