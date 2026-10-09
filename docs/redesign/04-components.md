# 04 - Component Inventory

Every component below reuses the existing token names and message handlers. States are
listed explicitly because the current popup only implements the "success" state and,
occasionally, an error toast.

Legend for states: **D**efault, **H**over, **A**ctive/pressed, **F**ocus,
**Dis**abled, **L**oading, **E**mpty, **Err**or.

---

## 1. App shell

### 1.1 Context bar
- Contents: Cola wordmark (Hanken Grotesk 18/600), detected-context chip, bound-tab
  affordance, theme toggle, settings.
- Context chip variants: `Module editor`, `Page editor`, `Person editor`, `Person list`,
  `List grid`, `Global Branding`, `Unknown page`. Chip = pill, Phosphor icon + label.
- **D/H/A/F** standard. On hover the chip reveals the bound tab title (title attribute +
  a small popover on long-press/click).

### 1.2 Command deck (signature component)
The context-aware primary action row, sticky at the top of every workspace.
- Split button: **Copy | Paste**. The primary half carries the context label
  ("Copy module"), the second half is Paste.
- Below the split button: a one-line lane summary (`Title · N props · region`) or an
  empty hint.
- **Dis** Paste when the matching lane is empty, with a tooltip "Copy a module first".
- **L** during copy/paste: the pressed half shows a spinner and is `aria-busy`.
- Keyboard: `C` copy, `V` paste when the deck is focused (documented on the Library page).

### 1.3 Workspace rail
- `role="tablist"`, vertical. Items: Home, Modules, Pages, People, Branding, Bulk.
- Active item: violet text + a 2px violet rail on the leading edge + `--lane-*` tint.
- **Responsive**: ≤360px -> horizontal segmented control; ≤300px -> single `<select>`.
- Each item shows a count badge when relevant (Modules: history count; Branding: pending
  skipped count).

### 1.4 Run console
- `role="progressbar"` + `aria-live="polite"`.
- Header line: engine label + phase chip (`preparing/running/paused/finalizing/done/error`).
- Progress: bar + `done/total` in mono. Indeterminate when total is unknown.
- Step line: "Module 4 of 7: Hero carousel" (mono for the numbers).
- Controls: **Cancel** (danger, always when running) and **Resume** (primary, when paused/
  stalled). Both map to the existing cancel/resume messages.
- Trace: a `<details>` disclosure with a bounded ring (last ~50 lines), mono.
- **Reduced motion**: stepped bar, no smooth fill.
- **E/Err**: on error, phase chip goes red, the report summary shows, and the console stays
  until dismissed.

### 1.5 Footer
Version (mono), Library link, global Export / Import. Text-button style, violet.

---

## 2. Clipboard lane card
- One per domain: Module, Page, Person, Branding.
- Layout: leading Phosphor icon, domain label, state pill (`Ready` green / `Empty` gray),
  summary line, `Clear` action.
- **E**: shows the domain hint ("Open a module editor and click Copy").
- **L**: shimmer on the summary line while a snapshot is being written.
- Used on Home; the Modules workspace expands the Module lane into full detail.

---

## 3. Actions

### 3.1 Buttons
| Variant | Use | Light contrast | Dark contrast |
|---------|-----|----------------|---------------|
| Primary | Copy, Paste, Resume, Proceed | violet bg / white text | light-violet bg / near-black text |
| Success | Paste (positive framing) | green bg / white text | green bg / near-black text |
| Danger | Cancel, Clear, Inactivate | red bg / white text | red bg / near-black text |
| Secondary | Neutral options | container-high bg / on-surface | same |
| Ghost/text | Links, "Select all", "Export" | violet text | violet text |

All: axis 6px radius, 32px height (36px in the deck), 120ms transitions, `:active`
`translateY(1px)`.

### 3.2 Split button
Copy/Paste joined; the seam is `1px outline-variant`. Radii: outer 6px, inner 0.

### 3.3 Segmented controls
Used for `Properties | Modules` (Pages) and `This page | All pages` (Bulk).
`role="radiogroup"`; selected = violet tint + violet text; unselected = on-surface-variant.

---

## 4. Lists and rows

Per the density rules, **long lists are grouped, not a 10-row hairline table**.

### 4.1 Canonical row
- Two lines: title (Inter 13/600) and meta (Inter 11 or mono 11).
- Trailing action cluster (2 max visible; the rest behind an overflow menu).
- Hairline separator **above the group**, not under every row.

### 4.2 History (Modules)
- Grouped by recency: `Today`, `This week`, `Earlier`.
- Row: module title + `type · N props` meta + `Load` / `Paste` / `Delete`.
- **E**: composed empty state with a Copy CTA.

### 4.3 Presets (Modules)
- Card-per-preset when few; grouped list when many.
- Create bar at top: input + Save.
- **E**: "Save your first preset from a copied module."

### 4.4 Modules list (Pages workspace)
- Rows show name, region, workflow, and a status chip (`active` / `inactive`).
- Count header: `7 active · 1 inactive`.

### 4.5 Persons list (People workspace)
- Rows show name + role; a load action loads one person into a paste lane.

### 4.6 Skipped-field review (Branding + Page paste)
- First-class sub-view, not a buried report.
- Header: filter chips `Pending (N)` / `Dismissed (M)` / `All`.
- Row: label, wanted value as a mono chip, reason chip, `Locate`, `Copy`, `Dismiss`.
- Bulk: `Dismiss all`, `Restore`, `Copy report`.
- **E**: "No skipped fields. Full parity on the last paste."

---

## 5. Feedback surfaces

### 5.1 Toasts
- Inverse-surface card, bottom-right, 4px status band on the leading edge, auto-dismiss
  4s, stack up to 3.
- **Err** toasts persist until dismissed.

### 5.2 Blocking overlay
- Kept for branding copy/paste, as today. The panel is the source of truth once the panel
  exists; the overlay becomes a fallback that only appears if the panel is closed.

### 5.3 In-page field marks
- `q4-cloner-highlight` (green outline) for applied fields, `q4-cloner-missed` (red) for
  skipped. Unchanged behavior; copy and tooltips follow the new type scale.

---

## 6. The in-page dock (slimmed FAB)

The current FAB is a parallel UI. The redesign reduces it to a **launcher + status**:

```
Collapsed:  (Cola mark)  ● Ready            [▸]
Expanded:   Ready: "News 3-col Grid" · 128 props
            [ Copy module ] [ Paste module ]
            [ ⧉ Open Cola panel ]
            ( when a run is active: )
            Crawling 4/7  [Cancel]
```

- Collapsed state is a single **pill**: brand mark + a status dot + label, and a chevron.
- No branding buttons, no bulk row: those live in the panel. The dock links to the panel.
- The status dot uses semantic color (green ready / amber attention / gray empty) and is
  the **one** place a status dot is allowed, because it conveys real state.
- "Open Cola panel" messages the service worker to call `chrome.sidePanel.open`.

This removes the divergence between popup and FAB and gives the dock a single,
honest job.

---

## 7. Settings (Library page)

- Theme: System / Light / Dark.
- Default bulk scope, default paste options.
- Keyboard shortcut reference.
- Data: export all snapshots, import, clear history/presets/snapshots, reset theme.
- Diagnostics: last run report, extension version, storage usage.
