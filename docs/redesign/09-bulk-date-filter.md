# 09 — Bulk inactivate: date-range filter

Status: implemented (v0.11.3 of `scripts/bulk-inactivate.js`, Cola v0.15.9)

> v0.11.3 adds the companion **"Test" junk filter** documented at the end of
> this file; both filters share the same scan-snapshot model.

## Goal

Today the Bulk tab inactivates **every pending item** in the chosen scope
(This page / All pages). This change adds a **date range** filter so a run can
target:

- **Before X** — items dated strictly before X
- **Between X and Y** — items dated within the range (inclusive at both ends)
- **After Z** — items dated strictly after Z
- **All** — the current behaviour (default, backward compatible)

The filter selects **which items enter the run**; the scan/pager/verify
machinery is untouched.

## Where the date comes from

Fixture `-sources/list/download-list.html` (grid `…_dataGrid`):

```
Edit | Report Date | Report Title | Last Modified By | Status | [workflow]
```

Each row carries `<td class="DataGridItemBorder">08/19/2026</td>` in
**MM/DD/YYYY**. The date column is therefore **detected from the header label**
(`\bdate\b` / `\bdata\b`), never a fixed index — the label varies per list
("Report Date", "Performed Date", "Data de Publicação"…).

Not every list has a date column (e.g. the modules grid). The feature degrades:
with **All** the flow is unchanged; with an active filter and no date column the
scan refuses with a clear message.

## Decisions (confirmed)

1. **Column:** auto-detected from the header, with a **dropdown to override**.
2. **Bounds:** inclusive — `between` includes X and Y; `before` is strictly
   before; `after` is strictly after.
3. **When:** applied **at scan time**, inherited by the run (same rule as scope).
4. **No date:** items without a parseable date are **excluded from the run** and
   **reported**.

## Data model

| Key | Content |
|---|---|
| `q4_bulk_date_filter` (pref) | `{ mode:'all'\|'before'\|'between'\|'after', from:'YYYY-MM-DD', to:'YYYY-MM-DD' }`, default `{mode:'all'}` |
| `q4_bulk_date_col` (pref) | `null` (auto) or `{ index, label }` — user override |
| `q4_bulk_inact_scan` | adds `headers:[{index,label}]`, `dateCol:{index,label}\|null`, `dateFilter` snapshot, `totals.noDate`, per-page `noDate` |
| `q4_bulk_inact_state` | carries `dateCol` + `dateFilter` (inherited from the scan) and `noDate` |

## Engine (`scripts/bulk-inactivate.js`)

Pure, node-testable helpers (exported in `module.exports`):

- `headerCols(table)` — first-row `<td>/<th>` cells indexed by raw position
  (header and item rows share the action column, so positions align).
- `detectDateColumn(table)` — first header matching `/\bdate\b|\bdata\b/i`.
- `resolveDateColumn(table, override)` — override wins when its label still
  matches this list's header, else auto-detect.
- `parseListDate(text)` — `MM/DD/YYYY` / `M/D/YYYY` (ISO fallback) → local
  midnight ms, or `null`.
- `parseFilterDate(value)` — `YYYY-MM-DD` (from `<input type="date">`) → ms.
- `dateInRange(ms, filter)` — inclusive predicate; `null` date is excluded when
  a filter is active.
- `normalizeDateFilter(raw)` / `dateFilterLabel(filter)` — coercion + copy.

Wiring:

1. `startScan` — resolves `dateCol` (override → auto), snapshots the pref, and
   refuses when a filter is active but the list has no date column.
2. `rowInfo(tr, dateCol)` — adds `dateRaw` / `dateMs`.
3. `countCurrentPage` + `pendingRows` — apply the predicate; count `noDate`.
4. `startInactivate` — inherits `dateCol` / `dateFilter`; single-page scope
   recounts the filtered total.
5. `doVerifyResume` (stragglers) — same predicate so out-of-range items are not
   seen as stragglers.
6. `finalizeInactivate` — report carries `dateRange`, `dateCol` and `noDate`.

## UI (`scripts/dock.js → renderBulkTab`)

A **Date filter** section between Scope and Scan:

- Segmented `All | Before | Between | After`.
- One or two `<input type="date">` (Before → from; Between → from + to;
  After → to).
- Column dropdown fed by `scan.headers`, defaulting to the auto-detected column.
- Copy states that changing the filter or column needs a new Scan, and — when
  active — that only items in the range are pending.

Handlers: `bulkSetDateMode`, `bulkSetDatePart`, `bulkSetDateCol`; storage keys
`KEYS.bulkDateFilter` / `KEYS.bulkDateCol`. Prefs ride the shared
`chrome.storage.local`, so the detached host (`popout/panel.js`) needs no new
proxy surface.

## Edge cases

- List without a date column + `All` → unchanged.
- List without a date column + active filter → scan aborts with a message.
- Unparseable row date → excluded from the run, counted in `noDate`.
- `from > to` in `between` → no items match (no crash).
- Pager/reload mid-run → `dateCol` / `dateFilter` persist on the state.

## Companion (v0.11.3): "Test" junk filter

A second, **pre-checked** filter skips colleagues' throwaway test items. A row
is junk — and therefore not pending — when its **name contains a "Test" word**
(`\btest`, so "Latest"/"Contest" never match) **and its author is neither the
current CMS user nor a system account**. System accounts are `system` and
`magneto` (the company crawler); the current user comes from
`span#Q4UserAdmin` / `Q4WebUserInfo.UserName` (`pedro.rivera` in the fixture).

- Pref `q4_bulk_junk_filter` (absent = **ON**); checkbox "Skip other people's
  'Test' items" in the Bulk tab, with the detected name/author columns and the
  current user shown.
- Name column: `/title|name|subject/`; author column:
  `/modified by|author|created by|owner/` — both detected from the header.
- A row with no detectable author is **kept** (cannot be classified).
- Like the date filter, the pref is snapshotted on the scan and inherited by the
  run; changing it needs a new Scan.

## Verification

- `test/bulk-date-filter.js` — node tests for `parseListDate`, `dateInRange`
  (bounds), `detectDateColumn`, and the junk helpers (`isJunkName`,
  `isJunkRow`, `detectNameColumn`, `detectAuthorColumn`, `normalizeJunkFilter`).
- `test/bulk-dock-smoke.js` — renders the Bulk tab: the junk checkbox is
  pre-checked, shows the columns + user, and toggling it persists
  `q4_bulk_junk_filter: false` and flags the scan as stale.
- Existing bulk machinery untouched; `npm run release` packs the new files.
