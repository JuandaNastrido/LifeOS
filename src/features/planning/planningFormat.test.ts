import { describe, expect, it } from 'vitest'
import { formatPlanningDate } from './planningFormat'

describe('planning date formatting', () => {
  it('respects stored date format and locale preferences without changing ISO values', () => {
    expect(formatPlanningDate('2026-12-07', { dateFormat: 'dd/MM/yyyy', locale: 'id-ID' })).toBe('07/12/2026')
    expect(formatPlanningDate('2026-12-07', { dateFormat: 'yyyy-MM-dd', locale: 'en-US' })).toBe('2026-12-07')
    expect(formatPlanningDate('2026-12-07', { dateFormat: 'dd MMM yyyy', locale: 'id-ID' })).toBe('07 Des 2026')
    expect(formatPlanningDate('2026-12-07', { dateFormat: 'dd MMM yyyy', locale: 'en-US' })).toBe('07 Dec 2026')
    expect(formatPlanningDate('not-a-date', { dateFormat: 'dd/MM/yyyy', locale: 'id-ID' })).toBe('not-a-date')
  })
})
