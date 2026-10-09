# 05 - Migration Plan

The redesign is a **shell change**. The content-script engine (extract, inject, crawl,
provision, bulk inactivate, person bulk, branding review, message contract, storage keys)
stays exactly as it is. This is the single most important de-risking decision: the
hard-won logic that took v0.6 through v0.12 to stabilize is not touched.

---

## 1. Manifest and platform changes

### 1.1 New manifest shape (additions only)

```jsonc
{
  "manifest_version": 3,
  "name": "Cola",
  "version": "1.0.0",

  // NEW
  "background": { "service_worker": "scripts/background.js" },
  "side_panel": { "default_path": "panel/panel.html" },
  "permissions": ["storage", "activeTab", "scripting", "sidePanel"],

  // action no longer opens a popup; the icon toggles the side panel
  "action": {
    "default_title": "Cola",
    "default_icon": { "16": "icons/icon-16.png", "48": "icons/icon-48.png", "128": "icons/icon-128.png" }
  },

  "content_scripts": [ /* UNCHANGED */
    {
      "matches": ["https://*.q4web.com/*", "https://*.q4inc.com/*", "http://*/*", "file:///*"],
      "js": ["scripts/tab-binding.js", "scripts/branding.js", "scripts/page.js",
             "scripts/person.js", "scripts/content.js", "scripts/bulk-inactivate.js"],
      "css": ["scripts/floating-toolbar.css", "scripts/bulk-inactivate.css"],
      "run_at": "document_idle"
    }
  ],
  "web_accessible_resources": [ /* UNCHANGED */ ]
}
```

### 1.2 Service worker (`scripts/background.js`)

Currently there is none. It is needed for exactly two jobs:

```js
// 1. Toolbar icon opens the side panel
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

// 2. Dock can ask to open the panel (Chrome 116+, needs a gesture)
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "OPEN_PANEL" && sender.tab?.windowId != null) {
    chrome.sidePanel.open({ windowId: sender.tab.windowId })
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true; // async
  }
});
```

Keep it minimal. No engine logic moves into the service worker.

---

## 2. File map

### 2.1 Added

| Path | Purpose |
|------|---------|
| `scripts/background.js` | Side-panel behavior + `OPEN_PANEL` handler |
| `panel/panel.html` | Side-panel shell markup |
| `panel/panel.css` | Shell + component styles (built from Tailwind or hand-written on tokens) |
| `panel/panel.js` | Shell controller: routing, context detection render, run console, storage subscriptions |
| `panel/workspaces/*.js` | One module per workspace (modules, pages, people, branding, bulk) |
| `panel/lib/*.js` | Shared helpers (dom, format, messaging, icons) |
| `library/library.html` | (Phase 8, optional) full-tab Library |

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

Each phase ships behind a feature flag (`q4_shell = "panel" | "popup"`) so the team can
flip back if the side panel misbehaves on a Chrome build.

| Phase | Scope | Exit criteria |
|-------|-------|---------------|
| **0. Spike** | `side_panel` + SW + a panel that calls the existing module-copy handler | Panel opens from the icon; module copy works end to end |
| **1. Shell** | Context bar, command deck, rail, footer, Home cockpit (read-only) | All storage lanes render; context chip reflects the CMS page |
| **2. Modules** | Clipboard detail, history, presets, module export/import | Full parity with the old Recent + Presets tabs |
| **3. Pages** | Properties, modules list, crawl, paste gate, report, export/import | Parity; crawl observable in the run console |
| **4. People** | Person, department copy/paste, ZIP, copied-persons list | Parity |
| **5. Branding** | Panels, copy/paste, Review sub-view | Parity including dismiss/restore/locate |
| **6. Bulk** | Scope, scan, inactivate, report; simplify tab binding | Parity; run console drives it |
| **7. Dock** | Slim the FAB to launcher + status; remove duplicate flows | Dock + panel feel like one product |
| **8. Polish** | Tailwind retirement, Library page, full a11y/dark QA | Pre-flight checklist passes |

Parallelizable: phases 2-6 are independent because each is a view over existing handlers.

---

## 5. Feature-parity checklist

Every current capability must be reachable. Tick before removing the popup.

- [ ] Module copy / paste (two-step create workflow)
- [ ] Module history (10) - load / direct paste / delete / clear all
- [ ] Presets - save / load / delete
- [ ] Module export / import JSON
- [ ] Page copy (props + module list)
- [ ] Page contents crawl - start / status / cancel / resume
- [ ] Page paste - Properties and/or Modules, confirmation gate, inactivate + provision
- [ ] Page paste report - review, locate, dismiss/restore, copy report, clear
- [ ] Page export / import JSON
- [ ] Person copy / paste
- [ ] Person ZIP download
- [ ] Department copy - start / cancel / resume / ZIP / copied-persons list
- [ ] Department paste - start / cancel / resume, alert, report
- [ ] Person export / import JSON
- [ ] Branding panel selection (7) + select all
- [ ] Branding copy / paste
- [ ] Branding paste report - pending/dismissed, locate, copy value, dismiss/restore, dismiss all, copy report, clear
- [ ] Branding export / import JSON
- [ ] Bulk scope (This page / All pages)
- [ ] Bulk scan - start / status / cancel / resume
- [ ] Bulk inactivate - proceed / status / cancel / resume, last-run report
- [ ] Tab binding - repin to current tab
- [ ] Theme toggle (light/dark/system)
- [ ] Toasts, blocking overlay, in-page field marks and tooltips

---

## 6. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|:----------:|:------:|------------|
| 1 | `sidePanel.open()` gesture unreliable from a content script | Med | Med | Toolbar icon is the guaranteed path; dock button is progressive enhancement with a fallback toast "Open Cola from the toolbar" |
| 2 | Users on Chrome < 114 | Low | High | Feature-detect; ship the two-column popup fallback with the same IA |
| 3 | Panel re-render storms on tab switch | Med | Med | Bind once per `onActivated`; debounce; render from storage, not from polling |
| 4 | Tailwind v3 (popup) vs a Panel built on raw tokens diverges | Med | Low | One token source (`DESIGN.md` -> CSS variables). Prefer hand-written token CSS for the panel; retire `tailwind.config.js` |
| 5 | Long-run state regressions during port | Med | High | Do not touch engines; the panel only reads the same keys and sends the same messages. Keep the popup as a fallback behind the flag until Phase 8 |
| 6 | Cross-tab confusion returns in a new shape | Low | Med | Keep `ownerTabId`; the console offers "Focus tab" instead of a claim flow |
| 7 | Storage growth (snapshots + history + reports) | Low | Med | Already bounded; Library surfaces usage and a reset |
| 8 | Dark-mode contrast regressions from the larger canvas | Med | Low | Audit every surface token against both backgrounds in the QA matrix |
| 9 | Porting 2,300-line `popup.js` by hand introduces missed handlers | High | High | Port workspace by workspace, against the parity checklist, with the flag on |

---

## 7. QA matrix

| Axis | Cases |
|------|-------|
| Chrome | 114 (no `open()`), 116+ (with `open()`), latest stable |
| Shell | panel, popup fallback, dock only |
| Theme | light, dark, system; both `prefers-color-scheme` values |
| Width | 300px, 360px, 420px, 600px; 200% zoom at 320px |
| Engine | module copy/paste; page crawl; page provision (2-step); bulk scan + inactivate both scopes; department copy + paste; branding paste with skipped fields |
| Runs | start, cancel, resume, run survives a CMS postback, run across a tab switch |
| A11y | keyboard-only through every workspace; screen reader on the run console and status pills; reduced motion |
| Data | export/import all four snapshots; corrupt JSON; empty states for every list |
| Regression | the historical bugs: paste loops/stalls, wrong-page abort, pager bounce, `chkActive` same-boot trust |

---

## 8. Suggested PR breakdown

1. `feat(panel): side panel shell + service worker` (Phase 0-1)
2. `feat(panel): Modules workspace` (Phase 2)
3. `feat(panel): Pages workspace` (Phase 3)
4. `feat(panel): People workspace` (Phase 4)
5. `feat(panel): Branding workspace + Review` (Phase 5)
6. `feat(panel): Bulk inactivate workspace` (Phase 6)
7. `refactor(dock): slim FAB to launcher + status` (Phase 7)
8. `chore(panel): retire popup, add Library, polish` (Phase 8)

Each PR keeps the feature flag, adds parity tests for its workspace, and leaves the
engines untouched.
