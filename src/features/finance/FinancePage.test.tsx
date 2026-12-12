import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { db } from '../../db/database'
import { FinancePage } from './FinancePage'

afterEach(async () => { cleanup(); db.close(); await db.delete() })

describe('Finance UI', () => {
  it('formats integer Rupiah, separates expected income and allows an A1 shortfall', async () => {
    const user = userEvent.setup()
    await db.open()
    render(<FinancePage />)
    await screen.findByRole('heading', { name: 'Finance', level: 2 })

    await user.click(screen.getByRole('button', { name: 'Manage' }))
    const starting = screen.getByLabelText('Amount (IDR)')
    await user.type(starting, '1000000')
    expect(starting).toHaveValue('1.000.000')
    await user.click(screen.getByRole('button', { name: 'Save starting balance' }))
    await waitFor(() => expect(screen.getByText('Starting balance updated.')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Transactions' }))
    await user.selectOptions(screen.getByLabelText('Transaction type'), 'income')
    const amount = screen.getByLabelText('Amount (IDR)')
    await user.type(amount, '150000')
    expect(amount).toHaveValue('150.000')
    await user.type(screen.getByLabelText('Description'), 'Expected support')
    await user.selectOptions(screen.getByLabelText('Income status'), 'expected')
    await user.click(screen.getByRole('button', { name: 'Add transaction' }))
    await waitFor(() => expect(screen.getByText('Transaction saved.')).toBeInTheDocument())
    expect(await db.transactions.count()).toBe(1)
    await user.click(screen.getByRole('button', { name: 'Overview' }))
    expect(screen.getAllByText((content) => content.includes('1.000.000')).length).toBeGreaterThan(0)
    expect(screen.getByText((content) => content.includes('150.000'))).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Transactions' }))
    const row = screen.getByText('Expected support').closest('article')!
    await user.click(within(row).getByRole('button', { name: 'Confirm expected income' }))
    await waitFor(() => expect(screen.getByText('Expected income confirmed.')).toBeInTheDocument())
    await user.selectOptions(screen.getByLabelText('Transaction type'), 'expense')
    const expenseAmount = screen.getByLabelText('Amount (IDR)')
    await user.type(expenseAmount, '2000000')
    await user.type(screen.getByLabelText('Description'), 'Rent and groceries')
    await user.click(screen.getByRole('button', { name: 'Add transaction' }))
    await waitFor(() => expect(screen.getByText('Transaction saved.')).toBeInTheDocument())
    expect(await db.transactions.count()).toBe(2)
    await user.click(screen.getByRole('button', { name: 'Overview' }))
    expect(screen.getByText(/Unallocated shortfall/)).toBeInTheDocument()
    expect(screen.getAllByText((content) => content.includes('850.000')).length).toBeGreaterThan(1)
  }, 20_000)

  it('requires confirmation before deleting a record and cancellation leaves IndexedDB unchanged', async () => {
    const user = userEvent.setup()
    await db.open()
    render(<FinancePage />)
    await screen.findByRole('heading', { name: 'Finance', level: 2 })
    await user.click(screen.getByRole('button', { name: 'Transactions' }))
    const source = (await db.incomeSources.toArray())[0]!
    await db.transactions.add({ id: 'existing', type: 'income', amountIdr: 1, date: '2026-12-10', monthKey: '2026-12', description: 'Saved income', notes: '', incomeStatus: 'expected', incomeSourceId: source.id, expenseCategoryId: null, sourceEnvelopeId: null, isOjolOperational: null, isReconciliation: false, createdAt: '2026-12-10', updatedAt: '2026-12-10' })
    await waitFor(() => expect(screen.getByText('Saved income')).toBeInTheDocument())
    const row = screen.getByText('Saved income').closest('article')!
    await user.click(within(row).getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('dialog', { name: 'Delete transaction?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await db.transactions.get('existing')).toBeTruthy()
  })
})
