# 15 - UI.V6 Completion Plan (full-extension migration)

Status: **plan** (approved scope for finishing the V6 migration). **F1 done**
(`0.15.18`): the chip target is page-derived (`_txtModuleTitle`, `_txtName`,
`_txtFirstName/_txtLastName` per context; never lanes), the caret opens a live
context menu (Copy/Paste/Groups/Library/Activity, esc + outside-click close),
and the Now empty state carries a context-named Copy CTA. Smoke asserts all
three; bulk/FAQ smokes unchanged and green. **F2 done** (`0.15.19`): `copyModule`
stamps `_meta` (capturedAt/host/path) onto the payload, lands on the payload
review after copying, and the payload card carries the full identification line
(definition · region · editor type · captured-time · source host/path); ACTIONS
gains `Copy again`. Smoke asserts the meta line piece by piece. **F3 done**
(`0.15.22`–`0.15.23`): Now·branding renders the dedicated V6 view — legend
`BRANDING // N FIELDS`, snapshot card (project/panels/fields + `_meta`
rel-time/host), panel selection as grouprows with an All/None segmented
control, and the paste report card (`PASTE REPORT // N APPLIED · M SKIPPED`)
with locate/dismiss/restore/copy rows; the legacy panel markup is retired from
the Now path and `copyBranding` stamps `_meta` like `copyModule`.
**Sidebar rule (user)**: the ACTIONS sidebar is the roll of ACTIONS —
Copy/Paste/Clear/Export/Import all live there; the main column holds only the
things (payload summary, panel selection, report). The fixed top action bar
(Copy branding, sticky) pins the primary action while content scrolls. Smoke
asserts the sidebar roll and that actions never render in the payload column.
**Layout fix** (`0.15.24`): the per-view sticky action bar was removed — a bare
sibling div inside the two-column `.cola-now` grid broke auto-placement
(payload squeezed into the 360px column, button stranded at the bottom). The
pinned action RAIL (below the ribbon, outside the scroll container) is the one
fixed primary-action surface. **Action-speech fix**: rail, chip menu, collapsed
bar and the copy/paste dispatch now speak the RESOLVED view context
(`nowKind()`) — on an origin page with a branding payload loaded, the actions
say Copy/Paste branding instead of module. Branding receipt on the shelf reads
`lastPaste.applied` (was showing "0 fields"). **Shader rework** (`0.15.25`,
user reference video): the overlay is now a canvas **dot-matrix wave** (dots
light up along a diagonal sweep on a near-black veil); it fires on **copy and
paste** (sync copies + crawl/dept-copy engine runs added) and **replaces the
engines' modal overlays** via an API patch at the dock layer; pause/resume
live in a persistent run toast while the shader is up.
**Action rail** (`0.15.20`, user decision): the tab's
primary actions are ALSO pinned at the TOP of the body (below the ribbon,
always visible while content scrolls) as a rail — Copy (context-named) + Paste
(GO, count-aware for module payloads, e.g. "Paste 9 fields"); mirrored in the
collapsed bar (`⧉ copy` / `↵ paste`). The bottom-pinned option was rejected.
**Sidebar clarification (user)**: the ACTIONS sidebar stays — it is the full
action roll (its own Paste GO + summary + context); the rail is the always-
visible shortcut, not a replacement.
Source of truth: Figma `utJEYsTx1OtEUUau9Fp2pR` (screens `89-39`, system `89-40`,
overview `89-38`). Builds on doc `14`; this doc tracks the **remaining** work
after P0–P5 and the live bugs found in browser QA (2026-11-11).

## 1. State audit — what is V6 vs what still isn't

**V6 already** (shipped `0.15.10`–`0.15.17`): masthead + LED context chip,
3-destination ribbon (Now/Library/Activity), Now empty/payload/field-sheet for
the **module** context, ACTIONS sidebar, run shelf (3 states), ⌘K palette,
Library vault, Activity ledger, paste shader overlay, square app icon.

**Still legacy (bridged inside Now by `renderPanelFor`)**: branding, page,
people/department, bulk, FAQ — these render the old tab panels (UI.V3) in the
V6 shell. The old renderers stay until each context's dedicated V6 view lands
and passes parity.

## 2. Live bugs found in browser QA (root causes in code)

| # | Symptom | Root cause | Fix phase |
|---|---|---|---|
| B1 | Context chip shows a stale target (`Module editor · Branding` on a module page) | `ctxTargetLabel()` reads the **clipboard lanes** (module→page→person→branding) instead of the CMS page, so an old branding snapshot leaks into the chip | F1 |
| B2 | The chip renders a caret `⌄` but clicking does nothing (dead dropdown) | `ctxChipHTML()` has no `data-cola-action`; no handler | F1 |
| B3 | On Now-empty there is **no Copy CTA** — module copy is only reachable via ⌘K | `renderNowEmpty()` renders only keyhints | F1 |
| B4 | Branding context still renders the V3 panel (SNAPSHOT/PANELS list) | `renderPanelFor('branding')` → `renderBrandingTab()` (bridge) | F3 |

## 3. Principles (binding for every phase)

- **One surface**: Now routes by context; Library is the vault; Activity is the ledger.
- **The chip tells the truth about WHERE you are** — derived from the CMS page
  (`detectContext` + page title), never from clipboard lanes. Payload state is
  communicated separately ("payload ready" in the bar line, badges in Now).
- **Handlers untouched**: engines, messages, storage, `tab-binding` stay as-is;
  each phase only re-renders one context's view and rewires its buttons to the
  existing actions.
- **Parity gate per phase** (doc `05` §5): a capability may only lose its legacy
  surface after its V6 view passes its smoke + the checklist item.
- Every phase ships its own `+0.0.1` version bump (release rule). After every
bump, `dist/unpacked` is re-extracted from the fresh zip so the local
"Load unpacked" folder always matches the released version.

## 4. Phases

### F1 — Context truth + affordance fixes (quick wins)
- `ctxTargetLabel()` → context-first: page title/name from `detectContext` and
  the CMS DOM (`document.title`, module title field, page label, list name).
  Lanes never feed the chip; they feed the **bar line** (`payload ready`) and Now.
- Chip becomes interactive: `data-cola-action="ctx-menu"` opens a small context
  menu anchored to the chip — Copy here / Paste here / Choose field groups /
  Open Library / Open Activity (enabled/disabled by context, same rules as the
  palette). `esc`/outside click closes. The caret is now honest.
- Empty state (screen 01) gains a primary **Copy here** GO button (context-named
  via `primaryLabels()`), placed above the keyhints; Figma layout preserved.
- Bar line (`barContextLine`) keeps lanes only for the "payload ready" suffix.
- **Accept**: chip on a module page shows `Module editor · <module title>`;
  chip click opens the menu; empty Now offers Copy; smoke asserts all three.

### F2 — Module payload identification (Now·module)
- Payload card identifies the copied module unambiguously: definition/type,
  region, editor type, prop count, captured-at, source host — plus the field
  group chips with real counts (already partially in place).
- After `copyModule`, land the user on the payload view (destination=Now,
  `nowView=payload`) with the Ready badge; copy again / discard stay reachable.
- Field sheet keeps live counts + mono preview (03 parity).
- **Accept**: copy→identify→groups→paste e2e, zero console errors, dry-run
  banner honest.

### F3 — Branding V6 view (replaces the V3 panel)
- Now·branding layout: **payload-style snapshot card** (project, panels, field
  count, captured-at) + panel selection as V6 grouprows with counts and
  All/None segmented control + ACTIONS sidebar (Copy/Paste GO, skipped-fields
  review with locate/dismiss/restore/copy-report as V6 rows and callouts).
- All existing handlers reused: `copyBranding`, `pasteBranding`,
  `brandingSetDismissed`, `selectedBranding`, import/export.
- **Accept**: full branding e2e (copy→paste→skipped review) renders zero legacy
  markup; `renderBrandingTab` retired from the Now path.

### F4 — Page V6 view
- Snapshot card (props/modules counts), selection chips (Properties / Modules),
  crawl progress delegated to the run shelf, dry-run as an honest V6 banner,
  paste gate as a V6 confirmation card, paste report (locate/dismiss/restore/
  copy/clear) as V6 rows.
- **Accept**: page e2e — copy, crawl (shelf), gate, props paste, modules run
  (shader overlay), report review.

### F5 — People & department V6 view
- Person payload card (fields/images counts, name), ZIP download, department
  copy/paste with queue progress in the run shelf, department report rows.
- **Accept**: person copy/paste + department copy/paste e2e with shelf progress.

### F6 — Bulk V6 view
- Scope segmented control (This page / All pages), scan status card, date-range
  filter as chips + date inputs (preserve `bulk-dock-smoke` assertions), junk
  filter row, Inactivate GO + last-run receipt.
- **Accept**: updated bulk smoke passes against the V6 layout (same behaviors).

### F7 — FAQ V6 view
- Context-split views: origin (capture: sources, groups, detect/manual pick),
  destination `faqlist` (build: source select, mapping, Build GO), run states
  (`faqedit`/`faqnew`/`faqquestion`) — run progress rides the shelf.
- **Accept**: FAQ smokes updated; capture→build→run e2e. → `faq-dock-smoke`
  passes unchanged (capture assertions green against the V6 view);
  `v6-shell-smoke` covers the build view (sidebar-only count-aware GO, mapping
  + rename wiring, mixed-capture block) and the run state (shelf-pointer
  language, Take over). Primary Copy/Paste gates centralized in
  `canPrimaryCopy()`/`canPrimaryPaste()` across rail/bar/palette/sidebar.

### F8 — Library, Activity & palette completeness
- Library: real search (the `⌘F` keyhint becomes functional), lanes, history,
  presets, exports, diagnostics.
- Activity: receipts, undo coverage note (undo engine scope is doc `12`), diff
  inspector, integrity checklist, JSON/CSV export.
- Palette: command registry audited against doc `14` §7 list; `G N/L/A`
  navigation; per-context commands.
- **Accept**: parity checklist re-walk with zero gaps. → ⌘F search filters the
  vault end-to-end in `v6-shell-smoke` (switch → filter → no-match → clear);
  Activity receipts + undo coverage note asserted; palette carries the full
  §7 set with per-context gating (Page crawl / New scan only on their
  contexts), `G N/L/A` rows present.

### F9 — Cleanup + QA matrix + release
- Retire the legacy renderers (`renderModulesTab/PageTab/PeopleTab/FaqTab/
  BrandingTab/BulkTab`) from the render paths once F2–F7 land (handlers stay).
- Remove unused assets (`material-symbols-outlined.woff2`), tighten CSS.
- Full QA matrix: contexts × dock modes (bottom/right/detached) × reduced
  motion × keyboard-only; overlay matrix from doc `14` §10.
- Release the completion series (bump per phase, final tag).
- **Accept**: render paths carry only V6 views (legacy panel functions
  deleted; unknown kinds → module empty state); bundle ships without
  `material-symbols-outlined.woff2`; 56 dead CSS blocks pruned; QA matrix
  (bottom/right/detached/reduced-motion/keyboard-only) clean with zero
  console errors; final release `0.15.32`, tag `v0.15.32`.

### Post-series fix — FAQ origin detection + page-scoped pins
- Bug: on a public FAQ page the dock read `FAQ list · manual` and Capture FAQ
  was disabled. Two causes: (a) the manual function pin was persisted globally,
  so a `faqlist` pin set while testing the CMS build page followed the user to
  the origin page; (b) a non-CMS origin page (lite bundle) was never detected
  as `faq`.
- Fix: pins are page-scoped (`{kind, host, path}`; legacy strings dropped on
  read); detection adds the lite-bundle signal (`Q4Faq` without `Q4Cloner`) and
  the engine’s `detectOriginGroups()` probe (in-page and over the detached
  message channel); the function switcher gains `FAQ origin`;
  `SHOW_DOCK {tab:'faq'}` lands on Now.
- **Accept**: `faq-dock-smoke` asserts chip = “FAQ origin” and Capture FAQ
  enabled with a foreign `faqlist` pin seeded; `v6-shell-smoke` asserts a
  foreign pin and a legacy string pin are dropped. → `0.15.33`.

### Post-series fix — Capture FAQ opened the dock chip
- Bug: “Capture FAQ” opened the context chip's function menu. The engine's
  `expandAll()` clicks every `[aria-expanded="false"]` to reveal accordions,
  and the dock's own context chip matches that selector.
- Fix: page scans and synthetic expansion skip the extension's own UI
  (`qaPage`/`qPage` over `#cola-dock-root`, `.cola-dock`, the toast host, the
  picker overlay and the palette), applied in `expandAll`,
  `detectOriginGroups` and `detectSectionedGroups`.
- **Accept**: `faq-capture` asserts `expandAll()` never clicks a dock chip and
  the dock markup is not detected as FAQ; `faq-dock-smoke` clicks the rail
  Capture FAQ and asserts the context menu stays closed. → `0.15.34`.

### Post-series fix — shortcuts are ⇧⇧ chords (double Shift)
- Change: the modifier is **both Shifts** pressed together, not a held `c`.
  `⇧⇧` + `K`/`F`/`C`/`V`/`N`/`L`/`A` (mapped by physical `code`).
- The second Shift raises a cheat-sheet toast (one row per chord, like the
  command panel, gated rows dimmed); releasing `⇧⇧` without tapping opens the
  command palette — even while the dock is collapsed (it expands first).
- Shift is never intercepted inside editable targets, so capitals keep working.
- **Accept**: `v6-shell-smoke` asserts the toast + its 5 rows and that the
  dimming matches the command gates, that `⇧⇧` alone opens the palette (also
  while collapsed, expanding the dock), that a fired chord does not also open
  the palette, that the chord is inert in an input, that a repeated keydown
  cannot re-fire, and that no hint still advertises `⌘`/`c`. → `0.17.2`.

### Post-series fix — Cola shortcuts are chords (`c` as the modifier)
- Bug: the dock bound `⌘K`/`⌘F` with `preventDefault()`, so the browser's own
  shortcuts stopped working (⌘F find).
- Fix: no modifier is bound. Hold `c` and tap the key (`c`+`k` palette, `c`+`f`
  library search, `c`+`c` copy, `c`+`v` paste); `g`+`n`/`l`/`a` navigates. The
  chord is inert while any input has focus, ignores auto-repeat, and fires only
  when the matching palette command is enabled. All hints show the chord form.
- **Accept**: `v6-shell-smoke` asserts ⌘F/⌘K/Ctrl+F are **not**
  `preventDefault`ed and open no dock UI, that the chord is inert while an input
  has focus, that a repeated `c` cannot fire copy, that a disabled `c`+`v` is
  inert, and that no palette row still advertises `⌘`. → `0.17.1`.

## 5. Sequencing

F1 + F2 (module core is the daily driver) → F3 (branding, user-reported pain) →
F4 → F5 → F6 → F7 → F8 → F9. F4–F7 are parallelizable per context.

## 6. Risks

| Risk | Mitigation |
|---|---|
| Handler drift while re-rendering | Touch render only; per-phase smoke asserts the same `data-cola-action` contracts |
| Parity regression | Checklist item per phase; legacy renderer stays until V6 view passes |
| Chip/menu vs CMS clicks | Menu is dock-scoped, `esc` first, never while typing in CMS fields |
| Postback remounts breaking state | Run-driven state via `computeRun()` already survives; keep it |
