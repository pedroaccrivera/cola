# 11 — Bulk 0.17.0: unambiguous date order + re-activate

Status: **shipped** as `0.17.0` (2026). Parent: [`10-roadmap-0.16-0.19.md`](10-roadmap-0.16-0.19.md).
Baseline was `scripts/bulk-inactivate.js` v0.11.3, Cola 0.15.9; the engine is now
v0.12.0. Part C's documentation fixes landed too, plus the optional date presets
(Last 7 / 30 / 90 days). Acceptance below is ticked as delivered.

> **Language policy:** Cola is English-only. This milestone adds no
> non-English UI, translated content, browser-language detection, or
> language-based behavior. The parser change is about the **numeric order** a
> CMS column renders (month-first vs day-first), not about the page's
> language. UI strings stay English.

## 1. Why this milestone

Two gaps in the newest Bulk feature set:

1. **The date parser can silently skip items.** `parseListDate()` only accepts
   `MM/DD/YYYY` and ISO. A list that renders `19/08/2026` (day-first) parses
   to `null`, so the row is excluded from the run and counted as `noDate`.
   The header detection is already label-based, so a day-first list is a
   realistic CMS state, not a hypothetical.
2. **"Reversible" is only true by hand.** The README promises items can be
   re-activated, but there is no inverse run: the operator must open every
   item again. The Audit tab cannot undo a bulk run for the same reason — the
   exact item list is never stored.

The fix is deliberately narrow: no new scan strategy, no change to the pager
or verify machinery, no new tab.

---

## 2. Part A — Date format

### 2.1 Current behavior (evidence)

`scripts/bulk-inactivate.js`:

- `parseListDate(text)` matches `^(\d{1,2})\/(\d{1,2})\/(\d{4})\b` and treats
  group 1 as month, group 2 as day; then falls back to ISO.
- `dateInRange()` is correct: `between` is inclusive, `before`/`after` are
  strict, `null` is excluded when a filter is active.
- `startScan()` snapshots `q4_bulk_date_filter` and resolves the date column
  (override → header auto-detect); the run inherits both.
- `dateFilterLabel()` always renders `MM/DD/YYYY`, even when the list renders
  another order.

### 2.2 Data model

| Key | Content |
|---|---|
| `q4_bulk_date_format` (pref) | `'auto' \| 'mdy' \| 'dmy'` (absent = `'auto'`) |
| `q4_bulk_inact_scan` | adds `dateFormat: 'mdy'\|'dmy'`, `dateFormatSource: 'auto'\|'override'`, `dateFormatEvidence: { mdy: n, dmy: n, unknown: n, ambiguous: n }` |
| `q4_bulk_inact_state` | carries `dateFormat` (inherited from the scan) |

No change to `q4_bulk_date_filter` or `q4_bulk_date_col`.

### 2.3 Engine

New pure helpers (exported for tests):

- `normalizeDateFormat(raw)` → `'auto' | 'mdy' | 'dmy'`.
- `parseDateParts(text)` → `{ a, b, year, iso } | null` for `a/b/YYYY` and
  ISO, without deciding which component is the day.
- `detectDateFormat(samples)` → `{ format: 'mdy'|'dmy'|'ambiguous'|'unknown',
  evidence }`:
  - `a > 12` is **dmy evidence**; `b > 12` is **mdy evidence**.
  - Only one side has evidence → that format.
  - Both sides have evidence → majority wins; a tie is `ambiguous`.
  - No evidence → `unknown` (all sampled dates are ambiguous).
- `resolveDateFormat(samples, pref)` → `{ format, source, evidence }`:
  - `pref` `'mdy'` / `'dmy'` wins unconditionally (`source:'override'`).
  - `pref` `'auto'`: use `detectDateFormat`; `ambiguous` **throws** a clear
    error asking for an override; `unknown` falls back to `'mdy'` with
    `source:'auto'` and a UI note ("all sampled dates are ambiguous — assuming
    MM/DD/YYYY").
- `parseListDate(text, format)` — **the format argument is required** for
  slash dates. Keep the two-argument call working for compatibility: when
  `format` is omitted, behave exactly as today (`mdy`). ISO is always
  unambiguous.
- `dateFilterLabel(filter, format)` renders in the list's format.

Sampling:

- At `startScan`, sample the date column of the **current page** (first 50
  data rows, skipping empty cells). If the current page has fewer than 3
  parseable samples, sample the first page reached by the scan? No — keep it
  simple and deterministic: sample the current page; if `unknown`, fall back
  to `mdy` with the note. A later page with a different order is a data
  inconsistency and will surface as `noDate`, not as a silent reinterpretation.
- The resolved format is stored on the scan and inherited by the run. A
  changed pref makes the scan **stale** exactly like a changed date filter.

### 2.4 UI (`scripts/dock.js → renderBulkTab`)

Next to the date column selector:

```
Date format  [ Auto (MM/DD/YYYY) ▾ ]
```

Options: `Auto (detected: MM/DD/YYYY)` / `Auto (detected: DD/MM/YYYY)` /
`MM/DD/YYYY` / `DD/MM/YYYY`. When auto resolved to `unknown`, the label says
`Auto (ambiguous — assuming MM/DD/YYYY)`. The scan banner echoes the resolved
format and the evidence counts when relevant.

Handlers: `bulkSetDateFormat(value)` persists `q4_bulk_date_format` and
re-renders; the existing stale-detection compares `dateFormat` too.

### 2.5 Tests (`test/bulk-date-filter.js`)

- `detectDateFormat`: `08/19/2026` → mdy; `19/08/2026` → dmy; mixed majority;
  tie → ambiguous; all-ambiguous → unknown; ISO-only → unknown.
- `parseListDate` with explicit formats: `19/08/2026` + `dmy` → 19 Aug;
  `08/19/2026` + `mdy` → 19 Aug; `19/08/2026` + `mdy` → `null`;
  invalid day/month (31/02) → `null`; trailing time tolerated.
- `dateInRange` boundaries unchanged under both formats.
- `dateFilterLabel` renders `19/08/2026` under `dmy`.
- Scan-level: a synthetic day-first fixture resolves `dmy`; an ambiguous fixture
  throws on `auto` and succeeds with an override.
- Dock smoke: the format selector round-trips to storage and changing it
  flags the scan stale.

### 2.6 Acceptance

- [x] A day-first list scanned with `Auto` detects `dmy` and the pending
      count matches the manual count.
- [x] An ambiguous list with `Auto` refuses the scan with an actionable
      message; the override unblocks it.
- [x] No path parses a slash date without a resolved format.
- [x] Changing the format after a scan shows the "run Scan again" banner.

---

## 3. Part B — Re-activate the last run

### 3.1 Current behavior (evidence)

- `finalizeInactivate(st)` writes `q4_bulk_inact_last` with counts, errors,
  scope, date filter and column — **no item IDs**.
- While running, `q4_bulk_inact_state.done` holds item IDs, and
  `state.queue` / `rowInfo()` hold `{ itemId, name, editHref }`.
- The item page action is a MAIN-world `inactivateClick()` that unchecks
  `input[id*="chkActive"]` and clicks Save, then the run verifies the checkbox
  on the reloaded page.

### 3.2 Data model

| Key | Content |
|---|---|
| `q4_bulk_inact_last` | adds `items: [{ itemId, name, href }]` (the exact `done` list), capped at 2000 entries; `itemsTruncated: bool` |
| `q4_bulk_react_state` (new) | `{ phase:'reactivate'\|'verify', items, done:[itemId], skip:[itemId], errors:{itemId:reason}, attempts:{itemId:n}, total, listUrl, scopePage?, startedAt, updatedAt, trace }` |
| `q4_bulk_react_last` (new) | `{ at, reactivated, errors, unactionable, total }` |

`items` is built from `st.done` + `st.itemMeta` (a new map filled when the
item is adopted, so the summary has names and hrefs). Old summaries without
`items` remain valid; the UI hides the button and shows "this run predates
re-activate".

### 3.3 Engine (`scripts/bulk-inactivate.js` → v0.12.0)

- `startReactivate(owner, items)`:
  - Requires the list page (same guard as `startInactivate`).
  - Rejects an empty/oversized list with a clear error.
  - Creates `q4_bulk_react_state`, binds the owner tab, shows the overlay.
- `resumeReactivate()` / `cancelReactivate()`:
  - On an item page: find `chkActive`; if already checked, mark done and go
    back; otherwise set it checked and Save, then verify on reload (mirror of
    `doInactivateOnItem`, including the `awaitingReload` / boot-id rule).
  - On the list page: return to the next item href; after the last item,
    verify every item shows checked (walk only the recorded items, no pager
    sweep).
  - Cap attempts (2) and record unactionable items (deleted, missing
    checkbox, Save not found).
- `content-main.js`: add `setActiveClick(active)` and a
  `q4cloner:set-active:request` message; keep `inactivateClick()` as a wrapper
  (`setActiveClick(false)`) so existing callers and the response shape do not
  change. On Save failure, restore the previous checkbox state (same rule as
  inactivate).
- `hideOverlay()` at the end; final toast/report.

Do **not** reuse `q4_bulk_inact_state`: a reactivate run must not be mistaken
for an inactivate run by the dock's run console or the Audit tab.

### 3.4 UI

In the Bulk tab's **last-run** panel, when `q4_bulk_inact_last.items` exists:

```
Last run: 34 items inactivated (page 2) · 2 failed
[ Re-activate 34 items ]   (confirmation required)
```

The confirmation names the exact count and warns that items deleted since the
run will be skipped. While running, the standard run panel shows phase,
progress, errors, Cancel/Resume. The last-run report gains a "re-activated"
section (`q4_bulk_react_last`) and the report links the two runs by timestamp.

The detached host gets the same action through the existing
`BULK_*` proxy pattern (`BULK_REACTIVATE_START`, `BULK_REACTIVATE_RESUME`,
`BULK_REACTIVATE_CANCEL`). If the proxy surface grows, update
`popout/panel.js` and the lite bridge together.

### 3.5 Audit hook (forward reference)

0.17.0 only records the run summary. 0.18.0 turns the inactivate summary into
a restore point (`domain:'bulk'`, `items`) so `undoLast()` can call
`startReactivate` with the same list. Do not add the Audit UI in 0.17.0.

### 3.6 Tests

- `test/bulk-reactivate.js` (new):
  - Pure state helpers: item list dedupe, cap, skip/done transitions,
    attempts cap, unactionable classification.
  - jsdom e2e modeled on `faq-e2e.js`: a fake list + item pages where Save is
    a postback; re-activate 3 items, one already active, one deleted, one Save
    failure; assert the report.
- `test/bulk-dock-smoke.js`: last-run panel renders the button only when
  `items` exists; confirmation flow calls `startReactivate` with the exact
  list; old summary hides it.
- `test/bulk-date-filter.js`: unchanged behavior plus the new format tests.

### 3.7 Acceptance

- [x] A completed inactivate run stores the exact item list (within the cap)
      and the Bulk tab offers re-activate.
- [x] Re-activate restores only those items; already-active items are skipped,
      deleted items are reported, Save failures are retried twice.
- [x] Cancel/resume works across postbacks and from the detached host.
- [x] Old `q4_bulk_inact_last` summaries still render and simply hide the
      action.

---

## 4. Part C — Small fixes bundled into 0.17.0

These are documentation/consistency fixes, not features:

- `README.md` Bulk section: replace "FAB controls" with "dock controls"
  (the FAB was retired in 0.13.7).
- `docs/redesign/PROGRESS.md`: add a short note that 0.15.7/0.15.8 were
  intermediate builds folded into 0.15.9 (the branding comment references
  v0.15.7), and that 0.15.x tags start at v0.15.9.
- `PROGRESS.md` header: add a pointer to this roadmap instead of rewriting the
  historical 0.13.x series line.
- Optional stretch: date presets (`Last 7 / 30 / 90 days`) that fill
  `from`/`to`; only if the core parts land with time to spare.

---

## 5. Files touched

| File | Change |
|---|---|
| `scripts/bulk-inactivate.js` | format helpers, scan/state fields, reactivate run (v0.12.0) |
| `scripts/content-main.js` | `setActiveClick` + `q4cloner:set-active` message |
| `scripts/dock.js` | format selector, stale rule, last-run action, run-console routing |
| `popout/panel.js` | proxy methods for the new run (if the surface changes) |
| `manifest.json`, `package.json`, `README.md` | version + docs |
| `docs/redesign/09-bulk-date-filter.md` | append the format + re-activate sections |
| `docs/redesign/PROGRESS.md` | 0.17.0 section + 0.15.7/0.15.8 note |
| `test/bulk-date-filter.js`, `test/bulk-dock-smoke.js`, `test/bulk-reactivate.js` | coverage |

---

## 6. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Auto detection guesses wrong on an all-ambiguous list | `unknown` is shown as "assuming MM/DD"; the operator can override; the scan banner states the format |
| Mixed formats inside one list | The scan resolves one format; inconsistent rows become `noDate` and are reported, never silently reinterpreted |
| Re-activate on a stale item list (items deleted/renamed) | Recorded IDs + hrefs; deleted → unactionable; already active → skipped; verify checkbox on reload |
| Large runs bloat `chrome.storage.local` | Cap `items` at 2000 and set `itemsTruncated`; the UI explains that a truncated list cannot be fully re-activated |
| A reactivate run is mistaken for an inactivate run | Separate state key + separate phase names + separate last summary |
| Detached host misses the new action | Same proxy pattern as scan/inactivate; smoke test the host |

---

## 7. Definition of done

- [x] All acceptance boxes in Parts A and B.
- [x] New harness passes, existing harnesses pass (10/10).
- [x] `node --check` on every touched script.
- [x] `npm run release` builds `cola-0.17.0.zip`; manifest reports `0.17.0`.
- [x] README/PROGRESS/docs updated; tag `v0.17.0` pushed.
- [x] The date format limitation is documented honestly (auto samples the
      current page; mixed data is reported, not guessed).
