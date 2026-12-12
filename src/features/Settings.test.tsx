import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { db } from '../db/database'
import { SettingsPage } from './Settings'

afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.classList.remove('dark') })

it('saves the planning window and theme preference to IndexedDB', async () => {
  await db.open()
  render(<SettingsPage />)
  await screen.findByText('General preferences')
  expect(screen.getByLabelText('Daily planning starts')).toHaveValue('05:00')
  expect(screen.getByLabelText('Daily planning ends')).toHaveValue('22:00')
  fireEvent.change(screen.getByLabelText('Daily planning starts'), { target: { value: '06:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }))
  await waitFor(async () => expect(await db.userSettings.get('default')).toMatchObject({ dailyActiveStartMinutes: 360, dailyActiveEndMinutes: 1320 }))
  fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
  await waitFor(async () => expect(await db.userSettings.get('default')).toMatchObject({ theme: 'dark' }))
  expect(localStorage.getItem('lifeos.ui.theme')).toBe('dark')
})
