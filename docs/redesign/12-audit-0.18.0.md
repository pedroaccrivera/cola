# 12 — Audit 0.18.0: complete undo coverage + integrity

Status: **planned, not started.** Parent: [`10-roadmap-0.16-0.19.md`](10-roadmap-0.16-0.19.md).
Depends on: 0.17.0 (`q4_bulk_inact_last.items`).
Baseline: Audit tab from 0.13.9; `scripts/dock.js` `undoLast()` supports module
and person only.

## 1. Why this milestone

The Audit tab currently promises more than it delivers. It logs every paste,
but only two domains have a restore point and an Undo action. Branding, bulk
inactivate, page paste and page clone appear in the timeline as history with
no way back, even though the design doc (`06-audit-and-safety.md` §3.4)
classifies branding and bulk as low-risk to restore.

The milestone closes that gap without pretending a CMS Save is reversible:
every undo re-applies values in the live DOM and the operator still Saves.

---

## 2. Current coverage (baseline)

| Domain | Timeline entry | Restore point | Undo | Notes |
|---|:---:|:---:|:---:|---|
| Module paste | yes (`paste-module`) | yes (`module`) | yes | `Q4Cloner.extractData` before paste |
| Person paste | yes (`paste-person`) | yes (`person`) | yes | `Q4Person.extractAll` before paste |
| Branding paste | yes (`paste-branding`) | **no** | **no** | Only the copied source snapshot exists; no destination snapshot is taken |
| Bulk inactivate | yes (`inactivate`) | **no** | **no** | Only counts are stored (0.17.0 adds the item list) |
| Page properties | yes (`paste-page`) | **no** | **no** | `Q4Page.injectProperties` exists |
| Page modules (inactivate) | yes (`paste-page-modules`) | **no** | **no** | The run state holds `{itemId,name,href}` but is cleared |
| Page modules (create) | yes (`paste-page-modules`) | **no** | **no** | `modulesPaste.created` has `{key,name}`, no CMS IDs |
| Department paste | yes (`paste-department`) | **no** | **no** | Per-person snapshots would be required |
| FAQ build | **no** | no | no | Not logged at all |

Scope for 0.18.0: **branding, bulk, page inactivate, page create**, plus FAQ
build logging. Page properties is a stretch; department rollback is deferred.

---

## 3. Restore point model v2

Current shape (`dock.js` `captureRestorePoint`):

```js
{ id, ts, domain, label, snapshot }   // 20 max, no size guard
```

New shape:

```js
{
  id, ts, domain, label,
  snapshot,        // DOM/engine payload for module/person/branding/page-props
  selection,       // optional: panels/groups the paste used
  items,           // optional: exact item list for bulk/page-inactivate
  meta             // optional: counts, source run id, listUrl, destPageUrl
}
```

Rules:

- **Size guard.** Serialize each point; if it exceeds 256 KB, drop the
  optional payloads and keep `meta` (so the timeline still explains what
  happened). Keep the total under 4 MB; evict oldest first. The Audit UI shows
  "restore data unavailable (too large)" instead of a broken Undo.
- **Compatibility.** Old points (`{snapshot}` only) keep working; missing
  `selection` means "all panels in the snapshot".
- **One point per operation.** A page paste with properties + modules may
  create two points (props, modules) linked by `meta.runId`; Undo targets the
  latest rollbackable entry as it does today.

---

## 4. Domain designs

### 4.1 Branding rollback

- **Capture:** before `Q4Cloner.brandingInject`, call
  `Q4Cloner.brandingExtract(selection)` and store
  `{ domain:'branding', selection, snapshot }`.
- **Undo:** `Q4Cloner.brandingInject(snapshot, selection)`.
- **Honest limits:** file fields are restorable only when the snapshot carries
  a `dataUrl` (the engine already stores it under `MAX_FILE_BYTES`); truncated
  or missing files are reported as "not restored". The CMS Save is still
  manual.
- **Audit entry:** `paste-branding` gains `restoreId`.

### 4.2 Bulk inactivate undo

- **Capture:** 0.17.0 stores `q4_bulk_inact_last.items`. The dock records the
  inactivate entry with a restore point `{ domain:'bulk', items, meta:{
  listUrl, scope, scopePage, dateRange } }`.
- **Undo:** `Q4BulkInact.startReactivate(owner, items)` (the 0.17.0 run).
  Requires the list page; if the operator is elsewhere, the toast says
  "Open the list page and press Undo again" — do not navigate automatically.
- **Label:** "Re-activate the exact items from this run (then Save per item)".
- **Truncated lists:** if `itemsTruncated`, Undo is disabled with an
  explanation.
- **Why a restore point and not just a button:** it keeps one Undo surface in
  the Audit tab and one history entry per operation.

### 4.3 Page modules — inactivate undo

- **Capture:** in `page.js`, before transitioning from `inactivate` to
  `create`, persist `state.queue` + `state.done` into
  `q4_page_snapshot.inactivateSummary.items = [{itemId,name,href}]`. The dock
  copies that into a restore point `{ domain:'page-inactivate', items,
  meta:{ destPageUrl } }`.
- **Undo:** a new `Q4Page.startReactivateModules(owner, items)` run, mirroring
  `doInactivateResume`:
  - open each module edit href;
  - if `chkActive` is already checked → done;
  - else check it, dispatch `change`, click Save, await reload, verify;
  - return to the page editor through the Section tab;
  - cap attempts (2), report unactionable modules.
- **State:** `q4_page_react_state` (separate from `q4_page_paste`), owner-tab
  bound, overlay, cancel/resume.
- **Requires:** the destination page editor. Otherwise the toast asks the
  operator to open it.

### 4.4 Page modules — create rollback (best effort)

The create phase records `state.done = [{key,name}]` but no CMS IDs. The page
grid is readable after the run via `Q4Page.listModules()`, which returns
`{name, href, itemId, inactive}`.

- **Capture:** at `finalizeCreate`, resolve each created `name` against
  `listModules()` and store `created:[{name,itemId,href,resolved:bool}]`.
  Resolution rules:
  - exact normalized name match;
  - if 0 matches → `resolved:false`;
  - if >1 match → `resolved:false` with `reason:'duplicate name'`;
  - never guess by position.
- **Undo:** a new `Q4Page.startDeactivateModules(owner, items)` run that opens
  each resolved module, unchecks Active, Saves and verifies — the same pattern
  as the inactivate phase, but only for the recorded items.
- **Label:** "Deactivate the modules this run created (best effort)". Never
  "delete" — Cola does not delete modules.
- **Report:** resolved/unresolved/duplicate counts; unresolved modules are
  listed by name so the operator can act manually.
- **Limit:** if a module was renamed after creation, it will not resolve; this
  is documented in the UI.

### 4.5 FAQ build logging (no undo)

- Add a `faq-build` audit entry when a FAQ run finishes: target = active
  source host, summary = lists created/appended + questions added/skipped,
  `ok` from the run summary. No restore point: the CMS list editor is the
  recovery surface, and a build can span many lists.
- This closes the "FAQ builds are invisible in the timeline" gap without
  overpromising.

### 4.6 Page properties (stretch, only if it fits)

- Capture `Q4Page.extractAll().properties` before a page-props paste; Undo
  calls `Q4Page.injectProperties(snapshot)`.
- Gate it behind the size guard; if the snapshot exceeds the cap, log the
  paste without a restore point and say so.
- Not required for 0.18.0 acceptance.

---

## 5. Undo UX

`undoLast()` becomes a dispatcher:

| `rp.domain` | Action | Context required |
|---|---|---|
| `module` | `Q4Cloner.injectData(snapshot)` | module editor |
| `person` | `Q4Cloner.personInject(snapshot)` | person editor |
| `branding` | `Q4Cloner.brandingInject(snapshot, selection)` | branding page |
| `bulk` | `Q4BulkInact.startReactivate(items)` | list page |
| `page-inactivate` | `Q4Page.startReactivateModules(items)` | destination page editor |
| `page-create` | `Q4Page.startDeactivateModules(items)` | destination page editor |
| `page-props` (stretch) | `Q4Page.injectProperties(snapshot)` | page editor |

Rules:

- Confirmation before Undo, with domain-specific text and the honest sentence:
  "This re-applies values in the page. You still need to Save in the CMS.
  A Save that already happened cannot be undone on the server."
- If the context is wrong, do not navigate blindly: show what page is needed
  and keep the restore point.
- After a successful DOM restore, record `rollback` with `domain` and counts.
- After a run-based undo (bulk/page), the `rollback` entry is recorded when
  the run finishes, not when it starts.
- The Audit inspector keeps showing the structural diff for module/person;
  for branding/page it shows the restore point's counts and target, and for
  bulk/page runs the item list summary.

---

## 6. Integrity checks

Two read-only, on-demand checks in the Audit tab. They never write storage
except an optional last-result cache (`q4_audit_integrity`), and they never
claim full compliance.

### 6.1 Color contrast (WCAG AA heuristic)

- Trigger: "Run contrast check" button.
- Scope: visible text nodes on the current page, capped at 500 nodes.
- For each node: computed `color`, effective background by walking ancestors
  until a non-transparent `background-color` (fallback: page background).
- Compute relative luminance + contrast ratio.
- Thresholds: 4.5:1 for normal text, 3:1 for large text (≥ 24px, or ≥ 18.66px
  bold).
- Report: pass/fail counts, top 10 offenders with selector, text sample,
  ratio and required ratio.
- Honest limits: gradients, images, opacity, pseudo-elements and canvas are
  not evaluated; the result is a heuristic, not a WCAG audit.

### 6.2 Orphan references (partial)

- Trigger: same "Run checks" action.
- Scope: current document.
- Check `href="#id"`, `aria-controls`, `aria-labelledby`, `aria-describedby`,
  `for`, `headers` against existing IDs.
- Ignore empty values, `javascript:`, external URLs, and IDs generated inside
  shadow roots (not traversed).
- Report: count + up to 10 samples with the owning element.
- Honest limits: dynamic CMS widgets may create IDs after the check; treat
  the result as a hint, not a defect list.

### 6.3 UI

The existing Integrity card gains:

```
[ Run checks ]   Contrast: 12 low / 143 checked
                 Orphans: 2 refs / 1 missing target
```

Results are cleared when the operator navigates or runs the check again.

---

## 7. Tests

- `test/audit-rollback.js` (new): stubbed `chrome.storage` + engines.
  - restore point size guard + eviction;
  - `undoLast()` dispatch per domain (correct engine + selection/items);
  - wrong-context path does not call the engine;
  - bulk items round-trip from `q4_bulk_inact_last`;
  - page summaries carry items;
  - old restore points without `selection` still work.
- `test/audit-integrity.js` (new): known contrast pairs (black/white 21:1,
  #777 on white ~4.48:1, large-text threshold), effective background walk,
  orphan detection on a small fixture, caps.
- `test/audit-dock-smoke.js` (new or extend `bulk-dock-smoke`): Audit tab
  renders the new Undo labels and the integrity card with stubbed results.
- `test/bulk-reactivate.js` (from 0.17.0) covers the bulk undo engine.
- `test/faq-e2e.js`: assert the `faq-build` audit entry when the run finishes
  (the dock is not loaded in that harness; test the entry payload at the dock
  level or in a focused smoke).

---

## 8. Files touched

| File | Change |
|---|---|
| `scripts/dock.js` | restore point v2, Undo dispatcher, integrity card, audit entries |
| `scripts/page.js` | persist inactivate items, `startReactivateModules`, `startDeactivateModules`, resolve created modules |
| `scripts/branding.js` | no engine change expected (reuse `extractAll`/`injectAll`) |
| `scripts/bulk-inactivate.js` | reuse 0.17.0 `startReactivate` |
| `scripts/faq.js` | expose the last-run summary needed for the audit entry |
| `popout/panel.js` | proxy the new page runs if the detached host exposes Undo |
| `manifest.json`, `package.json`, `README.md` | version + docs |
| `docs/redesign/06-audit-and-safety.md` | mark the delivered rollback matrix |
| `docs/redesign/PROGRESS.md` | 0.18.0 section |
| `test/audit-rollback.js`, `test/audit-integrity.js`, `test/audit-dock-smoke.js` | coverage |

---

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Restore points blow the storage quota | 256 KB per point + 4 MB total + eviction + "data unavailable" state |
| Branding file fields cannot be restored | Detect `dataUrl`/`truncated` and report per field; never claim success |
| Page-create undo targets the wrong module | Exact normalized name only; duplicates unresolved; never delete; report |
| Page module IDs change between runs | Verify the checkbox after reload; unactionable → report |
| Undo run started on the wrong page | Require the domain context; do not auto-navigate; keep the point |
| Integrity checks look authoritative | Copy states "heuristic, not a WCAG audit"; caps and limits shown |
| Undo after the CMS Save is impossible | Confirmation text says so; the action is "restore values, then Save" |

---

## 10. Definition of done

- [ ] Branding paste captures a restore point and Undo re-applies it.
- [ ] Bulk inactivate stores items and Undo re-activates exactly those items.
- [ ] Page inactivate stores items and Undo re-activates exactly those modules.
- [ ] Page create stores resolved created modules and Undo deactivates them
      best-effort, with a resolved/unresolved report.
- [ ] FAQ builds appear in the timeline.
- [ ] Contrast + orphan checks run on demand and report honestly.
- [ ] All existing harnesses pass; new harnesses pass.
- [ ] `node --check` on touched scripts; `npm run release` builds
      `cola-0.18.0.zip`; tag `v0.18.0` pushed.
- [ ] `06-audit-and-safety.md` and `PROGRESS.md` reflect what actually ships.
