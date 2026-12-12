import type { Transaction as DexieTransaction } from 'dexie'
import type { IncomeSource, IncomeSystemKey } from '../types'

const canonicalSources: Array<{ name: string; key: IncomeSystemKey }> = [
  { name: 'kip', key: 'kip' },
  { name: 'ojol', key: 'ojol' },
  { name: 'other income', key: 'other_income' },
]

/** Assigns stable identities only to uniquely recognizable default source records. */
export async function migrateIncomeSourceSystemKeys(transaction: DexieTransaction): Promise<void> {
  const table = transaction.table('incomeSources')
  const sources = await table.toArray() as IncomeSource[]
  const normalizedName = (name: string) => name.trim().toLocaleLowerCase('en-US')

  const assignments = new Map<string, IncomeSystemKey>()
  for (const canonical of canonicalSources) {
    const matches = sources.filter((source) => source.isDefault && normalizedName(source.name) === canonical.name)
    if (matches.length > 1) throw new Error(`Cannot upgrade LifeOS database: duplicate default income sources named "${canonical.name}".`)
    if (canonical.key === 'ojol' && matches.length !== 1) {
      throw new Error('Cannot upgrade LifeOS database: the original default Ojol income source could not be identified safely. No records were changed.')
    }
    if (matches[0]) assignments.set(matches[0].id, canonical.key)
  }

  await table.bulkPut(sources.map((source) => ({ ...source, systemKey: assignments.get(source.id) ?? null })))
}
