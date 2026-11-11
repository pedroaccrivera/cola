# Cola - Redesign Plan (v0.12.5 → v1.0 "Cockpit")

This folder is the complete redesign proposal for the Cola Chrome extension. It is a
planning artifact, not a wired implementation. Every claim below is grounded in the
current codebase (`manifest.json`, `popup/`, `scripts/`, `DESIGN.md`).

> **Post-0.15 roadmap:** the 0.13.x phases below are historical (all delivered).
> For the current baseline (0.15.9) and the planned 0.16.0–0.19.0 milestones, see
> `10-roadmap-0.16-0.19.md`.

Branch: `design/sidepanel-redesign`

---

## 1. Design read

**Reading this as: a redesign of a power-user CMS operator tool whose feature set has
outgrown a 380x520 popup - a dense, clinical "mission control" product UI (not a
marketing page), leaning toward an in-page bottom dock (rodapé) as the primary surface
with a pop-out full-tab workspace as the escape hatch, keeping the Obsidian Utility
identity but boosted to the **vibrant** palette (neon lavender accent, vivid violet
primary, #4ade80 success) with Hanken Grotesk / Inter / JetBrains Mono.**

Because this is a dense product UI, the landing-page machinery of the taste skill
(hero discipline, marquee limits, logo walls, section rhythm) does **not** apply - see
the skill's own "Out of Scope" rule for dashboards and admin panels. What *does* apply,
and is enforced throughout this plan: iconography discipline (no emoji, one icon family),
shape and color consistency locks, WCAG AA contrast, motivated motion only, reduced-motion
support, and truthful copy.

### Dials (calibrated for an app surface, not a page)

| Dial | Value | Rationale |
|------|-------|-----------|
| `DESIGN_VARIANCE` | **3** | Utilities win on predictability. Systematic, aligned, no asymmetrical flourishes. |
| `MOTION_INTENSITY` | **3** | Runs are long-lived and navigate the tab dozens of times. Motion must inform state, never perform. |
| `VISUAL_DENSITY` | **8** | Cockpit. Mono for data, hairline separators, plain layout over decorative cards. |

---

## 2. The one-line verdict

> **Cola is an app trapped in a popup. Move the primary surface to a full-width bottom dock
> injected into the CMS page (context column, workspace column, runs column), add a pop-out
> full-tab workspace for deep work, and preserve the entire content-script engine unchanged.**
> The redesign adopts the **vibrant Obsidian** palette and adds a sixth tab, **Audit**
> (timeline, restore points, diff, integrity), as net-new safety scope.

The engine (extract/inject/crawl/provision/bulk engines, message contract, storage keys)
is the valuable, hard-won part and it stays. Only the **shell** changes.

---

## 3. Why the current format fails

Documented from the code, not assumed:

1. **A popup cannot host a run that drives the page.** A Chrome popup closes on any
   outside click, but page crawl, modules paste/provision, bulk inactivate, and
   department copy/paste all *navigate the CMS tab* repeatedly. The current workaround is
   the tab-pinning system (`q4_page_crawl`, `q4_page_paste`, `q4_bulk_inact_*`,
   `q4_person_bulk`, plus the "active run belongs to another tab" banners in
   `popup/popup.js`). The architecture is fighting the form factor.
2. **There is more functionality than a popup can show.** Six tabs (Recent, Page, People,
   Branding, Bulk, Presets), four independent snapshots, three run engines, four
   export/import flows. The Page, People and Branding panes already exceed 520px and
   scroll inside themselves.
3. **Two divergent UIs.** The popup and the in-page FAB (`scripts/content.js`
   `injectToolbar`) duplicate a subset of the same actions with different affordances.
4. **Visual debt.** Mixed corner radii (2/4/6/8px), emoji used as icons (`📋 📥 🎨 📄 ⚠`),
   10-12px text stretched across many micro-labels, and `fixed` app-bar/footer inside a
   520px popup.
5. **Naming drift.** "Recent" means module history. "Bulk" means bulk *inactivate*.

See `01-format-decision.md` for the full audit and option matrix.

---

## 4. Documents in this plan

| File | What it covers |
|------|----------------|
| `01-format-decision.md` | Audit of the current shell; popup vs bottom dock vs side panel vs full tab, scored. The recommendation and why. |
| `02-information-architecture.md` | The dock shell (tab strip, three columns, status bar), context-first actions, clipboard lanes, run console, key flows. |
| `03-visual-system.md` | Obsidian Utility retuned for the dock: type, color, shape, iconography, motion, elevation, accessibility. |
| `04-components.md` | Component inventory with all interaction states, including the dock chrome and Audit parts. |
| `05-migration-plan.md` | Content-script dock, reserved space, re-injection, pop-out page, phased rollout, risk register, QA matrix. |
| `06-audit-and-safety.md` | The Audit tab: timeline, restore points, diff, integrity checks, and the honest limits of rollback. |
| `07-prd-alignment.md` | Maps the Stitch PRD to real / new / adjust / drop, so we build the right thing. |
| `08-selective-injection-and-dry-run.md` | Specs for the two net-new controls: partial paste by field group, and non-committing previews. |
| `09-bulk-date-filter.md` | Bulk date-range + "Test" junk filters (delivered in 0.15.9). |
| `10-roadmap-0.16-0.19.md` | Post-0.15 roadmap: index, sequencing, quality gates, open decisions. |
| `14-ui-v6-overhaul.md` | 0.16.0 spec: UI.V6 overhaul — the skin ships first. |
| `11-bulk-0.17.0.md` | 0.17.0 spec: unambiguous date order + re-activate the last run. |
| `12-audit-0.18.0.md` | 0.18.0 spec: branding/bulk/page rollback + integrity checks. |
| `13-faq-v2-0.19.0.md` | 0.19.0 spec: FAQ image upload (spike-gated), CMS language field, publish research. |
| `mockup/cola-devdock.html` | Design board: vibrant DevDock, six tabs (incl. Audit), collapsed state, region legend, palette. |
| `mockup/cola-dock.html` | Earlier bottom-dock board (Obsidian standard palette). |
| `mockup/cola-board.html` | Side-panel board, kept for comparison. |
| `mockup/cola-panel.html` | Interactive side-panel mock, kept for comparison. |

---

## 5. Roadmap at a glance

| Phase | Deliverable | Engine risk |
|-------|-------------|-------------|
| 0 | Dock spike: content-script dock toggles, reserves bottom space, drives one existing handler (module copy) | none |
| 1 | Dock shell: tab strip, three columns, status bar, collapse + resize (columns A and C) | none |
| 2 | Modules tab (clipboard + history + presets + export) | none |
| 3 | Pages tab (props + modules crawl/provision) | low (UI only) |
| 4 | People tab (person + department + ZIP) | low |
| 5 | Branding tab (panels + skipped review) | low |
| 6 | Bulk tab | low |
| 7 | Retire the FAB (the dock replaces it); simplify tab binding | none |
| 8 | Pop-out page + Library; polish, a11y, dark mode, keyboard, performance QA | none |
| 9 | **Audit tab**: restore points, timeline, diff, integrity, export (doc `06`) | new scope |

The engine-facing order (Phases 2-6) can be parallelized because each workspace is a
presentation layer over already-existing message handlers.

---

## 6. Acceptance criteria for the redesign

- [ ] The dock sits at the foot of the CMS, keeps the page full width, and survives a run that navigates the page.
- [ ] The dock collapses to a 40px bar and can be resized; height is remembered.
- [ ] No workflow requires the dock to stay focused; long runs are visible and cancellable at all times.
- [ ] Every current capability is reachable in the new IA with feature parity (checklist in `05`).
- [ ] Zero changes to message names, storage keys, or engine data shapes.
- [ ] Both themes pass WCAG AA; reduced-motion is honored; keyboard-only operation is complete.
- [ ] No emoji in the UI; one icon family; one radius scale; one accent color.
