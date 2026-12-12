import { afterEach, describe, expect, it } from 'vitest'
import { applyTheme, readSidebarCollapsed, readThemePreference, writeSidebarCollapsed } from './storagePreferences'

afterEach(() => { localStorage.clear(); document.documentElement.classList.remove('dark') })

describe('pre-paint preference mirrors', () => {
  it('synchronizes the theme preference in local storage and document class', () => {
    applyTheme('dark')
    expect(localStorage.getItem('lifeos.ui.theme')).toBe('dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(readThemePreference()).toBe('dark')
  })

  it.each([null, 'invalid'])('uses light as the pre-paint preference fallback for %s', (stored) => {
    if (stored === null) localStorage.removeItem('lifeos.ui.theme')
    else localStorage.setItem('lifeos.ui.theme', stored)
    expect(readThemePreference()).toBe('light')
  })

  it('stores only the sidebar collapse preference', () => {
    writeSidebarCollapsed(true)
    expect(readSidebarCollapsed()).toBe(true)
    writeSidebarCollapsed(false)
    expect(readSidebarCollapsed()).toBe(false)
  })
})
