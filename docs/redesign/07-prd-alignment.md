# 07 - PRD Alignment

The Stitch PRD ("Cola DevDock") is a strong brief. This document maps every claim to
reality so the team builds the right thing and does not ship invented promises.

Legend: **Real** = already in v0.12.5 · **New** = net-new scope, planned · **Adjust** =
real but reworded/rescaled · **Drop** = mock flourish, remove.

---

## 1. Format & shell

| PRD claim | Verdict | Note |
|-----------|---------|------|
| Popup 380x520 is too small | Real | Confirmed by the audit in doc `01`. |
| Popup closes on outside click | Real | The core defect. |
| FAB overlaps CMS forms | Real | The dock replaces the FAB. |
| Horizontal dock at the footer, DevTools style | Real (design) | Chosen primary surface. Implemented as a content-script injection (already the FAB mechanism). |
| Dock "~330px" fixed height | Adjust | 300px default, **collapsible and drag-resizable**, height remembered. A fixed 330px eats too much viewport on a laptop. |
| Strict 3 columns in every panel | Real | Column A context, B workspace, C runs/queue. |
| CMS 100% visible in the top half | Adjust | Only true if the dock **reserves space** (bottom padding) or auto-collapses. See doc `01` section 4.2. |
| "DOM Connected" green badge | Drop | Replace with an honest context chip: the detected CMS surface. No fake connection telemetry. |
| "Memory Buffer: 42 fields cached" | Drop | Invented telemetry. |
| "v4.22.4 Online" | Drop | Not our data. |
| Window controls: Minimize / Pop out / Collapse | Adjust | Keep **Collapse** and **Pop out**. "Minimize" overlaps Collapse; drop it. |

## 2. Tabs

| Tab | Verdict |
|-----|---------|
| Modules | Real (Module copy/paste + history + presets) |
| Page | Real (page clone) |
| People | Real (person + department) |
| Branding | Real (7 panels) |
| Bulk Inactivate | Real |
| **Audit** | **New** — see doc `06`. |

## 3. Per-panel specifics

| PRD item | Verdict | Note |
|----------|---------|------|
| Modules: inspector of the selected module (props, chars, node) | Adjust | Real extract has props + title + definition + editor length; "node id" is shown where available, not invented. |
| Modules: choose which categories to inject (Text / CTA / Style / Slider) | New | Selective injection; full spec in doc `08`. Feasible: tag snapshot fields with a group and filter before inject. |
| Modules: recent queue with Load/Paste + save preset | Real | History + presets exist. |
| Page: page snapshot (route, tenant, regions, modules) | Real | The crawl already captures this. |
| Page: clone matrix checkboxes (props / architecture / payloads / remap) | Adjust | Props + Modules exist as checkboxes today. "Architecture vs payload" split and "auto-remap IDs" are **New** refinements. |
| Page: **Dry run** | New | Feasible as a non-committing preview; full spec in doc `08`. |
| People: headshot preview, node id, CDN status | Adjust | Person copy exists; a headshot thumbnail is **New**; "CDN status" is **Drop** (no API). |
| People: field selector (bio / headshot / banner / contact) | New | Feasible selective paste. |
| People: department copy + image ZIP | Real | Exists. |
| Branding: N tokens detected | Adjust | Real: the 7 panels and their fields. "42" is a mock constant; show the live count. |
| Branding: panel checklist | Real | Exists (7 panels). |
| Branding: snapshot history + re-apply | Adjust | Snapshot exists (one, with lastPaste). A **history of snapshots** is New. |
| "Evergreen v2.4" theme scope | Drop | Env-specific constant. |
| "Snapshot #42 (CarParts.com)" | Adjust | Snapshots are real; the `#42` numbering is mock. Use timestamps/labels. |
| Bulk: scope This page / All pages with counts | Real | Exists (v0.11.0). |
| Bulk: item checklist with search + status badges | New | The scan stores counts; a per-item list with filter is a new view. |
| Bulk: Pre-inactivation Restore Point + Emergency Restore | New | Feasible (doc `06`): store the item list and re-activate. |
| Audit: timeline | New | doc `06` §3.1. |
| Audit: 1-click rollback | New (scoped) | "Restore previous values (then Save)". Not a silent server undo. doc `06` §3.4. |
| Audit: diff viewer | New | Value diff between snapshots. doc `06` §3.2. |
| Audit: integrity (WCAG contrast, orphan IDs, concurrency) | Adjust | Contrast + empty-required are feasible; orphan IDs partial; **no** server lock detection. doc `06` §3.3. |
| Audit export .csv / .json | New | Feasible. |

## 4. Non-functional claims

| PRD claim | Verdict | Note |
|-----------|---------|------|
| MV3 compliance, content-script isolation, `chrome.runtime` messaging | Real | Already the architecture. |
| Synthetic event dispatch (input/change/blur) for WebForms/Knockout/React | Real | Already how `inject` works. |
| Idempotency: no batch proceeds if the DOM hash changes without confirmation | Adjust | A drift guard is **New** and feasible (doc `06` §4.3). "Never proceeds" becomes "requires confirmation". |
| `chrome.storage.local` for presets/backups; manual .json/.csv export | Real + New | Storage is real; CSV export for the audit log is new. |
| Cmd+Shift+V fast-paste shortcut | New | Feasible; document on the Library page. |
| Auto-sync Live DOM (continuous) | Drop | No continuous sync. Re-extract on demand ("Re-scan"). |
| Multi-tenant cloud sync of presets (Phase 3) | Drop (defer) | Requires a backend and a trust model. Out of scope for this redesign; keep manual export/import. |

## 5. Visual system

| PRD item | Verdict |
|----------|---------|
| Obsidian Utility Dark default for the dock | Real (adopt), keep light available |
| Vibrant accent (#cfbcff neon lavender, vivid violet primary, #4ade80 green) | Adopt — see doc `03` §3 (Obsidian **Vibrant**) |
| Rounded 4px | Adjust to the locked scale (6 / 10 / pill) for consistency |
| Tonal elevation, no drop shadows | Real (kept); popovers get one soft shadow |

## 6. What the PRD gets right

- The diagnosis of the popup and FAB is accurate.
- The dock + 3-column model is the right shape for this feature set.
- "Safety first" (restore points, rollback, dry run) is the correct instinct, and it is the
  one area where the redesign adds real product value beyond layout.
- The Audit tab, once shorn of server-side fantasies, is a genuine differentiator.
