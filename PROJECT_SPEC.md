# LifeOS — Product Specification & Resolved Planning Baseline

**Version:** 1.0  
**Product Name:** LifeOS  
**Product Type:** Personal Life Management System  
**Platform:** Responsive Web Application  
**Architecture:** Single-user, Local-first  
**Development Status:** Planning Phase (Milestone 0)

> **Authority Notice:** Sections 1–12 preserve the approved **LifeOS — Product Specification (Version 1.0)** verbatim in intent and requirements. Section 13 records planning-phase gap analysis and resolved implementation decisions. Product Owner decisions A1, B1, C1, and D1 are final and require no further confirmation before implementation.

---

# 1. PRODUCT VISION

## 1.1 Overview

LifeOS is a personal life management system designed to help a university student manage everyday responsibilities, finances, education, career development, and personal time.

It is intended to be a unified workspace where the user can understand their current situation, plan activities, track progress, manage money, and establish realistic long-term goals.

The main philosophy is:

> "Work towards meaningful goals, build financial stability, and create more freedom to enjoy life."

LifeOS is not intended to maximize productivity at all costs. Its purpose is to help the user achieve a sustainable balance between work, learning, financial stability, and personal life.

## 1.2 Target User Context

The initial user is a university student approaching the final stage of their studies.

Current circumstances:

- Has remaining university assignments.
- Has internship reports and administrative responsibilities.
- Receives financial support through KIP.
- Earns additional income through online motorcycle taxi work (ojol).
- Has limited and irregular financial resources.
- Wants to develop professional skills in IT Infrastructure.
- Wants to become financially independent.
- Wants to allocate money for planned periods of rest.
- Wants to maintain a healthy balance between responsibilities and personal time.

These circumstances should influence the default onboarding suggestions and initial learning roadmap. However, users must be able to customize their categories, schedules, financial assumptions, and goals.

---

# 2. PRODUCT DESIGN PHILOSOPHY

The application must follow these principles:

### 2.1 Clarity Over Complexity

Important information should be immediately understandable. Avoid unnecessary dashboards, excessive statistics, and complicated workflows.

### 2.2 Progress Over Perfection

The application must support realistic progress. Do not create punitive streaks, guilt-inducing notifications, or productivity scores that imply the user is failing when taking breaks.

### 2.3 Work-Life Balance

Free time is an important part of the system. The application must recognize unallocated time as legitimate free time rather than automatically treating it as unused productivity capacity.

### 2.4 Financial Transparency

Every financial calculation must be understandable and traceable. Never invent financial figures or assume a financial transaction has occurred.

### 2.5 Privacy and Data Ownership

All personal data must remain locally stored on the user's device. No mandatory accounts or cloud infrastructure.

### 2.6 Sustainable Development

The application must be easy to maintain, extend, and improve without rewriting its entire architecture.

---

# 3. VISUAL IDENTITY AND UX

## 3.1 Visual Direction

Theme: **Warm Minimalist**.

The interface should feel:
- Calm
- Clean
- Modern
- Comfortable
- Professional
- Uncluttered

Suggested colors (formalized in [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md)):
- Background: warm off-white
- Main surfaces: white
- Secondary surfaces: warm light gray
- Primary text: charcoal
- Secondary text: muted gray
- Primary accent: sage green
- Secondary accent: muted terracotta
- Warning: soft amber
- Error: muted red

Avoid:
- Excessive gradients
- Excessive shadows
- Too many colorful cards
- Overly decorative components
- Excessive animations
- Large unnecessary statistics
- Dense information layouts

## 3.2 Typography

Preferred fonts:
- `Inter`
- `Geist`

Use clear typography hierarchy and readable financial figures.

## 3.3 Layout

Desktop:
- Persistent left sidebar
- Main content area
- Clear page headings
- Balanced use of whitespace

Mobile:
- Responsive navigation
- Mobile-friendly forms
- Readable tables and financial records
- No horizontal overflow

Target viewports:
- Desktop: `1440px`
- Laptop: `1024px`
- Mobile: `390px`

## 3.4 Interaction Design

- Consistent buttons and form controls
- Clear success and error feedback
- Confirmation before destructive operations
- Helpful empty states
- Useful keyboard navigation
- Accessible form labels
- Visible focus indicators

---

# 4. APPLICATION INFORMATION ARCHITECTURE

LifeOS consists of six primary modules:

1. **Overview**
2. **Planning**
3. **Finance**
4. **Learning**
5. **Goals**
6. **Freedom**

**Settings and Data Management** must also be accessible.

Each module must have a clearly defined responsibility. Modules should share relevant information without duplicating business logic.

---

# 5. MODULE SPECIFICATIONS

## 5.1 OVERVIEW DASHBOARD

**Purpose:** Provide a comprehensive but uncluttered summary of the user's current situation.

The dashboard must answer:
1. What should I focus on today?
2. What responsibilities are outstanding?
3. How is my financial situation?
4. How much progress have I made?
5. What should I pay attention to next?

### Required Sections

- **Today's Overview:** Current date, personalized greeting, today's activities, today's scheduled tasks, upcoming deadlines, remaining unscheduled time.
- **Weekly Overview:** Completed tasks, pending tasks, weekly progress, scheduled learning hours, remaining weekly learning target.
- **Financial Overview:** Actual available balance, monthly income, monthly expenses, Living Fund, Emergency Fund, Freedom Fund.
- **Career and Learning Overview:** Current learning track, active topics, recent study sessions, next learning milestones.
- **Personal Goals:** Active goals, upcoming milestones, overall goal progress.

### Dashboard Rules

- Never display fabricated information.
- Never calculate progress without underlying records.
- Prioritize important and actionable information.
- Support empty states.
- Allow the user to customize or hide optional dashboard sections.

---

## 5.2 PLANNING AND TASK MANAGEMENT

**Purpose:** Manage academic responsibilities, internship activities, personal responsibilities, and leisure activities.

### Task Management

Features:
- Create, edit, delete, complete, and defer tasks
- Assign categories, set priorities, add descriptions
- Set deadlines, set estimated duration, record actual duration
- Schedule tasks, link tasks to goals
- Filter and search tasks

### Task Statuses

- `Inbox`
- `Planned`
- `In Progress`
- `Completed`
- `Deferred`
- `Cancelled`

### Task Categories (Default, Editable)

- University
- Internship
- Final Project
- IT Infrastructure Learning
- English Learning
- Japanese Learning
- Personal
- Other

### Planning Views

- Daily view
- Weekly view
- Calendar view
- Task list
- Unscheduled task inbox

### Time Management

Differentiate:
1. Fixed commitments
2. Flexible tasks
3. Learning activities
4. Personal activities
5. Rest and leisure

Allow users to define minimum and desired weekly hours for recurring activities.

The system should calculate:
- Scheduled hours
- Completed hours
- Remaining target hours
- Unallocated time

Do not automatically fill all available time. Free time must remain visible and respected.

### Routines

Support recurring activities such as weekly running, daily learning, regular work activities, and weekly planning. Allow configurable recurrence patterns. Do not force recurring activities into every day.

---

## 5.3 FINANCIAL MANAGEMENT

**Purpose:** Provide a clear financial overview and help the user allocate money responsibly.

- **Default currency:** `IDR`
- **Default locale:** `id-ID`

### Income Sources (Default, Customizable)

- KIP
- Ojol
- Other income

Distinguish:
- **Confirmed income**
- **Expected income**

Expected income must never be included in the actual available balance.

### Expense Categories (Default, Editable)

- Food
- Transportation
- Fuel
- Ojol operational expenses
- Education
- Internet
- Personal needs
- Other

### Transaction Management

- Create, edit, and delete income and expense transactions
- View transaction history, filter, and search
- Monthly financial reports
- Category breakdown and income source breakdown

### Initial Balance

Allow users to enter their existing starting balance during onboarding. Starting balance must be recorded explicitly and must not be counted as new income.

### Financial Envelopes

Default allocations:
1. Living Fund
2. Emergency Fund
3. Freedom Fund
4. Learning Fund

Envelope allocations are internal transfers and must not count as expenses or additional income.

Users must be able to view:
- Total recorded balance
- Unallocated balance
- Individual envelope balances
- Total income
- Total expenses
- Net cash flow

Avoid double counting.

### Financial Budgeting

- Monthly budget
- Budget by category
- Expense monitoring
- Budget utilization
- Savings targets
- Historical financial summaries

### Financial Integrity

- All currency calculations must use integer Rupiah values wherever practical.
- Do not rely on imprecise floating-point calculations for money.
- Every balance and financial report must be traceable to the underlying records.
- The financial data model must distinguish actual cash flow from internal allocation.

---

## 5.4 LEARNING AND CAREER DEVELOPMENT

**Purpose:** Help users develop professional competencies in an organized and measurable way.

**Primary career direction:** IT Infrastructure.

### Initial Learning Roadmap (Default, Editable)

1. Computer Networking Fundamentals
2. TCP/IP and Subnetting
3. Linux Administration
4. Virtualization
5. Web Server Administration
6. Docker and Container Fundamentals
7. iSulad and openEuler
8. System Monitoring
9. Performance Testing
10. Infrastructure Troubleshooting
11. Scripting and Automation
12. Technical Documentation

### Learning Features

- Learning tracks, categories, topics, and subtopics
- Learning resources and personal notes
- Study sessions and study duration
- Weekly learning targets
- Competency tracking and learning milestones

### Study Session Logging

Record: learning topic, date, duration, description, notes, resource used, completion status.

### Learning Progress

Progress must be derived from actual recorded activity and explicitly completed competencies. Do not generate arbitrary automatic progress percentages. Users should be able to edit learning roadmaps and create their own tracks.

---

## 5.5 GOALS AND MILESTONES

**Purpose:** Connect long-term ambitions with measurable actions.

### Goal Categories

- Academic
- Career
- Financial
- Personal

### Goal Features

- Create, edit, and delete goals
- Define expected outcomes and optional deadlines
- Create milestones and track progress
- Link relevant tasks
- View goal history

Goal progress must be calculated from meaningful and recorded milestones rather than arbitrary values.

---

## 5.6 FREEDOM PLANNER

**Purpose:** Help the user estimate how much money is needed to take planned periods of rest without compromising essential financial responsibilities.

### Required Inputs

- Planned rest duration (days)
- Essential monthly expenses (IDR)
- Additional planned expenses (IDR)
- Safety buffer (IDR)
- Current Freedom Fund (IDR)
- Amount of Freedom Fund that is actually available to spend (IDR)

### Required Calculations

- **Average daily essential expense:**
  `Daily Expense = Monthly Essential Expense / 30.4375`
- **Required Freedom Fund:**
  `Required Fund = (Daily Expense × Planned Rest Days) + Additional Costs + Safety Buffer`
- **Funding Gap:**
  `Funding Gap = MAX(0, Required Fund - Available Freedom Fund)`
- **Estimated Runway:**
  `Runway Days = Spendable Freedom Fund / Daily Expense`

Handle zero expenses and invalid inputs safely. Clearly explain all assumptions and formulas.

### Results

Display: target freedom fund, current available freedom fund, funding gap, estimated rest duration, estimated financial runway, funding progress, and important financial assumptions.

### Important Rules

- Never automatically advise stopping income-generating activities.
- Do not count emergency funds as spendable freedom money.
- Clearly distinguish total savings and spendable savings.
- Make all calculations transparent.
- Let users adjust planned rest durations and expenses.
- Freedom Planner is an estimation tool, not a guarantee of future financial conditions.

---

# 6. TECHNICAL ARCHITECTURE

## 6.1 Approved Technology Stack

- **Frontend:** React, Vite, TypeScript
- **Styling:** Tailwind CSS, shadcn/ui
- **Icons:** Lucide
- **Database:** IndexedDB via Dexie.js
- **Visualization:** Recharts
- **Date Utilities:** date-fns
- **Testing:** Vitest, React Testing Library, Playwright

## 6.2 Storage

All application data must be stored locally. No backend, no mandatory account, no cloud database, no external data synchronization. Use IndexedDB through Dexie.js. Avoid storing substantial application records in `localStorage` (permitted only for small non-critical UI preferences).

## 6.3 Offline Support

Support offline use after the first successful application load using an appropriate PWA and service worker strategy. Cache the application shell and required static assets. Core features must not depend on internet connectivity.

## 6.4 Database Entities

Required entities:
`UserSettings`, `Tasks`, `TaskCategories`, `Routines`, `Transactions`, `IncomeSources`, `ExpenseCategories`, `FinancialEnvelopes`, `EnvelopeAllocations`, `Budgets`, `LearningTracks`, `LearningTopics`, `LearningResources`, `StudySessions`, `Goals`, `Milestones`, `FreedomPlans`.

## 6.5 Data Protection

Implement automatic local persistence, JSON backup export, JSON backup import, schema versioning, import validation, restore confirmation, and destructive action confirmation. Clearly warn that clearing browser storage or losing the device may result in data loss if no backup exists. Never transmit personal information to external services.

---

# 7. DATA MODEL AND BUSINESS LOGIC REQUIREMENTS

- **Financial Consistency:** Starting balance is not income; internal transfers are not expenses; envelope allocation is not new income; expected income is not actual income; Ojol operational costs must be accounted for; balance calculations must avoid double counting.
- **Time Management:** Fixed commitments distinguishable from flexible activities; completed tasks retain completion records; unscheduled time not treated as missing productivity; recurring tasks must not generate unwanted duplicates.
- **Progress Tracking:** Learning progress based on recorded learning; goal progress based on defined milestones; dashboard values reflect underlying data.
- **Data Migration:** Database upgrades must preserve existing records and never discard user data.

---

# 8. SETTINGS AND DATA MANAGEMENT

Provide a Settings page with:
- **General:** Application preferences, date format, currency display, start of the week, theme preference.
- **Appearance:** Light mode, Dark mode, System theme (Warm Minimalist remains default).
- **Data Management:** Export JSON backup, Import JSON backup, view last backup information, clear application data with explicit confirmation.
- **About:** Application name, application version, storage information, privacy explanation.

---

# 9. MVP ACCEPTANCE CRITERIA

1. All six modules are accessible.
2. Interface follows Warm Minimalist design direction.
3. Desktop and mobile layouts work correctly.
4. Tasks can be created, updated, completed, and deleted.
5. Tasks can be scheduled and categorized.
6. Learning activities can be recorded.
7. Learning progress reflects real records.
8. Goals and milestones can be managed.
9. Income and expenses can be recorded.
10. Internal transfers do not distort financial calculations.
11. Financial envelope balances are consistent.
12. Freedom Planner produces correct results.
13. Data remains available after refreshing and reopening the application.
14. JSON export and import work correctly.
15. Core functionality works offline.
16. Automated tests cover critical financial calculations.
17. No permanent fabricated financial data is present.
18. Browser console has no unresolved critical errors.
19. Production build succeeds.

---

# 10. OUT OF SCOPE

Explicitly excluded from MVP: user registration, multiple accounts, cloud synchronization, backend API, social features, public sharing, AI chatbot, paid subscriptions, investment portfolio management, external banking integration, complex notification infrastructure, multi-user collaboration.

---

# 11. DEVELOPMENT APPROACH

Development proceeds through independently reviewable milestones (M0–M8), requiring human review before proceeding to the next major milestone.

---

# 12. FINAL PRODUCT SUCCESS CRITERIA

LifeOS succeeds when its user can understand:
1. What needs attention today?
2. Which responsibilities remain unfinished?
3. How much money is actually available?
4. Where does the money go?
5. How much can be allocated to savings?
6. What professional skills are being developed?
7. Which goals are progressing?
8. How much money is needed for planned rest?
9. How much time is available for work, study, and leisure?

**Final Product Principle:** LifeOS is built to help the user take control of life, not to make life revolve around the application.

---

# 13. PLANNING ANALYSIS — GAPS, RESOLVED DEFAULTS & APPROVED DECISIONS

This section documents underspecified areas identified during Milestone 0 planning. Straightforward technical resolutions and Product Owner-approved decisions are recorded as final implementation requirements. Unselected alternatives are retained only to document the considered trade-offs.

## 13.1 Straightforward Implementation Resolutions

| Gap Identified | Resolution | Rationale |
| :--- | :--- | :--- |
| **Personalized greeting source** | Add optional `displayName: string` to `UserSettings` (persisted as `""` when not provided). | If blank (`""`), render a neutral time-of-day greeting (`"Good morning"` / `"Good afternoon"` / `"Good evening"`) without inventing a placeholder name. |
| **Ojol operational expense tracking** | Standard expense `Transactions` with `isOjolOperational: boolean \| null` (`true` for `Ojol operational expenses` and Ojol-allocated `Fuel`; `false` for personal `Fuel`) + derived `Ojol Net Summary` (`Confirmed Ojol Income - Ojol-tagged Expenses`). | Separates personal fuel from Ojol business costs cleanly without adding out-of-scope mileage/trip logs (Section 2.1 & Section 7). |
| **Balance reconciliation adjustments** | Explicit Balance Reconciliation `Transaction` (`isReconciliation: true`) excluded from ordinary operating income/expense analytics and reported in a dedicated Reconciliation Adjustments section. | Adjusts actual recorded balance honestly without rewriting historical starting balance or distorting earned income / category spending. |
| **Budget period & rollover** | Monthly budgets keyed by `(monthKey: 'YYYY-MM', categoryId)` with a manual "Copy budgets from previous month" action and no automatic hidden rollover. | Keeps monthly expense monitoring transparent and prevents distorting cash flow or envelope balances. |
| **Goals without milestones** | When `milestones.length === 0`, display `"No milestones defined"` rather than `0%` or an arbitrary percentage. | Complies with Section 5.5 ("calculated from meaningful and recorded milestones"). |
| **Freedom Planner zero-expense guard** | If `monthlyEssentialExpenseIdr <= 0`, `dailyExpense = 0` and `runwayDays = null`, displaying `"Enter monthly essential expenses to estimate runway"`. | Prevents `Infinity` / `NaN` division-by-zero errors (Section 5.6). |
| **Freedom Planner IDR rounding** | Keep `dailyExpense = monthlyEssentialExpenseIdr / 30.4375` exact during multiplication, then `Math.round(...)` final IDR outputs (`requiredFundIdr`, `fundingGapIdr`). Display `runwayDays` floored conservatively to 1 decimal place (`Math.floor(runway * 10) / 10`). | Balances formula accuracy with integer IDR presentation (Section 5.3 & 5.6). |
| **Warm Minimalist Dark Mode** | Define a WCAG AA-verified warm-stone dark palette in [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) for Dark/System theme modes (Section 8) while keeping Warm Minimalist Light as default. | Satisfies both Section 3.1 and Section 8 without harsh pure-black high-glare screens. |
| **Backup schema compatibility** | Standardize export & import on `LifeOSBackupEnvelope` (`app`, `schemaVersion`, `appVersion`, `exportedAt`, optional `recordCounts`, `tables`). Import runs validation + sequential pure schema upgraders (when `schemaVersion > 1` exists) before atomic Dexie restore. | Guarantees Section 6.5 & Section 7 non-destructive upgrade compliance. |

## 13.2 Approved Product Decisions (Selected Options & Trade-offs)

### Decision A: How Expenses Affect Financial Envelopes vs. Unallocated Balance

The approved decision specifies how expenses affect envelopes and unallocated cash while preserving the required balance conservation invariant.

- **Approved Decision A1 — Optional Funding Envelope on Expenses (`sourceEnvelopeId: string | null`) + Unallocated Shortfall Warning**
  - *How it works:* By default, an expense deducts from `Unallocated` (`sourceEnvelopeId = null`). The user may optionally select an active funding envelope (e.g., `Living Fund` or `Learning Fund`), reducing both `Total Balance` and that envelope's balance (strictly validated so envelopes cannot go negative). If an unallocated expense exceeds `Unallocated Balance`, `Unallocated Balance` becomes a negative shortfall (`< 0`, preserving `Unallocated + Sum(Envelopes) === Total Balance`) and displays a non-blocking shortfall warning with guidance to log missing income, reconcile balance, or withdraw from an envelope.
  - **Envelope transfer rules:** A transfer from Unallocated to an envelope cannot exceed the current Unallocated Balance or make it negative. A transfer from an envelope to Unallocated may use up to the full source envelope balance, even if that exceeds the negative Unallocated shortfall and makes Unallocated positive. There is no requirement to leave Unallocated negative or exactly zero. The source envelope must remain non-negative; transfers do not change Total Recorded Balance and preserve `Unallocated Balance + Sum(Envelope Balances) = Total Recorded Balance`.
  - *Trade-off:* (+) Keeps `Total Balance === Unallocated + Sum(Envelopes)` accurate when spending envelope money without manual withdrawal transfers, while allowing honest real-time expense logging even if cash-in wasn't recorded first. (-) Adds one optional dropdown to the expense form and requires clear shortfall UI treatment.
- **Not selected — A2: Expenses Always Deduct from Unallocated Only (with Optional Strict Non-Negative Block)**
  - *How it works:* Envelopes act purely as manual savings pots adjusted only by `EnvelopeAllocations`.
  - *Trade-off:* (+) Simpler expense form. (-) Spending money already allocated to `Living Fund` drives `Unallocated` negative (or gets blocked) unless the user manually performs a withdrawal transfer first.

### Decision B: Calculating "Remaining Unscheduled / Unallocated Time"

Today's Overview and Weekly Time Management require calculating `Remaining unscheduled time` and `Unallocated time` while recognizing rest/leisure as legitimate free time.

- **Approved Decision B1 — Configurable Daily Active Window in `UserSettings`**
  - *How it works:* User configures `dailyActiveStartMinutes` (default `300` = `05:00`) and `dailyActiveEndMinutes` (default `1320` = `22:00`, i.e. 17h/day, 119h/week). `Unallocated Time = max(0, Active Window - Scheduled Activities)`.
  - *Trade-off:* (+) Produces deterministic, honest numbers grounded in user settings and explicitly labels unallocated hours as free/buffer time. (-) Requires two simple time fields in Settings.
- **Not selected — B2: Full 24-Hour Day Baseline**
  - *How it works:* Always subtract scheduled minutes from `24h/day` (`168h/week`).
  - *Trade-off:* (+) Zero settings required. (-) Overstates "available unallocated time" by including ~8 hours of sleep every day unless the user logs sleep as a recurring commitment.

### Decision C: First-Launch Onboarding Flow

The spec mentions onboarding suggestions, initial learning roadmap, entering Starting Balance during onboarding, and never showing fabricated financial data.

- **Approved Decision C1 — Brief, Skippable 3-Step First-Run Setup**
  - *How it works:* On empty DB, show a calm welcome card: (1) Optional `displayName` (stored as `""` if blank) & Active Window (`dailyActiveStartMinutes`/`dailyActiveEndMinutes`), (2) Optional Starting Balance in IDR (`0` if skipped), (3) Confirm structural defaults (categories, 4 envelopes at `0 IDR`, and the 12-topic IT Infrastructure roadmap at `not_started`). User can click **"Skip Setup (Use Defaults)"** at any point—which still seeds those structural defaults at `0 IDR` (no fabricated transactions, goals, tasks, or study hours) and marks `onboardingCompleted = true`.
  - *Trade-off:* (+) Naturally captures Starting Balance and greeting name before transactions are entered. (-) Adds one small onboarding gate on first-ever visit.
- **Not selected — C2: Direct-to-Dashboard with Seeded Templates + Setup Banner**
  - *How it works:* Immediately seed structural defaults, open Overview directly, and show a dismissible banner to enter Starting Balance.
  - *Trade-off:* (+) Zero friction on first load. (-) User may log income before remembering to enter Starting Balance.

### Decision D: Freedom Planner "Current Freedom Fund" vs. "Available to Spend"

The spec lists both `Current Freedom Fund` and `Amount of Freedom Fund that is actually available to spend` as required inputs.

- **Approved Decision D1 — Live Freedom Fund Link + Optional Reserved Amount (with Manual What-If Override)**
  - *How it works:* `FreedomPlans` defaults to reading the live `Freedom Fund` envelope balance (`Current Freedom Fund`, strictly excluding `Emergency Fund`) and lets the user specify `reservedAmountIdr` (default `0`) so `Spendable Freedom Fund = MAX(0, Current Freedom Fund - Reserved Amount)`. Users can also switch to scenario mode without mutating ledger balances.
  - *Trade-off:* (+) Keeps Freedom Planner grounded in real Finance records while honoring the distinction between total Freedom Fund and spendable Freedom Fund. (-) Requires clearly labeling "Live ledger value" vs "What-if simulation" in the UI.
- **Not selected — D2: Fully Manual Independent Inputs in Freedom Planner**
  - *How it works:* User types both numbers manually in every Freedom Plan without reading Finance envelopes.
  - *Trade-off:* (+) Decoupled from Finance module. (-) Risk of stale figures contradicting the Overview Financial summary.

---

## 13.3 MVP Acceptance Criteria Traceability Matrix

| # | Acceptance Criterion | Target Milestone |
| :---: | :--- | :--- |
| 1 | All six modules accessible | M1–M7 (complete in M7) |
| 2 | Warm Minimalist design direction | M1 (applied across M1–M8) |
| 3 | Desktop (`1440px`, `1024px`) & mobile (`390px`) layouts work | M1–M8 |
| 4 | Tasks created, updated, completed, deleted | M2 |
| 5 | Tasks scheduled and categorized | M2 |
| 6 | Learning activities recorded | M4 |
| 7 | Learning progress reflects real records | M4 |
| 8 | Goals and milestones managed | M5 |
| 9 | Income and expenses recorded | M3 |
| 10 | Internal transfers do not distort financial calculations | M3 |
| 11 | Financial envelope balances are consistent | M3 |
| 12 | Freedom Planner produces correct results | M6 |
| 13 | Data persists across refresh and reopen | M1–M8 |
| 14 | JSON export and import work correctly | M8 (core helpers in M1/M8) |
| 15 | Core functionality works offline | M8 |
| 16 | Automated tests cover critical financial calculations | M3, M6, M8 |
| 17 | No permanent fabricated financial data | M1–M8 |
| 18 | Browser console has no unresolved critical errors | M1–M8 |
| 19 | Production build succeeds | M1–M8 |
