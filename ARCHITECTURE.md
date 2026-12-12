# LifeOS — System Architecture

**Version:** 1.0  
**Architecture Style:** Single-user, Local-first, Offline-capable Web Application  
**Zero-Backend Guarantee:** No API server, no user accounts, no cloud database, no external telemetry or synchronization.

---

## 1. Architectural Principles

1. **Strict Local-First Ownership:** Every user record resides exclusively in the browser's IndexedDB (`lifeos_db`) via Dexie.js. No personal data ever leaves the device unless the user explicitly exports a JSON backup file.
2. **Pure Domain Isolation:** Financial math, Freedom Planner formulas, time/routine calculations, goal/learning progress, and backup validation live in framework-free TypeScript under `src/domain/`. Domain modules have **zero imports from React, DOM APIs, or Dexie** so they are deterministic and 100% unit-testable.
3. **Single Source of Persistent Truth:** Dexie reactive queries (`useLiveQuery`) drive UI state directly from IndexedDB. We intentionally avoid duplicating persisted records into Redux/Zustand stores to eliminate stale cache drift.
4. **Module Boundary Discipline:** Feature modules own their own UI, hooks, and write repositories. Cross-module visibility (e.g., Overview Dashboard, Freedom Planner reading Freedom Fund balance, Goals displaying linked tasks) occurs strictly through **read-only selector/query interfaces**, never through direct writes to another module's tables or circular feature imports.
5. **Clarity & Performance Budget:** Lazy-loaded routes keep initial JavaScript lean; indexed Dexie queries avoid full-table scans as historical records grow.

---

## 2. Approved Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **UI Runtime** | React + TypeScript + Vite | Fast local dev, strict static typing, optimized static bundle |
| **Styling & UI Primitives** | Tailwind CSS + shadcn/ui | Utility styling + accessible, unopinionated Radix-based primitives |
| **Icons** | Lucide (`lucide-react`) | Consistent, minimal stroke iconography |
| **Local Database** | IndexedDB via `dexie` + `dexie-react-hooks` | Structured local persistence, compound indexes, atomic transactions, reactive queries |
| **Data Visualization** | `recharts` | Clean monthly cashflow, category breakdown, and runway visuals |
| **Date & Time Utilities** | `date-fns` | Pure calendar math, week boundaries (`Mon`/`Sun`), formatting with `id-ID` / `en-US` |
| **Offline / PWA** | `vite-plugin-pwa` (Workbox) | App shell & static asset precaching for full offline availability |
| **Validation** | TypeScript + lightweight runtime schema guards (`zod` or typed validators) | Form validation & strict JSON backup import validation |
| **Testing** | Vitest + React Testing Library + `fake-indexeddb` + Playwright | Pure unit tests, IndexedDB migration tests, UI integration, responsive/offline E2E |

---

## 3. Layered Application Architecture

```text
+-------------------------------------------------------------------+
|  Presentation Shell (src/app/, src/components/)                   |
|  - Router, AppShell (Desktop Sidebar / Mobile Nav), ThemeProvider |
|  - Shared Warm Minimalist UI primitives, CurrencyInput, EmptyState|
+-------------------------------------------------------------------+
                                 |
                                 v
+-------------------------------------------------------------------+
|  Feature Modules (src/features/*)                                 |
|  - overview, planning, finance, learning, goals, freedom, settings|
|  - Module views, forms, dialogs, useLiveQuery hooks               |
+---------------------------------+---------------------------------+
                                  |
             +--------------------+--------------------+
             v                                         v
+-------------------------------+   +-------------------------------+
|  Pure Domain Layer            |   |  Persistence Layer (src/db/)    |
|  (src/domain/*)               |   |  - Dexie instance & migrations|
|  - Finance ledger & invariants|   |  - Repositories & Seeders     |
|  - Freedom formulas           |   |  - Backup Snapshot & Atomic Restore|
|  - Planning time/recurrence   |   +-------------------------------+
|  - Learning & Goal progress   |                   |
|  - Backup validator/upgrader  |                   v
+-------------------------------+   +-------------------------------+
                                    |  Browser IndexedDB (lifeos_db)|
                                    +-------------------------------+
```

### Layer Responsibilities

1. **`src/domain/` (Pure Business Logic):**
   - Contains deterministic TypeScript functions, invariants, and domain types.
   - Example: `calculateFinancialSummary()`, `calculateFreedomPlan()`, `projectRoutineOccurrences()`, `calculateGoalProgress()`, `validateAndMigrateBackup()`.
   - Must never import `react`, `dexie`, `window`, or `localStorage`.
2. **`src/db/` (Persistence & Migration Layer):**
   - Owns the `LifeOSDatabase` Dexie subclass, schema version definitions, `.upgrade()` functions, repository helpers, and first-run non-fabricated seed templates.
   - Enforces referential integrity (e.g., preventing deletion of a category/envelope referenced by existing transactions without explicit reassignment) and unique constraints (e.g., preventing duplicate routine occurrences).
3. **`src/features/` (Self-Contained Product Modules):**
   - Each of the 6 primary modules + Settings + Onboarding lives in its own directory.
   - Contains module-specific React components, modals, forms, and Dexie `useLiveQuery` hooks.
4. **`src/components/` & `src/app/` (Shared UI & Shell):**
   - Houses `shadcn/ui` primitives, `CurrencyInput` (integer IDR), `ConfirmDialog`, `EmptyState`, `PageHeader`, `AppShell`, and route registration.

---

## 4. Proposed Folder Structure

```text
LifeOS/
├── PROJECT_SPEC.md
├── ARCHITECTURE.md
├── DATABASE_SCHEMA.md
├── DESIGN_SYSTEM.md
├── IMPLEMENTATION_ROADMAP.md
├── TESTING_STRATEGY.md
├── AGENTS.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── playwright.config.ts
├── public/
│   ├── manifest.webmanifest
│   └── icons/                     # PWA icons (192x192, 512x512)
└── src/
    ├── main.tsx
    ├── app/
    │   ├── App.tsx                # Providers, ErrorBoundary, PWA update prompt
    │   ├── router.tsx             # Lazy-loaded routes for all 6 modules + Settings
    │   ├── AppShell.tsx           # Persistent sidebar (desktop), bottom/drawer nav (mobile)
    │   └── OnboardingGate.tsx     # First-run setup / non-fabricated template seeder
    ├── styles/
    │   └── globals.css            # Warm Minimalist CSS tokens (Light + Dark) & Tailwind base
    ├── components/
    │   ├── ui/                    # shadcn/ui primitives (Button, Card, Dialog, Input, etc.)
    │   ├── feedback/              # ConfirmDialog, EmptyState, Toast, OfflineBanner
    │   ├── forms/                 # CurrencyInput (IDR), DurationInput, DateInput
    │   └── layout/                # PageHeader, SectionCard, StatRow
    ├── domain/
    │   ├── types.ts               # Shared entity & value object TypeScript interfaces
    │   ├── finance/               # Ledger balance, envelopes, Ojol net, budgets, invariants
    │   ├── freedom/               # Daily expense, required fund, gap, runway formulas
    │   ├── planning/              # Task filters, 5 activity types, routine projection, unallocated time
    │   ├── learning/              # Competency completion & study hour aggregation
    │   ├── goals/                 # Milestone-based progress & history sorting
    │   └── backup/                # Backup envelope validation & schema version upgraders
    ├── db/
    │   ├── database.ts            # Dexie instance & versioned schema definitions
    │   ├── migrations/            # Isolated upgrade functions per schema version
    │   ├── seed.ts                # Non-fabricated default categories, 4 envelopes (0 IDR), 12 IT topics
    │   └── repositories/          # Typed data access & transactional mutation helpers
    ├── features/
    │   ├── overview/              # Read-only dashboard aggregating 5 summary sections
    │   ├── planning/              # Daily, Weekly, Calendar, List, Inbox, Routines
    │   ├── finance/               # Ledger, Envelopes, Budgets, Monthly/Ojol Reports
    │   ├── learning/              # Tracks, 12-topic IT roadmap, Resources, Study Sessions
    │   ├── goals/                 # Goals, Milestones, Linked Task view, History
    │   ├── freedom/               # Freedom Planner calculator, scenarios, assumptions
    │   └── settings/              # Preferences, Theme, JSON Backup Export/Import, Clear Data, About
    └── lib/
        ├── format.ts              # id-ID IDR currency formatting, duration formatting, date helpers
        └── storagePreferences.ts  # Tiny localStorage wrapper strictly for theme/sidebar UI flags
```

---

## 5. Module Dependency Graph & Boundary Rules

```mermaid
flowchart LR
    Overview["overview (Read-Only)"] --> Planning["planning"]
    Overview --> Finance["finance"]
    Overview --> Learning["learning"]
    Overview --> Goals["goals"]

    Freedom["freedom"] -->|reads Freedom Fund & optional expense baseline| Finance
    Goals -->|reads linked tasks by goalId| Planning

    Planning --> Domain["domain/*"]
    Finance --> Domain
    Learning --> Domain
    Goals --> Domain
    Freedom --> Domain
    Settings["settings"] --> Domain

    Planning --> DB["db/repositories"]
    Finance --> DB
    Learning --> DB
    Goals --> DB
    Freedom --> DB
    Settings --> DB
    Overview --> DB
```

### Cross-Module Rules

1. **No Circular Imports:** `planning` never imports from `goals` or `overview`; `finance` never imports from `freedom` or `overview`.
2. **Read-Only Cross-Module Sharing:**
   - `goals` reads `tasks` filtered by `goalId` via `db/repositories/tasksRepo` and offers a link/action to open or create a task.
   - `freedom` reads the `Freedom Fund` balance from `finance` read-only selectors (`useFinancialSummary()` or `financeRepo`), never mutating transactions or envelope balances.
   - `overview` composes read-only summary hooks/queries from `planning`, `finance`, `learning`, `goals`, and `userSettings`.
3. **Settings Consumption:** All modules read formatting preferences (`dateFormat`, `weekStartsOn`, `theme`, `dailyActiveStartMinutes`, `dailyActiveEndMinutes`) from `UserSettings` via a shared `useUserSettings()` hook.

---

## 6. State Management & Settings Synchronization

1. **Persistent Domain State (`Dexie` + `useLiveQuery`):**
   - Components subscribe to IndexedDB tables via `useLiveQuery(() => ..., [deps])`.
   - Mutations invoke repository functions (e.g., `transactionsRepo.create(...)`) inside Dexie transactions. IndexedDB updates automatically trigger re-renders in every subscribed module (including `Overview` and `Freedom`).
2. **Ephemeral UI State (React State / URL Query Params):**
   - Active planning view (`daily | weekly | calendar | list | inbox`), selected month (`YYYY-MM`), search queries, filter chips, and open modal states live in component state or URL search params (`?view=weekly&date=2026-12-12`).
3. **Settings Source of Truth & `localStorage` Mirroring:**
   - **Authoritative Source of Truth:** IndexedDB (`lifeos_db.userSettings`, singleton key `'default'`) is the single persistent source of truth for all user settings (`displayName`, `locale`, `dateFormat`, `weekStartsOn`, `theme`, `startingBalanceIdr`, `dailyActiveStartMinutes`, `dailyActiveEndMinutes`, `visibleDashboardSections`, `onboardingCompleted`, `lastBackupAt`).
   - **Limited `localStorage` Mirror:** `localStorage` is strictly limited to two non-sensitive pre-paint UI flags: `lifeos.ui.theme` (`'light' | 'dark' | 'system'`) and `lifeos.ui.sidebarCollapsed` (`'true' | 'false'`). Zero financial, task, learning, goal, or freedom records are ever written to `localStorage`.
   - **Synchronization Lifecycle:**
     1. *Pre-paint boot (`index.html` / `main.tsx`):* Reads `lifeos.ui.theme` synchronously to apply the theme class before first render, preventing light/dark flash.
     2. *Database hydration (`useUserSettings()`):* Loads `userSettings` from IndexedDB. Whenever `userSettings.theme` differs from `localStorage['lifeos.ui.theme']`, **IndexedDB wins** and immediately updates both the DOM class and the `localStorage` mirror.
     3. *User preference update or JSON Backup Restore:* Writes `userSettings` inside a Dexie transaction first, then updates `localStorage['lifeos.ui.theme']` to stay synchronized.
     4. *Clear All Data:* Resets `localStorage` UI mirror keys alongside clearing IndexedDB so no stale theme preference persists after reset.

---

## 7. Financial Data Consistency, Ojol Accounting & Freedom Formulas

Financial logic is isolated in `src/domain/finance/` and `src/domain/freedom/` and governed by strict invariants:

### 7.1 Integer Rupiah & Cash Flow Separation
1. **Integer Rupiah Representation:** All monetary values (`amountIdr`, `startingBalanceIdr`, `budgetLimitIdr`, `reservedAmountIdr`) are stored and calculated as safe integers (`Number.isSafeInteger`). Input forms sanitize formatted Indonesian numerals (`150.000` -> `150000`) before persistence.
2. **Cash Flow vs. Internal Allocation Separation:**
   - **Confirmed Income:** `transaction.type === 'income' && transaction.incomeStatus === 'confirmed'`
   - **Expected Income:** `transaction.type === 'income' && transaction.incomeStatus === 'expected'` (excluded from all actual balances)
   - **Expenses:** `transaction.type === 'expense'`
   - **Starting Balance:** Stored on `UserSettings.startingBalanceIdr` (never a `Transaction`, never summed into income)
   - **Internal Transfers (`EnvelopeAllocations`):** Move IDR between `Unallocated` (`null`) and an envelope (`envelopeId`), or between two envelopes. Zero impact on `Total Balance`, `Total Income`, `Total Expenses`, or `Net Cash Flow`.

### 7.2 Financial Envelope Accounting & Unallocated Shortfall Handling (Approved Decision A1)
- **Approved A1: Envelope-Level Expense Tracking (`sourceEnvelopeId`) + Unallocated Shortfall Warning:**
  - Expenses default to `sourceEnvelopeId = null` (`Unallocated`), or may optionally specify an active funding envelope (e.g., `Living Fund`, `Learning Fund`). Spending from an envelope reduces both `Total Recorded Balance` and that envelope's balance, while transfers and envelope-funded expenses validate non-negative envelope balances (`amountIdr <= availableEnvelopeBalance`).
  - **Expenses Exceeding Unallocated Balance (Shortfall Representation):** Because $\text{UnallocatedBalance} = \text{TotalBalance} - \sum_e \text{Balance}(e)$, recording an unallocated expense (`sourceEnvelopeId = null`) larger than current `UnallocatedBalance` represents `UnallocatedBalance` as a **signed negative integer** (`< 0`, an unallocated shortfall), while individual envelopes stay `>= 0` and the conservation invariant holds exactly.
  - **Transfer Validation:** A transfer from Unallocated (`fromEnvelopeId = null`) to an envelope is allowed only up to the current non-negative Unallocated Balance, so it cannot deepen a shortfall or make Unallocated negative. A transfer from an envelope to Unallocated (`toEnvelopeId = null`) is allowed up to the full source envelope balance, even when it exceeds the shortfall and makes Unallocated positive. There is no requirement to keep Unallocated negative or exactly zero. The source envelope must remain non-negative. Transfers do not change Total Recorded Balance, and every transfer preserves `Unallocated Balance + Sum(Envelope Balances) = Total Recorded Balance`.
  - **Approved Behavior & Trade-offs:** Allow unallocated shortfall with a prominent non-blocking shortfall warning (suggesting logging missing income, reconciling balance, or withdrawing from an envelope) rather than hard-blocking expense entry. *Trade-off:* Keeps real-time expense logging frictionless when cash-in was not logged yet, at the cost of displaying negative unallocated shortfall states (`-Rp X`) cleanly. (Hard-blocking `UnallocatedBalance < 0` is the unselected alternative, which prevents negative unallocated numbers but blocks honest expense entry until transfers/income are logged first.)
- **Not selected — A2: Unallocated-Only Expense Tracking:** Expenses always deduct from `Unallocated`; envelopes act strictly as manual savings buckets updated only by `EnvelopeAllocations`.
- **Conservation Invariant (Always Holds Under Approved A1):**
  $$\text{Total Recorded Balance} = \text{Starting Balance} + \sum \text{Confirmed Income} - \sum \text{Expenses}$$
  $$\text{Net Cash Flow (Operating, Period)} = \sum \text{Confirmed Operating Income}_{\text{period}} - \sum \text{Operating Expenses}_{\text{period}}$$
  $$\text{Total Recorded Balance} \equiv \text{Unallocated Balance} + \sum_{e \in \text{Envelopes}} \text{Balance}(e)$$

### 7.3 Starting Balance Protection & Balance Reconciliation
- **Initial Entry:** Recorded once during onboarding or initial Finance setup in `UserSettings.startingBalanceIdr`.
- **Post-Setup Integrity:** Once transactions or envelope allocations exist, silently editing `startingBalanceIdr` is restricted behind an explicit warning dialog (blocked if it would violate `TotalBalance >= Sum(EnvelopeBalances)` for existing envelope allocations), and records `startingBalanceUpdatedAt`.
- **Explicit Balance Reconciliation Mechanism:** When counted real-world cash differs from recorded balance later:
  1. **Adjusts Actual Recorded Balance:** Records an explicit `Transaction` with `isReconciliation: true` (`type: 'income'` + `incomeStatus: 'confirmed'` for surplus, or `type: 'expense'` for shortfall), adjusting `TotalBalance` and `UnallocatedBalance` (or optional `sourceEnvelopeId`).
  2. **Excluded from Operating Analytics:** Standard Monthly Income, Monthly Expenses, Category Breakdown, Income Source Breakdown, Budget Utilization, and Ojol Net Earnings exclude `isReconciliation === true` rows so balance corrections never distort earned income or spending metrics.
  3. **Dedicated Reconciliation Reporting:** The Finance module surfaces a dedicated **Reconciliation Adjustments** summary and history view showing total net reconciliation delta and each adjustment entry with timestamp and note.
  4. **Automated Coverage:** Covered by dedicated `domain/finance/` unit tests verifying balance adjustment, analytics exclusion, and reconciliation summary output.

### 7.4 Ojol Financial Reporting
- Personal fuel expenses (e.g., commuting to campus) must **not** distort Ojol earnings.
- Expense `Transactions` carry `isOjolOperational: boolean | null` (`false` by default; auto-checked for `Ojol operational expenses` and explicitly selectable on `Fuel` or related work expenses).
- **Ojol Net Earnings** subtracts only confirmed Ojol-tagged operational expenses (`isOjolOperational === true`), not personal `Fuel` transactions.

### 7.5 Freedom Planner Calculation Rules
- **Emergency Fund Exclusion:** Only envelopes with `isSpendableForFreedom === true` (`Freedom Fund`) count toward Freedom Planner. `Emergency Fund` (`isSpendableForFreedom === false`) is **never** counted as spendable freedom money by default.
- **Reserved Funds Deduction:** `spendableFreedomFundIdr = Math.max(0, currentFreedomFundIdr - reservedAmountIdr)`.
- **Zero-Expense Safety:** When `monthlyEssentialExpenseIdr <= 0`, `dailyExpense = 0` and `runwayDays = null` (never `Infinity` or `NaN`).
- **IDR Rounding Policy:** Keep `dailyExpenseExact = monthlyEssentialExpenseIdr / 30.4375` unrounded during multiplication, round currency outputs (`requiredFundIdr`, `fundingGapIdr`) via `Math.round(...)` to integer IDR, and floor `runwayDays` conservatively to 1 decimal place (`Math.floor((spendable / dailyExpenseExact) * 10) / 10`).

---

## 8. Recurring Task Architecture (Virtual Projection + Lazy Materialization)

To support recurring routines without database bloat or duplicate tasks:
1. **Virtual Projection (MVP Standard):** `Routines` store only the recurrence rule and weekly target hours. Planning views (`Daily`, `Weekly`, `Calendar`) compute virtual occurrences in memory via `domain/planning/projectRoutineOccurrences()` for the currently visible date range.
2. **Lazy Materialization on Per-Occurrence Interaction:** A concrete `Task` row (`routineId`, `occurrenceDate`) is persisted to `tasks` **only** when the user completes, defers/reschedules, skips (`cancelled`), or overrides fields for a specific occurrence date.
3. **Anti-Duplication Guarantee:** `tasks` enforces a unique compound index `&[routineId+occurrenceDate]`. Virtual projection suppresses any `(routineId, occurrenceDate)` pair that already has a persisted `Task` row (including `'completed'`, `'deferred'`, or `'cancelled'` overrides), guaranteeing zero duplicates across views and reloads.

---

## 9. Offline, PWA & Storage Resilience Architecture

1. **Service Worker Strategy (`vite-plugin-pwa`):**
   - Uses Workbox `generateSW` to precache all Vite build assets (`index.html`, JS chunks, CSS, bundled fonts, manifest, SVG/PNG icons).
   - `navigateFallback: '/index.html'` ensures SPA routes work seamlessly while offline after the first load.
   - Uses `registerType: 'prompt'` so an inline non-intrusive toast informs the user when a new app version is ready, preventing unexpected mid-form reloads.
2. **Offline Indicators & Guarantees:**
   - All CRUD operations, Recharts rendering, date calculations, and JSON export/import operate 100% locally with zero network dependency.
   - No external font CDN is required at runtime; `Inter` / `Geist` fonts are bundled locally (`@fontsource`) so typography works offline identically to online.
3. **Browser Storage Persistence:**
   - On initialization, invoke `navigator.storage?.persist?.()` silently (best-effort) to reduce browser storage eviction risk under disk pressure, and expose persistence status in Settings -> About.

---

## 10. Standardized Backup, Import Validation & Recovery Architecture

Export and restore share the **exact same canonical contract** (`LifeOSBackupEnvelope`, defined in [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md)):

```json
{
  "app": "LifeOS",
  "schemaVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "2026-12-12T00:00:00.000Z",
  "recordCounts": { "userSettings": 1, "tasks": 0, "...": 0 },
  "tables": { "userSettings": [], "tasks": [], "...all 17 tables..." }
}
```

1. **JSON Export:**
   - Reads all 17 Dexie tables inside a read-only transaction and creates the `LifeOSBackupEnvelope` snapshot (`app`, `schemaVersion`, `appVersion`, `exportedAt`, optional `recordCounts`, and `tables`).
   - After the snapshot is complete, updates `UserSettings.lastBackupAt` and `lastBackupRecordCount` in a separate readwrite transaction. The export snapshot read is never combined with a readwrite transaction.
2. **JSON Import & Validation:**
   - Parses uploaded `.json` file against the same `LifeOSBackupEnvelope` contract (`app === "LifeOS"`, valid integer `schemaVersion`, all 17 `tables` arrays present, optional `recordCounts` consistency check if provided, integer IDR & referential key checks) via `domain/backup/validateBackup.ts`.
   - Validates the payload and, when future schema versions (`schemaVersion >= 2`) are introduced and `backup.schemaVersion < CURRENT_SCHEMA_VERSION`, runs pure sequential upgraders (`migrateBackupPayload`) in memory before touching IndexedDB.
   - Requires explicit user confirmation dialog warning that restoring replaces current local data (offering a "Download current backup first" action inside the modal).
   - Only after validation, migration, and confirmation, executes table clear + `bulkPut` inside a single atomic `db.transaction('rw', db.tables, ...)`, then re-syncs the `localStorage` UI preference mirror.

---

## 11. Architectural Risks & Mitigations

| Risk | Severity | Mitigation |
| :--- | :--- | :--- |
| **Floating-point error or double-counting in IDR** | High | Integer IDR enforcement at input & schema guard; pure `domain/finance` functions with 100% branch test coverage. |
| **IndexedDB schema migration corrupting data** | High | Strictly additive Dexie `.version(N)` upgrades; baseline `v1` tests active in M1–M8 and explicit `.upgrade()` tests added whenever `v2+` is introduced. |
| **Browser storage cleared by user/OS** | High | Prominent warning in Settings -> Data Management, `lastBackupAt` visibility, 1-click JSON export, `navigator.storage.persist()`. |
| **Duplicate recurring routine tasks** | Medium | Virtual occurrence projection for views + lazy per-occurrence materialization guarded by `&[routineId+occurrenceDate]`. |
| **Negative envelope balances or unallocated shortfall confusion** | Medium | Strict non-negative validation on envelope transfers/spending + explicit shortfall warnings for unallocated expenses preserving conservation invariant. |
| **Recharts / bundle bloat slowing mobile load** | Medium | Route-level `React.lazy()` code splitting per module; keep initial Overview shell lightweight. |
| **External font CDN failing offline** | Medium | Bundle fonts locally via npm (`@fontsource`) rather than `<link href="https://fonts.googleapis.com/...">`. |

---

## 12. Final Product & Architecture Decisions

The Product Owner has approved Decisions A1, B1, C1, and D1. These are final implementation requirements; the alternatives below are documented for context and are not open for selection.

### Decision A — Financial Envelope Expense Tracking & Unallocated Shortfalls
- **Approved: A1 — Envelope-Level Expense Tracking.** Expenses default to `sourceEnvelopeId = null` (`Unallocated`) and may select an active funding envelope (e.g., `Living Fund`, `Learning Fund`). Envelope-funded expenses validate `amountIdr <= EnvelopeBalance` so envelopes never go unintentionally negative. Unallocated expenses exceeding `UnallocatedBalance` are permitted with a prominent non-blocking shortfall warning (`UnallocatedBalance < 0`), preserving `Unallocated + Sum(Envelopes) === TotalBalance`.
- **Not selected: A2.** Expenses always deduct from `Unallocated`; envelopes act purely as manual savings pots adjusted via `EnvelopeAllocations`.
- **Trade-off:** A1 keeps envelope balances realistic without extra manual withdrawal transfers when spending allocated funds and avoids blocking honest expense entry when cash-in was not recorded first. A2 keeps the expense form minimal, but forces manual de-allocations whenever allocated money is spent.

### Decision B — Daily Active Window for Unallocated Time
- **Approved: B1 — Configurable Daily Active Window.** `UserSettings.dailyActiveStartMinutes` defaults to `300` (05:00) and `dailyActiveEndMinutes` defaults to `1320` (22:00), a 17-hour window. Users can change both in Settings. `UnallocatedTime = max(0, ActiveWindow - ScheduledMinutes)`.
- **Not selected: B2.** Compute against a fixed 24-hour day (`1440 min/day`).
- **Trade-off:** B1 avoids counting typical sleep time as available time while respecting unscheduled hours as legitimate free time. B2 overstates available unallocated time unless sleep is logged daily.

### Decision C — First-Launch Onboarding Behavior
- **Approved: C1 — Skippable 3-Step Setup.** On an empty database (`onboardingCompleted === false`), show optional `displayName` (stored as `""` when blank), the active window settings, optional `startingBalanceIdr` explicitly labeled as non-income, and structural default confirmation. **"Skip Setup (Use Defaults)"** remains available at any step; it seeds categories, four envelopes at `0 IDR`, and the 12-topic IT Infrastructure roadmap at `not_started`, with `startingBalanceIdr = 0`, and marks onboarding complete. It must not create financial transactions or other fabricated activity.
- **Not selected: C2.** Boot directly into Overview with structural defaults seeded and a dismissible Starting Balance banner.
- **Trade-off:** C1 captures optional setup choices before transactions are entered. C2 removes the initial setup view but risks users recording transactions before setting their real opening balance.

### Decision D — Freedom Planner Funding Source
- **Approved: D1 — Live Freedom Fund with Reserved Amount and Scenario Toggle.** `FreedomPlans` defaults to the live `Freedom Fund` envelope (`useLiveFreedomFund = true`), excludes `Emergency Fund`, and deducts `reservedAmountIdr` (`spendable = Math.max(0, current - reserved)`). A non-destructive scenario toggle (`useLiveFreedomFund = false`) supports hypothetical savings without mutating Finance records.
- **Not selected: D2.** Use purely manual numeric inputs without a live Finance link.
- **Trade-off:** D1 synchronizes Freedom Planner with real savings while preserving the distinction between total and spendable Freedom Fund. D2 risks stale numbers diverging from Overview.

