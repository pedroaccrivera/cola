# 01 - Format Decision

The central question: **what surface should Cola live in now that it is an app, not a
small utility?** This document audits the current shell, scores the candidate formats
against the real constraints of the product, and records the decision.

> **Decision (this revision):** the primary surface is a **full-width bottom dock (rodapé)**
> injected by the content script into the CMS page, with a **pop-out full-tab workspace**
> as the escape hatch for deep work. This follows the direction the user picked from Stitch:
> screen `projects/10335912601525584114/screens/6791598325ef42df8d7afb4dd7d13c25`
> ("CMS Real + Cola DevDock Rodapé"). The design adopts the **vibrant Obsidian** palette
> from that screen and adds a sixth tab, **Audit** (timeline, restore points, diff,
> integrity), as net-new safety scope (docs `06` and `07`). The earlier Side-Panel
> recommendation is downgraded to the secondary/pop-out surface.

---

## 1. Audit of the current shell

### 1.1 Surfaces that exist today

| Surface | File | Size / behavior |
|---------|------|-----------------|
| Popup | `popup/popup.html` + `popup.js` + `popup/tailwind.css` | Fixed `380px` wide, `min-height 520px`; `fixed` header and footer inside the popup; six tabs |
| In-page FAB | `scripts/content.js` `injectToolbar()` + `scripts/floating-toolbar.css` | Bottom-left collapsible `[icon][panel][arrow]`; module copy/paste, branding buttons on branding pages, a bulk-run row |
| In-page overlays | `floating-toolbar.css` | Blocking progress overlay, toasts, skipped-field marks and tooltips |
| Stitch screens | `.stitch/screens/*`, plus the chosen dock screen | Frozen renders of the popup tabs and of the bottom-dock direction |

### 1.2 Feature inventory

Five snapshot domains and three long-running engines:

- **Module** - copy/paste full module config; rolling history (last 10); named presets; export/import JSON.
- **Page** - copy page properties + list modules; crawl module contents; paste properties; inactivate + provision modules; export/import.
- **People** - copy/paste a person; department bulk copy; department bulk paste with auto-save; ZIP export of images; export/import.
- **Branding** - 7 global panels; panel selection; paste with skipped-field report, in-page marks, locate/dismiss/restore.
- **Bulk inactivate** - scan a list grid (this page / all pages), then inactivate every pending item; cancel/resume; last-run report.

Run engines: **page crawl**, **page modules paste/provision**, **bulk inactivate**, plus
**department copy/paste**. Each drives the CMS tab, navigating it many times.

### 1.3 The defect that decides everything

A Chrome **popup is destroyed the moment the user clicks the page.** Every long engine in
Cola *must* drive the page (click Save, click the Section tab, paginate via
`__doPostBack`, reload). The extension already built an entire safety layer for this: the
tab-pinning system added in v0.12.4 (`pinnedTab`, `renderPinBanner`, `PIN_RUNS`,
`getPinConflicts`, the claim flow) exists because the popup is not the right container for
work that outlives a single click.

**Conclusion: the shell is the bug.** The redesign is primarily a container change.

### 1.4 Secondary defects

- **Height pressure**: Page, People and Branding panes each exceed 520px and scroll internally.
- **Duplication**: popup and FAB present overlapping actions with different wording.
- **Visual debt**: mixed radii (2/4/6/8px), emoji as icons, 10-12px type density.

---

## 2. Candidate formats, scored

Weights for this product: **persistence during page navigation (x3)**, **usable canvas
(x2)**, **API/platform cost (x1)**, **off-CMS usefulness (x1)**, **implementation risk (x2)**.

| Option | Persistence | Canvas | API cost | Off-CMS | Risk | Weighted | Role |
|--------|:-----------:|:------:|:--------:|:-------:|:----:|:--------:|------|
| **A. Larger popup** (600x600) | 1 | 2 | 5 | 2 | 5 | **22** | rejected |
| **B. Chrome Side Panel** | 5 | 4 | 4 | 4 | 4 | **39** | **pop-out / fallback** |
| **C. In-page bottom dock** (rodapé) | 5 | 5 | 4 | 1 | 3 | **36** | **primary (chosen)** |
| **D. Full-tab workspace** | 5 | 5 | 5 | 5 | 5 | **50** | **pop-out (Library / full workspace)** |

Scores are 1 (poor) to 5 (excellent). Weighted = sum(score x weight).

**Honest reading of the matrix.** On raw score, the Side Panel (B) edges out the bottom
dock (C), and the full tab (D) scores highest of all. The score does not capture the thing
the user actually valued in the dock: **contextual ergonomics**. The dock keeps the CMS
page fully wide (a side panel steals 300-400px of a CMS that is already dense), it can host
a **wide three-column layout** (context / workspace / runs) that a narrow side panel cannot,
and it reads like a DevTools panel the operator already knows. That qualitative fit, plus an
explicit product preference, is why C wins despite the one-point gap.

The dock's real weaknesses are concrete and are all mitigated in section 4.

---

## 3. Formats that lose, and why

### A. Larger popup
Still closes on outside click, so the run-console problem remains; 600px is still cramped
for five workspaces plus a run view; and it is the least ergonomic of the options.

### B. Side Panel (now the pop-out, not the primary)
Persistent and safe, but it takes width from the CMS, and its narrow default width fights a
three-column cockpit. Kept as an optional **pop-out** for users who prefer a persistent,
page-independent surface, and as a fallback on Chrome before the dock's reserved-space
strategy is proven.

### D. Full tab (the pop-out)
Unlimited space, deep-linkable, great for the **Library** (all presets/snapshots,
import/export, settings, diagnostics). Wrong as the default because it takes the whole tab
away from the CMS. Becomes the dock's "Pop out" target and the Library.

---

## 4. The chosen format: bottom dock

```
┌─────────────────────────────── CMS page (full width, undisturbed) ────────────────┐
│                                                                                   │
│   ... Global Branding form ...                                                    │
│                                                                                   │
├═══════════════════════════════════════════════════════════════════════════════════┤
│ [Cola] DOCK   Modules  Pages  People  Branding  Bulk   ·  ● Global Branding   ⧉ ⌄ │  tab strip
├──────────────────────┬───────────────────────────────────┬───────────────────────┤
│ CONTEXT + CLIPBOARD  │ WORKSPACE                          │ RUNS + RECENT          │  3 columns
│ (col A, 3fr)         │ (col B, 5fr)                       │ (col C, 4fr)           │
├──────────────────────┴───────────────────────────────────┴───────────────────────┤
│ v1.0 · bound tab · workspace                    Export · Import · Settings        │  status bar
└═══════════════════════════════════════════════════════════════════════════════════┘
```

- **Tab strip**: brand, workspace tabs (Modules, Pages, People, Branding, Bulk), the
  detected-context chip, **Pop out**, and **Collapse**.
- **Column A - Context + Clipboard**: the detected target and the four typed clipboard lanes
  (Module, Page, Person, Branding) plus the context-aware primary Copy action.
- **Column B - Workspace**: the selected workspace's content (Branding panels, Modules
  history/presets, Pages props/modules, People/department, Bulk scope/scan).
- **Column C - Runs + Recent**: the active run console (progress, Cancel, Trace) and recent
  history, plus Export/Import.
- **Status bar**: version, bound tab, current workspace. When collapsed, the run state and
  Cancel stay visible in the bar.
- **Collapse / resize**: the dock collapses to a single 40px bar and can be dragged taller or
  shorter; height is remembered per profile.

### 4.1 Why this is feasible (and what makes it safe)

- **Injection already exists.** `scripts/content.js` already injects the FAB into the CMS and
  re-injects after postbacks (`#_divEdit` detection, legacy-toolbar cleanup). The dock is a
  bigger version of the same mechanism, not a new capability.
- **Persistence is real.** The dock lives on the page, so it survives while the page is alive;
  on a full navigation the content script re-attaches within a frame and the run state is
  already persisted in `chrome.storage.local` (the same keys the popup reads today).
- **Runs stay visible.** The dock is the run console, so the tab-pinning banner can be reduced
  to a small status note (section 6 of doc `02`).

### 4.2 The costs, and the mitigations

| Cost | Mitigation |
|------|-----------|
| **Vertical space** - a 300px dock eats the viewport on a laptop. | Collapse to a 40px bar, drag-resize, remember height, default to a modest ~260-300px, and keep a one-click "collapse while I finish this Save". |
| **Content occlusion** - the dock can cover the CMS Save buttons at the bottom. | **Reserve space** by adding bottom padding to the CMS scroll container when the dock is expanded, and fall back to overlay + a "pin" toggle when the container cannot be found. The Stitch reference already implies this (`pb-[400px]`). |
| **CMS coupling** - the dock is only available on CMS pages. | It is a CMS tool; non-CMS use is rare. The **pop-out** covers everything else and offline inspection. |
| **Re-injection on navigation** - the page reloads during runs. | The content script already re-injects; add a boot guard so the dock restores collapsed/expanded state and re-subscribes to runs. |
| **z-index / CSP battles** on some pages. | The FAB already solved z-index; reuse its scale (`9999`). MAIN-world bridge already handles CSP-blocked actions. |

---

## 5. Platform and manifest implications (summary)

- **No `side_panel` needed** for the primary surface. The dock is a content-script UI
  (already declared in `content_scripts`).
- **Pop-out** is a normal extension page (`popout/popout.html`) opened with
  `chrome.runtime.getURL` via `chrome.tabs.create` or a window.
- A **service worker** is optional here (only needed if we want a toolbar-icon toggle for the
  dock, or the pop-out). The toolbar icon can also message the active tab's content script to
  toggle the dock.
- Details and the file map are in `05-migration-plan.md`.

---

## 6. What this decision buys

- Full CMS width for the brand form, with a wide three-column cockpit below.
- A run console that is always in view, which the popup could never provide.
- A familiar DevTools-like mental model, and a natural **Pop out** path to the full tab.
- The tab-pinning layer can be simplified (doc `02`, section 6) while keeping run ownership.
