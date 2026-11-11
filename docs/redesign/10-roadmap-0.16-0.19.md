# 10 — Roadmap: 0.16.0 → 0.19.0 (planned)

Status: **planned.** The 0.16.0 UI.V6 overhaul is approved and starts next; the
three feature minors follow. Baseline: `main` @ `cbca34d` (v0.15.9).
This document is the index for the four milestone specs:

| Milestone | Spec | Theme |
|---|---|---|
| `0.16.0` | [`14-ui-v6-overhaul.md`](14-ui-v6-overhaul.md) | UI.V6 overhaul — total dock reskin, ships first |
| `0.17.0` | [`11-bulk-0.17.0.md`](11-bulk-0.17.0.md) | Bulk correctness + reversibility |
| `0.18.0` | [`12-audit-0.18.0.md`](12-audit-0.18.0.md) | Audit: complete undo coverage + integrity |
| `0.19.0` | [`13-faq-v2-0.19.0.md`](13-faq-v2-0.19.0.md) | FAQ v2: image upload, CMS language field, publish research |

Versions are provisional. Each milestone ships as one release with a matching
`PROGRESS.md` section, version bump and annotated tag (the 0.15.x line stopped
tagging after `v0.14.2`; `v0.15.9` was tagged retroactively when this roadmap
was written).

---

## 1. Where the product is

Cola 0.15.9 is feature-complete for the DevDock redesign: eight tabs
(Modules, Page, People, FAQ, Branding, Bulk, Audit, Library), a detached
cockpit, and resumable engines for page clone, department paste, bulk
inactivate and FAQ build. The last three releases were reliability work on the
Embed/WYSIWYG clone path (0.15.4–0.15.6) plus the Bulk filters (0.15.9).

The remaining work is not "more tabs". It is **trust**: making the newest
filter impossible to get silently wrong, making "undo" mean the same thing in
every domain, and closing the one FAQ gap that makes captures fragile
(hotlinked images). The 0.16.0 overhaul replaces the skin those features live
in — engines untouched — so every later milestone is drawn directly on V6.

---

## 2. Principles for all four milestones

1. **The engine stays; the dock orchestrates.** New behavior goes into the
   engine module that owns the domain (`bulk-inactivate.js`, `branding.js`,
   `page.js`, `faq.js`), with the dock only rendering state and calling the
   same public API. The detached host (`popout/panel.js`) gets the same
   surface through the existing message proxy.
2. **Prefs are snapshotted at scan/run time.** Changing a filter, format or
   scope after a scan requires a new scan, exactly like `q4_bulk_scope` and
   `q4_bulk_date_filter` today. Never let the count and the run disagree.
3. **Every long run is resumable, cancellable and owned by one tab**
   (`Q4TabBinding` / `tabBindRun`). New runs follow the same state-machine
   pattern: save before every click, resume on postback, cap retries.
4. **Honest limits.** A CMS Save is a server-side write we cannot reverse.
   Every undo is "re-apply values, then Save". No feature may claim a silent
   server-side rollback, full WCAG compliance, or guaranteed cleanup of
   created modules.
5. **No silent skips.** If a row, image or field cannot be processed, it is
   counted and shown in the report. The 0.15.9 date parser violates this for
   day-first numeric dates; 0.17.0 fixes it.
6. **Tests stay local-only.** `test/` is gitignored by design. Each milestone
   adds a node harness and, where the domain has one, a jsdom/dock smoke test.
   `npm run release` must keep packing only the runtime allowlist.
7. **English-only product.** Cola's UI, reports, docs and generated content are
   English. No milestone adds non-English UI, translated content,
   browser-language detection, language-based behavior, or a language picker.
   The only language value Cola touches is the CMS's own list-language field,
   treated as destination data, not as a Cola language feature.

---

## 3. Sequencing and dependencies

```
0.16.0  UI.V6 overhaul (doc 14): presentation-only, independent of the engines
   │
   ▼
0.17.0  Bulk: date format + re-activate
   │      └── stores the exact inactivated item list (q4_bulk_inact_last.items)
   ▼
0.18.0  Audit: branding rollback + bulk undo (uses 0.17.0 items)
   │      + page inactivate/create rollback + integrity checks
   ▼
0.19.0  FAQ v2: image upload (spike first), CMS language field, publish research
```

- **0.16.0 first** because it is fully specified and QA'd in Figma and is
  presentation-only: shipping features on the old skin first would mean
  styling everything twice. It touches no engine and adds no dependency.
- **0.17.0 (bulk) follows the overhaul** because the date parser is the only
  known path that can make a run skip items the operator expected to
  inactivate. It is a correctness fix, not a feature.
- **0.18.0 depends on 0.17.0** for bulk undo: the Activity ledger cannot
  restore an exact item list that was never stored. Branding and page
  rollback are independent and can ship even if the bulk part slips.
- **0.19.0 is independent** of 0.17/0.18. It starts with a discovery spike;
  the upload implementation only starts if the spike finds a stable CMS
  endpoint. The CMS language-field and publish parts are smaller and can ship alone.

---

## 4. Cross-cutting quality gates

Every milestone must pass, in this order:

1. `node --check` on every touched script (and `popout/panel.js` if the proxy
   surface changes).
2. The full local suite:
   `background-toggle-smoke`, `bulk-date-filter`, `bulk-dock-smoke`,
   `editor-wait-smoke`, `faq-capture`, `faq-dock-smoke`, `faq-e2e`,
   `faq-lite`, plus the new harness for the milestone.
3. A dock smoke that renders the changed tab with a stubbed `chrome.*` and
   zero console errors.
4. `npm run release`; verify the zip contains the changed runtime files and
   `manifest.json` reports the new version.
5. `README.md` + `docs/redesign/PROGRESS.md` updated in the same commit.
6. Annotated tag `vX.Y.Z`, pushed with `main`.

Optional quality track (not a milestone): add `npm run check` (all
`node --check` invocations) and a guarded `npm test` that skips when `test/`
is absent, so a fresh clone does not fail. CI remains syntax-only unless the
team decides to publish the harnesses.

---

## 5. Release checklist (same for all four)

- [ ] Version bumped in `manifest.json`, `package.json`, `README.md`.
- [ ] `docs/redesign/PROGRESS.md` has a section with problem, design,
      verification and honest limits.
- [ ] New storage keys documented in the engine header and the spec.
- [ ] No change to existing message names or storage shapes without a
      compatibility note (old snapshots/summaries must still load).
- [ ] Detached host still works (or the new action is explicitly page-only).
- [ ] `npm run release` + zip sanity check.
- [ ] `git tag -a vX.Y.Z` and push `main` + tag.

---

## 6. Explicitly out of scope (all four)

- Server-side editor/lock detection (no CMS API).
- Silent deletion of modules or lists.
- Automatic publishing of FAQ lists without an explicit opt-in.
- Full WCAG certification (the integrity check is a heuristic, not an audit).
- Engine-behavior rework under the V6 skin (the skin change is 0.16.0,
  doc `14`; engines stay untouched).
- Multi-user sync, telemetry, or a backend.

---

## 7. Open decisions

| # | Decision | Needed by |
|---|---|---|
| 1 | Auto date format: refuse on ambiguous evidence, or pick the majority and warn? Spec 11 recommends **refuse + override**. | 0.17.0 start |
| 2 | Re-activate scope: exact last-run items only, or also "everything currently inactive in range"? Spec 11 recommends **exact items only**. | 0.17.0 start |
| 3 | Page-create rollback: resolve created modules by name after the run, or skip rollback when names are duplicated? Spec 12 recommends **best effort + report**, never delete. | 0.18.0 start |
| 4 | Contrast check: rendered DOM heuristic or snapshot colors? Spec 12 recommends **rendered DOM, on demand**, capped. | 0.18.0 start |
| 5 | FAQ images: endpoint upload vs. hotlink + manual ZIP fallback. Spec 13 makes **endpoint discovery a gate**. | 0.19.0 start |
| 6 | FAQ CMS language field: per destination or per list? Spec 13 recommends **per run, snapshotted**, with per-list override only if the CMS proves it. This is destination data, not a Cola language feature. | 0.19.0 design |
