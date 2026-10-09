# 04 - Component Inventory

Every component below reuses the existing token names and message handlers. States are
listed explicitly because the current popup only implements the "success" state and,
occasionally, an error toast.

Legend for states: **D**efault, **H**over, **A**ctive/pressed, **F**ocus,
**Dis**abled, **L**oading, **E**mpty, **Err**or.

---

## 1. The DevDock shell

The shell is a **full-width bottom dock**: a tab strip, a three-column work area, and a
status bar, collapsible to a single bar and resizable by dragging the top grip. It is
injected by the content script (the same mechanism as today's FAB).

### 1.1 Tab strip
- `role="tablist"`. Left: brand mark + `DevDock` badge. Center: six tabs **Modules, Page,
  People, Branding, Bulk Inactivate, Audit**. Right: detected-context chip, **Pop out**,
  **Collapse**.
- Active tab: lavender text + inset violet underline + a `--lane-*` tint.
- Counts on tabs show pending work (People: persons queued, Branding: pending skipped,
  Audit: unread actions). **Responsive**: `overflow-x: auto`; never wraps.

### 1.2 Context chip + window controls
- Chip variants: `Module editor`, `Page editor`, `Person editor`, `Person list`, `List
  grid`, `Global Branding`, `Session` (Audit). Pill, Phosphor icon + label.
- **Pop out** opens the full workspace in a tab/window. **Collapse** reduces the dock to
  the 40px bar. (No separate "minimize"; it overlaps collapse.)

### 1.3 Column A - Context (3fr)
- Active-target card: what the dock thinks you are looking at (per tab: module, page,
  person, grid scope, or audit session), with the fields that matter.
- Four **clipboard lanes** (Module, Page, Person, Branding), each with state pill, one-line
  summary, and the context-aware primary **Copy** action.
- Split button **Copy | <context action>** pinned to the bottom of the column.

### 1.4 Column B - Workspace (5fr)
- Content of the selected tab. The widest column.
- Modules: category checkboxes for selective injection + Paste + media notice.
- Page: clone-matrix checkboxes + Apply / Dry run + inactivate notice.
- People: field checkboxes + Paste + ZIP + department row.
- Branding: the 7 panel checkboxes + paste warning.
- Bulk: scope toggle + filter + item list + notice.
- Audit: timeline + export.

### 1.5 Column C - Runs & queue (4fr)
- **Run console** (signature component): `role="progressbar"` + `aria-live="polite"`.
  - Header: engine label + phase chip (`preparing / running / paused / finalizing / done / error`).
  - Progress: bar + `done/total` in mono; indeterminate when total is unknown.
  - Step line: "module 4 of 7 - executive team cards" (mono for the numbers).
  - Controls: **Cancel** (danger) and **Resume** (primary, when paused/stalled), mapping to
    the existing cancel/resume messages; a **Trace** `<details>` with a bounded ring.
  - Reduced motion: stepped bar, no smooth fill. On error the phase chip goes red and the
    console stays until dismissed.
- **Recent queue** for the current tab, with inline Load.
- Export / Import links.

### 1.6 Status bar
- Version, current workspace, bound page, and fast-paste readiness. In the collapsed bar
  this becomes: context chip + run progress + Cancel + expand.

### 1.7 Collapse / resize / pop out
- Collapse to a 40px bar (state remembered). Drag the top grip to resize (height
  remembered per profile). Pop out to a full tab.
- Collapsed, the bar **keeps the run + Cancel** so a long job is never hidden.

### 1.8 Reserved space / occlusion
- When expanded, add bottom padding to the CMS scroll container so Save buttons are not
  covered. If the container cannot be found, fall back to overlay plus a **Pin** toggle.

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

---

## 8. Audit components (new scope)

Specified in full in `06-audit-and-safety.md`. Inventory:

### 8.1 Session card (column A)
- Session id, operator, run counters for the day. Reads only; no PII beyond what the CMS
  already shows.

### 8.2 Undo last operation
- Primary button with a short armed countdown. **Meaning**: re-apply the previous restore
  point to the live DOM, then the operator clicks Save. Label it "Restore previous values".

### 8.3 Timeline row (column B)
- Time (mono), action tag (`Paste / Branding / Bulk / Rollback`), target, summary, and a
  per-row **Diff** button.
- States: **D/H** standard; a failed action shows a red tag and an inline reason.

### 8.4 Diff viewer (column C)
- Unified value diff: `+` added, `-` removed, context lines muted. Mono. Long values
  truncate with a copy affordance.

### 8.5 Integrity checklist (column C)
- Items with ok / warn / bad marks: **required-empty**, **region drift**, and a client-side
  **tab-activity notice**. (Contrast and orphan-refs are deferred to backlog; never claim
  server lock detection.)

### 8.6 Restore-point chip
- Compact chip shown before an apply ("Restore point captured") and in the run result.

### 8.7 Export log
- `.json` and `.csv` of the bounded audit ring.

### 8.8 Dry run
- A button next to each apply action that extracts and diffs without injecting, and reports
  the planned operations. See `06` §4.4.
