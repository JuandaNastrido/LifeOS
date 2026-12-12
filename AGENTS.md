# LifeOS — Permanent Project Development Rules (`AGENTS.md`)

This file governs all AI coding agents and contributors working on **LifeOS**. Every rule below is binding across Milestones 1–8.

---

## 1. Authoritative Specification & Scope Discipline

1. **Authoritative Source:** [`PROJECT_SPEC.md`](./PROJECT_SPEC.md) is the single source of truth for product scope and behavior. Do not invent unapproved features or replace approved requirements with personal assumptions.
2. **Strict MVP Scope Lock:** Never implement out-of-scope features listed in Section 10 (user accounts, registration, cloud sync, backend APIs, AI chatbots, social/public sharing, investment portfolios, bank integrations, push/notification infrastructure, multi-user collaboration).
3. **No Fabricated Data:** Never pre-populate fake transactions, fake study hours, fake goals, or placeholder financial figures. On an empty database, seed only structural defaults (categories, 4 envelopes at `0 IDR`, and the 12-topic IT Infrastructure track at `not_started`) and render helpful empty states.
4. **Anti-Punitive UX Rule:** Never add streaks, guilt-inducing warnings, productivity scores, or auto-filling of unallocated free time. Unallocated time must remain visible and respected as legitimate rest/free time.

---

## 2. Architecture & Local-First Rules

1. **Zero Backend / Zero Network Dependency:** Never add backend servers, telemetry, analytics beacons, remote API calls, or external font/script CDNs. All assets (including `@fontsource` fonts) must bundle locally for full offline support.
2. **Pure Domain Layer (`src/domain/`):** Keep all financial, Freedom Planner, planning time/recurrence, learning progress, goal progress, and backup validation logic in framework-free TypeScript under `src/domain/`. Files inside `src/domain/` **must never import** `react`, `dexie`, `window`, or `localStorage`.
3. **Single Source of Persistent Truth:** Use IndexedDB (`lifeos_db` via Dexie.js) and `useLiveQuery` for application data. Never mirror domain entities into `localStorage` or duplicate persistence state in global client stores. `localStorage` is permitted **only** for tiny pre-paint UI preferences (theme and sidebar collapse).
4. **Module Boundaries:** Feature modules (`src/features/*`) must not import directly from another feature's internal components or mutate another module's tables directly. Cross-module data access (Overview, Freedom reading Freedom Fund, Goals reading linked tasks) must go through read-only query hooks or `src/db/repositories/`.
5. **Daily Active Window:** Use configurable `UserSettings.dailyActiveStartMinutes = 300` (05:00) and `dailyActiveEndMinutes = 1320` (22:00) as the defaults. Do not restore a superseded start-time default.

---

## 3. Financial Integrity & Precision Rules

1. **Integer Rupiah (`IDR`) Only:** Store, add, subtract, and validate all money values as safe integers (`Number.isSafeInteger`). Never use floating-point arithmetic for monetary balances or sums.
2. **Non-Negotiable Accounting Invariants:**
   - **Starting Balance** is stored explicitly in `UserSettings.startingBalanceIdr` and **must never** be counted as income. Post-setup edits require explicit confirmation and must not violate `TotalBalance >= Sum(EnvelopeBalances)`.
   - **Balance Reconciliation (`isReconciliation === true`):** Adjusts actual recorded balance while remaining separated from ordinary operating income, operating expenses, category spending, budget utilization, and Ojol net earnings, and is reported in a dedicated Reconciliation Adjustments section.
   - **Expected Income** (`incomeStatus === 'expected'`) **must never** be included in `Total Recorded Balance` or `Available Balance`.
   - **Envelope Allocations** (`EnvelopeAllocations`) are internal transfers and **must never** count as expenses or additional income. Transfers from Unallocated to an envelope cannot exceed the current Unallocated Balance or make it negative. A transfer from an envelope to Unallocated may be made up to the full source envelope balance, even when that amount exceeds the negative Unallocated shortfall and makes Unallocated positive; there is no requirement to leave Unallocated negative or exactly zero. The source envelope must remain non-negative. Transfers do not change Total Recorded Balance and must preserve `Unallocated Balance + Sum(Envelope Balances) = Total Recorded Balance`.
   - **Total Recorded Balance** must always equal `Unallocated Balance + Sum(Envelope Balances)`. Individual envelopes must remain `>= 0` on transfers and envelope-funded spending; unallocated expenses exceeding `UnallocatedBalance` produce a signed negative shortfall (`< 0`) with a non-blocking shortfall warning (per Decision A1).
   - **Ojol Operational Expenses:** Subtract only expenses with `isOjolOperational === true` (`Ojol operational expenses` and Ojol-allocated `Fuel`) from confirmed Ojol income; keep personal `Fuel` (`isOjolOperational === false`) excluded from Ojol net earnings.
3. **Freedom Planner Rules:**
   - Use exact formulas from Section 5.6 (`Daily Expense = Monthly Essential / 30.4375`), deducting `reservedAmountIdr` (`Math.max(0, current - reserved)`).
   - **Never** count `Emergency Fund` as spendable freedom money (`isSpendableForFreedom === false`).
   - Guard `monthlyEssentialExpenseIdr <= 0` safely (`runwayDays = null`, no `NaN` or `Infinity`).
   - Round IDR outputs (`Math.round`) after exact daily multiplication and floor `runwayDays` conservatively to 1 decimal place.
   - Never automatically advise stopping income-generating activities; always present results as transparent estimates.

---

## 4. Database & Schema Migration Rules

1. **Schema Authority:** Follow [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md) for all 17 Dexie tables, primary keys, and compound indexes.
2. **Additive Non-Destructive Migrations:** Never modify an already-shipped Dexie `version(n)` block. Add `version(n + 1)` with an explicit `.upgrade()` callback (and a corresponding `fake-indexeddb` upgrade test once `v2+` exists) that preserves 100% of existing user records.
3. **Anti-Duplication Constraint:** Routines project virtual occurrences in memory and persist materialized tasks only on per-occurrence interaction under the unique compound index `&[routineId+occurrenceDate]`.
4. **Backup & Destructive Safeguards:** Every delete/clear/restore action must require an explicit `ConfirmDialog`. Export and import use the same `LifeOSBackupEnvelope` contract, validate `schemaVersion`, `tables`, and optional `recordCounts`, and run sequential in-memory upgraders once `schemaVersion >= 2` exists.
   - **Export:** Read all tables and create the backup snapshot in a read-only Dexie transaction. After the snapshot is complete, update `lastBackupAt` and `lastBackupRecordCount` in a separate readwrite transaction.
   - **Import/restore:** Validate the envelope and run any sequential in-memory upgraders before touching IndexedDB, then clear and bulk put all tables inside one atomic Dexie `rw` transaction.

---

## 5. Design System & Accessibility Rules

1. **Warm Minimalist Fidelity:** Use only semantic tokens defined in [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) across both Light (default) and Dark modes. Avoid heavy shadows, gradients, colorful card overload, or cluttered layouts.
2. **Numeric Alignment:** Apply `tabular-nums` to all IDR amounts, durations, percentages, and dates.
3. **Responsive Integrity:** Every UI milestone must work cleanly without horizontal overflow (`scrollWidth <= innerWidth`) at `1440px`, `1024px`, and `390px`.
4. **Accessibility:** Every form control requires an explicit `<label>`, visible `focus-visible` ring, keyboard navigation support (`Tab`, `Escape`, `Enter`), and WCAG AA contrast.

---

## 6. Milestone Execution & Verification Protocol

1. **Sequential Milestones:** Follow [`IMPLEMENTATION_ROADMAP.md`](./IMPLEMENTATION_ROADMAP.md) one milestone at a time. Never start the next major milestone before human review and approval.
2. **Required Per-Milestone Deliverables:**
   - Milestone implementation plan & affected files list
   - Automated tests matching [`TESTING_STRATEGY.md`](./TESTING_STRATEGY.md)
   - Passing checks: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, plus Playwright E2E/responsive screenshots for UI milestones
   - Summary of changes & known limitations
3. **No Cheating on Verification:** Never skip, relax, or delete failing tests or assertions to pass a check. Report only verified file paths, symbol names, and post-edit command results observed directly.
