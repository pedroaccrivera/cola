# Implementation Progress

**Series:** `0.13.x` (DevDock redesign). One `0.0.1` bump per completed phase.
**Plan:** `docs/redesign/` (`README` + `01-format-decision` … `08-selective-injection-and-dry-run`).
**Branch:** `feat/dev-dock-0.13` (branched from `design/sidepanel-redesign`).

> **Current state:** `main` @ v0.17.2. The **UI.V6 overhaul branch**
> (`feat/ui-v6-0.16`) shipped P0–P5 as sequential patch bumps **`0.15.10` →
> `0.15.14`**, completed by the F1–F9 series (`0.15.15` → `0.15.32`) plus the
> post-series fixes `0.15.33`/`0.15.34` (FAQ origin detection, page-scoped pins,
> page scans ignoring the dock UI). The feature minors that follow are indexed in
> [`10-roadmap-0.16-0.19.md`](10-roadmap-0.16-0.19.md): **`0.17.0` Bulk is
> shipped** (date order + re-activate) with the follow-up fixes `0.17.1`–`0.17.2`
> (**Cola shortcuts are ⇧⇧ chords — the browser keeps ⌘/Ctrl, and the second
> Shift raises a cheat-sheet toast**); `0.18.0` (Audit undo) and `0.19.0` (FAQ v2)
> are planned.
>
> **Version note:** the history jumps from 0.15.6 to 0.15.9. The 0.15.7 and
> 0.15.8 builds were intermediate releases folded into 0.15.9 (the branding
> verify comment still references v0.15.7); 0.15.x tags start at `v0.15.9`.

## UI.V6 overhaul — `0.15.10` → `0.15.14` (done; doc `14`)

**Problem.** The dock had grown into an 8-tab strip with a 3-column body that no
longer read like a single instrument. UI.V6 (Figma `utJEYsTx1OtEUUau9Fp2pR`)
re-skins only the dock *render layer* — engines, messages, storage shapes and the
MAIN bridge are untouched — and folds the 8 surfaces into 3 destinations plus a
command palette.

**Design.** Masthead (wordmark + context chip + ⌘K) over a ribbon of **Now /
Library / Activity**; Now is context-routed (empty → payload → field sheet →
paste) with an ACTIONS sidebar; a persistent run shelf; a ⌘K palette as the
backstop; a paste shader overlay while a run is in flight. Tokens from doc `14` §5
(dark-first; light ships as variables).

**Phases** (one `+0.0.1` bump each, per the release rule):

| Phase | Version | Delivered |
|---|---|---|
| P0 | `0.15.9` | tokens/fonts/primitives/header rewrite |
| P1 | `0.15.10` | Now destination — shell, empty (01), payload (02), field sheet (03), ACTIONS sidebar; context router |
| P2 | `0.15.11` | context-aware Now sidebar + run shelf |
| P3 | `0.15.12` | Library vault (history/presets/data) + ⌘K command palette |
| P4 | `0.15.13` | run shelf 3 states + Activity ledger (undo, timeline, diff, integrity) |
| P5 | `0.15.14` | parity walk, QA matrix, release |
| Fidelity pass | `0.15.15` | shell rebuilt to the exact Figma specs (screens 01/02/03/11 via get_design_context); verified with a headless-Chrome screenshot harness |
| App icon | `0.15.16` | toolbar/store icons swapped to the chosen UI.V6 app icon (`c\|`, node 141:15) at 16/48/128 |
| Square icon | `0.15.17` | icon composited on a full-bleed square (no corner radius) |
| F1 | `0.15.18` | context truth: chip target page-derived, live chip menu, empty-state Copy CTA (doc `15`) |
| F2 | `0.15.19` | module payload identification: `_meta` (when/where), landing on payload after copy, full meta line, Copy again (doc `15`) |
| Rail | `0.15.20` | primary actions pinned at the top (Copy + Paste, count-aware) + kept in the collapsed bar; sidebar GO deduplicated |
| F3 | `0.15.22`–`0.15.23` | Branding V6 view (snapshot card, panel grouprows, paste report) + fixed top action bar; sidebar = roll of ACTIONS, main column = things (doc `15`) |
| F3 fix | `0.15.24` | removed the broken per-view sticky bar (grid mis-placement); actions speak the resolved view context; branding receipt count fixed |

**Verification.** `node --check` on touched scripts; **9/9 harnesses green**
(`v6-shell-smoke` covers shell → Now empty/payload/field sheet → palette →
shelf states → Activity ledger → Library parity, with zero console errors);
`npm run release` packs the V6 skin + fonts; parity checklist (doc `05` §5) ticked.

**Honest limits.** Non-module Now views currently render their existing panels in
the Now main column (dedicated V6 card layouts are follow-up refinements, not
parity gaps). Light chrome is deferred (dark is the QA target). The palette ships
the core command set; bulk/FAQ sub-commands surface as their contexts open.

---

## Phase tracker

| Phase | Version | Status | Notes |
|-------|---------|--------|-------|
| 0. Spike | `0.13.0` | **done** | Dock mounts, toggles, reserves space, drives module copy/paste |
| 1. Shell | `0.13.1` | **done** | Tab strip, 3 columns, lanes, run console, status bar, resize |
| 2. Modules | `0.13.2` | **done** | clipboard + history + presets + selective injection + export |
| 3. Page | `0.13.3` | **done** | props + modules crawl/provision + Dry run |
| 4. People | `0.13.4` | **done** | person + department + ZIP |
| 5. Branding | `0.13.5` | **done** | panels + skipped-field review |
| 6. Bulk Inactivate | `0.13.6` | **done** | scope + scan + inactivate |
| 7. Retire the FAB | `0.13.7` | **done** | dock becomes the only surface |
| 8. Pop-out + Library + polish | `0.13.8` | **done** | pop-out page, a11y/dark QA |
| 9. Audit | `0.13.9` | **done** | restore points, timeline, diff, integrity |

Commit hashes are in `git log`; each phase is one commit with a matching version bump.

---

## Phase 0 - `0.13.0` - Spike (done)

**Goal:** prove the content-script dock mounts, toggles, reserves bottom space, and drives
one existing engine handler (module copy/paste) without touching the engine.

**Delivered**
- `scripts/dock.css` - Obsidian Vibrant tokens + dock shell styles, all scoped under
  `.cola-dock`; hides the legacy FAB while the dock is active (`.cola-dock-on`).
- `scripts/dock.js` - content-script controller. Boots after `content.js` in the same
  isolated world and reuses `window.Q4Cloner` (`extractData` / `injectData` /
  `saveToHistory`). Mounts the dock; collapse/expand (persisted); drag-resize (persisted);
  reserves bottom space on the detected scroll root (occlusion mitigation); context
  detection; module copy/paste.
- `manifest.json` - registers `scripts/dock.js` + `scripts/dock.css` as content scripts;
  version -> `0.13.0`.
- `package.json` - version -> `0.13.0`.
- `docs/redesign/PROGRESS.md` - this log.

**Feature flag:** `q4_shell === 'popup'` disables the dock; `q4_dock_enabled === false`
disables it. Default: dock on.
**New storage:** `q4_dock_state = { collapsed, height, tab }` (`q4_theme` reused).

**Untouched:** every engine, every message name, every storage key, the MAIN-world bridge,
run ownership (`ownerTabId` / `tabToken`).

**Verified:** `node --check`; headless harness with a stubbed extension environment renders
with zero console errors; the copy/paste buttons call the existing handler.

**Notes:** the popup still works (removed only in Phase 7). The FAB is hidden while the dock
is on, which is reversible via the flag.

---

## Phase 1 - `0.13.1` - Shell (done)

**Goal:** the full dock shell - tab strip, three columns, status bar, collapse + resize -
reading the same storage the popup reads. No engine change.

**Delivered**
- `scripts/dock.js` - replaced the Phase 0 spike body with the real shell:
  - **Tab strip**: 6 tabs (Modules, Page, People, Branding, Bulk, Audit), DevDock badge,
    context chip, collapse control; `role="tablist"`, active tab persisted.
  - **Column A - Context**: active-target card + the four typed clipboard lanes (Module,
    Page, Person, Branding) with state pills + summaries, and the context-aware
    `Copy | Paste` split pinned at the bottom.
  - **Column B - Workspace**: per-tab content (Modules shows the clipboard detail; other
    tabs show their phase stub).
  - **Column C - Runs**: read-only run console derived from the engine's run storage
    (`q4_page_crawl`, `q4_page_paste`, `q4_bulk_inact_scan/_state`, `q4_person_bulk/_paste`),
    plus a Recent placeholder.
  - **Status bar**: version, active tab, bound tab, module-lane readiness.
  - Columns scroll (`.cola-col__scroll`) with pinned heads and the pinned split; live
    refresh via `chrome.storage.onChanged`; context re-detect on DOM mutation.
- `scripts/dock.css` - scroll container, `flex: none` on fixed regions, split-button
  no-wrap, status bar.
- `manifest.json` / `package.json` - version -> `0.13.1`.

**Verified:** `node --check`; headless harness renders the shell with zero console errors
(tab strip, three columns, run console reading a live crawl state, status bar).

**Fix (follow-up):** the dock was not resizable. The resize grip's `mousedown` listener was
bound to the grip element, but `render()` rebuilds the dock's `innerHTML` on every refresh,
so the listener was attached to a discarded node. The grip now uses **event delegation** on
the container (like the click handler), survives re-renders, and live-resizes without
writing to storage on every frame (persist on mouseup). Grip height 6 -> 8px.

**Deferred to later phases:** tab bodies (2-6), run-console controls (with the owning tab),
Audit (9).

---

## Phase 2 - `0.13.2` - Modules tab (done)

**Goal:** make the Modules tab real - clipboard detail, history, presets, selective
injection and export/import - reusing the engine and the popup's storage keys.

**Delivered**
- **Column B (Modules tab):** clipboard detail (title / definition / region / editor + Clear);
  **Inject groups** (8 group checkboxes with counts + All/None + "Paste selected");
  **History** (last 10 rows with Load / Paste / Delete + Clear all); **Presets** (rows with
  Load / Delete + a save input); **Export / Import JSON** (download + file input), matching
  the popup's formats.
- **Selective injection** (doc `08`): groups are derived at paste time from the snapshot
  (`groupForProperty`), and `filterSnapshot()` clones the snapshot keeping only the selected
  groups before calling `injectData`. No engine change. The "Other" bucket is on by default,
  so a field is never silently hidden.
- **Column C Recent** now lists the module history (top 5) with Load.
- **Column A** split Paste applies the current group selection.
- Storage reused: `q4_copied_module`, `q4_copy_history`, `q4_presets`. No new keys (only the
  already-added `q4_dock_state`); the group selection persists in `q4_dock_state.groups`
  (`null` = all on).

**Verified**
- `node --check`; headless harness renders with zero console errors.
- Interactive assertion in a real browser tab: 8 group checks render; **None** -> paste
  injects 0 fields (metadata / layout / content / props all filtered); **All** -> paste
  injects 5 props + metadata + content + layout.
- Group heuristic spot-checked (Headline -> text, CTA link -> cta, Font size -> style,
  Slider autoplay -> slider, Foo -> other).

**Deferred:** nothing within Modules.

---

## Phase 3 - `0.13.3` - Page tab (done)

**Goal:** make the Page tab real - snapshot, selection, copy, contents crawl, paste
(properties + modules gate), report, dry run, export/import - and wire the run console.

**Delivered**
- **Column B (Page tab):** snapshot card (route / project / properties / modules counts);
  **Paste includes** (Properties / Modules checkboxes via `Q4Page.getSelection`/`setSelection`,
  with All/None); **Copy page** and **Copy contents** (crawl); **Paste page** with the
  modules confirmation gate (inactivate + provision counts) and **Proceed/Cancel**;
  **Dry run** (extracts the destination and previews counts, writes nothing); the modules
  list (name/region + active/inactive chip); the **paste report** (applied/skipped, per-field
  **Locate / Dismiss / Restore**, Dismiss all, Show dismissed, Copy report, Clear);
  **Export / Import JSON**.
- **Run console controls (column C):** **Cancel** and **Resume** are now live for the page
  engines (`crawl` -> `Q4Page.cancelCrawl` / `maybeResumePageCrawl`; `page-paste` ->
  `cancelPasteState` / `maybeResumePagePaste`). Bulk engines ride along via the same switcher
  (`Q4BulkInact.cancelScan`/`cancelInactState`/`resumeBulk`); other engines stay disabled
  until their phase.
- **Column A** primary Copy/Paste are now context-aware: on a page editor they call
  `copyPage` / `pastePage` (module editor still copies modules; person/branding show a
  "later phase" notice).
- Storage reused: `q4_page_snapshot`, `q4_page_selection`, `q4_page_crawl`, `q4_page_paste`.

**Verified**
- `node --check`; headless render of the Page tab with zero console errors.
- Interactive assertion: Paste page with Modules selected + contents -> gate appears;
  Proceed -> `pageInject {props:true, modules:false}` then `startModulesPaste {props:true,
  modules:true}` then the run starts; **Cancel** on the run -> `cancelCrawl` + "Run
  cancelled" toast.

**Deferred:** person (4), branding (5), bulk scan/inactivate UI (6), audit (9).

---

## Phase 4 - `0.13.4` - People tab (done)

**Goal:** make the People tab real - person copy/paste + ZIP, department bulk copy/paste,
copied-persons list, export/import.

**Delivered**
- **Column B (People tab):** person snapshot card (name / department / fields / images);
  **Copy person / Paste person**; **Download images ZIP**; **Entire department** (Copy
  department, ZIP, and the copied-persons list with per-person **Load** into the person
  clipboard); **Paste department** (start / Cancel / Resume + a per-person report);
  **Export / Import JSON**.
- **Context detection** now recognises a **Person list** (`Q4Person.isPersonListPage`) as its
  own context; the primary Copy/Paste on a person list call **copyDepartment** /
  **pasteDepartment**. On a person editor they call **copyPerson** / **pastePerson**.
- **Run console** now routes the department engines too: **Cancel**/**Resume** for
  `dept-copy` (`Q4Person.cancelBulk` / `maybeResumePersonBulk`) and `dept-paste`
  (`Q4Person.cancelBulkPaste` / `maybeResumePersonBulkPaste`).
- Storage reused: `q4_person_snapshot`, `q4_person_bulk`, `q4_person_paste`.

**Verified**
- `node --check`; headless render of the People tab with zero console errors.
- Interactive assertion: Copy person -> `personExtract` + toast; Copy department ->
  `personBulkStart` + `maybeResumePersonBulk`; per-person Load -> loads into the person
  clipboard; run **Cancel** -> `cancelBulkPaste` + toast. (With a paste active the row shows
  "Cancel paste", so the plain "Paste department" button is intentionally absent.)

**Fix (follow-up):** the person and department ZIP were built by the engine (`exportZip` /
`exportBulkZip` return `{ filename, base64 }`) but never saved, because the download step
lived in the **popup** (`downloadBase64Zip`), not the dock. The dock now decodes the returned
base64 and triggers the save itself via `downloadBase64()` (hidden anchor + `blob:`, appended
to the DOM), matching the popup helper. Verified by a spy harness: clicking Download ZIP emits
`createObjectURL type=application/zip` and `anchor.click download=person-marta-rios.zip`.

**Deferred:** branding (5), bulk scan/inactivate UI (6), audit (9).

---

## Phase 5 - `0.13.5` - Branding tab (done)

**Goal:** make the Branding tab real - the 7 panels, copy/paste, and the skipped-field review.

**Delivered**
- **Column B (Branding tab):** snapshot card (project / panels captured / fields);
  **Panels** selection (the 7 Global Branding panels, each with its captured field count,
  + All/None, persisted to `q4_branding_selection` via `Q4Branding.setSelection`);
  **Copy branding / Paste branding**; the **paste report** (applied/skipped, per-field
  **Locate / Dismiss / Restore**, Dismiss all, Show dismissed, Copy report, Clear);
  **Export / Import JSON**.
- **Column A** primary Copy/Paste on a branding page call **copyBranding** / **pasteBranding**.
- Panel list falls back to a local copy of the 7 panels when `Q4Branding` is not present, so
  the tab still renders off a branding page.
- Storage reused: `q4_branding_snapshot`, `q4_branding_selection`.

**Verified**
- `node --check`; headless render of the Branding tab with zero console errors.
- Interactive assertion: toggling a panel -> `setSelection` drops it; Copy branding ->
  `brandingExtract` with the reduced selection; Paste branding -> `brandingInject` with the
  same; Locate -> `brandingLocate fonts/font-family-primary`.

**Fix (follow-up):** color selects render as `Name #hex` (e.g. `Border color #dddddd`,
`Brand 1 #212529`). The engine stored that full string, so pasting into a site with a
different palette never matched and every color field was skipped. `branding.js` now stores
and matches color selects by **name only** (a `nameOnly()` helper strips a trailing ` #hex`),
symmetrically in extraction (`collectVisibleFields`) and injection (`matchOption` /
`candidateIndexes` / `clickThrough` / `setNuiSelect`). The Colors panel keeps its hex
textboxes as-is. Old snapshots (with the hex) still paste, because the hex is stripped on
both sides at match time. Verified with unit checks on `matchOption` / `candidateIndexes`
(`Border color` -> `Border color #dddddd`; `Brand 1` does not match `Brand 10`; bare hex
unchanged; non-color selects unaffected).

**Deferred:** bulk scan/inactivate UI (6), audit (9).

---

## Phase 6 - `0.13.6` - Bulk Inactivate tab (done)

**Goal:** make the Bulk Inactivate tab real - scope, scan, inactivate - and close the run
console with the bulk engines.

**Delivered**
- **Column B (Bulk tab):** **Scope** segmented control (This page / All pages, persisted to
  `q4_bulk_scope`); **Scan** (start / Cancel / Resume) with the live scan status; the
  **Inactivate N items (page X)** proceed button; the active-run panel (phase, progress,
  errors, Cancel / Resume) while a run is on; the **last-run** summary; and the reversible
  notice.
- **Context detection** now prefers `Q4BulkInact.isListPage()` for the `List grid` context;
  the primary Copy/Paste on a list grid call **bulkScanStart** / **bulkInactivate**.
- Calls `Q4BulkInact` directly (same isolated world): `startScan` + `scanStep`,
  `cancelScan`, `startInactivate` + `resumeBulk`, `cancelInactState`, `hideOverlay`.
- Run console (from Phase 3) drives `bulk-scan` / `bulk-inact` Cancel/Resume.
- Storage reused: `q4_bulk_inact_scan`, `q4_bulk_inact_state`, `q4_bulk_inact_last`,
  `q4_bulk_scope`.

**Verified**
- `node --check`; headless render of the Bulk tab with zero console errors (scan complete →
  34 pending → Inactivate button).
- Interactive assertion: **Scan** -> `startScan` + `scanStep` + toast; **Inactivate** ->
  `startInactivate` + `resumeBulk`; **Cancel inactivate** -> `cancelInactState` +
  `hideOverlay` + toast.

**Deferred:** retire the FAB (7), pop-out + Library + polish (8), audit (9).

---

## Phase 7 - `0.13.7` - Retire the FAB (done)

**Goal:** the dock becomes the only in-page surface; remove the duplicate FAB.

**Delivered**
- `scripts/content.js`: `injectToolbar()` is now gated by the shell mode. A new
  `Q4Cloner.resolveShellMode()` reads `q4_shell` / `q4_dock_enabled` once and caches it; when
  the mode is `dock` (default) the FAB is never injected, and the fallback MutationObserver
  also skips. The popup fallback (`q4_shell === 'popup'`, or `q4_dock_enabled === false`)
  keeps the FAB.
- **Theme signal:** the FAB used to carry the `data-theme` that the paste/branding overlay
  read. The dock now sets `data-cola-theme` on `<html>`, and `branding.js overlayThemeDark()`
  reads it, so overlays follow the user's theme without the FAB.
- **Tab binding:** kept intact on purpose. The dock is inherently bound to its own tab, so
  the popup's pin/claim banner is no longer needed for the dock; but the `tab-binding.js`
  token guard stays as the hard run-ownership safety (removing it would risk cross-tab
  hijack). The popup keeps its banner until it is retired in Phase 8.

**Verified**
- `node --check` on `content.js` / `dock.js` / `branding.js`.
- Harness loading `content.js` with a stubbed extension env: default (dock) -> no
  `.q4-cloner-fab-wrapper`, `_shellMode = 'dock'`; `q4_shell = 'popup'` -> FAB injected,
  `_shellMode = 'popup'`.

**Deferred:** pop-out + Library + polish (8), audit (9).

---

## Phase 8 - `0.13.8` - Pop-out + Library + polish (done)

**Goal:** a full-tab Library (management + settings + diagnostics), the pop-out wiring, and
packaging polish.

**Delivered**
- `scripts/background.js` (new service worker): the toolbar icon opens the Library, and it
  handles the dock's `OPEN_POPOUT` message.
- `manifest.json`: removed `action.default_popup` (the popup is retired as the action target)
  and added `background.service_worker`.
- `popout/` (new): the **Library** page - Snapshots (Module/Page/Person/Branding, each with
  Export/Clear), History, Presets, Bulk last-run, and Data & diagnostics (Export all /
  Import all / Reset theme / Storage used). Obsidian Vibrant, light + dark, self-contained
  (no Tailwind).
- `scripts/dock.js`: the tab strip now has a **Pop out** button that messages the worker
  (`OPEN_POPOUT`).
- `scripts/release.js`: the packaging allowlist was stale - it shipped the popup but **not**
  the dock. It now ships the dock (`dock.js`, `dock.css`), the service worker, and
  `popout/*`, and no longer ships `popup/*`.

**Polish**
- The active surfaces (dock + Library) are Tailwind-free (hand-written token CSS).
- Library theme toggle + reset (writes `q4_theme`); the dock reads the same key.
- a11y: dock tablist / aria-labels retained; Library uses semantic buttons + focus-visible.

**Verified**
- `node --check` on `background.js` / `dock.js` / `release.js` / `popout.js`; manifest JSON
  valid.
- Headless render of the Library (Snapshots / History / Presets / Bulk / Data) with zero
  console errors.
- Interactive: the dock **Pop out** button sends `{type:'OPEN_POPOUT'}`.

**Follow-up**
- **Done:** the retired `popup/` and `tailwind.config.js` were deleted, and the `tailwindcss`
  devDependency removed (package.json + lock). The active surfaces (dock + Library) are
  Tailwind-free.
- **Still deferred:** global keyboard shortcut (Cmd/Ctrl+Shift+V fast-paste) - skipped to
  avoid clashing with CMS editing.

**Deferred:** audit (9).

---

## Phase 9 - `0.13.9` - Audit tab (done)

**Goal:** a coherent, honest safety surface - timeline, restore points, diff, integrity.

**Delivered**
- New storage: `q4_audit_log` (bounded ring, 200) and `q4_restore_points` (bounded, 20).
- **Column B (Audit tab):** Session & safety (session id, actions today, restore-point count)
  + **Undo last operation**; Timeline (newest first: time, action, target, summary, a FAIL
  pill for failures, an UNDO pill when a restore point exists) with **Export JSON / CSV** and
  Clear. Selecting a row inspects it.
- **Column C (Audit tab):** Inspector - a value diff (added / removed / changed) between the
  restore point and the current DOM extract, plus an Integrity checklist (skipped fields in
  the last paste, run active on this tab, restore point captured).
- **Restore points** captured automatically before a **module paste** and a **person paste**
  (fast, same-page extract). **Rollback** ("Undo last operation") re-applies the previous
  restore point to the live DOM (then the operator Saves); recorded as a `rollback` entry.
- **Audit entries** recorded for paste-module, paste-person, paste-branding, paste-page,
  paste-page-modules, paste-department and inactivate.
- Live refresh: `q4_audit_log` / `q4_restore_points` added to the dock's
  `chrome.storage.onChanged` refresh list; opening the Audit tab auto-computes the diff for
  the latest rollbackable action.

**Honest limits (doc `06`)**
- Rollback re-applies values and still needs a CMS Save; it is offered for module and person
  pastes (the domains with a cheap pre-apply snapshot). Page / branding / bulk are logged but
  not auto-rolled-back.
- Integrity ships required-empty (from the last report), run-activity and restore-point
  presence. WCAG contrast and orphan-refs remain backlog (doc `06` §3.3.1); no server lock
  detection.

**Verified**
- `node --check`; headless render of a populated Audit tab (session, timeline with FAIL/UNDO
  pills, diff, integrity) with zero console errors.
- Interactive assertion: paste-module -> restore point captured + `paste-module` logged;
  select row -> 3 diff lines; Undo -> re-inject + `rollback` logged.

**Deferred:** physical `popup/` + Tailwind deletion; global Cmd/Ctrl+Shift+V shortcut.

---

## Post-0.13.9 UX iterations

- **Whole-bar toggle:** the entire top bar (the collapsed bar and the tab strip) now
  opens/closes the dock, except actionable controls (tabs, Pop out, Collapse). Clicking the
  brand, badge, context chip, spacer or empty area toggles it.
- **Animated open/close:** the dock body collapses to 0 while the collapsed bar grows to 42px,
  with a 180ms height/opacity transition (no `display:none`, which cannot transition).
  Dragging to resize disables the transition so the drag stays 1:1.

### 0.13.10 - Dock to side + Detach

- **Dock to side (right):** a new `mode` (`'bottom' | 'right' | 'detached'`) in
  `q4_dock_state`. In `right` mode the dock is pinned to the right edge
  (`width: var(--cola-dock-w)`, full height); the panels stack **vertically** (one column, the
  whole side scrolls) and a **left-edge grip** resizes the width (persisted). Collapse shrinks
  it to a 44px rail. Space is reserved on the **right** (`padding-right` on the scroll root)
  instead of the bottom.
- **Detach:** the dock hides (`data-mode="detached"`) and the service worker opens a separate
  **Cola window** (`popout/popout.html?detached=1`, a Chrome popup window) with a **Reattach**
  button. Closing that window (or Reattach) restores `prevMode` (`'bottom' | 'right'`), so
  detached always returns to the previous docked position.
- The tab strip gained a **dock-mode** toggle and a **detach** button; the right-side controls
  are pinned (sticky) so they stay visible when the tabs scroll at narrow widths.
- State persists in `q4_dock_state`: `mode`, `prevMode`, `width` (plus the existing
  `collapsed`, `height`, `tab`, `groups`).

**Known limit (0.13.10):** the detached window was the Cola management window (Library:
snapshots, history, presets, bulk, audit, data). A live copy/paste cockpit inside that window
(driving the CMS tab through the message contract) was a follow-up - delivered in `0.13.11`.

### 0.13.11 - Dock polish + Library tab + real detached cockpit

Five follow-up improvements to the new dock.

- **Section-header contrast (point 1):** `.cola-col__lbl` moves from `--cola-muted` to
  `--cola-text` (with a slightly larger size) and the header rule uses `--cola-outline`, so
  *Active target*, the active tab's header and *Runs* read clearly against the dark surface -
  especially when the panels are stacked in the vertical (side) mode. In `right` mode each
  header also gets a tinted band so stacked sections separate at a glance.
- **Library becomes a dock tab (point 3):** the management surface (snapshot lanes, history,
  presets, bulk state, export/import-all, reset theme) is now the 7th tab (`library`, `books`
  icon) rendered by `dock.js`. The standalone `popout/popout.{html,css,js}` Library page is
  removed. New actions: `lib-export-one`, `lib-clear-one`, `lib-clear-history`,
  `lib-clear-presets`, `lib-clear-bulk`, `lib-export-all`, `lib-import-all`, `lib-reset-theme`.
- **Toolbar icon opens/closes the extension (point 4):** `chrome.action.onClicked` now sends
  `TOGGLE_DOCK` to the active tab's dock (open/close) instead of opening the Library; if the
  tab has no Cola surface it opens the detached window instead. When a detached window is
  open, the icon closes it (reattach).
- **Detach opens the full extension (point 2):** `popout/panel.html` + `popout/panel.js` load
  the *same* dock UI (`scripts/dock.js` + `scripts/dock.css`) inside a Chrome popup window,
  bound to the CMS tab it left (`?tab=<id>`, passed by the SW from `sender.tab`). The host
  re-exposes `Q4Cloner / Q4Page / Q4Person / Q4Branding / Q4BulkInact` as async **message
  proxies** over `chrome.tabs.sendMessage`, so the engine and dock stay untouched. The host
  fills the window (mode `detached` is force-shown), hides the resize grips, the collapsed bar
  and the dock-mode/detach/collapse buttons, and skips scroll-root space reservation.
  `detectContext` is now `async` so the detached host can resolve context via the pings; the
  in-page path stays synchronous. `PERSON_PING` gained a read-only `isPersonListPage` flag.
  The detached window id is mirrored into `chrome.storage.session`, so closing the window still
  restores `prevMode` even after the MV3 worker was evicted and restarted.
- **Tabs wrap in vertical mode (point 5):** in `right` mode the tab strip is `flex-wrap: wrap`
  (auto height, no horizontal scroll), so tabs break onto multiple lines instead of scrolling
  sideways with the mouse wheel.
- **Whole-bar toggle is bottom-mode only:** because the wrapped strip leaves large empty areas
  in side mode, clicking the empty bar/strip area no longer opens/closes the dock when
  `mode === 'right'` (or inside the detached host). Use the collapse/expand controls there; the
  cursor is `default` so it does not read as clickable.

**Verified (headless harness, stubbed `chrome.*`)**
- Page harness, `mode: 'right'`, tab `library`: 7 tabs incl. Library; Library column renders
  with Export all; `.cola-col__lbl` computed color `rgb(230,224,233)`; right-mode header band
  background set; tab strip `flex-wrap: wrap` with a 105px multi-row height; clicking
  `lib-clear-history` emptied `q4_copy_history`.
- Host harness (`data-cola-host`, `?tab=1`, canned `chrome.tabs.sendMessage`): dock mounts,
  fills the window (`position: fixed`, 1402x877), context chip resolves to **Page editor**
  via the async pings, dock-mode/detach/bar/grips hidden, tab strip wraps, and clicking
  *Copy page* returned the proxied data and toasted *"Page copied: 12 properties, 3 active
  modules."*; clicking the tab strip does **not** collapse the host (whole-bar toggle disabled).
- `node --check` on `dock.js`, `background.js`, `content.js`, `panel.js`, `release.js`.


### 0.14.0 - FAQ cloner (capture + CMS build)

New **FAQ** dock tab (`question` icon) and `scripts/faq.js` engine. The approved
plan lives in `docs/faq-clone/PLAN.md`.

- **Capture (any page).** `detectOriginGroups()` understands Q4 Evergreen
  (`.evergreen-faq` -> `.ModuleTitle`, `.evergreen-faq-item` ->
  `.evergreen-faq-question-text` / `.evergreen-faq-answer`) plus generic
  `<details>`, `<dl>` and `[aria-expanded]` widgets. The 2-click picker derives a
  repeated-item selector (common ancestor + sibling signature + block-root
  heading) and merges one group per pick; `Escape` cancels.
- **Answer HTML** keeps the source markup, stripped of script/style/link/meta/
  iframe/form/noscript/object/embed and ids/classes/data-*/on*/style; `href`,
  `src` and `poster` are absolutized against the source URL, `target=_blank`
  gains `rel=noopener noreferrer`, empty `<p>` and edge `<br>` are removed.
  Questions with no title or an empty answer are skipped and reported (an
  answer that is only an image/table still counts as content).
- **Selection** (`q4_faq_selection`) stores `groupIds`, per-group `names`,
  `mapping` (`'new'` or an existing list name) and `clean`. Saving/merging a
  snapshot reconciles it: new groups are selected, stale ids/names/mappings are
  dropped, explicit deselections survive a picker merge.
- **Build (Faq List page).** `startBuild` creates a queue (`action:'auto'`
  resolved at run time: mapping -> normalized name match -> pager walk ->
  create). Per list: Add New -> name + Active + language + Save -> Add question
  -> title + RadEditor HTML -> Save (repeat) -> final Save -> Back, with
  `after-name-save` / `after-question-save` handling both CMS landing pages.
  Existing lists get a multiset diff by normalized title, so only missing
  questions are added. A 1200 ms throttle separates questions in both the
  Add New and the stay-on-question paths.
- **Resumable state machine.** Phases `list-start`, `list-walk`, `list-create`,
  `edit-name`, `after-name-save`, `edit-add`, `question-fill`,
  `after-question-save`, `edit-verify`, `edit-save`, `edit-back`, `done`;
  state is saved before every click and the owner tab (`Q4TabBinding`) resumes
  on each postback. `clickAndExpect` uses a page fingerprint + navigation
  marker + 9 s `waitChange`, retrying up to twice. Pager hops are capped at 6.
- **Verification.** After the questions, `edit-verify` re-reads the grid and
  checks *every attempted question* (index-based, so duplicate titles work),
  re-adding a silently rejected save up to twice; abandoned ones are reported
  without blocking the rest. The final Save can land on the edit page (stays)
  or on the list page; both are handled.
- **UI.** Capture view on origin pages (Detect / Pick / Save / Clear), build
  view on the Faq List page (selection, rename, mapping dropdown, Build button,
  last-run report), run view on new/edit/question pages. Blocking overlay with
  Cancel; detached cockpit exposes the same API through `panel.js`
  (`FAQ_PING`/`FAQ_DETECT`/`FAQ_EXPAND_ALL`/picker/build/cancel/claim).
  `detectContext` now also recognises the new-list page (`faqnew`).

**Verified**
- `node test/faq-capture.js`: cleanHtml (tags/attrs/absolute URLs/rel/empty
  paragraphs), Evergreen + `<details>` detection, empty-answer skipping,
  2-click picker with repeated items, second pick merge, Escape cancel,
  selection reconciliation.
- `node test/faq-e2e.js`: jsdom lab that swaps a fresh window on every
  "postback" (shared `chrome.storage.local`), 6 scenarios - create + append
  through the pager (17 page loads), stay-on-question save (17), idempotent
  re-run (0 added / 5 skipped), silent save failure detected and re-added (20),
  cancel stops the machine with no summary, and a final Save that redirects
  straight back to the grid (15).
- `test-lab-faq.html`: manual browser lab with the three mock pages and a
  one-click end-to-end PASS/FAIL check.
- `node --check` on `faq.js`, `dock.js`, `content.js`, `content-main.js`,
  `panel.js`; manifest is valid JSON.

### 0.14.1 - FAQ picker + dock injection on origin pages

- **DevTools-style picker.** Replaced the old class-outline picker with a fixed
  overlay layer: hovering any element draws a translucent box, a mono label
  with tag/id/classes and its pixel size, and a crosshair cursor. Interactions
  are captured at `window` (mousedown/up, click, contextmenu) so page links and
  accordions do not fire, while the dock and the picker bar remain clickable.
  `Escape` and the bar's Cancel button close it.
- **Collapsed answers work.** After the title pick, the picker tries to reveal
  the answer: native `<details>`; `aria-expanded=false` buttons/role-buttons
  (one-shot synthetic click that prevents navigation/form submit but lets the
  site toggle); `aria-controls` panels; and common hidden
  `[class*=answer|accordion|panel]` wrappers near the title. Hidden inline
  styles are restored when the picker closes.
- **Robust repeated-item derivation.** Selectors are built with stable class
  names only (state classes such as `open`, `active`, `is-*`, `has-*` are
  ignored) plus a tag-only fallback, and sibling items are matched by resolving
  both the title and answer selectors. Group names now ignore headings inside
  the repeated items and prefer the nearest preceding section heading. If no
  siblings match, a single-item capture is still saved and the toast asks the
  user to pick again to merge more items.
- **Toolbar icon opens the dock anywhere.** If the active tab has no Cola
  listener, the background injects a lite bundle (`tab-binding.js`, `faq.js`,
  `dock.js`, `dock.css`) through `activeTab` + `scripting`, then sends
  `SHOW_DOCK` (retried while the dock boots) and selects the **FAQ** tab. It
  only falls back to the detached window when injection is impossible
  (`chrome://`, Web Store, disabled dock). The generic `:root` tokens in
  `floating-toolbar.css` are deliberately not injected into third-party sites.
- **Lite message bridge.** Without `content.js`, `faq.js` now exposes the same
  `FAQ_PING/DETECT/EXPAND_ALL/PICK_*/FIND_LISTS/PLAN/BUILD_START/RESUME/CANCEL/
  CLAIM` contract (identical response shapes), so the in-page dock and the
  detached cockpit work on origin pages. `faq.js` and `dock.js` also have a
  self-contained toast fallback. `SHOW_DOCK`/`TOGGLE_DOCK` restore a stale
  `detached` mode to `prevMode` so the icon always reveals the page dock.
- The dock now polls `Q4Faq.isPicking()` while the picker is open, so Esc or a
  successful pick clears the "Picker active" banner without a storage write.

**Verified**
- `node test/faq-capture.js`: existing cleanHtml/detection/selection coverage
  plus hover overlay + label, state classes (`open`/`active`), item-heading
  exclusion from the group name, image-only answers (outer `<img>` kept and
  absolutized), cross-item picks rejected, re-picking the same block replacing
  (not duplicating) its group, and a collapsed `aria-expanded` accordion that
  is revealed for the answer pick and restored afterwards.
- `node test/faq-lite.js` (new): lite bridge installs only without `Q4Cloner`,
  every `FAQ_*` response shape, plan/build errors on an origin page, icon
  injection file list + `SHOW_DOCK{tab:'faq'}`, popout fallback when CSS
  injection fails, and reattach (close popout, then SHOW_DOCK) when a detached
  window is already open.
- `node test/faq-e2e.js`: all 6 reload-heavy CMS scenarios still pass.
- Live headless-Chrome fixture with real layout + CDP mouse events: hover box
  and `button#q1  566 × 32` label, crosshair, title click reveals the
  `aria-controls` panel and advances the bar, answer click captures 3 questions
  (`<p>` preserved), removes the overlay/bar, restores the hidden panel and
  shows the toast; Escape cancels and restores the panel.
- Manual validation confirmed by the user (2026-10-28): extension loaded from
  the unpacked build, picker exercised on the origin site, toolbar-icon dock
  injection, and a full CMS build/Save.
- `node --check` on `faq.js`, `dock.js`, `background.js`; manifest JSON valid.

### 0.14.2 - Collapsed side-rail brand fix

- **Vertical brand.** In the collapsed right-hand dock the brand is now a
  vertical stack instead of an inline "palette icon + Cola" row: the icon sits
  above a dedicated `.cola-dock__brandname` span, centered in the 44px rail.
  The old inline-flex sizing made the name overflow the rail and clip.
- **No regression in the tab strip.** The same name span is used by the
  expanded tab-strip brand, which keeps its horizontal icon + label layout.
- Rail padding/gap tightened (`10px 0 12px`, `gap: 10px`; brand gap `6px`,
  font `12px`) so the icon, name and chevron fit without touching the edges.

**Verified**
- Headless-Chrome fixture at 1x and 3x device scale with the real `dock.css` /
  `dock.js` and a collapsed `mode: right` state: icon above **Cola**, name
  fully visible, chevron below, no horizontal clipping.
- `node --check scripts/dock.js`; `npm test` (FAQ capture, lite bridge and
  six CMS E2E scenarios) still passes.
- `npm run release` builds `cola-0.14.2.zip`; manifest reports `0.14.2`.

### 0.15.0 - Origin-scoped FAQ captures

**Problem.** The FAQ capture was a single flat `q4_faq_snapshot`. Detecting or
picking a second project appended its groups to the first, so the build mixed
lists from different origins in one run.

**Model.** `q4_faq_snapshot` is now a v3 archive:
`{ version:3, activeSourceId, previousSourceId, sources[] }`. Each source has
its own identity (`id`, normalized hostname `key`, `host`, `sourceUrl`,
`sourceTitle`, `mode`, timestamps), groups, stats, warnings, `mixed` flag and
`selection`. `q4_faq_selection` is still written as a mirror of the active
source for compatibility; reads always come from the archive.

- **Origin key.** Lowercased hostname (`URL.hostname`); `file://` pages use the
  decoded path as the key because their host is empty.
- **Same origin = merge.** Auto-detect refreshes only the auto groups of the
  same page (`pageUrl`); picks upsert by `sourceHint`. Groups from other pages
  of the same origin and other picks are preserved.
- **New origin = confirmation.** `applyCapture()` returns
  `{ requiresConfirmation, active, incoming }` and writes nothing until the
  dock confirms; the active capture is archived and the new source activated.
  Re-capturing an already archived origin switches without asking.
- **Picker.** `startPicker({ replaceSource })`; a cross-origin pick made
  without confirmation stays as an in-memory pending pick and the dock offers
  **Switch & save** / **Discard**.
- **Legacy migration.** v1/v2 snapshots with picker hints are split by the
  origin in the hint. Auto groups that cannot be attributed leave the source
  flagged `mixed`; `buildPlan()` and `startBuild()` refuse it and the dock
  offers **Clear & recapture**.
- **Per-source selection.** `groupIds`/`names`/`mapping`/`clean` live inside
  each source. Switching restores that origin's selection; new groups are
  selected by default, removed ids are dropped.
- **Build.** `buildPlan()` and `startBuild()` read only the active source (and
  keep using normalized-title append); the build tab shows the active source
  and blocks the selector while a run is active.

**Dock.** The FAQ tab and build tab render a source card (host + truncated
URL), a source `<select>` when more than one origin is archived, **Restore
previous** / **Remove source** (with confirmation), cross-source draft notice,
pending-pick banner, mixed-capture banner, and per-source empty state. Source
card styles live under `.cola-source` in `scripts/dock.css`.

**Verified**
- `node test/faq-capture.js`: existing coverage plus new-origin confirmation,
  archive/switch, per-source selection and build plan, archived re-capture
  merge, source removal, mixed migration blocked, and split-by-hint migration.
- `node test/faq-lite.js` and `node test/faq-e2e.js` (all 6 CMS scenarios)
  still pass.
- `node test/faq-dock-smoke.js` (local-only jsdom harness): seeds two sources,
  asserts the active card/selector, switches A -> B, and asserts A's groups do
  not leak.
- `node --check` on `faq.js`, `dock.js`, `dock.css` consumers; manifest valid.
- `npm run release` builds `cola-0.15.0.zip`; manifest reports `0.15.0`.

### 0.15.1 - Section-aware FAQ capture

**Problem.** On pages with several FAQ sections that share one repeated item
shape (e.g. a sectioned page: one `.accordion` containing `.containerTitle`
headings and `.container--accordion` items), the picker treated the whole
accordion as one block. Every section's questions landed in the group named
after the first heading, and auto-detect did not recognize the pattern at all.

**Picker.** `derivePickGroup()` now calls `sectionRuns()` on the direct
children of the repeated-item container. A non-item child with a heading opens
a section; the chosen item limits `best.items` to its own section, the nearest
preceding marker names the group, and the section index is embedded in the
picker hint before the name/URL (`picker:<sel>~s<n>@<name>@<url>`). Re-picking
the same section still replaces its group; another section appends a new one.
Without markers the old whole-block behavior is unchanged.

**Auto-detect.** A new detector (`detectSectionedGroups()`) finds containers
from their headings, groups repeated direct children by stable signature, and
requires title + answer on each item plus at least one heading marker. It
creates one group per section with `sectioned:<sel>~s<n>` hints. A single
marked run is only accepted when the container/item names itself as a FAQ or
accordion, so generic heading + card grids are not misdetected. The detector
runs before the generic `[aria-expanded]` fallback and returns early to avoid
duplicate groups. Nested accordions inside an answer stay inside that answer.

**Verified**
- `node test/faq-capture.js`: new sectioned fixture covers picker scoping,
  re-pick replacement, per-section hints, auto-detect names/counts, preserved
  nested-accordion HTML and the card-grid false-positive guard.
- A real sectioned page (offline jsdom snapshot): auto-detect returns exactly
  four sections with 13, 4, 4 and 4 questions; picker returns the same counts
  with one hint per section.
- `node test/faq-lite.js`, `node test/faq-e2e.js` (all 6 CMS scenarios) and
  `node test/faq-dock-smoke.js` still pass.
- `npm run release` builds `cola-0.15.1.zip`; manifest reports `0.15.1`.

### 0.15.2 - One pick captures every section

**Problem.** 0.15.1 scoped the picker to the clicked section, but the remaining
sections still had to be picked one by one, even though the page repeats the
same structure.

**Picker.** `derivePickGroup()` now returns `groups`: the picked section plus
its sibling sections from the same container, built with the same
user-validated title/answer selectors and the marker text of each section. A
section whose questions are all empty is skipped (counted in `skipped`).
`finishPick()` saves every group in one capture; the toast reports
`Captured N question(s) in M sections.`

**Dedupe.** `sectionHintKey()` extracts the section identity
(`<container>~s<n>`) from both `picker:` and `sectioned:` hints.
`mergeCaptureIntoSource()` replaces any existing group with the same key, so
Detect after a pick (or a pick after Detect) refreshes the section instead of
duplicating it. Legacy hints without a section index are unaffected.

**Verified**
- `node test/faq-capture.js`: one pick on the sectioned fixture captures
  3 groups (2/2/1) with per-section hints; re-picking another section stays at
  3 groups with no duplicate hints; a picker group and a `sectioned:` group of
  the same section replace each other in both directions, and a different
  section appends.
- A real sectioned page (offline jsdom snapshot): a single pick now returns all
  4 sections (13/4/4/4) with distinct hints.
- `node test/faq-lite.js`, `node test/faq-e2e.js` (all 6 CMS scenarios) and
  `node test/faq-dock-smoke.js` still pass.
- `npm run release` builds `cola-0.15.2.zip`; manifest reports `0.15.2`.

### 0.15.3 - Toolbar opens only the dock outside Q4

**Problem.** Clicking the toolbar icon on a non-Q4 page opened both the
in-page dock and the detached floating window. The dock's `runtime.onMessage`
listener never called `sendResponse`, so the service worker read every
`TOGGLE_DOCK`/`SHOW_DOCK` as "no receiver", re-injected the lite bundle, and
after 12 unanswered `SHOW_DOCK` retries fell back to the detached window —
even though the dock was already on screen.

**Fix.** The dock listener now acknowledges `TOGGLE_DOCK` and `SHOW_DOCK` with
`{ ok: true }`. The service worker's early-return path works as intended:
second clicks toggle via message without re-injection, and the detached
window opens only when the tab cannot be injected (`chrome://`) or no dock
boots at all (dock disabled). CMS pages also stop re-injecting the lite
bundle on every toggle.

**Verified**
- `node test/background-toggle-smoke.js` (local-only stubbed-chrome harness):
  non-Q4 click injects the lite bundle and never opens the window; the second
  click toggles without re-injection; `chrome://` and no-dock-boot tabs keep
  the detached-window fallback.
- `node test/faq-capture.js`, `test/faq-lite.js`, `test/faq-dock-smoke.js` and
  `test/faq-e2e.js` (all 6 CMS scenarios) still pass.
- `npm run release` builds `cola-0.15.3.zip`; manifest reports `0.15.3`.

### 0.15.4 - Page clone waits for the content editor

**Problem.** Copying Embed/HTML/WYSIWYG modules pasted only the properties.
Diagnosed live (Avianca console probe): extraction was fine — the MAIN bridge
answered with the full WYSIWYG HTML — but the **page clone** pasted each
module immediately after the postback, while TinyMCE was still initializing.
The old `injectWysiwyg` wrote the pre-init editor iframe body in that window,
and TinyMCE's init then reset it from the (empty) textarea: content silently
lost.

**Fix (MAIN bridge, `content-main.js`).** `injectWysiwyg`/`injectEmbed` now
wait (bounded, default 10s, polled every 150ms) for the live editor instance
— `tinymce.get(id)` with `setContent`, or the CodeMirror instance — before
writing. Manual pastes resolve on the first tick (no delay). If the editor
never registers, the fallback writes the textarea only (TinyMCE reads it at
init) and **never** the pre-init iframe. Results now carry a `mode`
(`tinymce` / `codemirror` / `textarea`).

**Fix (isolated, `content.js`).** `_callMain` gained per-action budgets —
`inject` 20s to cover the editor wait, others unchanged (extract 800ms) —
plus a precedence fix in the response resolution. `injectData` passes
`waitMs: 10000` and, when the editor never initialized, adds a visible
skipped-note ("editor did not initialize in time — content written to the
field; verify after Save") instead of failing silently.

**Verified**
- `node test/editor-wait-smoke.js` (local-only jsdom harness): late-registering
  TinyMCE/CodeMirror are awaited and filled; manual paste has no delay; the
  pre-init iframe race leaves the iframe untouched (textarea holds the
  payload); `inject` waits past the old 800ms budget while `extract` still
  times out at ~800ms.
- `node test/faq-capture.js`, `test/faq-lite.js`, `test/faq-dock-smoke.js`,
  `test/background-toggle-smoke.js` and `test/faq-e2e.js` (6 scenarios) pass.
- `npm run release` builds `cola-0.15.4.zip`; manifest reports `0.15.4`.

### 0.15.5 - Clone trace + bridge readiness gate

**Problem.** 0.15.4 still pasted only properties on some runs. Two further
defects found while adding traceability:

1. **Lost first request.** On a fresh content script (the page clone resumes
   on every postback), `_callMain` posted its request **before**
   `content-main.js` had registered its message listener — the request was
   lost, nothing re-posted it, and after the budget the action silently
   degraded to the weak isolated fallback (properties without content). The
   bridge has a `q4cloner:ping` handshake that was never used for readiness.
2. No observability: there was no way to tell which hop dropped
   `contentEditor` (copy → storage → filter → payload → MAIN inject).

**Fix.** `_callMain` now pings the MAIN bridge first (`_pingMain`, 120ms
interval, bounded by the action's budget) and only posts the real request
once the bridge acks; the dead "direct MAIN var" warm-up was removed
(isolated world can never see MAIN globals). `[cola:clone]` trace lines were
added at every hop: `extract` (captured type/length), `copy-dock`,
`paste-dock` (selected groups + whether the content group filter removed the
editor), `paste-history` and `inject` (payload + MAIN result/mode).

**Verified**
- `node test/editor-wait-smoke.js`: new late-bridge scenario — the bridge
  registers 500ms after the first request, and the ping gate still gets the
  inject answered (previously lost); ping/budget scenarios unchanged.
- All other harnesses (`faq-capture`, `faq-lite`, `faq-dock-smoke`,
  `background-toggle-smoke`, `faq-e2e`) pass.
- `npm run release` builds `cola-0.15.5.zip`; manifest reports `0.15.5`.

### 0.15.6 - Always write the live textarea

**Problem.** With 0.15.5 the clone trace settled it live (Avianca, one page,
three WYSIWYG modules): the API path reported `{"ok":true,"mode":"tinymce"}`
for two modules and those pasted **nothing**, while one module whose editor
never registered reported `mode:"textarea"` and pasted **correctly**. The
registered editor instance is evidently not bound to the textarea the CMS
form submits — consistent with ASP.NET updatepanels re-creating the field
node so the editor stays attached to a detached copy.

**Fix.** Every injection path now ends by writing the payload to the live
textarea found in the DOM (the field the form posts), after the editor API
work: `setContent` → `editor.save()` → `triggerSave()` → `ta.value = payload`
→ input/change events (CodeMirror path mirrored). Results carry `echoLen`
(the textarea length right after the write) so the `[cola:clone][inject]`
trace proves the field holds the payload.

**Verified**
- `node test/editor-wait-smoke.js`: new "detached editor" scenario — a
  registered TinyMCE writing to a detached field clone, with the live
  textarea still receiving the payload; `echoLen` asserted on all modes.
- All other harnesses (`faq-capture`, `faq-lite`, `faq-dock-smoke`,
  `background-toggle-smoke`, `faq-e2e`) pass.
- `npm run release` builds `cola-0.15.6.zip`; manifest reports `0.15.6`.

### 0.15.9 - Bulk date-range + "Test" filters; branding verify fix

**Branding fix (`scripts/branding.js`).** Color selects render as `"Name #hex"`
(e.g. `Body font #585555`) but the snapshot stores and the injector matches by
**name only** (`nameOnly`). The post-save verify compared the raw strings, so a
correctly-applied color was reported as `value did not stick (verify)` whenever
the rendered `#hex` differed from the stored text. Verify now compares
`nameOnly(cur)` vs `nameOnly(wanted)` — the same normalization the injector
uses.

**Feature.** The Bulk inactivate tab can now restrict a run to a date window:
**All | Before X | Between X and Y | After Z**. The column is auto-detected from
the list header (`Report Date`, `Data`…) and can be overridden; the pref is
`q4_bulk_date_filter` (`q4_bulk_date_col` for the override). Like scope, the
filter is snapshotted on the scan and inherited by the run, so the "N pending"
count and the run itself only touch in-range items. Bounds are inclusive
(`between` includes both ends; `before`/`after` are strict). Rows without a
parseable date are excluded and reported (`noDate`).

**Junk filter.** A second, **pre-checked** filter skips colleagues' throwaway
test items: a row is not pending when its **name contains a "Test" word**
(`\btest`; "Latest"/"Contest" never match) **and its author is neither the
current CMS user (`span#Q4UserAdmin` / `Q4WebUserInfo.UserName`) nor a system
account** (`system`, `magneto`). Pref `q4_bulk_junk_filter` (absent = ON);
name/author columns detected from the header (`Report Title` / `Last Modified
By`); a row with no author is kept. Same scan-snapshot model as the date filter;
reported as `junk`.

**Engine (`scripts/bulk-inactivate.js` → v0.11.3).** New pure helpers
(`headerCols`, `detectColumnByHeader`, `detectDateColumn`/`NameColumn`/
`AuthorColumn`, `resolveDateColumn`, `parseListDate`, `parseFilterDate`,
`dateInRange`, `normalizeDateFilter`, `dateFilterLabel`, `isJunkName`,
`sameUser`, `isJunkRow`, `normalizeJunkFilter`), `rowInfo(tr, cols)` carrying
`dateRaw`/`dateMs`/`name`/`author`, and filter-aware `countCurrentPage` /
`pendingRows` / verify / finalize. A list with no date column refuses a filtered
scan with a clear message.

**Dock (`scripts/dock.js`).** New "Date filter" section (`bulkSetDateMode`,
`bulkSetDatePart`, `bulkSetDateCol`) and "Test items" checkbox
(`bulkSetJunkFilter`); detected columns shown and overridable; the scan banner,
pending count and last-run report echo the active filters. The detached host
(`popout/panel.js`) now surfaces `BULK_SCAN_START` / `BULK_INACTIVATE_START`
errors.

**Verified**
- `node test/bulk-date-filter.js`: parse/detect/range boundaries (inclusive),
  invalid dates, `from > to`, junk rules (`isJunkName`/`isJunkRow`), column
  detection, and header detection against `-sources/list/download-list.html`.
- `node test/bulk-dock-smoke.js`: Bulk tab renders the date section (inputs
  round-trip to `q4_bulk_date_filter`, mode switch hides `to`, column override
  persists) and the junk checkbox (pre-checked, shows columns + user, toggling
  persists `q4_bulk_junk_filter: false` and flags the scan stale).
- `npm run release` builds `cola-0.15.9.zip`; manifest reports `0.15.9`.

---

## Post-series fix — `0.17.2` — shortcuts are ⇧⇧ chords (double Shift)

**Problem.** `0.17.1` replaced the browser-hijacking `⌘K`/`⌘F` with a held `c`
modifier. Holding `c` was still awkward: it collided with the letter itself (a
`c` tap had to be interpreted as the modifier) and the "hold then tap" model was
easy to misfire.

**Design.** The modifier is now **both Shifts pressed together** (left + right),
and the chord keys are mapped by physical `code` so caps/layout cannot break
them.

| Chord | Action |
|---|---|
| `⇧⇧` `K` | command palette |
| `⇧⇧` `F` | Library search |
| `⇧⇧` `C` | primary Copy |
| `⇧⇧` `V` | primary Paste |
| `⇧⇧` `N` / `L` / `A` | Now / Library / Activity |
| `esc` | close menu/palette, collapse |

The moment the **second** Shift goes down, a cheat-sheet toast
(`#q4chord-hint`, `position: fixed` on `document.body` so it is visible while the
dock is collapsed or docked to the side) lists every chord — one row per key,
like the command panel — with gated commands dimmed rather than hidden.
Releasing `⇧⇧` without tapping a chord **opens the command palette**; because the
palette is an in-dock overlay, a collapsed dock expands first (the requirement is
"the panel opens even when collapsed", not "without expanding").

Guards: Shift is never intercepted while an editable target has focus (browser,
CMS or dock fields), so capitals keep working; auto-repeat is ignored; a chord
fires only when its palette command is enabled (a disabled `⇧⇧V` cannot start a
paste); a fired chord dismisses the toast and does not also open the palette;
`esc` and window `blur` dismiss the toast.

**Verification.** `v6-shell-smoke` asserts the toast appears on the second Shift
with 5 rows whose dimming matches the command gates, that `⇧⇧` alone opens the
palette (and expands a collapsed dock), that a fired chord does not leave the
palette open, that the chord is inert while an input has focus, that a repeated
keydown cannot re-fire, and that ⌘F/⌘K/Ctrl+F are still untouched. **10/10
harnesses green**; `preview-v6.html?chord=1` renders the toast for screenshots;
release `0.17.2`.

## Post-series fix — `0.17.1` — Cola shortcuts are chords (`c` as the modifier)

**Problem.** The dock bound `⌘K` (palette) and `⌘F` (library search) and called
`preventDefault()` on them, which **stole the browser's own shortcuts** — ⌘F no
longer opened the browser's find. The previous mitigation ("only when the target
is not an editable field") was not enough: the hijack happened whenever focus was
anywhere outside an input, which is most of the time.

**Design.** Cola binds **no modifier at all**. Its shortcuts are **chords**: hold
**`c`** and tap the key.

| Chord | Action |
|---|---|
| `c` `k` | command palette |
| `c` `f` | Library search |
| `c` `c` | primary Copy |
| `c` `v` | primary Paste |
| `g` `n` / `l` / `a` | go to Now / Library / Activity |
| `esc` | close menu/palette, collapse |

Rules: the chord is **inert while any input has focus** (browser, page or the
dock's own palette/search fields), so typing a literal "c" is always safe; any
`⌘`/`Ctrl`/`Alt` keydown clears the hold and is passed straight through;
auto-repeat while `c` is held is ignored (holding the modifier is the point, so
the browser repeats it); and a chord fires only when its palette command is
**enabled**, so a stray `c`+`v` can never start a destructive paste or
inactivate. `keyup`, `blur` and any modifier reset the hold.

**Verification.** `v6-shell-smoke` gained a dedicated block: ⌘F, ⌘K and Ctrl+F
are asserted **not** `preventDefault`ed and to open no dock UI; the chord is
asserted inert while the Library search input has focus and to work again after
blur; a repeated `c` cannot fire the copy chord; a disabled `c`+`v` is inert; and
no palette row still advertises `⌘`. The `⌘F` cycle and the palette trigger now
run through the chord. **10/10 harnesses green**; release `0.17.1`.

**Honest limits.** The chord requires the dock to be mounted (it is injected on
every matching page) and does not work while focus is inside a field by design —
click the dock to act. On macOS the chord is `c` held plus the key; `⌘`/`Ctrl`
remain entirely the browser's.

## 0.17.0 — Bulk: unambiguous date order + re-activate the last run (doc `11`)

**Problem.** Two gaps in the newest Bulk feature set. (1) `parseListDate` assumed
`MM/DD/YYYY`, so a day-first list (`19/08/2026`) parsed to `null` and its rows
were **silently** excluded from the run and counted as `noDate` — the only
remaining path that could make a run skip items the operator expected to
inactivate. (2) "Reversible" was only true by hand: no inverse run existed
because the exact item list was never stored, which also blocked the Audit undo
planned for 0.18.0.

**Design.** Part A resolves the numeric **order** instead of assuming it: the
scan samples the date column, `a > 12` proves day-first and `b > 12` proves
month-first, one-sided evidence wins, a genuine tie is `ambiguous`, no evidence
is `unknown`. The resolved format is stamped on the scan and inherited by the
run, so counts and the run can never disagree; a changed pref needs a new scan.
An ambiguous list **refuses a filtered scan** with an actionable error rather
than guessing, and the UI offers `Auto` / `MM/DD/YYYY` / `DD/MM/YYYY`. Part B
records the exact item list on the last-run summary (`items`, capped at 2,000)
and adds `startReactivate` — its own state key and phase names so it can never be
confused with an inactivate run — which walks only those items using the new
inverse MAIN action `setActiveClick(true)` (`inactivateClick` kept as a wrapper).
Part C fixed the stale README "FAB controls" copy; the optional Last 7/30/90-day
presets landed too.

**Delivered.** `scripts/bulk-inactivate.js` → v0.12.0 (`parseDateParts`,
`detectDateFormat`, `resolveDateFormat`, `sampleDateColumn`, `parseListDate(text,
format)`, `dateFilterLabel(filter, format)`, `buildReactItems`,
`normalizeReactItems`, `nextReactItem`, `startReactivate`, the reactivate state
machine, `navigateTo` test seam); `scripts/content-main.js` `setActiveClick` +
`q4cloner:set-active`; `scripts/content.js` `BULK_REACTIVATE_*`;
`popout/panel.js` proxies; `scripts/dock.js` format selector, scan-order note,
presets, stale rules, re-activate confirmation + shelf routing, and the missing
`bulkLast`/`bulkReact*` keys in the storage-change refresh list.

**Verification.** `node --check` on every touched script; **10/10 local
harnesses green**, including the new `test/bulk-reactivate.js` (pure helpers plus
a jsdom E2E that walks a fake list/item flow across page loads: already-active,
saved, deleted → unactionable, Save that always fails → 2 attempts; asserts the
report, the released state key and the real database change) and the extended
`bulk-date-filter` (35 checks) and `bulk-dock-smoke` (format round-trip + stale,
DD/MM rendering, presets, re-activate confirmation passing the exact list, shelf
controls). `npm run release` → `cola-0.17.0.zip`.

**Honest limits.** Auto samples the **current page** only; a later page with a
different order is a data inconsistency and shows up as `noDate`, never as a
silent reinterpretation. Re-activate walks only the recorded items (no pager
sweep) and is unavailable for truncated (>2,000) or pre-0.17.0 summaries. The
verify phase inspects only the recorded items visible on the current page. Audit
undo for bulk is **not** in this release — 0.18.0 consumes this `items` list.

## Planned milestones — `0.16.0` → `0.19.0` (0.16.0 starting; doc `14`)

Index and sequencing: [`10-roadmap-0.16-0.19.md`](10-roadmap-0.16-0.19.md). Remaining V6 work is planned in [`15-ui-v6-completion-plan.md`](15-ui-v6-completion-plan.md).

| Milestone | Spec | Theme |
|---|---|---|
| `0.16.0` | [`14-ui-v6-overhaul.md`](14-ui-v6-overhaul.md) | UI.V6 overhaul — shipped as the sequential patches `0.15.10`–`0.15.14`, completed by `0.15.15`–`0.15.34` (see the UI.V6 section above) |
| `0.17.0` | [`11-bulk-0.17.0.md`](11-bulk-0.17.0.md) | Unambiguous date order (`MM/DD` vs `DD/MM`) + re-activate the last Bulk run — **shipped** (see the 0.17.0 section above) |
| `0.18.0` | [`12-audit-0.18.0.md`](12-audit-0.18.0.md) | Audit undo for branding/bulk/page + contrast & orphan checks |
| `0.19.0` | [`13-faq-v2-0.19.0.md`](13-faq-v2-0.19.0.md) | FAQ image upload (spike-gated), CMS language field, publish research |

The UI.V6 overhaul (doc `14`) is **done** on `feat/ui-v6-0.16` — the P-series
shipped as `0.15.10`–`0.15.14`, then the completion series (doc `15`) ran
`0.15.15`–`0.15.32`: fidelity pass, app icon, F1 context targeting, F2 `_meta`
stamps + action rail, F3 branding view, dot-matrix paste shader, F4 page view,
F5 people view, F6 bulk view, context chip as the manual function switcher
(`0.15.29`), F7 FAQ views (`0.15.30`), F8 library search / Activity receipts /
palette parity (`0.15.31`), F9 legacy render-layer retirement + dead-CSS prune
+ QA matrix (`0.15.32`), then the post-series fixes `0.15.33` (FAQ origin
detection on lite/origin pages + page-scoped function pins) and `0.15.34`
(page scans / `expandAll()` ignore the dock's own UI). Final tag
`v0.15.34`. The remaining feature minors: **`0.17.0` Bulk is shipped** (see its
section above); `0.18.0` (Audit undo) and `0.19.0` (FAQ v2, spike-gated) have no
code yet.

## Post-series fix — `0.15.33` — FAQ origin detection + page-scoped pins

**Problem.** On a public FAQ page the dock reported `FAQ list · manual`, Now
showed “FAQ build”, and **Capture FAQ was disabled** — the question blocks could
not be captured. Two independent causes:

1. The manual function pin (`q4_ctx_override`) was a single global string, so a
   `faqlist` pin set while testing the CMS FAQ build page followed the user to
   every other page (`nowKind()` returned it before detection).
2. A non-CMS origin page only ever gets the lite bundle
   (`tab-binding` + `faq` + `dock`), and `detectContext()` had no branch for it,
   so the page fell through to `unknown`/`module` — never `faq`.

**Fix (dock-level only; engines/messages/storage shapes untouched).**

- Pins are **page-scoped**: `{ kind, host, path }` (detached windows scope by
  bound `tab`). `scopeCtxOverride()` drops a pin whose host/path does not match
  the current page, and legacy global string pins are discarded on read.
- Detection adds the lite-bundle signal (`window.Q4Faq && !window.Q4Cloner` →
  `faq`) and runs the engine’s own `detectOriginGroups()` probe on full-suite
  origin pages and (over the message channel) in the detached host, so detection
  and capture agree.
- The function switcher gains an `FAQ origin` entry, so capture stays reachable
  when auto-detection is wrong.
- `SHOW_DOCK { tab: 'faq' }` now lands on **Now** on origin pages instead of the
  retired legacy `faq` tab value.

**Verification.** All 9 harnesses green; `faq-dock-smoke` seeds a foreign
`faqlist` pin and asserts the chip reads “FAQ origin” with Capture FAQ enabled;
`v6-shell-smoke` seeds a foreign pin plus a legacy string pin and asserts both
are dropped. `preview-v6.html?state=faqorigin` renders the origin capture view
(headless-Chrome screenshot verified).

## Post-series fix — `0.15.34` — page scans ignore the dock's own UI

**Problem.** Clicking **Capture FAQ** opened the context chip's function menu.
`faqDetect()` starts with the engine's `expandAll()`, which clicks every
`[aria-expanded="false"]` on the page to reveal collapsed accordions — and the
dock's own context chip is exactly such a button, so the capture click toggled
the chip. The same whole-document scans could also treat dock markup (its
`h2` titles, an `.evergreen-faq` in a test page) as FAQ content.

**Fix (engine scan scoping).** `faq.js` gained `qaPage`/`qPage`, which filter
out anything inside the extension's own UI (`#cola-dock-root`, `.cola-dock`,
the FAQ toast host, the picker overlay, the palette). They now back
`expandAll()`, `detectOriginGroups()` (evergreen widgets, `<details>`, `<dl>`,
`aria-expanded` toggles) and `detectSectionedGroups()` heading candidates.

**Verification.** `faq-capture` adds a case with a dock chip + dock markup and
asserts `expandAll()` never clicks the chip and `detectOriginGroups()` returns
null; `faq-dock-smoke` clicks the rail Capture FAQ and asserts no context menu
opens and no chip click fires. All 9 harnesses green; release `0.15.34`.
