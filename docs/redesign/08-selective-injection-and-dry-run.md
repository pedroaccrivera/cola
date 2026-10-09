# 08 - Selective Injection & Dry Run

Two net-new capabilities from the Stitch PRD. Neither exists in v0.12.5. They are closely
related: **selective injection** controls *how much* of a snapshot is applied, and **dry
run** previews *what* would be applied without applying it. Both raise operator confidence
and both feed the Audit tab (doc `06`).

---

## 1. Selective injection

### 1.1 What it is
Choose which **field groups** to paste, instead of the all-or-nothing behavior of today.

### 1.2 Today's behavior
| Domain | Current granularity |
|--------|---------------------|
| Module | All-or-nothing: every property + the content editor |
| Page | Coarse: `Properties` and `Modules` checkboxes only |
| Person | All fields |
| Branding | Already selective: the 7 panels |

### 1.3 Design
- A **checkbox grid in column B** (already drafted in the mockup) groups the snapshot's keys.
- On apply, filter the snapshot to the checked groups **before** inject. The engine already
  iterates fields to inject, so filtering is a pre-step, not an engine rewrite.
- Proposed groups:
  - **Module**: Text & headlines · CTAs & links · Style & classes · Content editor
    (WYSIWYG / CodeMirror) · Slider & config · Metadata (title / definition / region)
  - **Page**: Properties · Modules architecture · Module contents (crawl)
  - **Person**: Bio & schema · Headshot / photo asset · Banner · Contact & governance
- "Select all / Deselect all" controls, and a live count ("42 of 128 fields selected").

### 1.4 Data
- Tag each extracted field with a `group` at extract time (from id/name patterns). This is
  **additive** to the snapshot shape; existing consumers keep working.
- Anything unmatched goes to an **"Ungrouped"** bucket that is **on by default**, so a field
  can never be silently hidden.
- No new storage keys; group tags live inside the snapshot.

### 1.5 Risks & mitigations
| Risk | Mitigation |
|------|-----------|
| A field is ambiguous and lands in the wrong group | Ungrouped bucket, on by default, with a visible count |
| Destination requires a field whose group is unchecked | The required-empty integrity check flags it (Audit) |
| User expects "paste" to paste everything | The grid is visible, not hidden behind a menu |

### 1.6 Scope
- Phase 2 (Modules), Phase 4 (People). Page refines its existing coarse checkboxes in Phase 3.

---

## 2. Dry run

### 2.1 What it is
A **preview**: extract and plan, produce a diff/count report, but **do not inject** into the
DOM and **do not click Save**.

### 2.2 Per domain
| Domain | Dry run does |
|--------|--------------|
| Module / Branding / Person paste | Extract the destination fields, diff against the snapshot, list what would change and what would be skipped. No inject. |
| Page clone | Walk the plan: N properties, N modules to inactivate, N modules to provision. No click, no navigation. |
| Bulk inactivate | Report the scan counts plus the exact item list that would be inactivated. No click. |

### 2.3 Why it is cheap to build
The extract + report pipeline already exists: every real paste returns
`appliedCount` + `missedProps`. Dry run is the **same pipeline minus the `inject` step**,
plus a diff/report render.

### 2.4 Where it appears
- A **Dry run** button next to each primary apply action.
- The result renders in column C (or B) with a **persistent banner: "Preview - nothing was
  changed"** in the info accent (not success green), so it can never be mistaken for a real run.

### 2.5 Scope
- Phase 3 (Page) and Phase 6 (Bulk). Extend to Module/Branding/Person in Phase 9 alongside the
  Audit diff, since they share the diff renderer.

---

## 3. How they fit together

```
                 selective injection            dry run
snapshot  ───────────────────────────▶  plan  ─────────────▶  preview (diff / counts)
   │                                     │                         │
   │                                     │  real apply             │ no restore point
   │                                     ▼                         ▼ no audit entry
   └──────────────────────────────▶  restore point  ─────────▶  audit entry (doc 06)
```

- **Dry run** answers *"what will happen?"*
- **Selective injection** answers *"how much of it?"*
- A dry run never creates a restore point or an audit entry; a real apply always does.

---

## 4. Backlog note

The **WCAG contrast check** and **orphan module ID / reference detection** were cut from the
first Audit release and are tracked as backlog (see doc `06` §3.3.1). Neither blocks selective
injection or dry run.
