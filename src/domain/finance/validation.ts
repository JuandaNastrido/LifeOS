export function assertIdr(value: number, field = 'Amount', allowZero = false): number {
  if (!Number.isSafeInteger(value) || (allowZero ? value < 0 : value <= 0)) {
    throw new Error(`${field} must be a ${allowZero ? 'non-negative' : 'positive'} whole number of Rupiah within the safe integer range.`)
  }
  return value
}

export function safeAdd(left: number, right: number, field = 'Financial total'): number {
  const result = left + right
  if (!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || !Number.isSafeInteger(result)) throw new Error(`${field} exceeds the safe integer range.`)
  return result
}

export function safeSum(values: readonly number[], field = 'Financial total'): number {
  return values.reduce((total, value) => safeAdd(total, value, field), 0)
}

export function assertMonthKey(value: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error('Month must use YYYY-MM format.')
  return value
}

export function monthKeyForDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Date must use YYYY-MM-DD format.')
  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw new Error('Date must be a valid calendar date.')
  return value.slice(0, 7)
}

export function assertTransferPath(fromEnvelopeId: string | null, toEnvelopeId: string | null): void {
  if (fromEnvelopeId === null && toEnvelopeId === null) throw new Error('Choose an envelope as the source or destination of the transfer.')
  if (fromEnvelopeId !== null && fromEnvelopeId === toEnvelopeId) throw new Error('A transfer must move money to a different destination.')
}
