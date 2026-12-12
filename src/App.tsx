import { Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Goal, LayoutDashboard, Leaf, Menu, MoreHorizontal, Settings, Wallet, Wind, X } from 'lucide-react'
import { db } from './db/database'
import { completeOnboarding, skipOnboarding } from './db/seed'
import { Onboarding } from './features/Onboarding'
import { applyTheme, readSidebarCollapsed, readThemePreference, writeSidebarCollapsed } from './lib/storagePreferences'

const OverviewPage = lazy(() => import('./features/pages').then((module) => ({ default: module.OverviewPage })))
const PlanningPage = lazy(() => import('./features/pages').then((module) => ({ default: () => <module.PlaceholderPage module="planning" /> })))
const FinancePage = lazy(() => import('./features/pages').then((module) => ({ default: () => <module.PlaceholderPage module="finance" /> })))
const LearningPage = lazy(() => import('./features/pages').then((module) => ({ default: () => <module.PlaceholderPage module="learning" /> })))
const GoalsPage = lazy(() => import('./features/pages').then((module) => ({ default: () => <module.PlaceholderPage module="goals" /> })))
const FreedomPage = lazy(() => import('./features/pages').then((module) => ({ default: () => <module.PlaceholderPage module="freedom" /> })))
const SettingsPage = lazy(() => import('./features/Settings').then((module) => ({ default: module.SettingsPage })))

const navigation = [
  { label: 'Overview', to: '/', icon: LayoutDashboard }, { label: 'Planning', to: '/planning', icon: CalendarDays },
  { label: 'Finance', to: '/finance', icon: Wallet }, { label: 'Learning', to: '/learning', icon: BookOpen },
  { label: 'Goals', to: '/goals', icon: Goal }, { label: 'Freedom', to: '/freedom', icon: Wind },
]

export function App() {
  const settings = useLiveQuery(() => db.userSettings.get('default'), [])
  const [ready, setReady] = useState(false)
  const [databaseError, setDatabaseError] = useState(false)
  useEffect(() => { db.open().then(() => setReady(true)).catch(() => { setDatabaseError(true); setReady(true) }) }, [])
  useEffect(() => {
    const theme = settings?.theme ?? readThemePreference()
    applyTheme(theme)
    if (theme !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => document.documentElement.classList.toggle('dark', media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [settings?.theme])
  if (!ready) return <main className="initial-loading" role="status">Opening your LifeOS workspace…</main>
  if (databaseError || !settings) return <main className="initial-loading"><section className="surface-card error-card"><h1>LifeOS could not open local storage</h1><p>Check that this browser allows IndexedDB, then reload the page.</p></section></main>
  if (!settings.onboardingCompleted) return <Onboarding settings={settings} onComplete={(values) => completeOnboarding(db, values)} onSkip={() => skipOnboarding(db)} />
  return <BrowserRouter><AppRoutes /></BrowserRouter>
}

function AppRoutes() {
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed)
  const [moreOpen, setMoreOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const current = navigation.find((item) => item.to === location.pathname)
  const title = location.pathname === '/settings' ? 'Settings' : current?.label ?? 'Overview'

  useEffect(() => {
    if (!drawerOpen && !moreOpen) return
    function closeOverlays(event: KeyboardEvent) {
      if (event.key === 'Escape') { setDrawerOpen(false); setMoreOpen(false) }
    }
    window.addEventListener('keydown', closeOverlays)
    return () => window.removeEventListener('keydown', closeOverlays)
  }, [drawerOpen, moreOpen])

  function toggleSidebar() { setCollapsed((value) => { const next = !value; writeSidebarCollapsed(next); return next }) }
  return <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`}>
    <aside className="sidebar" aria-label="Main navigation"><div className="sidebar-brand"><div className="brand-mark"><Leaf size={19} /></div>{!collapsed && <span>LifeOS</span>}<button className="icon-button collapse-toggle" type="button" onClick={toggleSidebar} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}</button></div>
      <nav className="sidebar-nav">{navigation.map((item) => <NavigationItem key={item.to} {...item} collapsed={collapsed} />)}</nav><div className="sidebar-bottom"><NavLink className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} to="/settings" title={collapsed ? 'Settings' : undefined}><Settings size={18} /><span>Settings</span></NavLink><div className="local-note"><CircleHelp size={16} /><span>Your data stays on this device.</span></div></div>
    </aside>
    <div className="main-column"><header className="topbar"><button className="icon-button mobile-menu" type="button" aria-label="Open navigation" onClick={() => setDrawerOpen(true)}><Menu size={20} /></button><div className="mobile-brand"><div className="brand-mark"><Leaf size={17} /></div><span>LifeOS</span></div><h1>{title}</h1><NavLink className="topbar-settings" to="/settings" aria-label="Settings"><Settings size={18} /></NavLink></header>
      <main className="main-content"><Suspense fallback={<div className="surface-card loading-card" role="status">Loading module…</div>}><Routes><Route path="/" element={<OverviewPage />} /><Route path="/planning" element={<PlanningPage />} /><Route path="/finance" element={<FinancePage />} /><Route path="/learning" element={<LearningPage />} /><Route path="/goals" element={<GoalsPage />} /><Route path="/freedom" element={<FreedomPage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes></Suspense></main>
    </div>
    <nav className="mobile-nav" aria-label="Mobile navigation">{navigation.slice(0, 4).map((item) => <NavigationItem key={item.to} {...item} collapsed={false} mobile />)}<button className={`mobile-nav-item${moreOpen ? ' active' : ''}`} type="button" onClick={() => setMoreOpen((value) => !value)} aria-expanded={moreOpen}><MoreHorizontal size={20} /><span>More</span></button></nav>
    {moreOpen && <div className="more-sheet"><button className="sheet-close" type="button" onClick={() => setMoreOpen(false)} aria-label="Close more navigation"><X size={18} /></button>{navigation.slice(4).map((item) => <NavigationItem key={item.to} {...item} collapsed={false} onNavigate={() => setMoreOpen(false)} />)}<NavLink className="nav-item" to="/settings" onClick={() => setMoreOpen(false)}><Settings size={18} /><span>Settings</span></NavLink></div>}
    {drawerOpen && <div className="drawer-backdrop" role="presentation" onClick={() => setDrawerOpen(false)}><aside className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Navigation drawer" onClick={(event) => event.stopPropagation()}><div className="sidebar-brand"><div className="brand-mark"><Leaf size={19} /></div><span>LifeOS</span><button className="icon-button" type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation"><X size={19} /></button></div>{navigation.map((item) => <NavigationItem key={item.to} {...item} collapsed={false} onNavigate={() => setDrawerOpen(false)} />)}<NavLink className="nav-item" to="/settings" onClick={() => setDrawerOpen(false)}><Settings size={18} /><span>Settings</span></NavLink></aside></div>}
  </div>
}

function NavigationItem({ label, to, icon: Icon, collapsed, mobile = false, onNavigate }: { label: string; to: string; icon: typeof LayoutDashboard; collapsed: boolean; mobile?: boolean; onNavigate?: () => void }) {
  if (mobile) return <NavLink to={to} className={({ isActive }) => `mobile-nav-item${isActive ? ' active' : ''}`} onClick={onNavigate}><Icon size={20} /><span>{label}</span></NavLink>
  return <NavLink to={to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`} title={collapsed ? label : undefined} onClick={onNavigate}><Icon size={18} /><span>{label}</span></NavLink>
}
