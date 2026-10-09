# Cola - Redesign Plan (v0.12.5 → v1.0 "Cockpit")

This folder is the complete redesign proposal for the Cola Chrome extension. It is a
planning artifact, not a wired implementation. Every claim below is grounded in the
current codebase (`manifest.json`, `popup/`, `scripts/`, `DESIGN.md`).

Branch: `design/sidepanel-redesign`

---

## 1. Design read

**Reading this as: a redesign of a power-user CMS operator tool whose feature set has
outgrown a 380x520 popup - a dense, clinical "mission control" product UI (not a
marketing page), leaning toward the Chrome MV3 Side Panel as the primary surface plus a
slimmed in-page companion dock, keeping the Obsidian Utility identity (deep-violet brand,
Hanken Grotesk / Inter / JetBrains Mono, tonal dark mode).**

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

> **Cola is an app trapped in a popup. Move the primary surface to the Chrome Side Panel,
> keep a minimal in-page dock for context, reorganize the six tabs into five context-aware
> workspaces plus a persistent run console, and preserve the entire content-script engine
> unchanged.**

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
| `01-format-decision.md` | Audit of the current shell; popup vs side panel vs in-page footer vs full tab, scored. The recommendation and why. |
| `02-information-architecture.md` | The new context-first model, the five workspaces, the run console, clipboard lanes, navigation map, key flows. |
| `03-visual-system.md` | Obsidian Utility retuned for a taller/wider canvas: type, color, shape, iconography, motion, elevation, accessibility. |
| `04-components.md` | Component inventory with all interaction states, plus the slimmed in-page dock. |
| `05-migration-plan.md` | Manifest/API changes, file map, phased rollout, risk register, QA matrix, what must not change. |
| `mockup/cola-panel.html` | Self-contained, interactive high-fidelity mockup (workspace switcher + light/dark toggle). |

---

## 5. Roadmap at a glance

| Phase | Deliverable | Engine risk |
|-------|-------------|-------------|
| 0 | Shell spike: `chrome.sidePanel` opens, reuses one existing handler (module copy) | none |
| 1 | App shell + Home cockpit (read-only status, clipboard lanes, run console) | none |
| 2 | Modules workspace (clipboard + history + presets + export) | none |
| 3 | Pages workspace (props + modules crawl/provision) | low (UI only) |
| 4 | People workspace (person + department + ZIP) | low |
| 5 | Branding workspace (panels + skipped review) | low |
| 6 | Bulk inactivate workspace | low |
| 7 | Slim in-page dock; retire duplicate FAB flows | none |
| 8 | Polish, a11y, dark mode, keyboard, performance QA | none |

The engine-facing order (Phases 2-6) can be parallelized because each workspace is a
presentation layer over already-existing message handlers.

---

## 6. Acceptance criteria for the redesign

- [ ] Clicking the toolbar icon opens a persistent Side Panel; it survives CMS navigation.
- [ ] No workflow requires the panel to stay focused; long runs are visible and controllable at all times.
- [ ] Every current capability is reachable in the new IA with feature parity (checklist in `05`).
- [ ] Zero changes to message names, storage keys, or engine data shapes.
- [ ] Both themes pass WCAG AA; reduced-motion is honored; keyboard-only operation is complete.
- [ ] No emoji in the UI; one icon family; one radius scale; one accent color.
