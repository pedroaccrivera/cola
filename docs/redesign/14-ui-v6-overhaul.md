# 14 - UI.V6 Overhaul (planned, enters the roadmap first)

Status: **planned, not started.** Baseline: `main` @ `v0.15.9`.
Design source: Figma file `utJEYsTx1OtEUUau9Fp2pR` — **COLA:UI.V6** (frozen: Overview,
Screens ×15, System + token collection Dark/Light; user's manual adjustments preserved).

The roadmap previously planned three minors: 0.16.0 Bulk (doc `11`), 0.17.0 Audit
(doc `12`), 0.18.0 FAQ v2 (doc `13`). The **UI overhaul ships first** and takes the
`0.16.0` slot; the three feature minors shift one slot each. Rationale: the overhaul
is presentation-only, it is fully specified and QA'd in Figma, and every later
milestone draws its UI directly on V6 — shipping features on the old skin first
would mean styling everything twice.

---

## 1. What this milestone is

A **total visual replacement of the dock chrome** — "same bones, new skin":

- The content-script engine (extract, inject, crawl, provision, bulk, person bulk,
  branding review, FAQ build, audit, restore points) is **untouched**.
- The dock controller keeps every handler and every storage read; only the
  **render layer** is reorganized.
- The current 8-tab shell (Modules, Page, People, FAQ, Branding, Bulk, Audit,
  Library) becomes the V6 shell: **header** (brand, context chip, ⇧⇧ chord, pop out),
  **three destinations** (Now / Library / Activity), a persistent **run shelf**
  while any engine runs, and the V6 visual system (carbon chrome over the light
  document, one GO color, mono data).

## 2. Roadmap renumber (applied at milestone start)

| Milestone | Spec | Theme |
|---|---|---|
| `0.16.0` | **this doc** (`14`) | UI.V6 overhaul — the skin ships first |
| `0.17.0` | `11-bulk-0.17.0.md` | Bulk correctness + reversibility |
| `0.18.0` | `12-audit-0.18.0.md` | Audit: complete undo coverage + integrity |
| `0.19.0` | `13-faq-v2-0.19.0.md` | FAQ v2: image upload, CMS language field, publish research |

One docs commit re-headers specs `11`/`12`/`13` to their new versions, renames the
roadmap index to `10-roadmap-0.16-0.19.md`, fixes internal cross-references and adds
the `README.md` version note.

Dependency rule stays: **0.17.0 depends on 0.16.0's shipped skin** only in the sense
that new UI is drawn with V6 components; the bulk→audit *data* dependency
(`q4_bulk_inact_last.items` → bulk undo) is unchanged.

## 3. Non-negotiables (carried from doc `05` §3)

1. **Engines untouched.** No change to `content.js`, `page.js`, `person.js`,
   `branding.js`, `bulk-inactivate.js`, `faq.js`, `content-main.js`, `tab-binding.js`,
   `background.js` beyond zero-behavior adjustments (version bump only).
2. **No message or storage shape changes.** The 26 handlers, all `q4_*` keys, engine
   data shapes, the MAIN-world bridge wallet and run ownership stay as-is.
3. **Parity is a gate.** The feature-parity checklist (doc `05` §5) must be 100 %
   reachable in V6 before the release tag. The `⌘K` palette is the backstop: every
   engine action must have a command.
4. **Local-only tests.** Each phase updates the relevant harness; `npm run release`
   keeps packing only the runtime allowlist.
5. **English-only product** (roadmap principle 7).

## 4. Frozen design decisions (from the Figma file)

- **One GO color**: purple `#4533EE` (`signal`) in both modes. Text and small
  indicators speak through **`signal-ink`** (`#A78BFA` dark / `#4533EE` light) —
  WCAG-audited: 1,011 texts, 0 contrast failures.
- **Motifs**: scan frame (sunken well), state LED, panel legend, keycap, index,
  quiet grid. **Corner brackets are retired** (user decision, removed in Figma).
- **Paste shader overlay (0.16.0, reworked `0.15.25` per user reference video)**:
  while a paste **or a copy** is running, the dock auto-collapses and a
  full-viewport **dot-matrix wave** covers the CMS (`#cola-shader`,
  z 2147481990 — under the dock, so the bar stays clickable; appended to
  `document.body`). The effect: a near-black veil over which a canvas draws a
  grid of dots (spacing 28px, signal purples with sparse amber) that light up
  along a diagonal wavefront sweeping left→right (~2.4s per sweep), then fade
  back to a dim base — matching the user's reference recording. A bottom-center
  mono caption carries the run label + count. **It replaces the engines' modal
  overlays**: the dock patches `Q4Branding/Q4Page/Q4BulkInact/Q4Person/
  Q4Cloner` overlay APIs (same isolated world, UI-only delegation) so
  `showOverlay/setOverlayProgress/completeOverlay/failOverlay` drive the
  shader — engine logic untouched. **Pause/Resume live in a persistent run
  toast** while the shader is up. Triggers: sync copies (module/person) +
  sync pastes (module/page props/person/branding) + engine runs (page-paste,
  dept-paste, crawl, dept-copy). Canvas + rAF; `prefers-reduced-motion` shows
  a static dim grid; graceful fallback when the 2D context is unavailable.
- **Typography**: Space Grotesk (interface) + IBM Plex Mono (data). Mono never
  carries interface copy; Space Grotesk never carries data.
- **Motion**: 120 ms (hover/focus) and 180 ms (open/close, palette, shelf) ease-out;
  LED pulse 1.2 s while running; no bounce, no spring; honor `prefers-reduced-motion`.
- **Light mode is deferred (user decision: dark first)** — the token map and
  Screens 15 remain the spec, but 0.16.0 ships the dark chrome only; `q4_theme`
  keeps its storage value and the light pass lands as a follow-up minor.

## 5. Token map (Figma collection → CSS variables)

`dock.css` already owns the `--cola-*` namespace; V6 re-binds it and adds the missing
tokens. Values from the token collection (post-a11y state):

| Figma var | CSS var | Dark | Light |
|---|---|---|---|
| `bg` | `--cola-bg` | `#0E1113` | `#F4F6F5` |
| `panel` | `--cola-panel` | `#14181B` | `#FFFFFF` |
| `panel-2` | `--cola-panel-2` | `#1A2024` | `#EEF1F0` |
| `sunken` | `--cola-sunken` | `#0A0D0F` | `#E7EBEA` |
| `text` | `--cola-text` | `#F2F6F7` | `#141B18` |
| `text-2` | `--cola-text-2` | `#A9B4BA` | `#46524D` |
| `text-3` | `--cola-muted` | `#7E8B94` | `#5F6D66` |
| `line` | `--cola-line` | `#232B30` | `#DEE4E1` |
| `line-2` | `--cola-line-2` | `#353F46` | `#C3CCC7` |
| `signal` | `--cola-signal` | `#4533EE` | `#4533EE` |
| `signal-soft` | `--cola-signal-soft` | `#120F30` | `#DBD8F6` |
| `on-signal` | `--cola-on-signal` | `#FFFFFF` | `#FFFFFF` |
| `signal-ink` | `--cola-signal-ink` | `#A78BFA` | `#4533EE` |
| `amber` / `amber-soft` | `--cola-amber` / `--cola-amber-soft` | `#FFB547` / `#33270F` | `#8A5A00` / `#F7EED2` |
| `danger` / `danger-soft` / `on-danger` | `--cola-danger` / `--cola-danger-soft` / `--cola-on-danger` | `#FF6B55` / `#341310` / `#1C0805` | `#B3261E` / `#F9E2DE` / `#FFFFFF` |
| `info` / `info-soft` | `--cola-info` / `--cola-info-soft` | `#5BC8FF` / `#0F2A3A` | `#1D5FA0` / `#E1EEF7` |
| `grid` | `--cola-grid` | `#181E22` | `#E7EBEA` |
| `space-1..7`, `radius-s/m/pill`, `control-h`, `bar-h` | spacing/radius/height custom props | — | — |

Type scale (13 styles → custom props + utility classes): `Display/L 34/44 -1.2`,
`Display/M 24/34`, `Display/S 24/32`, `Title/L 18/24`, `Title/M 15/18`, `Body/L 15/21`,
`Body/M 13/19`, `Body/S 12/19`, `Label/M 11/14 +1.2 caps (mono)`, `Mono/L 12/16`,
`Mono/M 11/16`, `Mono/S 10/14 +0.8`, `Numerals/L 24/36`.

The Light column is shipped as variables (near-zero cost) but unpolished until the
light follow-up: the dark values are the QA target for 0.16.0.

## 6. Component inventory (16 sets → CSS primitives)

| Figma set | Class | Used for |
|---|---|---|
| Kbd | `.cola-kbd` (Surface: Dark/Signal) | `⇧⇧ K`, `⏎` in GO buttons, step keys |
| Button | `.cola-btn` (type × size × state) | GO (`signal`, white label + `⏎`), Preview, Cancel, Danger |
| Nav Tab | `.cola-navtab` | the 3 destinations |
| Context Chip | `.cola-ctx` | header context (kind · target) |
| Filter Chip | `.cola-chip` (state × count) | field groups, bulk scope chips |
| Badge | `.cola-badge` (6 tones) | Ready/Running/Warning/Danger/Info/Neutral |
| Checkbox | `.cola-check` | field-group grid, bulk rows |
| Input / Select | `.cola-input` / `.cola-select` | search, filters, mappings |
| List Row | `.cola-row` (15 tone×state) | lanes, receipts, bulk items |
| Command Row | `.cola-cmd` | `⌘K` palette results |
| Callout | `.cola-callout` (4 tones) | safety copy (danger/amber/info/signal) |
| Step | `.cola-step` (3 states) | Copy → Review → Apply progress |
| Run Bar | `.cola-runbar` (3 states) | the run shelf |
| Toast | `.cola-toast` (3 tones) | action feedback + UNDO |
| Segmented | `.cola-seg` | date mode, scope, week/quarter |

The 15 Screens page is the view contract: 01 empty Now, 02 payload review, 03 field
sheet, 04–06 page/clone flows, 07 bulk, 08–11 library/activity, 12–14 narrow/mobile,
15 light.

## 7. IA mapping: 8 tabs → 3 destinations + palette (parity table)

| Current surface | V6 home |
|---|---|
| Column A: context card + clipboard lanes + Copy/Paste split | Header **context chip** + **Now** |
| Modules tab (clipboard, inject groups, history, presets, export/import) | **Now** (payload review + field sheet) · history/presets/export → **Library** |
| Page tab (snapshot, selection, crawl, paste gate, dry run, report) | **Now** · Page editor view; crawl progress → **run shelf**; report review → Now sub-view |
| People tab (person, department, ZIP) | **Now** · Person editor / Person list views |
| FAQ tab (capture / build / run) | **Now** · FAQ origin / Faq List / run views (already context-driven) |
| Branding tab (panels + review) | **Now** · Branding view |
| Bulk tab (scope, scan, filters, inactivate, report) | **Now** · List grid view |
| Audit tab (timeline, diff, undo, integrity) | **Activity** (the ledger) |
| Library tab (snapshots, data & diagnostics) | **Library** (the vault) |
| Column C: run console + Recent | **Run shelf** (persistent bar) + Activity detail |
| Tab strip: Pop out / detach / collapse | Header controls (behavior unchanged) |
| Toolbar icon (`TOGGLE_DOCK`) | Unchanged |

`detectContext()` already returns the CMS kind; it now also routes the **Now view**.
Legacy `q4_dock_state.tab` values are **not** migrated (user decision: clean reset) —
unknown or legacy values fall back to `now`, and the dock writes only the new
`destination` field.

⇧⇧ chord commands (backstop so nothing becomes unreachable): Copy, Paste,
Choose field groups, Dry run, Page crawl, Scan, Inactivate, New scan, Build FAQ,
Open Activity, Open Library, Export/Import JSON, Load preset, Toggle theme,
Pop out, Collapse. Command registry = `{ id, label, kbd, context?, run() }` —
commands are enabled/disabled by context, exactly like column A today.

## 8. Files touched / untouched

| Path | Change |
|---|---|
| `scripts/dock.css` | **Full rewrite** on V6 tokens (dark chrome, 3 dock modes) — **no legacy fallback** (user decision: clean cut, no `q4_skin` flag) |
| `scripts/dock.js` | Render layer reorganized (shell, context router, palette, shelf, ledger); **handlers preserved** |
| `fonts/space-grotesk-{400,500,700}.woff2`, `fonts/ibm-plex-mono-{400,500,600}.woff2` | **New** (latin subsets, OFL, `font-display: swap`) |
| `scripts/release.js` | Allowlist: swap the font list to the 6 new woff2 files; drop unused families in cleanup |
| `popout/panel.{html,js}` | Inherits the dock render (detached host) — minor host tweaks only |
| `manifest.json`, `package.json`, `README.md`, `docs/redesign/PROGRESS.md` | Version + docs |
| Engines, messages, storage shapes, MAIN bridge, `tab-binding.js` | **Untouched** |

## 9. Phases (each = one PR on `feat/ui-v6-0.16`)

| Phase | PR | Scope | Exit criteria |
|---|---|---|---|
| **P0** | `feat(ui-v6): tokens, fonts, primitives, header` | `dock.css` rewrite, fonts, 16 primitives, header (brand/ctx chip/⌘K trigger/pop out) | Dock renders the V6 shell with existing panels in a mapped slot; dark theme; bottom/right/detached modes; zero console errors |
| **P1** | `feat(ui-v6): Now — payload, field sheet, paste` | Context router; payload review (02); field sheet with live counts + mono preview diff (03); paste gate, toasts, steps | Module copy→review→paste (selective) e2e with zero console errors; dry-run banner honest |
| **P2** | `feat(ui-v6): Now — page, people, branding, bulk, FAQ` | Remaining context views; crawl/gate/dry-run; bulk chips + filters (07); FAQ capture/build | All engine actions reachable from Now on their contexts; run shelf shows crawl/bulk/FAQ progress |
| **P3** | `feat(ui-v6): Library + ⌘K palette` | Vault (lanes, search, presets, data & diagnostics); command registry + palette UI | Parity items that moved to Library work; ⌘K opens anywhere the dock exists, esc closes, commands context-filtered |
| **P4** | `feat(ui-v6): Activity + run shelf` | Shelf bar (3 states), receipts, undo, diff inspector, integrity; empty states (light pass deferred — §14 #4) | Long run survives collapse + postback; undo flow intact |
| **P5** | `chore(ui-v6): parity audit, QA, release` | Parity checklist walk, QA matrix, a11y (keyboard-only, reduced motion), release | §12 gates pass; tag `v0.15.14` |

Sequencing: P0–P1 first (the skin proves itself on the core flow), then P2–P4
(context breadth), P5 last. P2 items are parallelizable per context.

**Status.** P0 (shell/tokens/fonts) ✓, collapsed-bar quick actions + run chip ✓,
paste shader overlay ✓, **P1 — Now destination** ✓, **P2 — Now contexts + run
shelf** ✓, and **P3 — Library + ⌘K palette** ✓. The Now sidebar is context-aware
(payload actions for modules; a TARGET card + lane readiness for
page/people/branding/bulk/FAQ) and a persistent **run shelf** (progress +
Pause/Resume + Open activity) rides above the status line for every engine run.
Library is the vault (lanes, history, presets, data export/import, diagnostics)
and the **⌘K command palette** is the backstop: a context-filtered registry
(copy/paste, field groups, dry run, scan/inactivate, build FAQ, open
Now/Library/Activity, export, theme, pop out, collapse) opened by the masthead
trigger or ⌘K, filtered by typing, run with ⏎, dismissed with esc. **P4 — Activity
+ run shelf** ✓: the shelf has 3 states (running / done receipt / idle-hidden) and
Activity is the ledger (session + safety card, undo, timeline with JSON/CSV export,
and the inspector with diff + integrity). **P5 — parity, QA, release** ✓: doc `05`
§5 checklist fully ticked, 9/9 harnesses green, PROGRESS.md updated, released as
`0.15.14`. Version bumps: P1 `0.15.10`, P2 `0.15.11`, P3 `0.15.12`, P4 `0.15.13`,
P5 `0.15.14`. **Figma-fidelity pass** (`0.15.15`): the shell was rebuilt from
`get_design_context` on screens 01/02/03 + 11 — mast 56 with the LED context chip
(kind · target ⌄), 96px navtabs with the 2px signal-ink underline, sunken
EmptyZone with the quiet grid (screen 01, no sidebar), 18px titles, 20px step
boxes, GO/secondary/ghost buttons, the 3px-bar callout, the PREVIEW side card on
the field sheet (screen 03), and the 56px collapsed bar (screen 11: LED +
wordmark + mono context line · ⌘K / ↵ paste / esc collapse). Verified in a real
browser against the Figma renders via a headless-Chrome screenshot harness
(`test/preview-v6.html`, local-only). **App icon** (`0.15.16`): the toolbar and
store icons now use the chosen UI.V6 mark (`c|`, node 141:15) rendered at 16/48/128.
**F4 — page V6 view** (`0.15.26`) ✓: dedicated Now·page view (F3 pattern) — legend
`PAGE // N PROPS · M MODULES`, snapshot card (route/project/properties/modules),
paste-includes grouprows with All/None seg, module rows, paste-gate/dry-run V6
cards, paste report with locate/dismiss/restore; sidebar ACTIONS roll (Paste page
GO, Copy page, Copy contents, Dry run, Export/Import, Clear) — legacy panel
retired from Now; `copyPage` stamps `_meta`. Smoke asserts all views with the
context stub (`isPageEditPage`/`isBrandingPage` flip). **F5 — people V6 view**
(`0.15.27`) ✓: dedicated Now·people view (F3 pattern) — legend `PEOPLE // N
FIELDS · M IMAGES`, snapshot card (name/department/fields/images), department
person list (name · load), department copy/paste progress via run shelf callout,
paste report (N DONE · M ERRORS) as grouprows; sidebar ACTIONS roll (Paste
person GO with field count, Copy person here, Download images ZIP, Copy
department, Department ZIP, Paste department, Export/Import) — legacy panel
retired from Now. Smoke asserts all views including the people block with the
`isPersonListPage` stub. **F6 — bulk V6 view** (`0.15.28`) ✓: dedicated
Now·listgrid view (F3 pattern) — legend `BULK // N PENDING · range`, scope
segmented control (This page / All pages, `.cola-seg__btn.on`), scan status card
(pending/inactive/no-date counts), date filter card (All/Before/Between/After
seg + date inputs + column override, stale warnings), "Test" junk filter row,
last-run receipt card; runs point to Pause/Resume on the run shelf. Sidebar
ACTIONS roll (Inactivate GO count-aware, Scan or Cancel scan/Resume, TARGET ·
List grid callout). **`bulk-dock-smoke` passes unchanged against the V6 layout**
— every date/junk assertion survived the re-skin. **Context chip = function
switcher** (`0.15.29`) ✓: the chip menu no longer lists the detected context's
options (Copy/Paste live in the rail and the view sidebar) — it lists the six
functions (Module/Page/Person/Branding/List grid/FAQ list) with the detected
one marked and the active one highlighted, plus Library/Activity navigation.
Picking one persists `q4_ctx_override`, which `nowKind()` honours (view routing
+ rail/primary actions follow the pinned function); the chip shows the pinned
function with a `manual` tag and an `Auto-detect (detected label)` row returns
control to detection. Smoke drives the full switch → pin → auto-reset cycle.

**F7 — FAQ V6 views** (`0.15.30`) ✓: the three FAQ states land as dedicated Now
views. **Capture** (origin `faq`): source card (active host + url, per-source
select, Restore previous / Remove source with their confirm callouts), lists
roll with per-list question counts (draft adds rename + remove), draft/mixed/
picker/skipped-empty callouts, LAST BUILD receipt; sidebar = Detect page /
Pick manually (+ Cancel pick) and the Save capture GO (count-free, draft →
"Save & switch source" for cross-source). **Build** (destination `faqlist`):
source card + per-list build cards (check, rename, Auto/append/create-new
mapping select) with mixed-capture blocked state, RUNNING callout pointing to
the run shelf, receipt; sidebar = count-aware `Build N lists · Q questions` GO.
**Run states** (`faqedit`/`faqnew`/`faqquestion`): RUNNING/FINISHED cards +
Take over in the sidebar, progress language points at the run shelf.
Gating is centralized: `primaryLabels()` = Capture FAQ / Build FAQ on FAQ
kinds, `canPrimaryCopy()` (capture only on the origin page) and
`canPrimaryPaste()` (build only on `faqlist` with a non-mixed capture, a
non-empty selection and no active run) now feed the rail, the collapsed bar,
the palette and the sidebar GO — listgrid keeps its own Scan/Inactivate
routing. `faqActiveSource()` resolves the active source from `sources[]`
(`active` flag → `activeSourceId` → snapshot fallback), so the source card
shows the real host on raw snapshots too. `faq-dock-smoke` passes UNCHANGED
(engine-normalized seed); `v6-shell-smoke` gains F7 build/run blocks asserting
the sidebar-only Build GO, mapping/rename wiring and the shelf-pointer run
language.

**F8 — Library, Activity & palette** (`0.15.31`) ✓: the Library is now a
searchable vault — `⌘F` (dock-scoped like `⌘K`; the empty-state keyhint is
real) opens the Library from any destination with a focused
`Search the vault…` input that filters lanes, history and presets by name and
summary (original-array indices are preserved so Load/Paste/Delete keep
working on filtered rows), hides empty sections, shows an honest
`No matches for "…"` note and a clear button; Data/diagnostics stay below the
filter. Activity gains a **Receipts** roll (page/branding paste fields +
skipped, bulk `N of M`, FAQ `lists · added · errors`) and the honest **undo
coverage note** (restore points cover module and person pastes; page and
branding pastes offer locate/dismiss/restore in their reports; bulk and FAQ
runs are not undoable). Palette registry audited against §7 — added the four
missing commands: **Page crawl** (page context, `copyContents`), **New scan**
(list grid, discards the current scan then rescans), **Import JSON** (jumps
to the vault and opens the file picker) and **Load preset** (backstop jump to
the Library); `G N/L/A` navigation was already in. Smoke covers palette
parity (context-gated commands), Activity receipts + undo note, and the full
⌘F cycle: switch → filter → no-match note → clear.

**Post-series fix — shortcuts are ⇧⇧ chords** (`0.17.2`) ✓: the modifier
moved from a held `c` to **both Shifts**. Pressing the second Shift raises a
cheat-sheet toast (`#q4chord-hint`, fixed on `document.body` so it shows while
the dock is collapsed or docked to the side) that lists every chord — one row
per key, like the command panel — with gated commands dimmed. Releasing ⇧⇧
without tapping a chord **opens the command palette** (the dock expands first,
since the palette is an in-dock overlay). The chord set is now `K` palette, `F`
Library search, `C` copy, `V` paste, `N`/`L`/`A` navigation; keys are mapped by
physical `code` so caps/layout cannot break them. Shift handling is skipped
entirely inside editable targets (Shift must keep typing capitals), auto-repeat
is ignored, and `esc`/`blur` dismiss the toast.

**Post-series fix — Cola shortcuts are chords, never modifiers** (`0.17.1`) ✓:
the dock bound `⌘K`/`⌘F` and called `preventDefault()`, which stole the
browser's own shortcuts (⌘F find stopped working). Cola no longer binds any
modifier: hold **`c`** and tap the key — `c`+`k` command palette, `c`+`f`
library search, `c`+`c` copy, `c`+`v` paste — and `g`+`n`/`l`/`a` navigates
(documented in the palette rows). The chord is **inert while any input has
focus** (browser, page or the dock's own fields), auto-repeat while `c` is held
is ignored, and `⌘`/`Ctrl`/`Alt` keydowns are left entirely to the browser. A
chord only fires when its palette command is enabled, so a stray `c`+`v` can
never start a destructive paste/inactivate. Every hint (`⇧⇧ K` in the mast, the
empty-state keyhints, the Library search row, the palette rows) now shows the
chord form.

**Post-series fix — Capture FAQ clicked the dock chip** (`0.15.34`) ✓: the FAQ
engine's `expandAll()` walks `[aria-expanded="false"]` to reveal collapsed
accordions, but the dock's own context chip is one of those buttons — so every
“Capture FAQ” click also toggled the chip's function menu. Page scans and
synthetic expansion now skip the extension's own UI
(`#cola-dock-root`/`.cola-dock`/toast host/picker overlay/palette) via
`qaPage`/`qPage`, applied to `expandAll`, `detectOriginGroups` (evergreen,
`<details>`, `<dl>`, `aria-expanded`) and `detectSectionedGroups` headings —
the dock can no longer be expanded or captured as page content. Regression
coverage: `faq-capture` asserts `expandAll()` never clicks a dock chip and the
dock is not detected as FAQ; `faq-dock-smoke` clicks the rail Capture FAQ and
asserts the context menu stays closed.

**Post-series fix — FAQ origin detection + page-scoped pins** (`0.15.33`) ✓:
a public FAQ page (the lite bundle injected by the toolbar icon on a non-CMS
site) is detected as `faq` origin: the chip reads “FAQ origin”, Now opens the
capture view and Capture FAQ is enabled. Detection uses the lite-bundle signal
(`Q4Faq` without the CMS `Q4Cloner`) and the engine’s own
`detectOriginGroups()` probe on full-suite origin pages; the detached host
runs the same probe over the message channel. Manual function pins are now
page-scoped (`{kind, host, path}`): a pin set while testing the CMS FAQ build
page no longer follows the user to an origin page and disables capture, and
legacy global string pins are dropped on read. The function switcher gained
the `FAQ origin` entry (capture stays reachable when auto-detection is wrong),
and `SHOW_DOCK {tab:'faq'}` lands on Now on origin pages instead of relying on
the retired legacy tab value. Regression coverage: `v6-shell-smoke` seeds a
foreign pin plus a legacy string; `faq-dock-smoke` seeds a cross-host
`faqlist` pin and asserts “FAQ origin” + enabled Capture FAQ.

**F9 — cleanup + QA matrix + release** (`0.15.32`) ✓: the legacy render layer
is gone — `renderPanelFor`/`renderContextPanel`/`renderColA`/`renderColB`/
`renderColC` and the legacy tab renderers (`renderModulesTab/PageTab/
PeopleTab/BrandingTab/FaqTab/BulkTab` + the legacy FAQ capture/build/run
source card, run card and last-receipt builders) are deleted (~770 lines);
handlers stay and every context routes through its V6 view, with unknown
kinds falling back to the module empty state. The dead `renderPageReport`
went with them (`renderBrandingReport` survives — the V6 branding view
reuses it). `material-symbols-outlined.woff2` (1.1 MB, zero references) is
removed from the bundle, and 56 dead CSS blocks (35 classes orphaned by the
retirement — legacy shell chrome, lane rows, split halves, the run console,
banner warn/info variants) are pruned (−6.4 KB). QA matrix re-walked: bottom
/ right / detached (`popout/panel.html` renders the full V6 shell) /
`prefers-reduced-motion` / keyboard-only (⌘K, ⌘F, esc, Enter, arrows, and
`:focus-visible` outlines) — all clean.

## 10. QA gates (carried + new)

Per phase, in order (roadmap §4): `node --check` on touched scripts → local suite
(all existing harnesses + updated smokes) → dock smoke renders the changed surface
with stubbed `chrome.*` and **zero console errors** → `npm run release` sanity →
docs updated in the same commit.

Matrix additions for this milestone:

- Destinations × contexts × dock modes (bottom/right/detached), **dark theme**
  (the light pass is a follow-up minor).
- `⌘K` on every context: open, filter, run, esc; no CMS keystroke conflict at 320px.
- Run shelf across postback and tab switch; Cancel from the shelf.
- Paste shader overlay: rises on every paste surface (module, page props,
  page-gate props→modules run, person, branding, department run); auto-collapses
  once per run (no re-collapse if the user expands mid-run); caption carries
  the run label + count; closes ≤ 250 ms after the run ends; reduced-motion
  keeps a static veil; bar remains clickable above it.
- Keyboard-only pass over the three destinations; `prefers-reduced-motion` kills
  the LED pulse and the 180 ms transitions.
- Contrast: re-run the token spot-check (Figma audit already reports 0/1,011);
  verify `signal-ink` lands on all small purple text in code, not just Figma.
- Regression: the historical bug list (doc `05` §7) re-run.

## 11. Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | Parity gap: a capability lost in the 8→3 reorg | §7 table + palette backstop + P5 parity walk before tag |
| 2 | Render reorg breaks a handler | Handlers untouched in place; each PR keeps the phase's interactive assertions |
| 3 | Three dock modes regress visually | Mode matrix in every phase's smoke, not only P5 |
| 4 | Fonts weight/flash | Latin subsets only, `font-display: swap`, system fallback stack (`"Space Grotesk", "Hanken Grotesk", Inter, system-ui`) |
| 5 | Shortcuts clashing with the browser/CMS editors | **Resolved in `0.17.1`/`0.17.2`**: Cola never binds a modifier — shortcuts are **⇧⇧ chords** (press both Shifts, then tap the key) and are inert while any input has focus, so `⌘K`/`⌘F`/`Ctrl+F` stay with the browser. `esc` first |
| 6 | innerHTML re-render flicker with new motion | Render logic unchanged; transitions on open/close only, disabled during drag-resize (existing behavior) |
| 7 | No fallback skin (clean cut) | Parity gates per phase + the smoke matrix catch regressions; any phase can be reverted at PR level before merge |

## 12. Release checklist (milestone-level)

Release version: **`0.15.14`** — the overhaul shipped as sequential `+0.0.1`
patch bumps (P1 `0.15.10` … P5 `0.15.14`), per the per-phase bump rule. The tag
is `v0.15.14` (the roadmap `0.16.0` slot is the planning label for this work).

- [x] `manifest.json` / `package.json` / `README.md` → `0.15.14`.
- [x] `PROGRESS.md` section: problem, design, phases, verification, honest limits.
- [x] Parity checklist (doc `05` §5) fully ticked.
- [x] `npm run release`; zip contains the V6 skin + fonts; `manifest` reports `0.15.14`.
- [x] `git tag -a v0.15.14`.

**Completion series** (`0.15.15`–`0.15.32`, doc `15`): fidelity pass, icon,
F1–F9 at `+0.0.1` per phase (chip function switcher `0.15.29`, FAQ views
`0.15.30`, library/receipts/palette `0.15.31`, cleanup + QA matrix
`0.15.32`). Post-series fixes `0.15.33` (FAQ origin detection on lite/origin
pages + page-scoped function pins) and `0.15.34` (page scans and `expandAll()`
skip the dock's own UI — Capture FAQ no longer opens the context chip). Final
tag `v0.15.34`; `dist/unpacked` re-packed after every bump;
all 9 local harnesses green at every step.

## 13. Out of scope

Engine behavior, bulk date-format fix (→ 0.17.0), audit undo coverage (→ 0.18.0),
FAQ v2 (→ 0.19.0), **light-mode pass (user decision: dark first — a follow-up minor)**,
WCAG certification (the heuristic integrity check stays),
multi-user/telemetry/backend, server-side lock detection.

## 14. Open decisions — RESOLVED (user, 2026-11-11)

| # | Decision | Outcome |
|---|---|---|
| 1 | Legacy skin fallback | **No — clean cut.** No `q4_skin` flag, no `dock-legacy.css`; the old skin is replaced outright |
| 2 | Bundle fonts | **Yes** — 6 woff2 (Space Grotesk 400/500/700, IBM Plex Mono 400/500/600), latin subsets, OFL, `font-display: swap` |
| 3 | `⌘K` scope | **Dock-scoped** — keydown only when the dock hosts the key / is expanded on a non-editable target; never while typing in a CMS field |
| 4 | Light chrome | **Deferred (dark first)** — tokens and Screens 15 stay as the spec; the light pass is a follow-up minor |
| 5 | Legacy tab state | **Clean reset** — no read-migration; unknown/legacy `q4_dock_state.tab` values fall back to `now`; the dock writes only `destination` |
