# LifeOS — Design System (Warm Minimalist)

**Theme Name:** Warm Minimalist  
**Default Mode:** Light (`Warm Minimalist Light`), with full `Dark` and `System` theme support.  
**Core Tone:** Calm, clean, modern, comfortable, professional, uncluttered.

---

## 1. Visual Design Principles & Anti-Patterns

### Embrace
- Generous whitespace (`24px`–`32px` page padding on desktop, clear breathing room between sections).
- Subtle `1px` warm borders (`--border-subtle`) to separate surfaces rather than heavy drop shadows.
- Clear visual hierarchy: one obvious primary action per page/card, secondary actions muted.
- Honest, encouraging empty states that guide the user's next step without pressure.

### Strictly Avoid
- Excessive gradients, glassmorphism, or decorative blurs.
- Heavy box shadows or multi-layered elevation stacks.
- Rainbow/saturated card grids ("too many colorful cards").
- Punitive streak badges, red overdue guilt banners, or productivity scores.
- Dense Wall-of-Numbers dashboards or horizontal scrolling on mobile.

---

## 2. Color Tokens & Semantic Palette

All colors are defined as CSS custom properties in `src/styles/globals.css` and mapped to Tailwind utilities and `shadcn/ui` tokens. All text/surface pairs are verified against **WCAG 2.1 AA (`>= 4.5:1` normal text, `>= 3.0:1` UI graphics)**.

### 2.1 Warm Minimalist Light (Default)

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#FAF9F6` | Primary application background (warm off-white) |
| `--bg-surface` | `#FFFFFF` | Main cards, dialogs, primary surfaces |
| `--bg-surface-secondary` | `#F3F1EC` | Sidebar surface, table headers, subtle input/stat wells |
| `--bg-surface-hover` | `#ECE9E2` | Hover states on neutral list items and nav links |
| `--border-subtle` | `#E6E2DA` | Card outlines, dividers, form borders |
| `--border-strong` | `#CFC9BD` | Active input borders, focus boundaries |
| `--text-primary` | `#1F2421` | Headings, body copy, financial figures (charcoal) |
| `--text-secondary` | `#5F6560` | Supporting labels, metadata, captions |
| `--text-muted` | `#656B66` | Placeholders, subtle hints, disabled labels (`>= 4.83:1` on all light surfaces) |
| `--accent-primary` | `#3E6E4D` | Primary CTA, active nav indicator, positive balance/completion (sage green) |
| `--accent-primary-hover` | `#325A3F` | Hover state for primary buttons |
| `--on-accent-primary` | `#FFFFFF` | Text/icons inside primary CTA buttons (`5.93:1`) |
| `--accent-primary-soft` | `#EAF2EC` | Soft sage tint for selected chips / active nav pill |
| `--accent-secondary` | `#9D4B34` | Secondary warm highlight text/icons, rest/freedom callouts (deep muted terracotta) |
| `--accent-secondary-soft` | `#F9ECE8` | Soft terracotta tint for rest blocks / secondary highlights |
| `--status-warning` | `#855700` | Budget threshold alert (`>= 80%`), upcoming deadlines (deep warm amber) |
| `--status-warning-soft` | `#FBF3E0` | Warning banner/badge background |
| `--status-error` | `#B23E3E` | Validation errors, destructive buttons, deficit/shortfall text (muted red) |
| `--on-status-error` | `#FFFFFF` | Text/icons inside destructive CTA buttons (`5.75:1`) |
| `--status-error-soft` | `#FBEAEA` | Error alert surface |

### 2.2 Warm Minimalist Dark Mode (`.dark`)

Dark mode uses warm charcoal/stone tones rather than pure `#000000` to remain calm and easy on the eyes:

| Token | Hex | Role |
| :--- | :--- | :--- |
| `--bg-canvas` | `#171614` | Primary dark warm stone canvas |
| `--bg-surface` | `#201F1C` | Main card and modal surface |
| `--bg-surface-secondary` | `#282622` | Sidebar, table headers, nested wells |
| `--bg-surface-hover` | `#32302B` | Hover states |
| `--border-subtle` | `#36332E` | Subtle warm dividers |
| `--border-strong` | `#4D4840` | Input focus borders |
| `--text-primary` | `#F2EFE9` | Primary warm off-white text |
| `--text-secondary` | `#B5B0A7` | Secondary muted text |
| `--text-muted` | `#99948B` | Placeholders / subtle hints (`>= 5.01:1` on all dark surfaces) |
| `--accent-primary` | `#6FA37E` | Desaturated sage green legible on dark surfaces |
| `--accent-primary-hover` | `#80B38E` | Hover state |
| `--on-accent-primary` | `#171614` | Dark text/icons inside primary CTA buttons (`6.21:1`) |
| `--accent-primary-soft` | `#233328` | Active nav / chip tint |
| `--accent-secondary` | `#D98B72` | Muted warm terracotta |
| `--accent-secondary-soft` | `#382621` | Soft terracotta tint |
| `--status-warning` | `#DDA442` | Soft amber |
| `--status-warning-soft` | `#362B18` | Warning tint |
| `--status-error` | `#E47B7B` | Muted red |
| `--on-status-error` | `#171614` | Dark text/icons inside destructive CTA buttons (`6.39:1`) |
| `--status-error-soft` | `#341D1D` | Error tint |

### 2.3 WCAG 2.1 AA Contrast Audit Summary (Normal Text `>= 4.5:1`)

| Foreground Token | Light (`on Canvas / Surface / Sec / Soft`) | Dark (`on Canvas / Surface / Sec / Soft`) |
| :--- | :--- | :--- |
| `--text-primary` | `14.97` / `15.76` / `13.96` | `15.76` / `14.36` / `13.16` |
| `--text-secondary` | `5.67` / `5.97` / `5.29` | `8.38` / `7.64` / `7.00` |
| `--text-muted` | `5.18` / `5.46` / `4.83` | `6.00` / `5.46` / `5.01` |
| `--accent-primary` | `5.63` / `5.93` / `5.25` / `5.20` | `6.21` / `5.66` / `5.19` / `4.58` |
| `--accent-secondary` | `5.72` / `6.02` / `5.33` / `5.21` | `6.79` / `6.19` / `5.67` / `5.37` |
| `--status-warning` | `5.94` / `6.25` / `5.54` / `5.65` | `8.15` / `7.43` / `6.81` / `6.24` |
| `--status-error` | `5.46` / `5.75` / `5.09` / `4.95` | `6.39` / `5.82` / `5.33` / `5.54` |
| Button text (`--on-*`) | `5.93` (Primary), `5.75` (Error) | `6.21` (Primary), `6.39` (Error) |

> **Dark Mode Token Pairing Rule:** In dark mode, do **not** use `--text-muted` (`#99948B`) over `--accent-primary-soft` (`#233328`), as its recorded contrast ratio is `4.42:1` (below the `4.5:1` WCAG AA threshold for normal text). Use `--text-primary` or `--text-secondary` (or `--accent-primary`) for text over `--accent-primary-soft`.

### 2.4 Recharts Visualization Palette

Charts use a restrained 4-color semantic palette aligned with Warm Minimalist tokens:
1. Income / Positive / Primary: `--accent-primary` (`#3E6E4D` / `#6FA37E`)
2. Expense / Secondary: `--accent-secondary` (`#9D4B34` / `#D98B72`)
3. Neutral / Planned / Buffer: `#5E6A63` (Light) / `#8E9B93` (Dark)
4. Highlight / Amber: `--status-warning` (`#855700` / `#DDA442`)

---

## 3. Typography

- **Primary Font Stack:** `'Inter', 'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` (bundled locally via `@fontsource` so offline rendering matches online).
- **Numeric Discipline (Mandatory):** All IDR currency figures, percentages, hours/minutes, and tabular dates **must** apply `font-variant-numeric: tabular-nums` (`tabular-nums` in Tailwind) so columns align vertically.

| Role | Size / Line Height | Weight | Usage |
| :--- | :--- | :--- | :--- |
| `page-title` | `24px` (`1.5rem`) / `32px` | `600` (Semibold) | Top of each module page |
| `section-title` | `18px` (`1.125rem`) / `26px` | `600` | Card & section headers |
| `card-title` | `15px` (`0.9375rem`) / `22px` | `600` | Nested card / dialog titles |
| `kpi-figure` | `24px`–`28px` / `32px` | `600` `tabular-nums` | Primary balance / runway readout (no oversized billboard stats) |
| `body` | `14px` (`0.875rem`) / `22px` | `400` | Standard copy, list items, table cells |
| `body-medium` | `14px` / `22px` | `500` | Form labels, nav items, buttons |
| `caption` | `12px` (`0.75rem`) / `18px` | `400`–`500` | Helper text, timestamps, assumptions |

---

## 4. Spacing, Borders & Elevation

- **Base Scale:** `4px` increments (`4, 8, 12, 16, 20, 24, 32, 48`).
- **Card Padding:** `20px` (`p-5`) on desktop/laptop, `16px` (`p-4`) on mobile (`390px`).
- **Border Radius:**
  - Cards & Dialogs: `12px` (`rounded-xl`)
  - Inputs, Buttons, Nav Pills: `8px` (`rounded-lg`)
  - Status Badges: `9999px` (`rounded-full`)
- **Elevation:** Flat `1px solid var(--border-subtle)` by default. Subtle elevation (`0 4px 16px rgba(31, 36, 33, 0.06)`) reserved exclusively for floating popovers, dropdown menus, and modals.

---

## 5. Responsive Layout & Navigation Shell

| Breakpoint / Target | Layout Behavior |
| :--- | :--- |
| **Desktop (`1440px`, `>= 1280px`)** | Persistent `240px` left sidebar (`Overview`, `Planning`, `Finance`, `Learning`, `Goals`, `Freedom`, plus `Settings` anchored near bottom). Main content max-width `1120px` centered with `32px` horizontal padding. |
| **Laptop (`1024px`, `1024px–1279px`)** | Compact `216px` or collapsible left sidebar; responsive 2-column grids gracefully stack where needed (`24px` padding). |
| **Mobile (`390px`, `< 768px`)** | Top header bar (page title + quick Settings/Drawer trigger) + sticky bottom navigation bar for primary modules (`Overview`, `Planning`, `Finance`, `Learning`, `More` sheet containing `Goals`, `Freedom`, `Settings`). Forms become full-width stacked sheets; tables switch to stacked card rows so **zero horizontal overflow** occurs (`scrollWidth <= innerWidth`). |

---

## 6. Core Component Standards

1. **Buttons:**
   - `Primary` (`--accent-primary` fill, `--on-accent-primary` text) — maximum 1 primary CTA per header/form.
   - `Secondary` (`--bg-surface` fill, `--border-subtle` border, `--text-primary` text).
   - `Ghost` (Transparent, `--bg-surface-hover` hover, `--text-primary` / `--text-secondary` text) — table/row actions.
   - `Destructive` (`--status-error` fill with `--on-status-error` text, or subtle outline with `--status-error` text) — always triggers a confirmation dialog.
2. **IDR Currency Input:**
   - Displays `Rp` prefix and `id-ID` thousand separators (`150.000`) while storing clean integer Rupiah (`150000`). Rejects decimals/negative signs where non-negative is required.
3. **Status Badges:**
   - Soft tinted pills (`bg-*-soft` + readable text + optional small dot) — never loud neon tags.
4. **Empty States:**
   - Calm icon + concise explanation + single clear action button (e.g., `"No study sessions logged yet — Log your first session"`). Never fake sample stats.
5. **Destructive Action Confirmation (`ConfirmDialog`):**
   - Required before deleting tasks, transactions, envelopes, goals, learning tracks/topics, importing a backup (overwrites data), or clearing all application data (requires typing confirmation phrase such as `DELETE` or explicit checkbox).
6. **Non-Punitive Progress Indicators:**
   - Progress bars for Learning, Goals, Budgets, and Freedom Fund use neutral/sage fills; budget overages (`> 100%`) use calm muted red text/fill without shaming language.

---

## 7. Accessibility & Keyboard Standards

- **WCAG 2.1 AA Contrast:** Minimum `4.5:1` for normal text and `3:1` for large text/UI controls in both Light and Dark modes.
- **Visible Focus Rings:** Consistent `2px solid var(--accent-primary)` with `2px` offset (`focus-visible:outline-2 focus-visible:outline-offset-2`). Never `outline: none` without replacement.
- **Form Labels & Errors:** Every input has an explicit `<label htmlFor>` (never placeholder-only), `aria-invalid`, and `aria-describedby` linked to concise validation feedback.
- **Keyboard Navigation:** Full `Tab` / `Shift+Tab` traversal, `Escape` closes modals/drawers, `Enter` submits forms cleanly.
- **Reduced Motion:** Respect `@media (prefers-reduced-motion: reduce)` by disabling non-essential transitions.
