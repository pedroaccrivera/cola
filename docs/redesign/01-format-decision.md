# 01 - Format Decision

The central question: **what surface should Cola live in now that it is an app, not a
small utility?** This document audits the current shell, scores the candidate formats
against the real constraints of the product, and records the recommendation.

---

## 1. Audit of the current shell

### 1.1 Surfaces that exist today

| Surface | File | Size / behavior |
|---------|------|-----------------|
| Popup | `popup/popup.html` + `popup.js` + `popup/tailwind.css` | Fixed `380px` wide, `min-height 520px`; `fixed` header and footer inside the popup; six tabs |
| In-page FAB | `scripts/content.js` `injectToolbar()` + `scripts/floating-toolbar.css` | Bottom-left collapsible `[icon][panel][arrow]`; module copy/paste, plus branding buttons on branding pages, plus a bulk-run row |
| In-page overlays | `floating-toolbar.css` | Blocking progress overlay, toasts, skipped-field marks and tooltips |
| Stitch screens | `.stitch/screens/*` | Frozen renders of the current six tabs at `380x520`, light + dark |

### 1.2 What the extension actually does now (feature inventory)

Five snapshot domains and three long-running engines:

- **Module** - copy/paste full module config; rolling history (last 10); named presets; export/import JSON.
- **Page** - copy page properties + list modules; crawl module contents; paste properties; inactivate + provision modules (2-step create workflow); export/import.
- **People** - copy/paste a person; department bulk copy; department bulk paste with auto-save; ZIP export of images; export/import.
- **Branding** - 7 global panels; panel selection; paste with skipped-field report, in-page marks, locate/dismiss/restore.
- **Bulk inactivate** - scan list grid (this page / all pages), then inactivate every pending item; cancel/resume; last-run report.

Run engines: **page crawl**, **page modules paste/provision**, **bulk inactivate**, plus
**department copy/paste**. Each of these drives the CMS tab, navigating it many times.

### 1.3 The defect that decides everything

A Chrome **popup is destroyed the moment the user clicks the page.** Every long engine in
Cola *must* drive the page (click Save, click Section tab, paginate via `__doPostBack`,
reload). The extension already had to build an entire safety layer for this: the tab
pinning system added in v0.12.4 (`pinnedTab`, `renderPinBanner`, `PIN_RUNS`,
`getPinConflicts`, the "Resume runs here instead" claim flow) exists because the popup is
not the right container for work that outlives a single click.

**Conclusion: the shell is the bug.** The redesign is primarily a container change, not a
styling change.

### 1.4 Secondary defects

- **Height pressure**: Page, People and Branding panes each exceed 520px and scroll internally.
- **Duplication**: popup and FAB present overlapping actions with different wording.
- **Visual debt**: mixed radii (2/4/6/8px), emoji as icons, 10-12px type density, low
  tonal separation between adjacent dark surfaces.

---

## 2. Candidate formats, scored

Criteria weighted for this product: **persistence during page navigation (x3)**,
**usable canvas (x2)**, **API/platform cost (x1)**, **off-CMS usefulness (x1)**,
**implementation risk (x2)**.

| Option | Persistence | Canvas | API cost | Off-domain | Risk | Weighted | Verdict |
|--------|:-----------:|:------:|:--------:|:----------:|:----:|:--------:|---------|
| **A. Larger popup** (e.g. 600x600) | 1 | 2 | 5 | 2 | 5 | **22** | Rejected - does not fix the core defect |
| **B. Chrome Side Panel** (`chrome.sidePanel`) | 5 | 4 | 4 | 4 | 4 | **53** | **Chosen** |
| **C. In-page footer drawer / bottom panel** | 4 | 3 | 3 | 1 | 2 | **33** | Rejected - fights the CMS DOM |
| **D. Full-tab workspace** (options-style page) | 5 | 5 | 5 | 5 | 5 | **50** | Kept as a secondary "Library" surface |

Scores are 1 (poor) to 5 (excellent). Weighted = sum(score x weight).

### A. Larger popup - why it loses

Even at 600x600 the popup still closes on outside click, so the run-console problem
remains; 600px is still cramped for five workspaces plus a run console; and Chrome popups
have a practical max that makes the "one tall column" pattern worse, not better. It is the
cheapest change and the least effective one.

### B. Chrome Side Panel - why it wins

- **Survives navigation by design.** The panel is anchored to the window, not the popup
  lifecycle. The page can reload during a crawl and the panel stays put. This directly
  removes the reason the tab-pinning layer exists.
- **Real canvas.** Full viewport height, user-resizable width (Chrome exposes a
  `sidePanel` width that users drag). A cockpit needs height far more than width, and the
  side panel has it.
- **Native MV3 API.** `"side_panel"` in the manifest, `"sidePanel"` permission, and
  `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` makes the toolbar
  icon open it. `chrome.sidePanel.open({ windowId })` (Chrome 116+) allows opening it from
  code under a user gesture.
- **Coexists with the dock.** The in-page dock stays as a context launcher; the panel is
  the workspace.

### C. In-page footer drawer - why it loses

Overlaying a drawer on the CMS means winning a z-index war against the CMS's own
(sticky) UI, re-injecting on every postback, and being invisible on any non-CMS page
(`about:blank`, docs, other tools). The CMS is already complex; a second fixed surface
there is a liability. The FAB's current fragility (re-inject on `#_divEdit`, legacy
toolbar cleanup) is evidence.

### D. Full-tab workspace - kept, but secondary

Excellent for the **Library** (browse all presets and snapshots, import/export, settings,
keyboard shortcuts, data reset) because it has unlimited space and can be deep-linked.
Wrong for the moment-to-moment copy/paste, because it steals the whole tab away from the
CMS. So: not the primary surface, but a real address for "manage my stuff".

---

## 3. Recommendation

```
                 ┌──────────────────────────────────────────────┐
                 │  PRIMARY SURFACE: Chrome Side Panel           │
                 │  panel/panel.html  (persistent, tall)         │
                 │  - context bar, command deck, run console     │
                 │  - five workspaces + Home                     │
                 └──────────────────────────────────────────────┘
                        ▲                          ▲
        toolbar icon ───┘                          └─── "Open Cola panel"
        (openPanelOnActionClick)                        from dock (SW open())
                        │
                 ┌──────────────────────────────────────────────┐
                 │  COMPANION: in-page dock (slimmed)            │
                 │  status chip + Copy + Paste + open-panel      │
                 └──────────────────────────────────────────────┘
                        │
                 ┌──────────────────────────────────────────────┐
                 │  SECONDARY: full-tab Library (optional)       │
                 │  presets, snapshots, import/export, settings  │
                 └──────────────────────────────────────────────┘
```

- **Primary:** Side Panel (`panel/`).
- **Companion:** the existing in-page FAB, reduced to a status chip + the two universal
  actions + a "open panel" affordance. It stops being a parallel UI.
- **Secondary:** a full-tab Library page (`library/`) for bulk management and settings.
  Ships after the panel is stable; not required for parity.

### Fallback if the Side Panel is unavailable

Older Chrome (pre-114) or an enterprise policy could block `sidePanel`. In that case ship
the **same Information Architecture** (doc `02`) inside a two-column popup at `600x600`,
and move the run console to the in-page overlay. This is explicitly a **degraded** mode:
the persistence defect returns and the tab-pinning layer must stay. Feature-detect at
startup and pick the shell accordingly.

---

## 4. Platform requirements and API notes

| Requirement | Detail |
|-------------|--------|
| Chrome | 114+ for `chrome.sidePanel`; 116+ for `chrome.sidePanel.open()` under a gesture |
| Manifest | add `"side_panel": { "default_path": "panel/panel.html" }` |
| Permission | add `"sidePanel"` |
| Service worker | Cola currently has **no** background worker. One must be added for `setPanelBehavior` and `open()`. |
| Action | keep `action`, drop `default_popup` (icon now toggles the panel). Keep `default_icon`/`default_title`. |
| Content script -> open panel | A dock click messages the service worker; the worker calls `chrome.sidePanel.open({ windowId })`. Gesture propagation can be unreliable, so treat open-from-dock as **progressive enhancement** and always keep the toolbar icon as the guaranteed path. |
| CSP | the panel is a normal extension page; no inline scripts, no remote code. |

---

## 5. What this decision buys

- The **entire tab-pinning layer** can collapse to a much simpler "which tab is the panel
  bound to" model (though storage keys and run ownership stay for safety).
- The run console (doc `02`, section 4) becomes possible: a persistent, always-visible
  control surface for crawls, provisions, bulk runs and department jobs.
- Context detection (module editor / page editor / person editor / list grid / branding)
  can drive a **context-first** UI instead of forcing the user to pick a tab first.
- The canvas finally matches the feature count.
