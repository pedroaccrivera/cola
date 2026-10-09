# 02 - Information Architecture (Bottom Dock)

The redesign replaces the popup's six flat tabs with a **context-aware, run-aware bottom
dock**: it sits at the foot of the CMS page, knows what CMS screen you are on and what job
is running, and leads with that instead of making you pick a tab first.

Primary surface: the **in-page bottom dock** (`docs/redesign/01-format-decision.md`).
Secondary: the **pop-out** full workspace / Library.

---

## 1. The three organizing ideas

### 1.1 Context-first, not tab-first

Cola already detects every relevant CMS context (`isBrandingPage`, page editor detection in
`page.js`, module editor detection in `content.js`, person editor/list in `person.js`, list
grid in `bulk-inactivate.js`). In the dock, **the detected context drives the primary action
in column A**: on a module editor, Copy module and Paste; on a page editor, Copy page and
Paste; on a person editor, Copy person; on a list grid, Scan. The tab strip then switches
what column B shows; the user rarely has to choose the tab before acting.

### 1.2 Clipboard lanes, not one ambiguous clipboard

Cola stores four independent snapshots (`q4_copied_module`, `q4_page_snapshot`,
`q4_person_snapshot`, `q4_branding_snapshot`). Column A shows all four as **typed lanes**,
each with a loaded state, a one-line summary, and a clear action. You can hold a page
snapshot and a module snapshot at once (the extension already supports it) and always see
what is where.

### 1.3 A persistent run console

Every long engine (crawl, modules paste/provision, bulk inactivate, department copy/paste)
reports into **column C ("Runs")** and mirrors its state in the **collapsed bar**. Progress,
phase, step, Cancel and Trace are always visible, and Cancel survives collapsing the dock.
This is the main thing the popup could never do, and it is why the dock exists.

---

## 2. The shell

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│ [Cola] DEV DOCK │ Modules  Page  People  Branding  Bulk  Audit │ ● <context>  ⧉ Pop out ⌄ │  tab strip (42px)
├───────────────────────┬───────────────────────────────────┬───────────────────────┤
│  A · CONTEXT          │  B · WORKSPACE                     │  C · RUNS             │
│  Active target card    │  (content of the selected tab)     │  Active run console    │
│  Clipboard lanes (4)   │                                    │  Recent history        │
│  Primary Copy + Paste  │                                    │  Export / Import       │
├───────────────────────┴───────────────────────────────────┴───────────────────────┤
│ v1.0.0 · Bound to: Investors / Board · Branding        Export  Import  Settings    │  status bar (26px)
└───────────────────────────────────────────────────────────────────────────────────┘
```

- **Tab strip**: brand, workspace tabs, detected-context chip, **Pop out**, **Collapse**.
  Counts on tabs show pending work (People: 23, Branding: 3 pending skipped).
- **Column A (3fr) - Context**: must always answer "where am I and what can I do here?".
- **Column B (5fr) - Workspace**: the widest column, changes with the tab.
- **Column C (4fr) - Runs**: the run console plus recent history and export/import.
- **Status bar**: version, bound tab, workspace. In the collapsed bar this becomes the
  single line: context chip + run progress + Cancel + expand.
- **Resize / collapse**: drag the top grip to resize; collapse to a 40px bar; the height is
  remembered per profile.

Column proportions are `3fr / 5fr / 4fr` on wide viewports. Below ~680px the three columns
stack vertically (A, then B, then C) and the dock becomes scrollable, so it still works on a
narrow window.

---

## 3. Navigation map (old → new)

| Old tab | New location | Notes |
|---------|--------------|-------|
| Recent | Dock **column C** (Recent) + **Modules** tab (full history) | History is module history; renamed to say so. |
| Page | **Page** tab -> column B | Properties and Modules sections, each with its own actions. |
| People | **People** tab -> column B | Person, department copy, department paste, ZIP. |
| Branding | **Branding** tab -> column B | Panels + a Review sub-view for skipped fields. |
| Bulk | **Bulk Inactivate** tab -> column B | Short label "Bulk" in the strip; "Batch inactivate" in the header. |
| Presets | **Modules** tab -> column B | Presets are saved modules. |
| (new) | **Column A** everywhere | Context + the four clipboard lanes. |
| (new) | **Audit** tab -> column B | Timeline of operations, per-action diff and rollback, integrity check (doc `06`). |

Tabs: **Modules, Page, People, Branding, Bulk Inactivate, Audit**. Columns A and C are
shared across tabs; only column B changes. This is what makes the dock feel like a cockpit
instead of six separate screens.

---

## 4. The run console in a dock

One component, four engine adapters, rendered in column C and mirrored in the collapsed bar.

```
RunModel {
  engine: "crawl" | "page-paste" | "bulk-inact" | "dept-copy" | "dept-paste"
  label: string                     // "Copying page contents"
  phase: "preparing" | "running" | "paused" | "finalizing" | "done" | "error"
  progress: { done: number, total: number | null }
  step: string                      // "module 4 of 7 · Executive team cards"
  controls: ("cancel" | "resume")[]
  trace: string[]
  report?: RunReport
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

The console subscribes to the same `chrome.storage.local` keys the popup already reads and
the same status messages. **No new engine work.**

---

## 5. Key flows

### 5.1 Copy a module
1. Open a CMS module editor. Column A shows "Module editor" and Copy module.
2. Click Copy. Toast fires; the Module lane fills; history gains an entry. No run console.

### 5.2 Paste a module
1. Column A Paste is enabled when the Module lane holds a snapshot.
2. Paste injects into the current editor; applied fields highlight, skipped fields mark red.
3. Column B can offer "Review skipped"; the run is trivial so column C stays quiet.

### 5.3 Clone a page
1. Open a page editor. Column A shows Copy page / Paste page.
2. Pages tab: Copy page, then Copy contents starts the crawl -> **column C** shows progress
   and Cancel while the page navigates under the dock.
3. Paste shows the props/modules choice, then the confirmation gate (inactivate N, provision
   M); the modules paste streams in column C.
4. Paste report renders in column B; skipped fields are reviewable.

### 5.4 Department copy / paste (People)
1. Person list page, People tab. Copy department -> column C streams each person. Copied
   persons list (column B) fills; ZIP export is available.
2. Destination person list: Paste department -> column C streams creation/save per person,
   with an alert surface for failures.

### 5.5 Bulk inactivate
1. List grid, Bulk tab: choose scope, Scan -> column C shows the pager walk and counts.
2. Inactivate gate -> column C shows per-item verification and the last-run report.

---

## 6. Binding, cross-tab and collapse behavior

Because the dock lives on the page, most of the "foreign run" complexity simplifies:

- The dock is bound to **its own tab** by construction. The **status bar** shows
  `Bound to: <page>`.
- A run stays owned by its origin tab (keep `ownerTabId` in storage for safety). If the user
  moves to another tab mid-run, the dock in that other tab shows a compact "Run active on
  <tab>" note with **Focus that tab**.
- **Collapse** hides the columns but keeps the single bar (context chip + run progress +
  Cancel + expand), so a long run is never hidden and can always be cancelled.
- **Pop out** opens the same workspace in a full tab/window for deep review; the Tab strip
  and column A/C are preserved there.
