# LifeOS — Database Schema & Migration Strategy

**Database Name:** `lifeos_db`  
**Engine:** Browser IndexedDB via `Dexie.js`  
**Initial Schema Version:** `1`  
**Current Schema Version:** `2`
**Primary Key Strategy:** UUID v4 (`string`) for all domain entities (enables conflict-free JSON backup/restore); singleton key `'default'` for `userSettings`.

---

## 1. Global Data Conventions

| Convention | Standard | Rationale |
| :--- | :--- | :--- |
| **Monetary Values** | Integer `number` (IDR, e.g. `150000`) | Prevents floating-point rounding drift (`0.1 + 0.2 !== 0.3`). Must satisfy `Number.isSafeInteger(val)`. |
| **Calendar Dates** | `YYYY-MM-DD` (`IsoDate`) | Lexicographically sortable in IndexedDB indexes without timezone shift bugs. |
| **Monthly Keys** | `YYYY-MM` (`MonthKey`) | Fast indexed range/equality queries for monthly budgets and financial reports. |
| **Audit Timestamps** | UTC ISO-8601 (`YYYY-MM-DDTHH:mm:ss.sssZ`) | Consistent sorting for history logs and backup metadata. |
| **Soft Ordering** | `sortOrder: number` | Preserves user-defined ordering for categories, envelopes, learning topics, and milestones. |
| **Optional Foreign Keys & Dates** | Stored as `null` (not `undefined`) | Preserves explicit empty state in JSON/UI while recognizing that `null` and `undefined` are **not** indexable key types in IndexedDB/Dexie (see query rules below). |

> **IndexedDB / Dexie Null-Key & Compound Index Rules:**
> 1. **Storage vs. Indexing:** Empty optional foreign keys and optional dates (`goalId`, `routineId`, `occurrenceDate`, `scheduledDate`, `sourceEnvelopeId`, `fromEnvelopeId`, `toEnvelopeId`, `parentTopicId`, `resourceId`) **must remain stored as `null`**.
> 2. **Non-Indexable Keys:** Neither `null` nor `undefined` is an indexable key type in IndexedDB/Dexie. **Never** query an index with `.equals(null)` or expect an index scan to return `null`-valued records.
> 3. **Query Strategy for `null` Records:** Whenever querying records with an empty/null FK or date (such as unscheduled inbox tasks or unallocated expenses/transfers), query through another valid non-null index (e.g., `status`, `type`, `monthKey`, `[monthKey+type]`, `trackId`, or `toArray()` on small tables) and filter `=== null` in memory, or use an explicit indexable companion field where indexed lookup is required.
> 4. **Compound Index Inclusion:** A record is added to a compound index (such as `[scheduledDate+status]` or `&[routineId+occurrenceDate]`) **only when every key path in the compound key holds a valid indexable value**. Records with any `null` key-path segment are omitted from that compound index.

---

## 2. Entity Relationship Overview

```mermaid
erDiagram
    UserSettings ||--o{ FinancialEnvelopes : "configures defaults"
    TaskCategories ||--o{ Tasks : "categorizes"
    TaskCategories ||--o{ Routines : "categorizes"
    Routines ||--o{ Tasks : "materializes occurrences"
    Goals ||--o{ Tasks : "links tasks"
    Goals ||--o{ Milestones : "breaks down into"

    IncomeSources ||--o{ Transactions : "sources income"
    ExpenseCategories ||--o{ Transactions : "categorizes expense"
    ExpenseCategories ||--o{ Budgets : "budgets monthly"
    FinancialEnvelopes ||--o{ EnvelopeAllocations : "receives / sends transfers"
    FinancialEnvelopes ||--o{ Transactions : "optional expense funding source"
    FinancialEnvelopes ||--o{ FreedomPlans : "links Freedom Fund"

    LearningTracks ||--o{ LearningTopics : "contains"
    LearningTopics ||--o{ LearningTopics : "subtopics (parentTopicId)"
    LearningTopics ||--o{ LearningResources : "attaches"
    LearningTopics ||--o{ StudySessions : "logs time"
    LearningResources ||--o{ StudySessions : "optional resource used"
```

---

## 3. Complete Entity Specifications (17 Entities)

### 3.1 Core Settings

#### `userSettings` (Entity: `UserSettings`)
Singleton record (`id = 'default'`).

```ts
export interface UserSettings {
  id: 'default';
  displayName: string; // Empty string '' if not set (no fabricated name)
  currency: 'IDR';
  locale: 'id-ID' | 'en-US';
  dateFormat: 'dd/MM/yyyy' | 'yyyy-MM-dd' | 'dd MMM yyyy';
  weekStartsOn: 0 | 1; // 0 = Sunday, 1 = Monday (default: 1)
  theme: 'light' | 'dark' | 'system';

  // Explicit Starting Balance (NOT counted as income)
  startingBalanceIdr: number; // Integer >= 0
  startingBalanceSetAt: string | null;
  startingBalanceUpdatedAt: string | null; // Audit timestamp if corrected post-setup

  // Planning Time Window (Approved Decision B1 default: 05:00-22:00 = 17h/day)
  dailyActiveStartMinutes: number; // 300 (05:00)
  dailyActiveEndMinutes: number;   // 1320 (22:00)

  // Dashboard Customization (Overview Section 5.1)
  visibleDashboardSections: {
    today: boolean;
    weekly: boolean;
    finance: boolean;
    learning: boolean;
    goals: boolean;
  };

  // Onboarding & Backup Audit
  onboardingCompleted: boolean;
  lastBackupAt: string | null;
  lastBackupRecordCount: number | null;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id'`
- **Persistence & Mirroring Rule:** `userSettings` in IndexedDB is the single authoritative store. Only `theme` (`lifeos.ui.theme`) and sidebar collapse state (`lifeos.ui.sidebarCollapsed`) are mirrored in `localStorage` for pre-paint rendering; on hydration, IndexedDB always wins if values differ.

---

### 3.2 Planning & Time Management

#### `taskCategories` (Entity: `TaskCategories`)
```ts
export interface TaskCategory {
  id: string;
  name: string;
  colorToken: string; // Semantic token key from DESIGN_SYSTEM.md
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, sortOrder, isArchived'`

#### `routines` (Entity: `Routines`)
```ts
export type ActivityType =
  | 'fixed_commitment'
  | 'flexible_task'
  | 'learning'
  | 'personal'
  | 'rest_leisure';

export interface Routine {
  id: string;
  title: string;
  description: string;
  categoryId: string; // FK -> taskCategories.id
  activityType: ActivityType;
  recurrenceType: 'daily' | 'weekly' | 'custom_days';
  daysOfWeek: number[]; // 0 (Sun) - 6 (Sat); empty if daily
  preferredStartMinutes: number | null; // Minutes from 00:00
  defaultDurationMinutes: number; // > 0
  minWeeklyMinutes: number; // >= 0
  desiredWeeklyMinutes: number; // >= minWeeklyMinutes
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, categoryId, activityType, isActive'`

#### `tasks` (Entity: `Tasks`)
```ts
export type TaskStatus =
  | 'inbox'
  | 'planned'
  | 'in_progress'
  | 'completed'
  | 'deferred'
  | 'cancelled';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  activityType: ActivityType;
  categoryId: string; // FK -> taskCategories.id
  goalId: string | null; // Optional FK -> goals.id
  routineId: string | null; // Optional FK -> routines.id
  occurrenceDate: string | null; // YYYY-MM-DD when materialized from a routine
  scheduledDate: string | null; // YYYY-MM-DD (null => unscheduled / inbox)
  scheduledStartMinutes: number | null; // Optional time slot (0..1439)
  deadlineDate: string | null; // YYYY-MM-DD
  estimatedMinutes: number | null;
  actualMinutes: number | null;
  completedAt: string | null;
  deferredFromDate: string | null;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, status, categoryId, goalId, scheduledDate, deadlineDate, activityType, [scheduledDate+status], &[routineId+occurrenceDate]'`
  > **Virtual Projection & Lazy Materialization Rules:**
  > 1. Creating or editing a `Routine` never pre-populates future `Task` rows into `tasks`. Planning views project virtual occurrences in memory for the viewed date range.
  > 2. A `Task` row is materialized in `tasks` **only** on per-occurrence interaction:
  >    - **Complete:** Persists `Task` (`status: 'completed'`, `routineId`, `occurrenceDate`, `actualMinutes`, `completedAt`).
  >    - **Defer / Reschedule:** Persists `Task` (`status: 'deferred'` or `'planned'`, `routineId`, `occurrenceDate` = original routine date, `scheduledDate` = target date, `deferredFromDate` = original date).
  >    - **Skip / Cancel Single Occurrence:** Persists `Task` (`status: 'cancelled'`, `routineId`, `occurrenceDate`), suppressing that date's virtual occurrence.
  >    - **Single-Occurrence Override (title, time, duration):** Persists `Task` (`routineId`, `occurrenceDate`) with the overridden fields.
  > 3. The unique compound index `&[routineId+occurrenceDate]` guarantees at most one materialized row per routine date, preventing duplicates across views and reloads.

---

### 3.3 Financial Management

#### `incomeSources` (Entity: `IncomeSources`)
```ts
export interface IncomeSource {
  id: string;
  name: string; // Default: KIP, Ojol, Other income
  systemKey: 'kip' | 'ojol' | 'other_income' | null; // Stable identity; custom sources use null
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes (v1):** `'id, sortOrder, isArchived'`
- **Dexie Indexes (v2):** `'id, sortOrder, isArchived, &systemKey'`; custom sources use `null`, which Dexie does not index.

#### `expenseCategories` (Entity: `ExpenseCategories`)
```ts
export interface ExpenseCategory {
  id: string;
  name: string; // Default: Food, Transportation, Fuel, Ojol operational expenses, Education, Internet, Personal needs, Other
  isEssentialDefault: boolean; // Helps Freedom Planner estimate essential monthly baseline
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, sortOrder, isArchived'`

#### `financialEnvelopes` (Entity: `FinancialEnvelopes`)
```ts
export interface FinancialEnvelope {
  id: string;
  slug: 'living' | 'emergency' | 'freedom' | 'learning' | 'custom';
  name: string; // Default: Living Fund, Emergency Fund, Freedom Fund, Learning Fund
  targetAmountIdr: number | null; // Optional savings target
  isSpendableForFreedom: boolean; // True ONLY for Freedom Fund (false for Emergency Fund!)
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, slug, sortOrder, isArchived'`

#### `transactions` (Entity: `Transactions`)
```ts
export type TransactionType = 'income' | 'expense';
export type IncomeStatus = 'confirmed' | 'expected';

export interface Transaction {
  id: string;
  type: TransactionType;
  amountIdr: number; // Positive integer > 0
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM (derived from date for indexed monthly reports)
  description: string;
  notes: string;

  // Income-specific fields (null when type === 'expense')
  incomeStatus: IncomeStatus | null; // 'confirmed' | 'expected'
  incomeSourceId: string | null; // FK -> incomeSources.id

  // Expense-specific fields (null when type === 'income')
  expenseCategoryId: string | null; // FK -> expenseCategories.id
  sourceEnvelopeId: string | null; // Optional FK -> financialEnvelopes.id (approved Decision A1)
  isOjolOperational: boolean | null; // True only for Ojol work expenses (e.g. Ojol ops or Ojol-allocated fuel); false for personal fuel

  // Explicit balance reconciliation flag (true only for reconciliation adjustments)
  isReconciliation: boolean;

  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, type, date, monthKey, incomeStatus, incomeSourceId, expenseCategoryId, sourceEnvelopeId, [monthKey+type], [type+incomeStatus]'`
  > **Note on `isOjolOperational`:** Booleans are not indexed in Dexie because IndexedDB keys vary across engines for booleans. Monthly Ojol queries read via `[monthKey+type]` and filter `tx.isOjolOperational === true` in `domain/finance/`. In the UI, selecting category `Ojol operational expenses` defaults `isOjolOperational = true`, while `Fuel` defaults to `false` (personal) with an explicit `"Used for Ojol operational work"` toggle.

#### `envelopeAllocations` (Entity: `EnvelopeAllocations`)
Represents internal money movement only (never counted as income or expense).
```ts
export interface EnvelopeAllocation {
  id: string;
  amountIdr: number; // Positive integer > 0
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  fromEnvelopeId: string | null; // null = Unallocated Balance
  toEnvelopeId: string | null; // null = Return to Unallocated Balance
  note: string;
  createdAt: string;
  updatedAt: string;
}
```
- **Invariant:** `fromEnvelopeId !== toEnvelopeId` (cannot transfer from `null` to `null` or an envelope to itself).
- **Dexie Indexes:** `'id, date, monthKey, fromEnvelopeId, toEnvelopeId'`

#### `budgets` (Entity: `Budgets`)
```ts
export interface Budget {
  id: string;
  monthKey: string; // YYYY-MM
  expenseCategoryId: string; // FK -> expenseCategories.id
  limitAmountIdr: number; // Integer >= 0
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, monthKey, expenseCategoryId, &[monthKey+expenseCategoryId]'`

---

### 3.4 Learning & Career Development

#### `learningTracks` (Entity: `LearningTracks`)
```ts
export interface LearningTrack {
  id: string;
  title: string; // Default: "IT Infrastructure"
  description: string;
  weeklyTargetMinutes: number; // >= 0
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, isActive, sortOrder'`

#### `learningTopics` (Entity: `LearningTopics`)
```ts
export type CompetencyStatus = 'not_started' | 'in_progress' | 'completed';

export interface LearningTopic {
  id: string;
  trackId: string; // FK -> learningTracks.id
  parentTopicId: string | null; // Supports subtopics cleanly
  title: string;
  categoryLabel: string;
  notes: string;
  status: CompetencyStatus;
  completedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, trackId, parentTopicId, status, [trackId+sortOrder]'`

#### `learningResources` (Entity: `LearningResources`)
```ts
export type ResourceType = 'article' | 'video' | 'documentation' | 'book' | 'lab' | 'other';

export interface LearningResource {
  id: string;
  topicId: string; // FK -> learningTopics.id
  title: string;
  url: string;
  resourceType: ResourceType;
  notes: string;
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, topicId, isCompleted'`

#### `studySessions` (Entity: `StudySessions`)
```ts
export interface StudySession {
  id: string;
  trackId: string; // FK -> learningTracks.id
  topicId: string; // FK -> learningTopics.id
  resourceId: string | null; // Optional FK -> learningResources.id
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  durationMinutes: number; // Positive integer > 0
  description: string;
  notes: string;
  topicMarkedCompleted: boolean; // Explicit user confirmation during log
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, trackId, topicId, date, monthKey, [trackId+date]'`

---

### 3.5 Goals & Milestones

#### `goals` (Entity: `Goals`)
```ts
export type GoalCategory = 'academic' | 'career' | 'financial' | 'personal';
export type GoalStatus = 'active' | 'completed' | 'paused' | 'archived';

export interface Goal {
  id: string;
  title: string;
  category: GoalCategory;
  expectedOutcome: string;
  status: GoalStatus;
  deadlineDate: string | null; // YYYY-MM-DD
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, category, status, deadlineDate'`

#### `milestones` (Entity: `Milestones`)
```ts
export interface Milestone {
  id: string;
  goalId: string; // FK -> goals.id
  title: string;
  description: string;
  targetDate: string | null; // YYYY-MM-DD
  isCompleted: boolean;
  completedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, goalId, isCompleted, [goalId+sortOrder]'`

---

### 3.6 Freedom Planner

#### `freedomPlans` (Entity: `FreedomPlans`)
```ts
export interface FreedomPlan {
  id: string;
  title: string; // e.g. "Post-Graduation Rest Plan"
  plannedRestDays: number; // Integer >= 0
  monthlyEssentialExpenseIdr: number; // Integer >= 0
  additionalCostsIdr: number; // Integer >= 0
  safetyBufferIdr: number; // Integer >= 0

  // Links to live Freedom Fund OR uses scenario override without mutating ledger
  useLiveFreedomFund: boolean;
  manualCurrentFreedomFundIdr: number; // Used when useLiveFreedomFund === false
  reservedAmountIdr: number; // Non-spendable portion of Freedom Fund (>= 0)

  notes: string;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
}
```
- **Dexie Indexes:** `'id, isPrimary, updatedAt'`

---

## 4. Financial Accounting Invariants, Validation & Referential Integrity

### 4.1 Accounting Equations (Enforced in `src/domain/finance/` & `src/domain/freedom/`)

Let:
- $B_0 = \text{UserSettings.startingBalanceIdr}$
- $I_{\text{conf}} = \sum \{\text{tx.amountIdr} \mid \text{tx.type} = \text{'income'} \land \text{tx.incomeStatus} = \text{'confirmed'}\}$ (includes confirmed operating income **and** surplus reconciliation adjustments so cash balance matches reality)
- $E = \sum \{\text{tx.amountIdr} \mid \text{tx.type} = \text{'expense'}\}$ (includes operating expenses **and** shortfall reconciliation adjustments)
- $I_{\text{op}} = \sum \{\text{tx.amountIdr} \mid \text{tx.type} = \text{'income'} \land \text{tx.incomeStatus} = \text{'confirmed'} \land \neg \text{tx.isReconciliation}\}$
- $E_{\text{op}} = \sum \{\text{tx.amountIdr} \mid \text{tx.type} = \text{'expense'} \land \neg \text{tx.isReconciliation}\}$

Then:
1. **Total Recorded Balance (Actual Cash Position):**
   $$\text{TotalBalance} = B_0 + I_{\text{conf}} - E$$
2. **Operating Net Cash Flow (Period $P$, Analytics & Reports):**
   $$\text{OperatingNetCashFlow}(P) = I_{\text{op}}(P) - E_{\text{op}}(P)$$
   *(Reconciliation transactions `isReconciliation === true` are excluded from `OperatingNetCashFlow`, monthly operating income/expense summaries, category breakdowns, income source breakdowns, budget utilization, and Ojol net earnings, and are surfaced in a dedicated **Reconciliation Adjustments** summary/log.)*
3. **Envelope Balance for Envelope $k$:**
   - **Approved Decision A1 — Envelope-Level Expense Tracking:**
     $$\text{EnvelopeBalance}(k) = \sum_{\text{to}=k} \text{alloc.amountIdr} - \sum_{\text{from}=k} \text{alloc.amountIdr} - \sum_{\text{sourceEnvelopeId}=k} \text{tx.amountIdr}$$
     Spending an expense tagged with `sourceEnvelopeId = k` reduces both `TotalBalance` and `EnvelopeBalance(k)` automatically without inflating `Unallocated` or requiring a manual withdrawal transfer.
4. **Unallocated Balance (May Be Negative on Unallocated Shortfall):**
   $$\text{UnallocatedBalance} = \text{TotalBalance} - \sum_{k} \text{EnvelopeBalance}(k)$$
5. **Conservation Invariant (Always Holds):**
   $$\text{UnallocatedBalance} + \sum_{k} \text{EnvelopeBalance}(k) \equiv \text{TotalBalance}$$
6. **Ojol Net Earnings (Period $P$):**
   $$\text{OjolNet}(P) = \sum_{P, \text{source}=\text{Ojol}, \text{confirmed}, \neg \text{reconciliation}} \text{tx.amountIdr} - \sum_{P, \text{type}=\text{'expense'} \land \text{tx.isOjolOperational}=\text{true} \land \neg \text{reconciliation}} \text{tx.amountIdr}$$
   Personal fuel (`expenseCategory = Fuel`, `isOjolOperational = false`) is excluded from Ojol business costs while still appearing in personal/overall expense reports.
7. **Freedom Planner Calculations (`src/domain/freedom/`):**
   - `currentFreedomFundIdr = plan.useLiveFreedomFund ? EnvelopeBalance('freedom') : plan.manualCurrentFreedomFundIdr`
   - **Emergency Fund Exclusion:** Only envelopes with `isSpendableForFreedom === true` (`Freedom Fund`) count; `Emergency Fund` (`isSpendableForFreedom === false`) is **never** included by default.
   - **Reserved Deduction:** `spendableFreedomFundIdr = Math.max(0, currentFreedomFundIdr - plan.reservedAmountIdr)`
   - **Daily Expense & Zero-Expense Guard:**
     - If `monthlyEssentialExpenseIdr > 0`: `dailyExpenseExact = monthlyEssentialExpenseIdr / 30.4375`, `dailyExpenseDisplayIdr = Math.round(dailyExpenseExact)`, `runwayDays = Math.floor((spendableFreedomFundIdr / dailyExpenseExact) * 10) / 10`.
     - If `monthlyEssentialExpenseIdr <= 0`: `dailyExpenseExact = 0`, `dailyExpenseDisplayIdr = 0`, `runwayDays = null` (displayed safely as `"N/A — enter monthly essential expenses"`, never `Infinity` or `NaN`).
   - **Required Fund & Funding Gap (Integer IDR):**
     - `requiredFundIdr = Math.round(dailyExpenseExact * plannedRestDays) + additionalCostsIdr + safetyBufferIdr`
     - `fundingGapIdr = Math.max(0, requiredFundIdr - spendableFreedomFundIdr)`

### 4.2 Financial Envelope, Unallocated Shortfall & Starting Balance Validation Rules

All financial mutations run validation inside the repository layer prior to committing a Dexie transaction:

1. **Internal Transfers (`EnvelopeAllocations`):**
   - `amountIdr` must be a safe positive integer (`> 0`).
   - `fromEnvelopeId !== toEnvelopeId` (cannot transfer `null -> null` or an envelope to itself).
   - Source must have sufficient balance, with direction-specific handling:
     - **Unallocated to envelope** (`fromEnvelopeId === null`, `toEnvelopeId !== null`): requires `UnallocatedBalance >= 0` and `amountIdr <= UnallocatedBalance`. It cannot make Unallocated negative or deepen an existing shortfall.
     - **Envelope to Unallocated** (`fromEnvelopeId !== null`, `toEnvelopeId === null`): requires only `amountIdr <= EnvelopeBalance(fromEnvelopeId)`. It may reduce a negative shortfall partially, eliminate it, or exceed the shortfall and make Unallocated positive. There is no requirement to keep Unallocated negative or exactly zero; the source envelope must remain non-negative.
     - **Envelope to envelope**: requires `amountIdr <= EnvelopeBalance(fromEnvelopeId)`.
   - Transfers do not change Total Recorded Balance. Every transfer must leave envelope balances non-negative and preserve `Unallocated Balance + Sum(Envelope Balances) = Total Recorded Balance`.
2. **Spending from an Envelope vs. Unallocated Shortfall (Approved Decision A1):**
   - **Envelope-Funded Expense (`sourceEnvelopeId = k`, `k !== null`):** Validate `amountIdr <= availableForEdit(k)` (adding back the previous amount if editing that transaction). Expenses exceeding `EnvelopeBalance(k)` are **blocked** with actionable guidance (transfer funds into the envelope first, switch to `Unallocated`, or split the expense), preventing unintended negative envelope balances.
   - **Unallocated Expense Exceeding `UnallocatedBalance` (`sourceEnvelopeId = null`):**
     - *Representation:* Represented as a signed negative integer `UnallocatedBalance < 0` (an **Unallocated Shortfall**), while all envelope balances remain `>= 0` and $\text{UnallocatedBalance} + \sum_k \text{EnvelopeBalance}(k) \equiv \text{TotalBalance}$ remains exact.
     - *Approved Behavior:* **Allow with prominent non-blocking shortfall warning** showing the resulting negative shortfall (`-Rp X`) and suggesting recording missing income, reconciling balance, or withdrawing from an envelope.
     - *Trade-off vs. Strict Block:* Allowing unallocated shortfall preserves honest, frictionless expense entry when a user spends cash before logging income/transfers, whereas a strict block guarantees `UnallocatedBalance >= 0` at the cost of blocking real-world expense recording.
3. **Editing / Deleting Income Transactions:**
   - Deleting, reducing, or reverting (`confirmed -> expected`) a confirmed income transaction checks whether `NewUnallocatedBalance < 0` due to existing envelope allocations; if so, warns clearly and requires either de-allocating envelopes first or confirming the resulting unallocated shortfall.
4. **Envelope Deletion & Archiving:**
   - Default envelopes (`living`, `emergency`, `freedom`, `learning`) cannot be hard-deleted.
   - Any envelope with `EnvelopeBalance(k) !== 0` **cannot** be archived or deleted until its balance is transferred back to `Unallocated` or another envelope (`EnvelopeBalance(k) === 0`).
   - Any envelope referenced by historical `EnvelopeAllocations` or `Transactions` cannot be hard-deleted; it can only be **Archived** (`isArchived = true`) once its balance reaches `0`.
5. **Starting Balance Protection & Balance Reconciliation:**
   - Before any transactions or envelope allocations exist, `startingBalanceIdr` can be edited freely.
   - Once financial records exist, direct edits to `startingBalanceIdr` require an explicit confirmation dialog explaining that opening-balance edits shift all historical balances, are **blocked** if the change would violate `TotalBalance >= Sum(EnvelopeBalances)` (`UnallocatedBalance < 0`), and record `startingBalanceUpdatedAt`.
   - For real-world cash discrepancies discovered later, LifeOS provides an explicit **Balance Reconciliation** action that records a timestamped reconciliation `Transaction` (`isReconciliation: true`, `incomeStatus: 'confirmed'` for positive adjustments or `type: 'expense'` for negative adjustments). This updates `TotalBalance` and `UnallocatedBalance` (or optional `sourceEnvelopeId`) while remaining **excluded from operating income/expense analytics** and reported in a dedicated **Reconciliation Adjustments** section.

### 4.3 Referential Integrity Rules

- **Categories / Income Sources with Existing Records:** Cannot be hard-deleted while referenced by transactions or budgets; offer **Archive** (`isArchived = true`) or **Reassign & Delete** inside a single Dexie transaction.
- **Goals:** Deleting a goal requires confirmation and prompts whether to delete its child `milestones` and unlink (`goalId = null`) any linked `tasks` (never silently deleting completed task history).
- **Routines:** Deactivating (`isActive = false`) stops future virtual projections while keeping historical materialized `Task` rows intact. Deleting a routine unlinks (`routineId = null`) any historical materialized tasks rather than deleting completed records.
- **Learning Tracks / Topics:** Deleting a track/topic requires confirmation and explicitly notifies the user of child topics, resources, and study sessions affected.

---

## 5. Non-Fabricated Default Seed Templates

Initialized only when `userSettings` does not yet exist (with `displayName = ""`, `startingBalanceIdr = 0`, zero transactions, zero budgets, zero study sessions, and zero goals—never fake numbers):

- **Task Categories (8):** `University`, `Internship`, `Final Project`, `IT Infrastructure Learning`, `English Learning`, `Japanese Learning`, `Personal`, `Other`.
- **Income Sources (3):** `KIP`, `Ojol`, `Other income`.
- **Expense Categories (8):** `Food`, `Transportation`, `Fuel`, `Ojol operational expenses`, `Education`, `Internet`, `Personal needs`, `Other`.
- **Financial Envelopes (4, all starting at `0 IDR`):**
  1. `Living Fund` (`slug: 'living'`, `isSpendableForFreedom: false`)
  2. `Emergency Fund` (`slug: 'emergency'`, `isSpendableForFreedom: false`)
  3. `Freedom Fund` (`slug: 'freedom'`, `isSpendableForFreedom: true`)
  4. `Learning Fund` (`slug: 'learning'`, `isSpendableForFreedom: false`)
- **Learning Track (1) & Topics (12):**
  Track: `IT Infrastructure` (`weeklyTargetMinutes: 0` until user sets target) containing the 12 approved roadmap topics from Section 5.4 (`Computer Networking Fundamentals` through `Technical Documentation`), all initialized at `status: 'not_started'`.

---

## 6. Schema Migration & JSON Backup Strategy

### 6.1 Dexie Schema Versioning Rules

1. **Additive-Only Evolution:** Existing `version(n)` definitions remain immutable in `src/db/database.ts`. New schema changes add `this.version(n + 1).stores({...}).upgrade(tx => ...)`.
2. **Zero Data Loss Guarantee:** Every `.upgrade(tx)` function transforms existing rows in place with safe defaults, preserving all user transactions, balances, tasks, sessions, and milestones.
3. **Migration Testing Scope:** Automated tests verify v2 initialization and a populated `v1 -> v2` upgrade using `fake-indexeddb`, including preservation of every record and reference in all 17 stores, source-key assignment, and safe aborts for ambiguous default Ojol identity or duplicate canonical defaults.
4. **v1 History (preserved):** The shipped v1 store definitions and indexes remain unchanged, including `incomeSources: 'id, sortOrder, isArchived'`.
5. **Current v2 Change:** Dexie v2 declares all 17 stores again without dropping or renaming any store. Its only index change is unique `&systemKey` on `incomeSources`. The migration assigns `kip`, `ojol`, and `other_income` only to uniquely matching `isDefault` records by canonical v1 name. It preserves IDs, archive state, display names, transactions, and source references; custom sources are assigned `systemKey: null`. If the original default Ojol row cannot be identified uniquely, the migration aborts atomically with a descriptive error instead of guessing from a custom label.

### 6.2 Standardized JSON Backup Envelope & Recovery Protocol

Export and restore use the **exact same canonical contract** (`LifeOSBackupEnvelope`):

```ts
export interface LifeOSBackupTables {
  userSettings: UserSettings[];
  tasks: Task[];
  taskCategories: TaskCategory[];
  routines: Routine[];
  transactions: Transaction[];
  incomeSources: IncomeSource[];
  expenseCategories: ExpenseCategory[];
  financialEnvelopes: FinancialEnvelope[];
  envelopeAllocations: EnvelopeAllocation[];
  budgets: Budget[];
  learningTracks: LearningTrack[];
  learningTopics: LearningTopic[];
  learningResources: LearningResource[];
  studySessions: StudySession[];
  goals: Goal[];
  milestones: Milestone[];
  freedomPlans: FreedomPlan[];
}

export interface LifeOSBackupEnvelope {
  app: 'LifeOS';
  schemaVersion: number; // Current: 1
  appVersion: string; // e.g., '1.0.0'
  exportedAt: string; // UTC ISO-8601
  recordCounts?: Record<keyof LifeOSBackupTables, number>; // Optional; populated on export, verified if present on import
  tables: LifeOSBackupTables;
}
```

- **Export Pipeline:**
  1. Read all 17 Dexie tables inside a read-only Dexie transaction.
  2. Build `LifeOSBackupEnvelope` with `schemaVersion: 1`, `appVersion`, `exportedAt`, `recordCounts`, and `tables`.
  3. After the snapshot is complete, update `UserSettings.lastBackupAt` and `lastBackupRecordCount` in a separate readwrite Dexie transaction.
  4. Trigger the local JSON download. Export does not use an atomic readwrite transaction for its snapshot.
- **Import Pipeline:**
  1. Parse JSON -> verify `app === 'LifeOS'`, `typeof appVersion === 'string'`, valid `exportedAt`, and `Number.isInteger(schemaVersion) && schemaVersion >= 1 && schemaVersion <= CURRENT_SCHEMA_VERSION`.
  2. Validate all 17 keys exist inside `tables` as arrays, validate required fields and integer IDR constraints (`validateBackupPayload`), and if `recordCounts` is present, verify every count matches `tables[key].length`.
  3. If `schemaVersion < CURRENT_SCHEMA_VERSION`, run pure sequential upgraders (`migrateBackupPayload`) in memory before touching IndexedDB.
  4. Prompt explicit confirmation dialog warning that restore overwrites current local data (offering a pre-restore export button).
  5. Only after validation, migration, and confirmation, run `db.transaction('rw', db.tables, async () => { ...clear & bulkPut... })` atomically so any error rolls back cleanly, then re-sync `localStorage` UI theme mirror from the restored `userSettings`.

