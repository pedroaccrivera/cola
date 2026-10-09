# 06 - Audit & Safety (new scope)

The Stitch PRD asks for an **Audit** tab: a timeline of operations, 1-click rollback, a
before/after diff, and an integrity check. This document separates what Cola can honestly
deliver from what the mock promises, and specifies the safety layer.

> Status: **new scope**. None of this exists in v0.12.5. It is the Phase 2 in the roadmap
> (doc `05`), after the dock and the five existing workspaces reach parity.

---

## 1. What already exists (free building blocks)

Cola already persists a lot of what an audit log needs:

| Existing state | What it gives us |
|----------------|------------------|
| `q4_branding_snapshot.lastPaste` | Structured report: `{panel,id,label,kind,wanted,got,reason}` for every skipped field |
| `q4_page_paste` trace + report | Per-module paste results and a bounded trace ring |
| `q4_bulk_inact_state` last-run report | Per-item verification result for the inactivate run |
| `q4_module_history` (last 10) | What was copied and when |
| The four snapshots | The "before" image for a diff |

So the Audit tab is mostly a **new view over data we already keep**, plus a small new log.

---

## 2. New data model

```js
// Unified, bounded action log. One ring, newest last.
q4_audit_log = [
  {
    id: "a_172849d", ts: 1728491234567,
    action: "paste-module" | "paste-branding" | "clone-page" | "inactivate" | "paste-person" | "rollback",
    target: { tabId, url, label: "Home Hero Banner" },
    summary: "18 fields applied · 0 skipped",
    before: "rp_93",            // restore point id, if one was captured
    after:  "rp_94",
    report: { applied: 18, skipped: [] },
    ok: true
  }, ...
]

// Automatic pre-apply restore points. Bounded (last N per domain, e.g. 10).
q4_restore_points = [
  { id:"rp_93", ts, domain:"module", label:"Home Hero Banner", snapshot:<the extracted object>, takenBecause:"paste-module" }
]
```

Rules:
- Capture a restore point **automatically before every apply** (module paste, branding
  paste, page clone, bulk inactivate, person paste).
- Bound every ring (audit log ~200 entries; restore points ~10 per domain) so
  `chrome.storage.local` does not grow without limit. Expose usage + reset in the Library.

---

## 3. What the four Audit promises really mean

### 3.1 Timeline — deliverable as specified
A chronological list of actions with tag, target, and summary. Assembled from
`q4_audit_log`; seed the first entries from the existing reports so it is not empty on
day one. **Feasible, low risk.**

### 3.2 Diff viewer — deliverable, with a precise meaning
Not a server-side diff. A **value diff between two stored snapshots** (the restore point
and the current extract): added, removed, changed keys. Rendered like a unified diff
(green/red). **Feasible.** Works best for module/branding value swaps; for page clones the
"diff" is structural (module list added/removed) rather than field-level.

### 3.3 Integrity check - what ships
| Check | Feasible? | Ship? | How |
|-------|:---------:|:-----:|-----|
| Required fields left empty | Yes | Now | Reuse the "required pre-check" logic already in the page paste engine. |
| Target-region drift ("DOM hash") | Yes | Now | Hash the relevant form region before/after apply; require confirmation on an unexpected change. |
| Another Cola run active on this tab | Yes | Now | Client-side only, derived from `ownerTabId`. A **notice**, never a lock. |

### 3.3.1 Backlog (agreed to defer)
- **Color-contrast check (WCAG AA/AAA).** Feasible (compute from the snapshot's color values), but cut from the first Audit release. Revisit later.
- **Orphan module IDs / references.** Only partially detectable without the CMS API; cut and deferred.

**Out of scope entirely:** server-side editor/lock detection. There is no CMS API for it; do not
claim or approximate it. The tab-activity notice is the honest substitute.

### 3.4 Rollback — deliverable, but be precise about what "undo" means
This is the honest hard part. **A CMS Save is a server-side write we cannot reverse.** So
"1-click rollback" is implemented as:

1. Rollback re-applies the **previous restore point** to the live DOM (the same injection
   engine, in reverse).
2. The operator still clicks **Save** in the CMS to persist the restoration.

What each domain can roll back:

| Domain | Rollback meaning | Risk |
|--------|------------------|------|
| Module paste | Re-inject the module's pre-paste snapshot | Low |
| Branding paste | Re-inject the pre-paste panel snapshot | Low |
| Person paste | Re-inject the pre-paste person snapshot | Low |
| Bulk inactivate | Re-activate the exact item list from the run | Low (inactivation is reversible by design) |
| Page clone (create) | **Best effort**: the run stores the list of created modules; rollback offers to inactivate/remove them one by one. Not guaranteed clean. | Medium |
| Page clone (inactivate existing) | Re-activate the recorded list | Low |

**Do not promise** a silent server-side undo. Label the action "Restore previous values
(then Save)".

---

## 4. Safety rules

These extend the guarantees already in the engine.

1. **Restore point before apply** — mandatory for every apply action. If capture fails, the
   apply is blocked with an actionable message (matches the existing "fail-fast" posture).
2. **Idempotency guard** — one long run per tab (already enforced via `ownerTabId`). The
   Audit tab surfaces it instead of hiding it.
3. **Drift guard** — hash the target form region before apply; if it changed between the
   snapshot and the apply, require explicit confirmation.
4. **Dry run** — for module/branding/person paste: extract + diff, do not inject. For page
   clone / bulk: walk the plan and report counts without clicking Save. This is a preview
   of the exact operations, not a simulation of the server result.
5. **No auto-save** — unchanged from today: Cola never clicks Save on its own for
   value pastes. The operator always saves deliberately.

---

## 5. Audit tab layout (column mapping)

| Column | Contents |
|--------|----------|
| A - Session & safety | Session id, operator, run counters for the day, the armed **Undo last operation** button with a short countdown, restore-point count |
| B - Timeline | Chronological action list with tag, target, summary, and per-row **Diff**; **Export log (.json/.csv)** |
| C - Inspector | The selected action's value diff (added/removed/changed) and the integrity checklist (required-empty, region drift, tab-activity notice) |

---

## 6. New messages and storage keys (proposal)

| Key / message | Direction | Purpose |
|---------------|-----------|---------|
| `q4_audit_log` | storage | Bounded action log |
| `q4_restore_points` | storage | Bounded pre-apply snapshots |
| `AUDIT_LOG_APPEND` | page -> storage (via content) | Record an action |
| `AUDIT_DIFF` | panel -> content | Compute a diff for a chosen action |
| `AUDIT_ROLLBACK` | panel -> content | Re-apply a restore point into the live DOM |
| `RESTORE_POINT_CAPTURE` | engine -> storage | Auto-capture before an apply |

These are additive. No existing message name or storage key changes.

---

## 7. Why this is worth building

The extension already fills pages with dozens of fields in one click and inactivates whole
lists. Operators currently have no consolidated record of what changed and no fast way to
revert a mistake made before Save. Audit turns an already-trusted tool into an auditable
one, without pretending to have capabilities the CMS does not expose.
