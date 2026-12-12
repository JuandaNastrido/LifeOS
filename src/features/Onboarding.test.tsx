import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LifeOSDatabase } from '../db/database'
import { completeOnboarding, skipOnboarding } from '../db/seed'
import { Onboarding } from './Onboarding'

const databases: LifeOSDatabase[] = []
async function freshDatabase() {
  const database = new LifeOSDatabase(`lifeos-onboarding-${crypto.randomUUID()}`)
  databases.push(database)
  await database.open()
  return database
}

afterEach(async () => {
  cleanup()
  await Promise.all(databases.splice(0).map(async (database) => { database.close(); await database.delete() }))
})

describe('C1 onboarding', () => {
  it('persists the name, active window, and starting balance together after confirming structural defaults', async () => {
    const user = userEvent.setup()
    const database = await freshDatabase()
    const settings = (await database.userSettings.get('default'))!
    render(<Onboarding settings={settings} onComplete={(values) => completeOnboarding(database, values)} onSkip={() => skipOnboarding(database)} />)

    await user.type(screen.getByLabelText(/What should we call you/), 'Juan')
    fireEvent.change(screen.getByLabelText('Daily active window starts'), { target: { value: '06:00' } })
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.clear(screen.getByLabelText('Starting balance (IDR)'))
    await user.type(screen.getByLabelText('Starting balance (IDR)'), '2500000')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByText(/8 task categories, 3 income sources/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm defaults and finish' }))

    await waitFor(async () => expect(await database.userSettings.get('default')).toMatchObject({ displayName: 'Juan', dailyActiveStartMinutes: 360, dailyActiveEndMinutes: 1320, startingBalanceIdr: 2_500_000, onboardingCompleted: true, theme: 'light' }))
    expect(await database.transactions.count()).toBe(0)
    expect(await database.studySessions.count()).toBe(0)
    expect(await database.goals.count()).toBe(0)
    expect(await database.tasks.count()).toBe(0)
  })

  it.each([0, 1, 2])('skip at step %i applies exact defaults and leaves activity empty', async (targetStep) => {
    const user = userEvent.setup()
    const database = await freshDatabase()
    const settings = (await database.userSettings.get('default'))!
    await database.userSettings.update('default', { dailyActiveStartMinutes: 400, dailyActiveEndMinutes: 1200, displayName: 'Old', startingBalanceIdr: 99 })
    render(<Onboarding settings={{ ...settings, dailyActiveStartMinutes: 400, dailyActiveEndMinutes: 1200, displayName: 'Old', startingBalanceIdr: 99 }} onComplete={(values) => completeOnboarding(database, values)} onSkip={() => skipOnboarding(database)} />)
    for (let step = 0; step < targetStep; step++) await user.click(screen.getByRole('button', { name: 'Continue' }))
    await user.click(screen.getByRole('button', { name: 'Skip Setup (Use Defaults)' }))
    await waitFor(async () => expect(await database.userSettings.get('default')).toMatchObject({ displayName: '', dailyActiveStartMinutes: 300, dailyActiveEndMinutes: 1320, startingBalanceIdr: 0, onboardingCompleted: true, theme: 'light' }))
    expect(await database.transactions.count()).toBe(0)
    expect(await database.tasks.count()).toBe(0)
    expect(await database.goals.count()).toBe(0)
    expect(await database.studySessions.count()).toBe(0)
    expect(await database.financialEnvelopes.toArray()).toHaveLength(4)
    expect(await database.learningTopics.count()).toBe(12)
  })

  it('rejects an invalid active window and negative, fractional, or unsafe starting balances', async () => {
    const user = userEvent.setup()
    const database = await freshDatabase()
    const settings = (await database.userSettings.get('default'))!
    const onComplete = vi.fn(async () => {})
    render(<Onboarding settings={settings} onComplete={onComplete} onSkip={async () => {}} />)
    fireEvent.change(screen.getByLabelText('Daily active window starts'), { target: { value: '22:00' } })
    fireEvent.change(screen.getByLabelText('Daily active window ends'), { target: { value: '05:00' } })
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('alert')).toHaveTextContent('must end after it starts')
    expect(screen.getByLabelText(/What should we call you/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Daily active window starts'), { target: { value: '05:00' } })
    fireEvent.change(screen.getByLabelText('Daily active window ends'), { target: { value: '22:00' } })
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    for (const invalid of ['-1', '1.5', '9007199254740992']) {
      await user.clear(screen.getByLabelText('Starting balance (IDR)'))
      await user.type(screen.getByLabelText('Starting balance (IDR)'), invalid)
      await user.click(screen.getByRole('button', { name: 'Continue' }))
      expect(screen.getByRole('alert')).toHaveTextContent('non-negative whole number')
    }
    expect(onComplete).not.toHaveBeenCalled()
  })
})
