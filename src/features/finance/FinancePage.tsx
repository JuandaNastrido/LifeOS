import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { db } from '../../db/database'
import type { Budget, EnvelopeAllocation, ExpenseCategory, FinancialEnvelope, IncomeSource, Transaction, UserSettings } from '../../db/types'
import { archiveExpenseCategory, archiveFinancialEnvelope, archiveIncomeSource, confirmFinanceExpectedIncome, copyMonthlyBudgets, createBalanceReconciliation, createEnvelopeTransfer, dateToMonthKey, deleteFinanceTransaction, deleteMonthlyBudget, saveExpenseCategory, saveFinanceTransaction, saveFinancialEnvelope, saveIncomeSource, saveMonthlyBudget, saveStartingBalance } from '../../db/repositories/finance'
import { calculateBudgetStatuses } from '../../domain/finance/budgetCalculations'
import { calculateFinancialSnapshot, expenseByCategory, incomeBySource, totalEnvelopeBalances } from '../../domain/finance/ledger'
import { calculateOjolEarnings } from '../../domain/finance/ojolCalculations'
import { calculateShortfall } from '../../domain/finance/ledger'
import { UnallocatedShortfallConfirmationRequired, updateTransactionMonth } from '../../domain/finance/transactionCalculations'
import { safeSum } from '../../domain/finance/validation'

type FinanceTab = 'Overview' | 'Transactions' | 'Envelopes' | 'Budgets' | 'Reports' | 'Manage'
const tabs: FinanceTab[] = ['Overview', 'Transactions', 'Envelopes', 'Budgets', 'Reports', 'Manage']
const today = () => localDate()
const currentMonth = () => dateToMonthKey(today())
const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value)
const localDate = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }
type FinanceConfirmation = { title: string; detail: string; action: () => Promise<unknown>; retryShortfall?: (shortfallIdr: number) => Promise<unknown> }

export function FinancePage() {
  const data = useLiveQuery(async () => {
    const [settings, transactions, sources, categories, envelopes, allocations, budgets] = await Promise.all([
      db.userSettings.get('default'), db.transactions.toArray(), db.incomeSources.toArray(), db.expenseCategories.toArray(), db.financialEnvelopes.toArray(), db.envelopeAllocations.toArray(), db.budgets.toArray(),
    ])
    return { settings, transactions, sources, categories, envelopes, allocations, budgets }
  }, [])
  const [tab, setTab] = useState<FinanceTab>('Overview')
  const [month, setMonth] = useState(currentMonth())
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirm, setConfirm] = useState<FinanceConfirmation | null>(null)
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [search, setSearch] = useState('')
  const chartData = useMemo(() => recentMonths(6).map((key) => { const records = data?.transactions ?? []; return { month: key.slice(5), income: safeSum(records.filter((item) => item.monthKey === key && item.type === 'income' && item.incomeStatus === 'confirmed' && !item.isReconciliation).map(({ amountIdr }) => amountIdr), 'Chart income'), expenses: safeSum(records.filter((item) => item.monthKey === key && item.type === 'expense' && !item.isReconciliation).map(({ amountIdr }) => amountIdr), 'Chart expenses') } }), [data?.transactions])
  useEffect(() => {
    if (!confirm) return
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape') setConfirm(null) }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [confirm])
  if (!data?.settings) return <div className="surface-card loading-card" role="status">Loading financial records…</div>
  const { settings, transactions, sources, categories, envelopes, allocations, budgets } = data
  const input = { startingBalanceIdr: settings.startingBalanceIdr, transactions, envelopes, allocations }
  const snapshot = calculateFinancialSnapshot(input)
  const monthlySnapshot = calculateFinancialSnapshot(input, month)
  const activeSources = sources.filter((source) => !source.isArchived).sort((a, b) => a.sortOrder - b.sortOrder)
  const activeCategories = categories.filter((category) => !category.isArchived).sort((a, b) => a.sortOrder - b.sortOrder)
  const activeEnvelopes = envelopes.filter((envelope) => !envelope.isArchived).sort((a, b) => a.sortOrder - b.sortOrder)
  const statuses = calculateBudgetStatuses(budgets, transactions, month)
  const ojol = calculateOjolEarnings(transactions, sources, { monthKey: month })

  function shortfallConfirmation(shortfallIdr: number, retryShortfall: (shortfallIdr: number) => Promise<unknown>): FinanceConfirmation {
    return { title: 'Confirm Unallocated shortfall', detail: `This change will leave Unallocated short by ${money(shortfallIdr)}. You can cancel and transfer envelope funds back to Unallocated first, or confirm this shortfall.`, action: () => retryShortfall(shortfallIdr), retryShortfall }
  }
  async function run(action: () => Promise<unknown>, success: string | ((result: unknown) => string), retryShortfall?: (shortfallIdr: number) => Promise<unknown>) {
    setError(''); setNotice('')
    try { const result = await action(); setNotice(typeof success === 'function' ? success(result) : success); setEditing(null); return true } catch (cause) {
      if (cause instanceof UnallocatedShortfallConfirmationRequired && retryShortfall) setConfirm(shortfallConfirmation(cause.resultingShortfallIdr, retryShortfall))
      else setError(cause instanceof Error ? cause.message : 'The change could not be saved.')
      return false
    }
  }
  function requestConfirm(title: string, detail: string, action: () => Promise<unknown>, retryShortfall?: (shortfallIdr: number) => Promise<unknown>) { setConfirm({ title, detail, action, retryShortfall }) }
  async function executeConfirm() {
    const pending = confirm
    setConfirm(null)
    if (!pending) return
    setError(''); setNotice('')
    try { await pending.action(); setNotice('Change saved.'); setEditing(null) } catch (cause) {
      if (cause instanceof UnallocatedShortfallConfirmationRequired && pending.retryShortfall) setConfirm(shortfallConfirmation(cause.resultingShortfallIdr, pending.retryShortfall))
      else setError(cause instanceof Error ? cause.message : 'The change could not be saved.')
    }
  }
  function startEdit(transaction: Transaction) { setEditing(transaction); setTab('Transactions') }
  const props = { month, setMonth, settings, transactions, sources, categories, envelopes, allocations, budgets, snapshot, monthlySnapshot, activeSources, activeCategories, activeEnvelopes, statuses, ojol, error, notice, run, requestConfirm, startEdit, setEditing, editing }

  return <div className="page-stack finance-page" data-testid="finance-page">
    <div className="section-heading finance-heading"><div><p className="eyebrow">MONEY, CLEARLY</p><h2>Finance</h2><p className="muted">Balances are derived from your ledger. Starting balance is never income.</p></div><MonthControl month={month} setMonth={setMonth} /></div>
    <nav className="finance-tabs" aria-label="Finance sections">{tabs.map((item) => <button key={item} className={`planning-tab${tab === item ? ' active' : ''}`} type="button" aria-current={tab === item ? 'page' : undefined} onClick={() => setTab(item)}>{item}</button>)}</nav>
    {error && <p className="finance-alert error" role="alert">{error}</p>}{notice && <p className="finance-alert success" role="status">{notice}</p>}
    {tab === 'Overview' && <Overview {...props} chartData={chartData} setTab={setTab} />}
    {tab === 'Transactions' && <Transactions {...props} search={search} setSearch={setSearch} />}
    {tab === 'Envelopes' && <Envelopes {...props} />}
    {tab === 'Budgets' && <Budgets {...props} />}
    {tab === 'Reports' && <Reports {...props} />}
    {tab === 'Manage' && <Manage {...props} />}
    {confirm && <div className="finance-modal-backdrop"><section className="surface-card finance-confirm" role="dialog" aria-modal="true" aria-labelledby="finance-confirm-title"><h2 id="finance-confirm-title">{confirm.title}</h2><p>{confirm.detail}</p><div className="finance-actions"><button className="button secondary" type="button" autoFocus onClick={() => setConfirm(null)}>Cancel</button><button className="button danger" type="button" onClick={() => void executeConfirm()}>Confirm</button></div></section></div>}
  </div>
}

function MonthControl({ month, setMonth }: { month: string; setMonth: (value: string) => void }) { return <div className="finance-month"><label htmlFor="finance-month">Month</label><input id="finance-month" type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></div> }

type Props = {
  month: string; setMonth: (value: string) => void; settings: UserSettings; transactions: Transaction[]; sources: IncomeSource[]; categories: ExpenseCategory[]; envelopes: FinancialEnvelope[]; allocations: EnvelopeAllocation[]; budgets: Budget[]; snapshot: ReturnType<typeof calculateFinancialSnapshot>; monthlySnapshot: ReturnType<typeof calculateFinancialSnapshot>; activeSources: IncomeSource[]; activeCategories: ExpenseCategory[]; activeEnvelopes: FinancialEnvelope[]; statuses: ReturnType<typeof calculateBudgetStatuses>; ojol: ReturnType<typeof calculateOjolEarnings>; error: string; notice: string; run: (action: () => Promise<unknown>, success: string | ((result: unknown) => string), retryShortfall?: (shortfallIdr: number) => Promise<unknown>) => Promise<boolean>; requestConfirm: (title: string, detail: string, action: () => Promise<unknown>, retryShortfall?: (shortfallIdr: number) => Promise<unknown>) => void; startEdit: (transaction: Transaction) => void; setEditing: (transaction: Transaction | null) => void; editing: Transaction | null
}

function Overview({ envelopes, snapshot, monthlySnapshot, month, setTab, chartData }: Props & { setTab: (tab: FinanceTab) => void; chartData: Array<{ month: string; income: number; expenses: number }> }) {
  const balances = snapshot.envelopeBalances
  const expected = monthlySnapshot.expectedIncomeIdr
  const shortfall = calculateShortfall(snapshot.unallocatedBalanceIdr)
  return <>
    <section className="finance-balance-grid" aria-label="Financial balance overview">
      <Metric title="Total recorded balance" value={snapshot.totalRecordedBalanceIdr} primary /><Metric title="Unallocated balance" value={snapshot.unallocatedBalanceIdr} signed />
      {['living', 'emergency', 'freedom', 'learning'].map((slug) => { const envelope = envelopes.find((item) => item.slug === slug); return envelope ? <Metric key={slug} title={envelope.name} value={balances[envelope.id] ?? 0} /> : null })}
    </section>
    {shortfall > 0 && <section className="finance-alert warning" role="status"><strong>Unallocated shortfall: {money(snapshot.unallocatedBalanceIdr)}</strong><p>This expense remains recorded. You can log missing income, reconcile counted cash, or transfer money from an envelope to Unallocated.</p></section>}
    <div className="finance-quick-actions"><button className="button primary" type="button" onClick={() => setTab('Transactions')}>Add income or expense</button><button className="button secondary" type="button" onClick={() => setTab('Envelopes')}>Transfer funds</button><button className="button secondary" type="button" onClick={() => setTab('Reports')}>Reconcile balance</button></div>
    <section className="surface-card finance-section"><SectionTitle title="This month" subtitle={month} /><div className="finance-metrics"><Metric title="Confirmed operating income" value={monthlySnapshot.totalIncomeIdr} /><Metric title="Operating expenses" value={monthlySnapshot.totalExpensesIdr} /><Metric title="Net cash flow" value={monthlySnapshot.netCashFlowIdr} signed /><Metric title="Expected income" value={expected} /></div></section>
    <section className="surface-card finance-section"><SectionTitle title="Monthly cashflow" subtitle="Operating records only; reconciliation and transfers are excluded." /><div className="finance-chart" role="img" aria-label="Monthly confirmed income and expenses bar chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData}><CartesianGrid stroke="var(--border-subtle)" vertical={false} /><XAxis dataKey="month" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} /><YAxis tickFormatter={(value: number) => new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 }).format(value)} tick={{ fill: 'var(--text-secondary)', fontSize: 10 }} /><Tooltip formatter={(value) => money(Number(value))} /><Bar dataKey="income" name="Confirmed income" fill="var(--accent-primary)" radius={[4, 4, 0, 0]} /><Bar dataKey="expenses" name="Expenses" fill="var(--accent-secondary)" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></section>
  </>
}

function Metric({ title, value, primary = false, signed = false }: { title: string; value: number; primary?: boolean; signed?: boolean }) { return <div className={`finance-metric${primary ? ' primary-metric' : ''}`}><span>{title}</span><strong className="tabular-nums">{signed && value > 0 ? '+' : ''}{money(value)}</strong></div> }
function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) { return <div className="finance-section-title"><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div> }

function Transactions(props: Props & { search: string; setSearch: (value: string) => void }) {
  const { transactions, activeSources, activeCategories, activeEnvelopes, snapshot, envelopes, search, setSearch, run, requestConfirm, startEdit, editing, setEditing } = props
  const [type, setType] = useState<'income' | 'expense'>(editing?.type ?? 'income')
  const [amount, setAmount] = useState(editing?.amountIdr ?? 0)
  const [incomeStatus, setIncomeStatus] = useState<'confirmed' | 'expected'>(editing?.incomeStatus === 'expected' ? 'expected' : 'confirmed')
  const [categoryId, setCategoryId] = useState(editing?.expenseCategoryId ?? activeCategories[0]?.id ?? '')
  const [sourceId, setSourceId] = useState(editing?.incomeSourceId ?? activeSources[0]?.id ?? '')
  const [envelopeId, setEnvelopeId] = useState(editing?.sourceEnvelopeId ?? '')
  const [date, setDate] = useState(editing?.date ?? today())
  const [ojolOperational, setOjolOperational] = useState(editing?.isOjolOperational ?? (activeCategories.find((item) => item.id === categoryId)?.name === 'Ojol operational expenses'))
  const [typeFilter, setTypeFilter] = useState('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [fundFilter, setFundFilter] = useState('all')
  useEffect(() => {
    if (!editing) return
    setType(editing.type); setAmount(editing.amountIdr); setIncomeStatus(editing.incomeStatus === 'expected' ? 'expected' : 'confirmed'); setCategoryId(editing.expenseCategoryId ?? activeCategories[0]?.id ?? ''); setSourceId(editing.incomeSourceId ?? activeSources[0]?.id ?? ''); setEnvelopeId(editing.sourceEnvelopeId ?? ''); setDate(editing.date); setOjolOperational(editing.isOjolOperational ?? false)
  }, [editing, activeCategories, activeSources])
  const envelopeBalance = envelopeId ? snapshot.envelopeBalances[envelopeId] ?? 0 : null
  const rows = transactions.filter((transaction) => transaction.monthKey === props.month && `${transaction.description} ${transaction.notes}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()) && (typeFilter === 'all' || transaction.type === typeFilter) && (sourceFilter === 'all' || transaction.incomeSourceId === sourceFilter) && (categoryFilter === 'all' || transaction.expenseCategoryId === categoryFilter) && (statusFilter === 'all' || transaction.incomeStatus === statusFilter) && (fundFilter === 'all' || transaction.sourceEnvelopeId === fundFilter)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  function clearForm() { setEditing(null); setType('income'); setAmount(0); setIncomeStatus('confirmed'); setDate(today()); setEnvelopeId('') }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const draft = updateTransactionMonth({ type, amountIdr: amount, date, description: String(form.get('description') ?? ''), notes: String(form.get('notes') ?? ''), incomeStatus: type === 'income' ? incomeStatus : null, incomeSourceId: type === 'income' ? sourceId : null, expenseCategoryId: type === 'expense' ? categoryId : null, sourceEnvelopeId: type === 'expense' ? envelopeId || null : null, isOjolOperational: type === 'expense' ? ojolOperational : null, isReconciliation: false })
    const save = (confirmedShortfallIdr?: number) => saveFinanceTransaction(db, draft, editing?.id, confirmedShortfallIdr)
    if (await run(() => save(), editing ? 'Transaction updated.' : 'Transaction saved.', (shortfallIdr) => save(shortfallIdr))) { formElement.reset(); clearForm() }
  }
  return <>
    <section className="surface-card finance-section"><SectionTitle title={editing ? 'Edit transaction' : 'Add a transaction'} subtitle="Starting balance and internal transfers are not entered as income or expenses." />
      <form className="finance-form" onSubmit={(event) => void submit(event)}>
        <div className="finance-form-grid"><Field label="Type"><select aria-label="Transaction type" value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="income">Income</option><option value="expense">Expense</option></select></Field><Field label="Amount (IDR)"><CurrencyInput value={amount} onChange={setAmount} allowZero={false} /></Field><Field label="Date"><input aria-label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></Field>
          {type === 'income' ? <><Field label="Income source"><select aria-label="Income source" value={sourceId} onChange={(event) => setSourceId(event.target.value)} required>{(editing?.incomeSourceId && !activeSources.some(({ id }) => id === editing.incomeSourceId) ? props.sources.filter(({ id }) => id === editing.incomeSourceId) : activeSources).map((source) => <option key={source.id} value={source.id}>{source.name}{source.isArchived ? ' · archived' : ''}</option>)}</select></Field><Field label="Income status"><select aria-label="Income status" value={incomeStatus} onChange={(event) => setIncomeStatus(event.target.value as typeof incomeStatus)}><option value="confirmed">Confirmed</option><option value="expected">Expected</option></select></Field></> : <><Field label="Expense category"><select aria-label="Expense category" value={categoryId} onChange={(event) => { setCategoryId(event.target.value); const selected = activeCategories.find((item) => item.id === event.target.value); setOjolOperational(selected?.name === 'Ojol operational expenses') }} required>{(editing?.expenseCategoryId && !activeCategories.some(({ id }) => id === editing.expenseCategoryId) ? props.categories.filter(({ id }) => id === editing.expenseCategoryId) : activeCategories).map((category) => <option key={category.id} value={category.id}>{category.name}{category.isArchived ? ' · archived' : ''}</option>)}</select></Field><Field label="Funding source"><select aria-label="Funding source" value={envelopeId} onChange={(event) => setEnvelopeId(event.target.value)}><option value="">Unallocated</option>{(editing?.sourceEnvelopeId && !activeEnvelopes.some(({ id }) => id === editing.sourceEnvelopeId) ? props.envelopes.filter(({ id }) => id === editing.sourceEnvelopeId) : activeEnvelopes).map((envelope) => <option key={envelope.id} value={envelope.id}>{envelope.name}{envelope.isArchived ? ' · archived' : ''}</option>)}</select><small>Available: {money(envelopeBalance ?? snapshot.unallocatedBalanceIdr)}</small></Field><label className="finance-check"><input type="checkbox" checked={ojolOperational} onChange={(event) => setOjolOperational(event.target.checked)} /> Ojol operational expense</label>{!envelopeId && amount > 0 && amount > snapshot.unallocatedBalanceIdr && <p className="finance-alert warning" role="status">This will create an Unallocated shortfall of {money(calculateShortfall(snapshot.unallocatedBalanceIdr - amount))}. The expense can still be recorded under A1.</p>}</>}
          <Field label="Description"><input name="description" defaultValue={editing?.description ?? ''} required /></Field><Field label="Notes (optional)"><input name="notes" defaultValue={editing?.notes ?? ''} /></Field></div>
        <div className="finance-actions"><button className="button primary" type="submit" disabled={amount <= 0}>{editing ? 'Save transaction' : 'Add transaction'}</button>{editing && <button className="button secondary" type="button" onClick={clearForm}>Cancel edit</button>}</div>
      </form>
    </section>
    <section className="surface-card finance-section"><SectionTitle title="Transaction history" subtitle={`${rows.length} records · ${props.month}`} /><div className="finance-filter-grid"><label>Search<input aria-label="Search transactions" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Description or notes"/></label><FilterSelect label="Filter by type" value={typeFilter} setValue={setTypeFilter} options={[["all", "All types"], ["income", "Income"], ["expense", "Expense"]]}/><FilterSelect label="Filter by source" value={sourceFilter} setValue={setSourceFilter} options={[["all", "All sources"], ...props.sources.map((item) => [item.id, item.name] as [string,string])]}/><FilterSelect label="Filter by category" value={categoryFilter} setValue={setCategoryFilter} options={[["all", "All categories"], ...props.categories.map((item) => [item.id, item.name] as [string,string])]}/><FilterSelect label="Filter by income status" value={statusFilter} setValue={setStatusFilter} options={[["all", "All statuses"], ["confirmed", "Confirmed"], ["expected", "Expected"]]}/><FilterSelect label="Filter by funding envelope" value={fundFilter} setValue={setFundFilter} options={[["all", "All funding"], ["", "Unallocated"], ...envelopes.map((item) => [item.id, item.name] as [string,string])]}/></div><div className="finance-list">{rows.length === 0 ? <Empty text="No transactions match these filters." /> : rows.map((transaction) => { const source = props.sources.find((item) => item.id === transaction.incomeSourceId); const category = props.categories.find((item) => item.id === transaction.expenseCategoryId); const envelope = envelopes.find((item) => item.id === transaction.sourceEnvelopeId); return <article className="finance-row" key={transaction.id}><div className="finance-row-main"><strong>{transaction.description}</strong><span>{transaction.date} · {transaction.isReconciliation ? 'Reconciliation adjustment' : transaction.type === 'income' ? source?.name ?? 'Archived source' : category?.name ?? 'Archived category'}{envelope ? ` · ${envelope.name}` : ''}{transaction.incomeStatus ? ` · ${transaction.incomeStatus}` : ''}</span>{transaction.notes && <small>{transaction.notes}</small>}</div><strong className={`tabular-nums ${transaction.type === 'expense' ? 'expense-value' : ''}`}>{transaction.type === 'expense' ? '−' : '+'}{money(transaction.amountIdr)}</strong>{transaction.isReconciliation && <span className="status-label">Reconciliation</span>}{transaction.type === 'income' && transaction.incomeStatus === 'expected' && <button className="button compact secondary" type="button" onClick={() => void run(() => confirmFinanceExpectedIncome(db, transaction.id), 'Expected income confirmed.')}>Confirm expected income</button>}{!transaction.isReconciliation && <button className="button compact ghost" type="button" onClick={() => startEdit(transaction)}>Edit</button>}<button className="button compact ghost" type="button" onClick={() => requestConfirm('Delete transaction?', `${transaction.description} · ${money(transaction.amountIdr)}`, async () => deleteFinanceTransaction(db, transaction.id), (shortfallIdr) => deleteFinanceTransaction(db, transaction.id, shortfallIdr))}>Delete</button></article> })}</div></section>
  </>
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="finance-field"><span>{label}</span>{children}</label> }

export function CurrencyInput({ value, onChange, allowZero = false }: { value: number; onChange: (value: number) => void; allowZero?: boolean }) {
  const format = useCallback((amount: number) => amount === 0 && !allowZero ? '' : new Intl.NumberFormat('id-ID').format(amount), [allowZero])
  const [text, setText] = useState(() => format(value))
  const pendingValue = useRef<number | null>(null)
  useEffect(() => {
    if (pendingValue.current !== null && pendingValue.current === value) { pendingValue.current = null; return }
    setText(format(value))
  }, [value, format])
  function changeText(input: HTMLInputElement) {
    if (input.value === '') { input.setCustomValidity(''); setText(''); if (allowZero) onChange(0); return }
    const compact = input.value.replace(/\s/g, '')
    const digits = /^\d+$/.test(compact) ? compact : /^\d{1,3}(?:\.\d{3})+$/.test(compact) ? compact.replace(/\./g, '') : null
    if (digits === null) { input.setCustomValidity('Enter a whole Rupiah amount without decimals or a negative sign.'); setText(input.value); return }
    const parsed = Number(digits)
    if (!Number.isSafeInteger(parsed)) { input.setCustomValidity('Enter a safe integer Rupiah amount.'); setText(input.value); return }
    if (!allowZero && parsed === 0) { input.setCustomValidity('Enter an amount greater than zero.'); setText(input.value); return }
    input.setCustomValidity('')
    setText(digits)
    if (parsed !== value) pendingValue.current = parsed
    onChange(parsed)
  }
  function formatOnBlur(input: HTMLInputElement) {
    if (input.value === '') { if (allowZero) setText(format(0)); return }
    const compact = input.value.replace(/\s/g, '')
    const digits = /^\d+$/.test(compact) ? compact : /^\d{1,3}(?:\.\d{3})+$/.test(compact) ? compact.replace(/\./g, '') : null
    if (digits !== null && Number.isSafeInteger(Number(digits)) && (allowZero || Number(digits) > 0)) setText(format(Number(digits)))
  }
  return <input aria-label="Amount (IDR)" type="text" inputMode="numeric" value={text} onChange={(event) => changeText(event.currentTarget)} onBlur={(event) => formatOnBlur(event.currentTarget)} required={!allowZero} />
}

function Envelopes(props: Props) {
  const { envelopes, snapshot, allocations, activeEnvelopes, run, requestConfirm } = props
  const [amount, setAmount] = useState(0)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [date, setDate] = useState(today())
  const [transferNote, setTransferNote] = useState('')
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [editEnvelope, setEditEnvelope] = useState<FinancialEnvelope | null>(null)
  const [envelopeSort, setEnvelopeSort] = useState(10)
  async function transfer(event: FormEvent) { event.preventDefault(); await run(() => createEnvelopeTransfer(db, { amountIdr: amount, date, fromEnvelopeId: from || null, toEnvelopeId: to || null, note: transferNote }), 'Transfer recorded.') }
  async function saveEnvelope(event: FormEvent) { event.preventDefault(); await run(() => saveFinancialEnvelope(db, { id: editEnvelope?.id, name, targetAmountIdr: target === '' ? null : Number(target), sortOrder: editEnvelope?.sortOrder ?? envelopeSort }), editEnvelope ? 'Envelope updated.' : 'Envelope created.'); setName(''); setTarget(''); setEnvelopeSort(10); setEditEnvelope(null) }
  return <><section className="surface-card finance-section"><SectionTitle title="Envelope balances" subtitle="Derived from transfers and envelope-funded expenses."/><div className="finance-envelope-grid">{envelopes.map((envelope) => { const balance = snapshot.envelopeBalances[envelope.id] ?? 0; const progress = envelope.targetAmountIdr && envelope.targetAmountIdr > 0 ? Math.min(100, balance / envelope.targetAmountIdr * 100) : null; return <article className="finance-envelope" key={envelope.id}><div className="finance-row-head"><div><h3>{envelope.name}</h3>{envelope.isArchived && <span className="status-label">Archived</span>}</div><strong className="tabular-nums">{money(balance)}</strong></div>{envelope.targetAmountIdr !== null && <><p>Target {money(envelope.targetAmountIdr)}</p><progress max="100" value={progress ?? 0} aria-label={`${envelope.name} target progress`} /></>}<button className="button compact ghost" type="button" onClick={() => { setEditEnvelope(envelope); setName(envelope.name); setTarget(envelope.targetAmountIdr === null ? '' : String(envelope.targetAmountIdr)) }}>Edit</button>{!envelope.isArchived && <button className="button compact ghost" type="button" onClick={() => requestConfirm('Archive envelope?', 'Historical transfers and expenses will remain visible.', async () => archiveFinancialEnvelope(db, envelope.id))}>Archive</button>}</article> })}</div></section>
    <div className="finance-two-col"><section className="surface-card finance-section"><SectionTitle title="Transfer funds" subtitle="Transfers do not change Total Recorded Balance."/><form className="finance-form" onSubmit={(event) => void transfer(event)}><Field label="From"><select aria-label="From" value={from} onChange={(event) => setFrom(event.target.value)}><option value="">Unallocated</option>{activeEnvelopes.map((item) => <option key={item.id} value={item.id}>{item.name} · {money(snapshot.envelopeBalances[item.id] ?? 0)}</option>)}</select></Field><Field label="To"><select aria-label="To" value={to} onChange={(event) => setTo(event.target.value)}><option value="">Unallocated</option>{activeEnvelopes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Amount (IDR)"><CurrencyInput value={amount} onChange={setAmount} allowZero={false} /></Field><Field label="Date"><input aria-label="Transfer date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></Field><Field label="Note (optional)"><input aria-label="Transfer note" value={transferNote} onChange={(event) => setTransferNote(event.target.value)}/></Field><button className="button primary" type="submit" disabled={amount <= 0}>Record transfer</button></form></section>
      <section className="surface-card finance-section"><SectionTitle title={editEnvelope ? 'Edit envelope' : 'Add envelope'} subtitle="Custom envelopes are not spendable in Freedom Planner by default."/><form className="finance-form" onSubmit={(event) => void saveEnvelope(event)}><Field label="Name"><input aria-label="Envelope name" value={name} onChange={(event) => setName(event.target.value)} required /></Field><Field label="Target (optional)"><input aria-label="Envelope target" type="number" min="0" step="1" value={target} onChange={(event) => setTarget(event.target.value)} /></Field><Field label="Sort order"><input aria-label="Envelope sort order" type="number" min="0" step="1" value={envelopeSort} onChange={(event) => setEnvelopeSort(Number(event.target.value))}/></Field><button className="button primary" type="submit">{editEnvelope ? 'Save envelope' : 'Create envelope'}</button></form></section></div>
    <section className="surface-card finance-section"><SectionTitle title="Transfer history" subtitle={`${allocations.length} transfers`} /><div className="finance-list">{allocations.slice().sort((a, b) => b.date.localeCompare(a.date)).map((allocation) => <div className="finance-row" key={allocation.id}><span>{allocation.date} · {envelopes.find((item) => item.id === allocation.fromEnvelopeId)?.name ?? 'Unallocated'} → {envelopes.find((item) => item.id === allocation.toEnvelopeId)?.name ?? 'Unallocated'}</span><strong className="tabular-nums">{money(allocation.amountIdr)}</strong></div>)}</div></section></>
}

function Budgets(props: Props) {
  const { month, categories, activeCategories, budgets, statuses, run, requestConfirm } = props
  const [categoryId, setCategoryId] = useState(activeCategories[0]?.id ?? '')
  const [limit, setLimit] = useState(0)
  return <><section className="surface-card finance-section"><SectionTitle title="Monthly budgets" subtitle="Only ordinary expenses count. No automatic rollover."/><div className="finance-toolbar"><span className="muted">Month {month}</span><button className="button secondary" type="button" onClick={() => void run(() => copyMonthlyBudgets(db, month), (result) => { const counts = result as { copied: number; skipped: number }; return `Copied ${counts.copied} budget(s); skipped ${counts.skipped} existing or archived category record(s).` })}>Copy previous month</button></div><form className="finance-form finance-form-inline" onSubmit={(event) => { event.preventDefault(); void run(() => saveMonthlyBudget(db, month, categoryId, limit), 'Budget saved.') }}><Field label="Category"><select aria-label="Budget category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>{activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field><Field label="Limit (IDR)"><CurrencyInput value={limit} onChange={setLimit} allowZero={true}/></Field><button className="button primary" type="submit">Save budget</button></form><div className="finance-list">{statuses.map((status) => <article className="finance-budget-row" key={`${status.monthKey}-${status.expenseCategoryId}`}><div className="finance-row-head"><div><strong>{categories.find((item) => item.id === status.expenseCategoryId)?.name ?? 'Archived category'}</strong><p>Spent {money(status.spentAmountIdr)} of {money(status.limitAmountIdr)}</p></div><strong className="tabular-nums">{status.utilizationPercent === null ? 'No budget set' : `${status.utilizationPercent.toFixed(0)}%`}</strong></div>{status.utilizationPercent !== null && <progress max="100" value={Math.min(100, status.utilizationPercent)} aria-label="Budget utilization"/>}<p className={status.remainingAmountIdr < 0 ? 'expense-value' : ''}>{status.remainingAmountIdr < 0 ? `Over by ${money(-status.remainingAmountIdr)}` : `Remaining ${money(status.remainingAmountIdr)}`}</p><button className="button compact ghost" type="button" onClick={() => requestConfirm('Delete monthly budget?', 'This removes only the selected month and category budget.', async () => deleteMonthlyBudget(db, budgets.find((item) => item.monthKey === month && item.expenseCategoryId === status.expenseCategoryId)!.id))}>Delete</button></article>)}</div>{statuses.length === 0 && <Empty text="No budgets for this month yet. Add a category limit or copy from the previous month."/>}</section></>
}

function Reports(props: Props) {
  const { transactions, sources, categories, month, activeEnvelopes, snapshot, monthlySnapshot, ojol, run } = props
  const [actual, setActual] = useState(0)
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [envelopeId, setEnvelopeId] = useState('')
  const [rangeStart, setRangeStart] = useState('')
  const [rangeEnd, setRangeEnd] = useState('')
  const sourceTotals = incomeBySource(transactions, sources, month)
  const categoryTotals = expenseByCategory(transactions, month)
  const adjustments = transactions.filter((transaction) => transaction.isReconciliation).sort((a, b) => b.date.localeCompare(a.date))
  const ojolReport = rangeStart || rangeEnd ? calculateOjolEarnings(transactions, sources, { startDate: rangeStart || undefined, endDate: rangeEnd || undefined }) : ojol
  const categoryChart = Object.entries(categoryTotals).filter(([, value]) => value > 0).map(([id, value]) => ({ name: categories.find((item) => item.id === id)?.name ?? 'Archived category', value }))
  return <><section className="surface-card finance-section"><SectionTitle title="Monthly reports" subtitle={month}/><div className="finance-metrics"><Metric title="Confirmed operating income" value={monthlySnapshot.totalIncomeIdr}/><Metric title="Operating expenses" value={monthlySnapshot.totalExpensesIdr}/><Metric title="Operating net cash flow" value={monthlySnapshot.netCashFlowIdr} signed/></div><div className="finance-two-col"><ReportList title="Income by source" entries={Object.entries(sourceTotals).map(([id, value]) => [sources.find((item) => item.id === id)?.name ?? 'Archived source', value])}/><ReportList title="Expenses by category" entries={Object.entries(categoryTotals).map(([id, value]) => [categories.find((item) => item.id === id)?.name ?? 'Archived category', value])}/></div><CategorySpendingBreakdown entries={categoryChart}/><div className="finance-section-title"><h3>Ojol net earnings</h3><p>Choose a period by month above or set a date range.</p></div><div className="finance-date-range"><Field label="Start date"><input aria-label="Ojol range start" type="date" value={rangeStart} onChange={(event) => setRangeStart(event.target.value)}/></Field><Field label="End date"><input aria-label="Ojol range end" type="date" value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)}/></Field></div><div className="finance-metrics"><Metric title="Confirmed Ojol income" value={ojolReport.confirmedIncomeIdr}/><Metric title="Expected Ojol income" value={ojolReport.expectedIncomeIdr}/><Metric title="Operational expenses" value={ojolReport.operationalExpensesIdr}/><Metric title="Net Ojol earnings" value={ojolReport.netEarningsIdr} signed/></div><p className="muted">Uses stable source identity and transaction-level operational flags.</p></section>
    <section className="surface-card finance-section"><SectionTitle title="Balance reconciliation" subtitle="Match recorded balance to counted cash without changing operating reports."/><p>Current recorded balance: <strong className="tabular-nums">{money(snapshot.totalRecordedBalanceIdr)}</strong></p><form className="finance-form finance-form-inline" onSubmit={(event) => { event.preventDefault(); void run(() => createBalanceReconciliation(db, actual, date, note, envelopeId || null), actual === snapshot.totalRecordedBalanceIdr ? 'Recorded balance already matches counted cash.' : 'Reconciliation recorded.') }}><Field label="Actual counted cash (IDR)"><CurrencyInput value={actual} onChange={setActual} allowZero={true}/></Field><Field label="Adjustment date"><input aria-label="Adjustment date" type="date" value={date} onChange={(event) => setDate(event.target.value)}/></Field><Field label="Note"><input aria-label="Reconciliation note" value={note} onChange={(event) => setNote(event.target.value)}/></Field><Field label="Expense funding envelope (optional)"><select aria-label="Expense funding envelope" value={envelopeId} onChange={(event) => setEnvelopeId(event.target.value)}><option value="">Unallocated</option>{activeEnvelopes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><button className="button primary" type="submit">Reconcile balance</button></form><div className="finance-list"><h3>Reconciliation Adjustments · net {money(snapshot.reconciliationNetIdr)}</h3>{adjustments.map((item) => <div className="finance-row" key={item.id}><span>{item.date} · {item.notes}</span><strong className="tabular-nums">{item.type === 'expense' ? '−' : '+'}{money(item.amountIdr)}</strong></div>)}</div></section></>
}

export function CategorySpendingBreakdown({ entries }: { entries: Array<{ name: string; value: number }> }) {
  return <section className="finance-chart-section"><h3>Category spending breakdown</h3>{entries.length === 0 ? <Empty text="No category spending recorded for this period."/> : entries.length === 1 ? <div className="finance-single-category" role="img" aria-label={`Monthly expense category breakdown: ${entries[0]!.name}, ${money(entries[0]!.value)}`}><div><span>{entries[0]!.name}</span><strong className="tabular-nums">{money(entries[0]!.value)}</strong></div><progress max={entries[0]!.value} value={entries[0]!.value} aria-label={`${entries[0]!.name} category spending`}/></div> : <div className="finance-chart finance-pie-chart" role="img" aria-label="Monthly expense category breakdown chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={entries} dataKey="value" nameKey="name" outerRadius="76%" label={({ name, percent }) => `${name} ${(Number(percent) * 100).toFixed(0)}%`}>{entries.map((entry, index) => <Cell key={entry.name} fill={['var(--accent-primary)', 'var(--accent-secondary)', 'var(--status-warning)', 'var(--text-secondary)'][index % 4]}/>)}</Pie><Tooltip formatter={(value) => money(Number(value))}/><Legend/></PieChart></ResponsiveContainer></div>}</section>
}

function Manage(props: Props) {
  const { sources, categories, settings, snapshot, transactions, allocations, run, requestConfirm } = props
  const [starting, setStarting] = useState(settings.startingBalanceIdr)
  const [sourceName, setSourceName] = useState('')
  const [categoryName, setCategoryName] = useState('')
  const [essential, setEssential] = useState(false)
  function saveStarting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const hasHistory = transactions.length > 0 || allocations.length > 0
    if (!hasHistory || starting === settings.startingBalanceIdr) {
      void run(() => saveStartingBalance(db, starting), 'Starting balance updated.')
      return
    }
    const proposedTotal = snapshot.totalRecordedBalanceIdr + starting - settings.startingBalanceIdr
    const envelopeTotal = totalEnvelopeBalances(snapshot)
    const invalid = !Number.isSafeInteger(proposedTotal) || proposedTotal < envelopeTotal
    const detail = `Current starting balance: ${money(settings.startingBalanceIdr)}. Proposed starting balance: ${money(starting)}. Changing it shifts historical recorded balances. ${invalid ? `This would leave Total Recorded Balance at ${money(proposedTotal)}, below the ${money(envelopeTotal)} allocated to envelopes, so the repository will reject it.` : `The proposed Total Recorded Balance is ${money(proposedTotal)} and envelope balances total ${money(envelopeTotal)}. Changes below total envelope balances are rejected.`}`
    requestConfirm('Confirm historical starting balance change', detail, async () => { await saveStartingBalance(db, starting, true) })
  }
  return <><section className="surface-card finance-section"><SectionTitle title="Starting balance" subtitle="This is the initial recorded amount, never income."/><form className="finance-form finance-form-inline" onSubmit={saveStarting}><Field label="Starting balance (IDR)"><CurrencyInput value={starting} onChange={setStarting} allowZero={true}/></Field><button className="button primary" type="submit">Save starting balance</button></form><p className="muted">Current unallocated {money(snapshot.unallocatedBalanceIdr)} · envelope funds {money(totalEnvelopeBalances(snapshot))}</p></section>
    <section className="surface-card finance-section"><SectionTitle title="Income sources" subtitle="Renaming preserves KIP/Ojol identity; archive retains transaction history."/><form className="finance-form finance-form-inline" onSubmit={(event) => { event.preventDefault(); void run(() => saveIncomeSource(db, { name: sourceName, sortOrder: sources.length }), 'Income source created.'); setSourceName('') }}><Field label="New income source"><input aria-label="New income source" value={sourceName} onChange={(event) => setSourceName(event.target.value)} required/></Field><button className="button secondary" type="submit">Add source</button></form><ManageRows rows={sources} name={(item) => item.name} archived={(item) => item.isArchived} onRename={(item, name) => run(() => saveIncomeSource(db, { id: item.id, name, sortOrder: item.sortOrder }), 'Income source renamed.')} onMove={(item, offset) => run(() => saveIncomeSource(db, { id: item.id, name: item.name, sortOrder: Math.max(0, item.sortOrder + offset) }), 'Income source order updated.')} onArchive={(item) => requestConfirm('Archive income source?', 'Existing transactions continue to use this source.', async () => archiveIncomeSource(db, item.id))}/></section>
    <section className="surface-card finance-section"><SectionTitle title="Expense categories" subtitle="Essential defaults are maintained for future Freedom Planner features."/><form className="finance-form finance-form-inline" onSubmit={(event) => { event.preventDefault(); void run(() => saveExpenseCategory(db, { name: categoryName, sortOrder: categories.length, isEssentialDefault: essential }), 'Expense category created.'); setCategoryName('') }}><Field label="New expense category"><input aria-label="New expense category" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} required/></Field><label className="finance-check"><input type="checkbox" checked={essential} onChange={(event) => setEssential(event.target.checked)}/> Essential default</label><button className="button secondary" type="submit">Add category</button></form><ManageRows rows={categories} name={(item) => item.name} archived={(item) => item.isArchived} onRename={(item, name) => run(() => saveExpenseCategory(db, { id: item.id, name, sortOrder: item.sortOrder, isEssentialDefault: item.isEssentialDefault }), 'Expense category renamed.')} onMove={(item, offset) => run(() => saveExpenseCategory(db, { id: item.id, name: item.name, sortOrder: Math.max(0, item.sortOrder + offset), isEssentialDefault: item.isEssentialDefault }), 'Expense category order updated.')} onToggle={(item) => run(() => saveExpenseCategory(db, { id: item.id, name: item.name, sortOrder: item.sortOrder, isEssentialDefault: !item.isEssentialDefault }), 'Essential setting updated.')} onArchive={(item) => requestConfirm('Archive expense category?', 'Existing transactions remain attached and visible.', async () => archiveExpenseCategory(db, item.id))}/></section></>
}

function ManageRows<T extends { id: string; sortOrder: number; isArchived: boolean }>(props: { rows: T[]; name: (item: T) => string; archived: (item: T) => boolean; onRename: (item: T, name: string) => void; onArchive: (item: T) => void; onMove?: (item: T, offset: number) => void; onToggle?: (item: T) => void }) {
  const [editingId, setEditingId] = useState('')
  const [name, setName] = useState('')
  return <div className="finance-list">{props.rows.map((item) => <div className="finance-row" key={item.id}>{editingId === item.id ? <form className="finance-rename" onSubmit={(event) => { event.preventDefault(); props.onRename(item, name); setEditingId('') }}><label>Source or category name<input aria-label="Renamed value" value={name} onChange={(event) => setName(event.target.value)} required/></label><button className="button compact secondary" type="submit">Save name</button></form> : <><span>{props.name(item)}{props.archived(item) ? ' · archived' : ''}</span><button className="button compact ghost" type="button" onClick={() => { setEditingId(item.id); setName(props.name(item)) }}>Rename</button></>}{'isEssentialDefault' in item && props.onToggle && <button className="button compact ghost" type="button" aria-pressed={Boolean(item.isEssentialDefault)} onClick={() => props.onToggle?.(item)}>{item.isEssentialDefault ? 'Essential' : 'Mark essential'}</button>}{props.onMove && !props.archived(item) && <><button className="button compact ghost" type="button" aria-label={`Move ${props.name(item)} earlier`} onClick={() => props.onMove?.(item, -1)}>↑</button><button className="button compact ghost" type="button" aria-label={`Move ${props.name(item)} later`} onClick={() => props.onMove?.(item, 1)}>↓</button></>}{!props.archived(item) && <button className="button compact ghost" type="button" onClick={() => props.onArchive(item)}>Archive</button>}</div>)}</div>
}

function ReportList({ title, entries }: { title: string; entries: [string, number][] }) { return <section><h3>{title}</h3>{entries.filter(([, amount]) => amount > 0).length === 0 ? <p className="muted">No recorded activity for this period.</p> : entries.filter(([, amount]) => amount > 0).map(([label, amount]) => <div className="finance-row" key={label}><span>{label}</span><strong className="tabular-nums">{money(amount)}</strong></div>)}</section> }
function FilterSelect({ label, value, setValue, options }: { label: string; value: string; setValue: (value: string) => void; options: [string, string][] }) { return <label>{label}<select aria-label={label} value={value} onChange={(event) => setValue(event.target.value)}>{options.map(([optionValue, optionLabel]) => <option key={`${optionValue}:${optionLabel}`} value={optionValue}>{optionLabel}</option>)}</select></label> }
function Empty({ text }: { text: string }) { return <div className="finance-empty"><p>{text}</p></div> }
function recentMonths(count: number): string[] { const date = new Date(); date.setDate(1); return Array.from({ length: count }, (_, index) => { const item = new Date(date.getFullYear(), date.getMonth() - (count - 1 - index), 1); return `${item.getFullYear()}-${String(item.getMonth() + 1).padStart(2, '0')}` }) }
