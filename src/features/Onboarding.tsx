import { useState, type FormEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, Leaf, SkipForward } from 'lucide-react'
import type { UserSettings } from '../db/types'

export type OnboardingValues = { displayName: string; dailyActiveStartMinutes: number; dailyActiveEndMinutes: number; startingBalanceIdr: number }
type OnboardingProps = { settings: UserSettings; onComplete: (values: OnboardingValues) => Promise<void>; onSkip: () => Promise<void> }

export function Onboarding({ settings, onComplete, onSkip }: OnboardingProps) {
  const [step, setStep] = useState(0)
  const [displayName, setDisplayName] = useState(settings.displayName)
  const [start, setStart] = useState(String(settings.dailyActiveStartMinutes))
  const [end, setEnd] = useState(String(settings.dailyActiveEndMinutes))
  const [balance, setBalance] = useState('0')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function finish(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (step === 0) {
      const startMinutes = Number(start)
      const endMinutes = Number(end)
      if (!Number.isInteger(startMinutes) || !Number.isInteger(endMinutes) || startMinutes < 0 || startMinutes > 1440 || endMinutes < 0 || endMinutes > 1440 || startMinutes >= endMinutes) {
        setError('The planning day must end after it starts.')
        return
      }
      setStep(1)
      return
    }
    if (step === 1) {
      const parsedBalance = parseStartingBalance(balance)
      if (parsedBalance === null) {
        setError('Enter a non-negative whole number of Rupiah within the safe integer range.')
        return
      }
      setBalance(String(parsedBalance))
      setStep(2)
      return
    }

    const parsedBalance = parseStartingBalance(balance)
    if (parsedBalance === null) {
      setError('Enter a non-negative whole number of Rupiah within the safe integer range.')
      setStep(1)
      return
    }
    setBusy(true)
    try {
      await onComplete({ displayName: displayName.trim(), dailyActiveStartMinutes: Number(start), dailyActiveEndMinutes: Number(end), startingBalanceIdr: parsedBalance })
    } catch {
      setError('Setup could not be saved. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function skip() {
    setBusy(true)
    setError('')
    try { await onSkip() } catch { setError('Setup could not be skipped. Please try again.') } finally { setBusy(false) }
  }

  return <main className="onboarding-screen"><div className="onboarding-brand"><div className="brand-mark"><Leaf size={19} /></div><span>LifeOS</span></div><section className="onboarding-card"><div className="step-progress" aria-label={`Step ${step + 1} of 3`}>{[0, 1, 2].map((item) => <span key={item} className={item <= step ? 'step-dot active' : 'step-dot'} />)}</div>
    <p className="eyebrow">A GENTLE START · STEP {step + 1} OF 3</p>
    <form onSubmit={(event) => void finish(event)}>
      {step === 0 && <div className="step-content"><h1>Welcome to your space.</h1><p>Choose a name and the hours LifeOS should use for planning. Both can be changed later.</p><label htmlFor="display-name">What should we call you? <span className="hint">(optional)</span></label><input id="display-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Name (optional)" autoComplete="given-name" /><div className="form-row"><div><label htmlFor="active-start">Daily active window starts</label><input id="active-start" type="time" value={minutesToTime(Number(start))} onChange={(event) => setStart(String(timeToMinutes(event.target.value)))} /></div><div><label htmlFor="active-end">Daily active window ends</label><input id="active-end" type="time" value={minutesToTime(Number(end))} onChange={(event) => setEnd(String(timeToMinutes(event.target.value)))} /></div></div><p className="hint">Default: 05:00–22:00. The window must end after it starts.</p></div>}
      {step === 1 && <div className="step-content"><h1>Record your starting balance.</h1><p>This is your opening balance, not income. Leave it at zero if you prefer to enter it later.</p><label htmlFor="starting-balance">Starting balance (IDR)</label><div className="currency-input"><span>Rp</span><input id="starting-balance" inputMode="numeric" value={balance} onChange={(event) => setBalance(event.target.value)} aria-describedby="balance-hint" /></div><p id="balance-hint" className="hint">Use a non-negative whole number of Rupiah.</p></div>}
      {step === 2 && <div className="step-content"><h1>Your workspace is ready.</h1><p>LifeOS will add these structural defaults. You can edit them later.</p><ul className="default-summary"><li>8 task categories, 3 income sources, and 8 expense categories</li><li>4 envelopes, each starting at Rp0</li><li>1 IT Infrastructure track with 12 topics marked not started</li></ul><p className="hint">No transactions, tasks, goals, or study hours will be created.</p></div>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="step-actions">{step > 0 && <button type="button" className="button secondary" onClick={() => { setError(''); setStep(step - 1) }} disabled={busy}><ChevronLeft size={16} /> Back</button>}<button type="submit" className="button primary" disabled={busy}>{step === 2 ? <><Check size={16} /> Confirm defaults and finish</> : <>Continue <ChevronRight size={16} /></>}</button></div>
    </form>
    <button className="skip-button" type="button" onClick={() => void skip()} disabled={busy}><SkipForward size={15} /> Skip Setup (Use Defaults)</button>
  </section><p className="onboarding-footnote">Your information belongs to you and stays in this browser.</p></main>
}

function parseStartingBalance(value: string): number | null {
  const normalized = value.trim()
  if (!/^\d+$/.test(normalized)) return null
  const amount = Number(normalized)
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null
}
function timeToMinutes(value: string): number { const [hours = '', minutes = ''] = value.split(':'); return Number(hours) * 60 + Number(minutes) }
function minutesToTime(minutes: number): string { return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}` }
