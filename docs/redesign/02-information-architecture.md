# 02 - Information Architecture

The redesign replaces the popup's six flat tabs with a **context-aware, run-aware**
model: the panel knows what CMS page you are on and what job is running, and it leads
with that instead of making you choose a tab first.

---

## 1. The three organizing ideas

### 1.1 Context-first, not tab-first

Cola already detects every relevant CMS context (`isBrandingPage`, page editor detection
in `page.js`, module editor detection in `content.js`, person editor/list in `person.js`,
list grid in `bulk-inactivate.js`). Today the popup only surfaces that indirectly. In the
new panel, **the detected context drives the command deck**: on a module editor the deck
offers Copy/Paste Module; on a page editor, Copy/Paste Page; on a person editor, Copy/Paste
Person; on a list grid, Scan. The user rarely has to pick a workspace before acting.

### 1.2 Clipboard lanes, not one ambiguous clipboard

Cola stores four independent snapshots (`q4_copied_module`, `q4_page_snapshot`,
`q4_person_snapshot`, `q4_branding_snapshot`). The old popup shows only the module one in
the header. The new panel presents all four as **typed lanes**, each with a loaded state,
a one-line summary, and a clear action. You can hold a page snapshot and a module snapshot
at the same time and always see what is where.

### 1.3 A persistent run console

Every long engine (crawl, modules paste/provision, bulk inactivate, department
copy/paste) gets a **run console** that is visible from any workspace while active. It
shows phase, progress, last step, a bounded trace, and Cancel/Resume. This is the single
biggest UX win the side panel unlocks, and it is impossible in a popup.

---

## 2. The shell

```
┌───────────────────────────────────────────────────────────┐
│  CONTEXT BAR                                                │
│  Cola          [ ● Module editor ]        [theme] [settings]│
├───────────────────────────────────────────────────────────┤
│  COMMAND DECK  (sticky, context-aware)                      │
│  [   Copy module   ] [   Paste module   ]   Module lane ●   │
│  "News 3-col Grid · 128 props · region: Home"              │
├───────────────────────────────────────────────────────────┤
│  RUN CONSOLE  (only while a run is active, sticky)          │
│  Crawling modules ▓▓▓▓▓░░░ 4/7   [Pause] [Cancel]  ⌄ trace  │
├────────────┬──────────────────────────────────────────────┤
│  RAIL      │  WORKSPACE CONTENT                            │
│  ⌂ Home    │                                               │
│  ▤ Modules │  (changes per workspace)                      │
│  ▥ Pages   │                                               │
│  ☺ People  │                                               │
│  ◧ Branding│                                               │
│  ⊟ Bulk    │                                               │
├────────────┴──────────────────────────────────────────────┤
│  FOOTER   v0.12.5 · Library ↗ · Export · Import            │
└───────────────────────────────────────────────────────────┘
```

- **Context bar**: brand, detected-context chip (with the bound-tab title on hover),
  theme toggle, settings.
- **Command deck**: the universal primary actions for the current context, always at the
  same place. Includes a compact clipboard-lane indicator that deep-links to the Modules
  workspace.
- **Run console**: appears only when a run is active; sticky so it is reachable from any
  workspace. Collapses to a one-line pill when the user is reading.
- **Rail**: five workspaces + Home. At panel widths below ~360px it collapses to a
  horizontal segmented control; below ~300px it becomes a single dropdown.
- **Footer**: version, Library link, global Export/Import.

---

## 3. Navigation map (old → new)

| Old tab | New home | Notes |
|---------|----------|-------|
| Recent | **Home** (recent preview) + **Modules** (full history) | History is module history; renamed to say so. |
| Page | **Pages** workspace | Split into "Properties" and "Modules" sections, each with its own action row. |
| People | **People** workspace | Three sections: Person, Department copy, Department paste. |
| Branding | **Branding** workspace | Panels + a first-class **Review** sub-view for skipped fields. |
| Bulk | **Bulk inactivate** workspace | Renamed to say what it does. |
| Presets | **Modules** workspace (Presets section) | Presets are saved modules. |
| (new) | **Home** | Cockpit: context, lanes, active run, quick actions, recent. |

New workspaces list:

1. **Home** - cockpit. Context banner, command deck, four clipboard lanes, active run
   summary, last 5 history items as a preview, quick links.
2. **Modules** - module clipboard detail, history (10), presets (create/load/delete),
   module export/import.
3. **Pages** - page snapshot summary, Properties and Modules sections with
   Copy/Paste/Crawl, the paste confirmation gate, paste report, page export/import.
4. **People** - person snapshot, Copy/Paste, ZIP; department bulk copy (start/cancel/
   resume/zip); copied persons list; department paste (start/cancel/resume) with alert and
   report; person export/import.
5. **Branding** - panel selection (7), Copy/Paste, paste report, **Review** view (pending
   vs dismissed skipped fields, locate, copy value, dismiss/restore, dismiss all), export/
   import.
6. **Bulk inactivate** - scope selector (This page / All pages), Scan, proceed gate,
   inactivate controls, status and last-run report.

Plus, later:

7. **Library** (full tab) - all presets/snapshots, import/export, keyboard shortcuts,
   settings, data reset.

---

## 4. The run console (new component capability)

One component, four engine adapters. Adapter shape:

```
RunModel {
  engine: "crawl" | "page-paste" | "bulk-inact" | "dept-copy" | "dept-paste"
  label: string                     // "Crawling module contents"
  phase: "preparing" | "running" | "paused" | "finalizing" | "done" | "error"
  progress: { done: number, total: number | null }
  step: string                      // "Module 4 of 7: Hero carousel"
  controls: ("cancel" | "resume")[] // which are currently valid
  trace: string[]                   // bounded ring, newest last
  report?: RunReport                // on done/error
}
```

Mapping to existing state (no engine change required):

| Engine | Existing storage | Existing messages |
|--------|------------------|-------------------|
| Crawl | `q4_page_crawl` | `PAGE_CRAWL_START/STATUS/CANCEL` |
| Page paste | `q4_page_paste` | `PAGE_PASTE_MODULES_START/STATUS/CANCEL`, `PAGE_PASTE_RESUME` |
| Bulk inactivate | `q4_bulk_inact_state` / `q4_bulk_inact_scan` | `BULK_INACTIVATE_*`, `BULK_RESUME` |
| Dept copy | `q4_person_bulk` | person bulk messages |
| Dept paste | `q4_person_paste` | person bulk paste messages |

The console subscribes to the same `chrome.storage.local` keys the popup already reads
(initial `render...` functions) and the same status messages. **No new engine work.**

---

## 5. Key flows

### 5.1 Copy a module
1. Open a CMS module editor. Panel context = "Module editor".
2. Command deck shows **Copy module** (primary) + **Paste module** (disabled until a lane
   is loaded).
3. Click Copy. Toast + Module lane updates. History gains an entry. No run console.

### 5.2 Paste a module
1. Command deck **Paste module** is enabled when the Module lane has a snapshot.
2. Paste injects into the current module editor. Fields highlight; skipped fields mark red.
3. Footer of the deck offers "Review skipped" which opens the Branding-style review only
   if there were misses.

### 5.3 Clone a page
1. Open a page editor. Context = "Page editor".
2. Pages workspace: **Copy page** (props + module list). Then **Copy contents** starts the
   crawl -> run console appears with progress and Cancel.
3. Paste shows the props/modules checkboxes, then the confirmation gate (inactivate N,
   provision M), then the modules paste runs in the console.
4. Paste report renders in the workspace; skipped fields are reviewable.

### 5.4 Department copy / paste (People)
1. Person list page. People workspace: **Copy department** -> run console streams person
   names as they are copied. Copied persons list fills. ZIP export available.
2. Destination person list: **Paste department** -> run console streams creation/save per
   person with an alert surface for failures.

### 5.5 Bulk inactivate
1. List grid page. Bulk workspace: choose scope, **Scan** -> run console shows pager walk
   and pending counts.
2. **Inactivate** gate -> run console shows per-item verification and the last-run report.

---

## 6. Binding and cross-tab behavior (simplified)

Because the panel persists, the elaborate "foreign run" banner can be reduced:

- The panel binds to the **active tab at open time** and re-binds when the user switches
  tabs in the same window (the side panel is per-window, so re-render on
  `chrome.tabs.onActivated`).
- A run, once started, stays owned by its origin tab (keep `ownerTabId` in storage for
  safety). If the user switches tabs while a run is active, the run console shows
  "Running on <tab>" and offers **Focus that tab**, replacing today's claim/resume dance.
- The "Use current tab" repin control remains, but as a small affordance in the context
  bar, not a permanent banner.

This keeps the hard-won ownership guarantees while removing the panic banners that exist
purely because a popup cannot stay open.
