export type ThemePreference = 'light' | 'dark' | 'system'

export function resolveTheme(theme: ThemePreference): 'light' | 'dark' {
  if (theme !== 'system') return theme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: ThemePreference): void {
  document.documentElement.classList.toggle('dark', resolveTheme(theme) === 'dark')
  localStorage.setItem('lifeos.ui.theme', theme)
}

export function readThemePreference(): ThemePreference {
  const stored = localStorage.getItem('lifeos.ui.theme')
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'light'
}

export function readSidebarCollapsed(): boolean {
  return localStorage.getItem('lifeos.ui.sidebarCollapsed') === 'true'
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  localStorage.setItem('lifeos.ui.sidebarCollapsed', String(collapsed))
}
