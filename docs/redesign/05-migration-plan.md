# 05 - Migration Plan

The redesign is a **shell change**. The content-script engine (extract, inject, crawl,
provision, bulk inactivate, person bulk, branding review, message contract, storage keys)
stays exactly as it is. This is the single most important de-risking decision: the
hard-won logic that took v0.6 through v0.12 to stabilize is not touched.

---

## 1. Manifest and platform changes

The dock is a **content-script UI**, the same mechanism the FAB already uses. So the
manifest changes are small: no `side_panel`, no new permissions.

### 1.1 Manifest shape (additions only)

```jsonc
{
  "manifest_version": 3,
  "name": "Cola",
  "version": "1.0.0",

  // toolbar icon toggles the dock (no popup)
  "action": {
    "default_title": "Cola",
    "default_icon": { "16": "icons/icon-16.png", "48": "icons/icon-48.png", "128": "icons/icon-128.png" }
  },

  "content_scripts": [{
    "matches": ["https://*.q4web.com/*", "https://*.q4inc.com/*", "http://*/*", "file:///*"],
    "js": ["scripts/tab-binding.js", "scripts/branding.js", "scripts/page.js",
           "scripts/person.js", "scripts/content.js", "scripts/bulk-inactivate.js",
           "scripts/dock.js"],            // NEW controller
    "css": ["scripts/floating-toolbar.css", "scripts/bulk-inactivate.css",
            "scripts/dock.css"],           // NEW styles
    "run_at": "document_idle"
  }],

  "web_accessible_resources": [{
    "resources": ["scripts/content-main.js", "popout/popout.html"],
    "matches": ["https://*.q4web.com/*", "https://*.q4inc.com/*", "http://*/*", "file:///*"]
  }]
}
```

Notes:
- The dock replaces `floating-toolbar.css`'s FAB styles over time; the file stays until the
  FAB is retired (Phase 7).
- The **pop-out / Library** is a normal extension page at `popout/popout.html`, opened with
  `chrome.tabs.create({ url: chrome.runtime.getURL("popout/popout.html") })`.

### 1.2 Service worker (optional)

A service worker is **not required** for the dock. Add a tiny one only if we want the
toolbar icon to toggle the dock without a popup, or to open the popout:

```js
chrome.action.onClicked.addListener((tab) => {
  if (tab?.id != null) chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_DOCK" }).catch(() => {});
});
```

No engine logic moves into the service worker.

---

## 2. File map

### 2.1 Added

| Path | Purpose |
|------|---------|
| `scripts/dock.js` | Dock controller: render, tab switch, context detection, run console, storage subscriptions, reserved-space/occlusion handling |
| `scripts/dock.css` | Dock styles on the Obsidian Vibrant tokens |
| `scripts/dock/` | One module per tab (modules, page, people, branding, bulk, audit) + `lib/` helpers (dom, format, messaging, icons) |
| `scripts/background.js` | (optional) toolbar toggle |
| `popout/popout.html` | Pop-out full workspace + Library (settings, presets/snapshots, data reset) |

### 2.2 Reused unchanged

| Path | Note |
|------|------|
| `scripts/content.js` | FAB injection trimmed to the slim dock (Phase 7); engine untouched |
| `scripts/content-main.js` | MAIN-world bridge, unchanged |
| `scripts/branding.js` | Unchanged |
| `scripts/page.js` | Unchanged |
| `scripts/person.js` | Unchanged |
| `scripts/bulk-inactivate.js` | Unchanged |
| `scripts/tab-binding.js` | Unchanged, or trimmed once binding simplifies (Phase 6) |
| `scripts/floating-toolbar.css` | Restyled to the new tokens; selectors kept |
| `scripts/bulk-inactivate.css` | Restyled only |
| `fonts/*` | Reused |

### 2.3 Retired (after parity is verified)

| Path | When |
|------|------|
| `popup/popup.html` | Phase 8, once the panel covers all flows and the fallback shell is decided |
| `popup/popup.js` | Logic is ported to `panel/*`; file removed |
| `popup/popup.css`, `popup/tailwind.css`, `popup/input.css` | Replaced by `panel/panel.css` |
| `tailwind.config.js` (popup-oriented) | Repointed at `panel/` |

`DESIGN.md` is updated to describe the new component set; the token tables remain valid.

---

## 3. What must NOT change

**Do not touch any of the following.** These are the seams that keep the engine working,
and past mass-renames (v0.10.1) already showed how expensive a slip is.

- **Message type names** (the 26 handlers: `*_PING`, `*_EXTRACT`, `*_INJECT`, `*_COPY`,
  `*_PASTE`, `*_CRAWL_*`, `*_CLAIM`, `BULK_*`, `PERSON_*`, `OPEN_PANEL` is the only new one).
- **Storage keys**: `q4_copied_module`, `q4_module_history`, `q4_presets`, `q4_page_snapshot`,
  `q4_page_crawl`, `q4_page_paste`, `q4_person_snapshot`, `q4_person_bulk`, `q4_person_paste`,
  `q4_branding_snapshot`, `q4_branding_selection`, `q4_bulk_inact_scan`, `q4_bulk_inact_state`,
  `q4_bulk_scope`, `q4_theme`, plus the owner fields on long runs.
- **Engine data shapes** (snapshot objects, report item shape
  `{panel,id,label,kind,wanted,got,reason}`).
- **The MAIN-world bridge wallet** (`q4cloner:save`, `q4cloner:pager`, `q4cloner:inactivate`,
  `q4cloner:ping`).
- **Run ownership** (`ownerTabId`, `ownerUrl`) even though the UI treats it more simply.

The panel is a new **presentation** of the same state. If a workspace needs data the
storage does not already expose, add a read-only message, never mutate engine state.

---

## 4. Phased rollout

Each phase ships behind a feature flag (`q4_shell = "dock" | "popup"`) so the team can
flip back if the dock misbehaves on a CMS build.

| Phase | Scope | Exit criteria |
|-------|-------|---------------|
| **0. Spike** | Content-script dock toggles, reserves bottom space, calls the existing module-copy handler | Dock appears/collapses; module copy works end to end |
| **1. Shell** | Tab strip, three columns, status bar, collapse + resize (columns A and C) | All storage lanes render; context chip reflects the CMS page |
| **2. Modules** | Clipboard detail, history, presets, selective injection, export/import | Full parity with the old Recent + Presets tabs |
| **3. Page** | Properties, modules list, crawl, paste gate, report, Dry run, export/import | Parity; crawl observable in the run console |
| **4. People** | Person, department copy/paste, ZIP, copied-persons list | Parity |
| **5. Branding** | Panels, copy/paste, Review sub-view | Parity including dismiss/restore/locate |
| **6. Bulk Inactivate** | Scope, scan, inactivate, report; simplify tab binding | Parity; run console drives it |
| **7. Retire the FAB** | The dock replaces the FAB; remove duplicate flows | Dock feels like the only surface |
| **8. Pop-out + Library + polish** | Pop-out/Library page, Tailwind retirement, a11y/dark QA | Pre-flight checklist passes |
| **9. Audit** | Restore points, timeline, diff, integrity, export (doc `06`) | Safety scope ships with the honest rollback semantics |

Parallelizable: phases 2-6 are independent because each is a view over existing handlers.

---

## 5. Feature-parity checklist

Every current capability must be reachable. Tick before removing the popup.

Wired in UI.V6 `0.15.14` — **Now** (context-routed) · **Library** (vault) ·
**Activity** (ledger) · **⌘K** palette (backstop). Handlers are unchanged; only
the surface moved (doc `14` §7).

- [x] Module copy / paste (two-step create workflow) — Now payload → paste
- [x] Module history (10) - load / direct paste / delete / clear all — Library
- [x] Presets - save / load / delete — Library
- [x] Module export / import JSON — Library · Data (+ ⌘K Export JSON)
- [x] Page copy (props + module list) — Now (page context) · ⌘K Copy page
- [x] Page contents crawl - start / status / cancel / resume — Now + run shelf
- [x] Page paste - Properties and/or Modules, confirmation gate, inactivate + provision — Now (page gate)
- [x] Page paste report - review, locate, dismiss/restore, copy report, clear — Now (page context)
- [x] Page export / import JSON — Library · Data
- [x] Person copy / paste — Now (person context) · ⌘K
- [x] Person ZIP download — Now (person context)
- [x] Department copy - start / cancel / resume / ZIP / copied-persons list — Now + run shelf
- [x] Department paste - start / cancel / resume, alert, report — Now + run shelf
- [x] Person export / import JSON — Library · Data
- [x] Branding panel selection (7) + select all — Now (branding context)
- [x] Branding copy / paste — Now (branding context) · ⌘K
- [x] Branding paste report - pending/dismissed, locate, copy value, dismiss/restore, dismiss all, copy report, clear — Now (branding context)
- [x] Branding export / import JSON — Library · Data
- [x] Bulk scope (This page / All pages) — Now (list grid)
- [x] Bulk scan - start / status / cancel / resume — Now (list grid) + run shelf · ⌘K Scan list
- [x] Bulk inactivate - proceed / status / cancel / resume, last-run report — Now + run shelf · ⌘K Inactivate
- [x] Tab binding - repin to current tab — header context chip (bound: this tab)
- [x] Theme toggle (light/dark/system) — ⌘K Toggle theme (light tokens ship; light polish is a follow-up minor)
- [x] Toasts, blocking overlay, in-page field marks and tooltips — paste shader overlay + engine toasts (unchanged)
- [x] (new) Selective injection by category (Modules / People) — Now field groups
- [x] (new) Dry run for paste and clone — Now (page) · ⌘K Dry run
- [x] (new) Audit: timeline, diff, restore points, integrity, export (doc `06`) — Activity destination


---

## 6. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|:----------:|:------:|------------|
| 1 | Dock covers the CMS Save buttons (occlusion) | High | Med | Reserve space via bottom padding on the CMS scroll container; fall back to overlay + a Pin toggle; keep collapse one click away |
| 2 | Vertical space loss on laptops | High | Med | Default ~300px, collapse to a 40px bar, drag-resize, remember height per profile |
| 3 | Dock re-injection across postbacks/navigation | Med | Med | The content script already re-injects (FAB precedent); a boot guard restores collapsed state and re-subscribes to runs |
| 4 | Tailwind v3 (popup) vs a Panel built on raw tokens diverges | Med | Low | One token source (`DESIGN.md` -> CSS variables). Prefer hand-written token CSS for the panel; retire `tailwind.config.js` |
| 5 | Long-run state regressions during port | Med | High | Do not touch engines; the panel only reads the same keys and sends the same messages. Keep the popup as a fallback behind the flag until Phase 8 |
| 6 | Cross-tab confusion returns in a new shape | Low | Med | Keep `ownerTabId`; the console offers "Focus tab" instead of a claim flow |
| 7 | Storage growth (snapshots + history + reports) | Low | Med | Already bounded; Library surfaces usage and a reset |
| 8 | Dark-mode contrast regressions from the larger canvas | Med | Low | Audit every surface token against both backgrounds in the QA matrix |
| 9 | Porting 2,300-line `popup.js` by hand introduces missed handlers | High | High | Port tab by tab, against the parity checklist, with the flag on |
| 10 | Audit "rollback" cannot undo a CMS Save | High | Med | Scope it to "restore previous values, then Save"; never claim a server undo (doc `06` §3.4) |
| 11 | Audit log / restore-point storage growth | Low | Med | Bound both rings; expose usage + reset in the Library |

---

## 7. QA matrix

| Axis | Cases |
|------|-------|
| Chrome | latest stable + one prior major |
| Shell | dock expanded, dock collapsed, pop-out page |
| Theme | light, dark, system; both `prefers-color-scheme` values |
| Width | 320px (columns stack), 700px, 1100px, 1440px; 200% zoom at 320px |
| Dock | collapse/expand, drag-resize, height persists, reserve-space vs overlay fallback |
| Engine | module copy/paste; page crawl; page provision (2-step); bulk scan + inactivate both scopes; department copy + paste; branding paste with skipped fields |
| Runs | start, cancel, resume, run survives a CMS postback, run across a tab switch, Cancel from the collapsed bar |
| A11y | keyboard-only through every tab; screen reader on the run console and status pills; reduced motion |
| Data | export/import all four snapshots; corrupt JSON; empty states for every list |
| Audit | restore point captured before apply; diff accuracy; rollback restores previous values; integrity flags; log export |
| Regression | the historical bugs: paste loops/stalls, wrong-page abort, pager bounce, `chkActive` same-boot trust |

---

## 8. Suggested PR breakdown

1. `feat(dock): shell + reserved space + collapse/resize` (Phase 0-1)
2. `feat(dock): Modules tab` (Phase 2)
3. `feat(dock): Page tab` (Phase 3)
4. `feat(dock): People tab` (Phase 4)
5. `feat(dock): Branding tab + Review` (Phase 5)
6. `feat(dock): Bulk Inactivate tab` (Phase 6)
7. `refactor(fab): retire the FAB, dock is the only surface` (Phase 7)
8. `chore(dock): pop-out + Library + polish` (Phase 8)
9. `feat(audit): restore points, timeline, diff, integrity` (Phase 9)

Each PR keeps the feature flag, adds parity tests for its tab, and leaves the engines
untouched.
