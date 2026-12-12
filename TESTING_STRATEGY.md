# LifeOS — Testing Strategy

**Testing Stack:** Vitest, React Testing Library (`@testing-library/react`), `fake-indexeddb`, Playwright  
**Core Mandate:** Financial calculations, schema migrations, backup/restore integrity, and offline persistence must be verified automatically before any milestone is marked complete.

---

## 1. Testing Pyramid & Coverage Targets

| Tier | Scope | Tooling | Target |
| :--- | :--- | :--- | :--- |
| **Tier 1: Domain Unit Tests** | Pure business logic (`src/domain/*`) | Vitest | **100% branch coverage** on `domain/finance` & `domain/freedom`; >= 90% on `planning`, `learning`, `goals`, `backup` |
| **Tier 2: Persistence & Backup Tests** | Dexie `v1` schema, indexes, constraints, JSON backup round-trip (+ future upgrade tests when `v2+` exists) | Vitest + `fake-indexeddb` | Every repository, unique constraint, referential check, and `v1` persistence path tested |
| **Tier 3: Component & Integration Tests** | Forms, IDR currency input, destructive confirmation dialogs, empty states, live queries | Vitest + React Testing Library | Key user interactions & accessibility labels/roles |
| **Tier 4: Browser, Responsive & Offline E2E** | Full flows across `1440x900`, `1024x768`, `390x844`, reload persistence, offline PWA | Playwright | Core module workflows, zero horizontal overflow, zero console/page errors |

---

## 2. Tier 1 — Financial & Domain Unit Test Requirements

### 2.1 `domain/finance/` (Critical — 100% Branch Coverage)
Must verify:
1. **Starting Balance Isolation:** Setting `startingBalanceIdr = 2_000_000` increases `TotalRecordedBalance` and `UnallocatedBalance`, and yields `totalIncome === 0` and `monthlyIncome === 0`.
2. **Expected vs. Confirmed Income:** `incomeStatus: 'expected'` never increases `TotalRecordedBalance`, `UnallocatedBalance`, or confirmed monthly income until changed to `'confirmed'`.
3. **Internal Envelope Allocations:** Moving `500_000` from Unallocated to `Freedom Fund`, or from `Living Fund` to `Emergency Fund`, never changes `TotalRecordedBalance`, `TotalIncome`, `TotalExpenses`, or `NetCashFlow`.
4. **Conservation Invariant:** Across arbitrary sequences of starting balance, confirmed/expected income, expenses, reconciliation adjustments, and envelope transfers:
   `unallocatedBalanceIdr + sum(envelopeBalances) === totalRecordedBalanceIdr`.
5. **Ojol Operational Accounting (`isOjolOperational`):** `Ojol Net Earnings` subtracts **only** expenses where `isOjolOperational === true` (e.g., `Ojol operational expenses` and Ojol-allocated `Fuel`) from `Confirmed Ojol Income`. Personal `Fuel` (`isOjolOperational === false`) must remain **excluded** from Ojol net earnings while still appearing in personal/overall expense totals.
6. **Budget Utilization:** Percentage utilization (`spent / limit`) handles `limit === 0` safely (no `NaN`/`Infinity`) and accurately tracks per-month `(monthKey, expenseCategoryId)`, excluding reconciliation adjustments (`isReconciliation === true`).
7. **Integer IDR Enforcement:** Rejects non-integer / `NaN` / negative transaction amounts at domain guard boundaries.
8. **Balance Reconciliation Isolation & Reporting:** Transactions with `isReconciliation === true` adjust `TotalRecordedBalance` and `UnallocatedBalance` (or `sourceEnvelopeId`), remain **excluded** from ordinary operating income, operating expenses, category spending, budget utilization, and Ojol net earnings, and appear accurately in the dedicated Reconciliation Adjustments summary/list.
9. **Unallocated Shortfall & Envelope Guard:** An unallocated expense (`sourceEnvelopeId === null`) exceeding `UnallocatedBalance` produces a signed negative `UnallocatedBalance` shortfall while preserving `unallocatedBalanceIdr + sum(envelopeBalances) === totalRecordedBalanceIdr`; conversely, an envelope-funded expense (`sourceEnvelopeId !== null`) exceeding `EnvelopeBalance` is rejected by validation.
10. **Envelope-to-Unallocated Transfer Beyond Shortfall:** With other envelope balances at `Rp0`, given Unallocated `-Rp100.000`, Living Fund `Rp500.000`, and Total Recorded Balance `Rp400.000`, transfer `Rp200.000` from Living Fund to Unallocated. Assert Unallocated becomes `Rp100.000`, Living Fund becomes `Rp300.000`, Total Recorded Balance remains `Rp400.000`, the source envelope is non-negative, and `Unallocated Balance + Sum(Envelope Balances) === Total Recorded Balance`. This verifies transfers may exceed the shortfall and make Unallocated positive.

### 2.2 `domain/freedom/` (Critical — 100% Branch Coverage)
Must verify:
1. **Exact Formula Compliance:**
   - `dailyExpense = monthlyEssentialExpenseIdr / 30.4375`
   - `requiredFundIdr = Math.round(dailyExpense * plannedRestDays) + additionalCostsIdr + safetyBufferIdr`
   - `fundingGapIdr = Math.max(0, requiredFundIdr - spendableFreedomFundIdr)`
   - `runwayDays = Math.floor((spendableFreedomFundIdr / dailyExpense) * 10) / 10`
2. **Emergency Fund Exclusion:** Even if `Emergency Fund` has `10_000_000 IDR`, `spendableFreedomFundIdr` only considers `Freedom Fund` (`isSpendableForFreedom === true`) minus `reservedAmountIdr` (clamped `>= 0`).
3. **Zero & Edge-Case Safety:** `monthlyEssentialExpenseIdr === 0` returns `dailyExpense = 0`, `runwayDays = null` (never `Infinity` or `NaN`). `plannedRestDays === 0` yields `requiredFundIdr = additionalCostsIdr + safetyBufferIdr`. Invalid negative inputs are clamped or rejected cleanly.

### 2.3 `domain/planning/`, `domain/learning/`, `domain/goals/`, `domain/backup/`
- **Planning:** Verifies all 5 activity types sum without overlap; `unallocatedMinutes` respects `dailyActiveStartMinutes` / `dailyActiveEndMinutes` and never auto-fills free time; virtual routine projection produces 1 virtual entry per matching weekday and suppresses virtual duplicates whenever a materialized `Task` exists for `[routineId+occurrenceDate]` (`completed`, `deferred`, `cancelled`, or overridden).
- **Learning:** Verifies study hour sums by week/track and competency completion counts (`completedTopics / totalTopics`) come solely from explicit `status === 'completed'` records.
- **Goals:** Verifies `milestones.length === 0` returns `hasMilestones: false, progressRatio: null` (never arbitrary percentages) and calculates exact `completed / total` when milestones exist.
- **Backup (`LifeOSBackupEnvelope`):**
  - *Initial v1 Requirements:* Verifies valid `LifeOSBackupEnvelope` (`app: 'LifeOS'`, `schemaVersion: 1`, `appVersion`, `exportedAt`, optional `recordCounts`, all 17 `tables`) passes; corrupted JSON, wrong `app`, missing tables, mismatched `recordCounts`, unsupported `schemaVersion > CURRENT_SCHEMA_VERSION`, or float IDR values fail cleanly with descriptive errors.
  - *Future Upgrader Requirement (when `schemaVersion >= 2` exists):* Test sequential in-memory upgraders (`migrateBackupPayload`) transforming `v(n)` payloads to `v(n+1)`.

---

## 3. Tier 2 — Persistence & Schema Migration Tests (`fake-indexeddb`)

### 3.1 Initial `v1` Persistence Requirements (Mandatory for M1–M8)
1. **Fresh Initialization, Active Window & Non-Fabricated Seeding:** First run sets `dailyActiveStartMinutes === 300` (05:00) and `dailyActiveEndMinutes === 1320` (22:00). Completing or skipping the approved C1 onboarding seeds 8 task categories, 3 income sources, 8 expense categories, 4 envelopes at `0 IDR`, and 1 IT Infrastructure track with 12 topics, while `transactions`, `studySessions`, `goals`, and `tasks` remain empty (`length === 0`). Skipping with **"Skip Setup (Use Defaults)"** uses `startingBalanceIdr === 0`, leaves `displayName === ""`, and marks onboarding complete without creating financial or activity records.
2. **Unique Compound Index Enforcement:** Attempting to materialize a second task for the same `[routineId+occurrenceDate]` fails or resolves idempotently without creating duplicates.
3. **Referential & Envelope Validation Protection:** Archiving or reassigning a category/source preserves historical transaction integrity; transfers from Unallocated to an envelope cannot exceed Unallocated Balance or make it negative; transfers from an envelope to Unallocated may use up to the full source balance, partially or fully recover a shortfall, or make Unallocated positive when the transfer exceeds the shortfall. Envelope-to-envelope transfers and envelope-funded spending cannot overdraw the source envelope. Verify transfers do not change Total Recorded Balance and preserve `Unallocated Balance + Sum(Envelope Balances) === Total Recorded Balance`; envelopes with non-zero balance cannot be archived/deleted.
4. **Backup Snapshot and Atomic Restore (`LifeOSBackupEnvelope` v1):** Verify export reads all tables in a read-only transaction, creates the snapshot, then updates `lastBackupAt` and `lastBackupRecordCount` in a separate readwrite transaction. For restore, validate and migrate before any IndexedDB mutation, then verify clear + `bulkPut` run in one atomic `rw` transaction, produce exact table-by-table equality, and re-sync the `localStorage` UI theme mirror. Verify an invalid backup aborted during validation leaves existing DB untouched.

### 3.2 Future Schema Migration Requirements (Triggered Only When `v2+` Is Added)
- No `v1 -> v2` migration test is required while `CURRENT_SCHEMA_VERSION === 1`.
- Whenever a future milestone or release adds `version(n + 1)` in `src/db/database.ts`, a corresponding `fake-indexeddb` upgrade test **must** be added: open DB at `version(n)`, insert realistic records across all affected stores, close, reopen at `version(n + 1)` with `.upgrade()`, and assert **100% of existing user records survive intact** with valid migrated fields.

---

## 4. Tier 3 — Component & Integration Tests (RTL)

- **Accessible Forms:** Inputs resolved by `<label>` (`getByLabelText`), error announcements via `aria-describedby`, keyboard submission.
- **CurrencyInput:** Typing `150000` renders `150.000` (`id-ID`) and emits integer `150000` to `onChange`; ignores letters/decimals.
- **Destructive Confirmations:** Clicking delete on a transaction, goal, or Clear All Data opens `ConfirmDialog`; cancelling performs zero DB mutations; confirming executes mutation.
- **Reactive Updates:** Logging a transaction or completing a task updates live summaries via `useLiveQuery`.

---

## 5. Tier 4 — Browser, Responsive & Offline E2E Tests (Playwright)

### 5.1 Required Viewports (Every UI Milestone)
- **Desktop:** `1440 x 900`
- **Laptop:** `1024 x 768`
- **Mobile:** `390 x 844`

Every Playwright suite must assert:
- `document.documentElement.scrollWidth <= window.innerWidth` (no horizontal overflow on `1440px`, `1024px`, and `390px`).
- `consoleErrors.length === 0` and `pageErrors.length === 0`.

### 5.2 Critical End-to-End Scenarios
1. **Persistence Across Reload:** Create tasks, transactions, envelope allocation, study session, goal + milestone, and freedom plan -> `await page.reload()` -> assert all records and computed totals remain identical.
2. **Financial Consistency E2E:**
   - Set starting balance: `Rp1.000.000`.
   - Record expected income: `Rp500.000` (verify Actual / Total Balance stays `Rp1.000.000`).
   - Confirm that same income transaction (verify Actual / Total Balance becomes `Rp1.500.000`).
   - Allocate `Rp400.000` to `Freedom Fund` (verify Total Balance remains `Rp1.500.000`, `Freedom Fund = Rp400.000`, `Unallocated Balance = Rp1.100.000`).
   - Record a `Rp100.000` expense funded by `Freedom Fund`.
   - Verify **Total Balance = `Rp1.400.000`**, **Freedom Fund = `Rp300.000`**, and **Unallocated Balance = `Rp1.100.000`**.
3. **JSON Backup Round-Trip E2E:** Export `LifeOSBackupEnvelope` -> clear app data -> verify empty/default state -> import backup -> verify all data restored.
4. **Offline Mode E2E (`M8`):** Load built preview app online once -> wait for service worker ready -> switch Playwright context `await context.setOffline(true)` -> reload page and navigate all 6 modules + create a task and transaction offline -> verify success with zero fatal errors.

---

## 6. Standard Verification Commands

*(Exact scripts configured in Milestone 1 `package.json`)*:

```bash
npm run typecheck        # tsc --noEmit
npm run lint             # eslint .
npm run test             # vitest run (unit + fake-indexeddb + RTL)
npm run test:coverage    # vitest run --coverage
npm run test:e2e         # playwright test (Chromium desktop, laptop, mobile + offline)
npm run build            # vite build (production bundle + PWA manifest/SW check)
```
