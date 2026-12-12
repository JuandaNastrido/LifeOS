# LifeOS — Implementation Roadmap

Development proceeds sequentially through **9 independently reviewable milestones (Milestones 0–8)**. No application modules are built simultaneously before their prerequisite foundation is verified and approved.

---

## Milestone Dependency Flow

```mermaid
flowchart LR
    M0["M0: Planning & Architecture"] --> M1["M1: Shell, Tokens, DB & Settings"]
    M1 --> M2["M2: Planning & Tasks"]
    M1 --> M3["M3: Financial Management"]
    M1 --> M4["M4: Learning & Career"]
    M2 --> M5["M5: Goals & Milestones"]
    M3 --> M6["M6: Freedom Planner"]
    M2 --> M7["M7: Overview Dashboard"]
    M3 --> M7
    M4 --> M7
    M5 --> M7
    M6 --> M7
    M7 --> M8["M8: Backup, PWA Offline, E2E & Release"]
```

---

## Mandatory Milestone Protocol (Per Section 11)

Every milestone **must** produce:
1. Pre-implementation plan & affected file list.
2. Test strategy executed alongside implementation.
3. Clean implementation passing TypeScript typecheck, lint, unit/integration tests, and production build.
4. Verification report (including Playwright screenshots for UI milestones at `1440px`, `1024px`, and `390px`).
5. Summary of changes & known limitations.
6. **Human Review Gate** before starting the next major milestone.

---

## Milestone 0 — Planning and Architecture Foundation *(Current Milestone)*
- **Scope:** Authoritative planning documents only; zero application source code.
- **Deliverables:** `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `DESIGN_SYSTEM.md`, `IMPLEMENTATION_ROADMAP.md`, `TESTING_STRATEGY.md`, `AGENTS.md`.
- **Exit Gate:** Human review and approval of the finalized foundation documents, architecture, and schema invariants. Product decisions A1, B1, C1, and D1 are already approved and are implementation requirements; they do not require reconfirmation.

---

## Milestone 1 — Design Foundation, Application Shell, Dexie Setup & Settings
- **Depends On:** M0 approval of the finalized foundation documents.
- **Scope:**
  - Initialize Vite + React + TypeScript + Tailwind CSS + shadcn/ui + Lucide + local `@fontsource` fonts (`Inter`).
  - Implement Warm Minimalist Light & Dark CSS tokens (`src/styles/globals.css`) and theme switcher (`light | dark | system`).
  - Implement responsive `AppShell` (desktop `240px` sidebar, laptop `1024px` layout, mobile `390px` bottom/drawer nav) with lazy routes for all 6 modules + Settings (placeholder views for M2–M7).
  - Initialize Dexie (`lifeos_db` v1) with all 17 table schemas, indexes, non-fabricated default seeders, and the approved C1 skippable 3-step onboarding. Blank `displayName` is stored as `""`; **"Skip Setup (Use Defaults)"** still seeds structural defaults at `0 IDR` without fabricated activity.
  - Build Settings with IndexedDB (`userSettings`) as authoritative source and `localStorage` (`lifeos.ui.theme`, `lifeos.ui.sidebarCollapsed`) as the synchronized pre-paint UI mirror. General preferences include `dailyActiveStartMinutes = 300` (05:00) and `dailyActiveEndMinutes = 1320` (22:00), both user-configurable, alongside `displayName`, `dateFormat`, `locale`, and `weekStartsOn`; also include Appearance and About settings.
- **Verification:** `tsc --noEmit`, `vite build`, Dexie `v1` seed & Settings sync Vitest tests, Playwright viewport check (`1440`, `1024`, `390`) with zero horizontal overflow and zero console errors.

---

## Milestone 2 — Planning and Task Management
- **Depends On:** M1 (uses the configurable `UserSettings` Daily Active Window, defaulting to 05:00–22:00, and `weekStartsOn`).
- **Scope:**
  - Pure `domain/planning/`: task filtering, 5 activity types (`fixed_commitment`, `flexible_task`, `learning`, `personal`, `rest_leisure`), **virtual routine projection** in memory + **lazy per-occurrence materialization** (completion, deferral/reschedule, skip/`cancelled`, single-occurrence overrides) without duplicate DB writes, and weekly/daily scheduled vs completed vs target vs unallocated time calculation.
  - Task CRUD (`inbox`, `planned`, `in_progress`, `completed`, `deferred`, `cancelled`), priority, category assignment, deadline, estimated & actual duration, optional `goalId` link (nullable until M5 UI).
  - Editable `TaskCategories` (8 defaults, archive/reassign protection).
  - `Routines` CRUD with configurable recurrence & min/desired weekly hours (deactivation preserves materialized task history).
  - Views: Daily view, Weekly view, Calendar view, Task list, Unscheduled Inbox.
- **Verification:** Unit tests for time math & virtual routine projection (completion/deferral/skip/override without duplicates); `fake-indexeddb` uniqueness test on `&[routineId+occurrenceDate]`; RTL task/routine form tests; Playwright Planning flow & reload persistence.

---

## Milestone 3 — Financial Management
- **Depends On:** M1 (uses `UserSettings.startingBalanceIdr`).
- **Scope:**
  - Pure `domain/finance/`: integer IDR ledger calculations, starting balance isolation, confirmed vs expected income separation, internal `EnvelopeAllocation` conservation invariant (`TotalBalance === Unallocated + Sum(Envelopes)`), approved A1 envelope-funded expenses via optional `sourceEnvelopeId` plus non-blocking Unallocated shortfall warning, **Ojol net earnings** (`Confirmed Ojol Income - Ojol-tagged Expenses` using `isOjolOperational` so personal fuel is excluded), **Balance Reconciliation** (`isReconciliation: true` adjusts recorded balance while excluded from operating analytics and shown in dedicated reporting), and monthly budget utilization.
  - Pre-mutation validation rules: reject transfers/envelope-expenses causing negative envelope balances, show shortfall warning when unallocated expenses exceed `UnallocatedBalance`, block archiving/deleting envelopes with non-zero balance, guard income reductions/deletions against unintended negative `Unallocated`, protect historical Starting Balance behind confirmation + offer explicit Balance Reconciliation action.
  - Income & Expense Transaction CRUD, 1-click "Confirm Expected Income", `Fuel` personal vs Ojol operational toggle, search & filters.
  - Editable `IncomeSources` (KIP, Ojol, Other) and `ExpenseCategories` (including Fuel & Ojol operational expenses).
  - 4 default `FinancialEnvelopes` (Living, Emergency, Freedom, Learning) + custom envelopes + internal transfer modal.
  - Monthly Budgets by category + "Copy from previous month" + Recharts monthly cashflow & category breakdown.
- **Verification:** 100% branch coverage unit tests on `domain/finance/` (including Ojol `isOjolOperational`, Balance Reconciliation isolation/reporting, and Unallocated shortfall math); `fake-indexeddb` ledger, validation, and transfer tests; RTL CurrencyInput & transaction tests; Playwright Finance E2E verification.

---

## Milestone 4 — Learning and Career Development
- **Depends On:** M1.
- **Scope:**
  - Pure `domain/learning/`: study hour totals (weekly/all-time), weekly target progress, explicit competency counts (no arbitrary automatic percentages).
  - `LearningTracks` CRUD + pre-seeded editable **IT Infrastructure** track with the 12 approved roadmap topics.
  - `LearningTopics` & subtopics (`parentTopicId`), notes, explicit competency status (`not_started | in_progress | completed`).
  - `LearningResources` CRUD attached to topics.
  - `StudySessions` logger (topic, date, duration, description, notes, optional resource, optional mark topic completed).
- **Verification:** Unit tests for study duration & competency calculation; persistence tests for track/topic/session cascade rules; Playwright Learning flow & reload persistence.

---

## Milestone 5 — Goals and Milestones
- **Depends On:** M1, M2 (reads linked tasks by `goalId`).
- **Scope:**
  - Pure `domain/goals/`: milestone-derived goal progress (`completed / total`, explicit `"No milestones defined"` when empty) and goal history timeline.
  - `Goals` CRUD (`academic`, `career`, `financial`, `personal`), expected outcome, optional deadline.
  - `Milestones` CRUD & completion toggling.
  - Linked `Tasks` section inside Goal detail (displays linked tasks from M2 and lets user link/create tasks for the goal).
- **Verification:** Unit tests for milestone progress & zero-milestone edge case; Dexie integrity test for deleting goals without silently destroying completed task history; Playwright Goals E2E.

---

## Milestone 6 — Freedom Planner
- **Depends On:** M1, M3 (reads the live `Freedom Fund` envelope balance under approved decision D1 & optional essential expense baseline).
- **Scope:**
  - Pure `domain/freedom/`: exact formulas (`Daily Expense = Monthly Essential / 30.4375`, `Required Fund`, `Funding Gap = MAX(0, ...)`, `Runway Days = Spendable / Daily Expense`), **reserved-fund deduction** (`spendable = max(0, current - reservedAmountIdr)`), **zero-expense safety** (`runwayDays = null` instead of `Infinity`/`NaN`), **exact IDR rounding** (`Math.round` on IDR outputs, conservative `Math.floor` 1-decimal on `runwayDays`), and strict **Emergency Fund exclusion** (`isSpendableForFreedom === false`).
  - Freedom Planner UI: scenario inputs (planned rest days, monthly essential expenses, additional costs, safety buffer), live Freedom Fund minus reserved amount by default, and a non-destructive what-if override per approved decision D1; include transparent formulas, non-coercive guidance, funding progress, and saved `FreedomPlans` CRUD.
- **Verification:** 100% branch coverage unit tests on `domain/freedom/` covering `30.4375`, reserved deduction, IDR rounding, zero expenses, negative/large values, and Emergency Fund exclusion; Playwright Freedom Planner E2E.

---

## Milestone 7 — Overview Dashboard Integration
- **Depends On:** M2, M3, M4, M5, M6.
- **Scope:**
  - Compose all 5 required Overview sections strictly from real IndexedDB records (zero fabricated fallback stats):
    1. Today's Overview (date, personalized/neutral greeting, today's activities/tasks, upcoming deadlines, remaining unscheduled time).
    2. Weekly Overview (completed/pending tasks, weekly progress, scheduled learning hours, remaining weekly learning target).
    3. Financial Overview (actual available balance, monthly confirmed income, monthly expenses, Living/Emergency/Freedom Fund balances).
    4. Career & Learning Overview (active track, active topics, recent study sessions, next topics/milestones).
    5. Personal Goals (active goals, upcoming milestones, milestone-based progress).
  - Section visibility customization (`UserSettings.visibleDashboardSections`) and helpful empty states linking to each module.
- **Verification:** Integration tests verifying dashboard accurately updates when records change in M2–M6; Playwright dashboard tests at `1440px`, `1024px`, `390px`.

---

## Milestone 8 — Backup, Offline Support, Full E2E Suite & Release Verification
- **Depends On:** M7.
- **Scope:**
  - Implement JSON Backup Export & Import using the standardized `LifeOSBackupEnvelope` contract (`app`, `schemaVersion`, `appVersion`, `exportedAt`, optional `recordCounts`, `tables`): export reads all tables in a read-only transaction, builds the snapshot, then updates `lastBackupAt`/`lastBackupRecordCount` in a separate readwrite transaction; import validates and migrates before touching IndexedDB, then restores all tables in one atomic `rw` transaction and re-syncs the `localStorage` UI theme mirror.
  - Implement Clear All Data with explicit typed/checkbox confirmation + browser storage loss warning + resets `localStorage` UI mirror.
  - Configure `vite-plugin-pwa` Workbox precaching (`registerType: 'prompt'`) and offline readiness verification.
  - Run complete automated test suite (Vitest unit + `fake-indexeddb` `v1` persistence/backup tests + RTL + Playwright full-app responsive & offline E2E suite).
  - Audit browser console (`0` critical errors), production build (`npm run build`), and all 19 MVP Acceptance Criteria.
- **Verification:** Full test suite green, Playwright offline test (`setOffline(true)`) passing all 6 modules, final release walkthrough with screenshots across all viewports.
