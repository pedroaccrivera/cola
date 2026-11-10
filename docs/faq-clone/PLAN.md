# Plan — FAQ clone from external sites (Cola v0.14)

Status: **planned** · Date: 2026-10-19 · Scope: capture questions/answers from an external
page (e.g. `investors.dupont.com/.../faq/default.aspx`) and create the FAQ lists + questions
in the Q4 CMS automatically, following the manual flow documented below.

> **Language policy:** Cola is English-only. This plan adds no Cola localization, translated
> UI or content, or language picker. The only language value involved is the CMS's own
> list-language field, kept at the destination's active value — CMS data, not a Cola feature.

Reference fixtures (CMS snapshots):
`-sources/faq/faq-list.html`, `faq-list-new.html`, `faq-list-edit-empty.html`,
`faq-list-edit-populated.html`, `faq-question-add.html`.

---

## 1. Objective

1. **Capture** question → answer pairs (answer HTML) from an external page, grouped by FAQ
   block (e.g. 4 blocks on the DuPont page).
2. **Create** in the Q4 CMS, for each block, a FAQ list with the questions in the same order,
   or **append only the missing questions** to an existing FAQ list.
3. **Fully automate** the manual steps 1–9 described by the user (below), with resume after
   each postback reload, a final report, and cancellation at any time.

Out of scope for v1: uploading images to the CMS, publishing (Publish/Live), replicating
content into other CMS languages, creating the `q4Faq` module on the public page (list
content only).

---

## 2. Closed decisions (user answers on 2026-10-19)

| # | Topic | Decision |
|---|------|---------|
| 1 | Capture on the origin | Auto-detection (Q4 Evergreen) + **2-click picker** as fallback |
| 2 | Grouping | **One FAQ list per block**; the preview allows selecting, renaming and merging |
| 3 | Existing list with the same name | **Append missing** (compares by normalized title and adds only what is missing) |
| 4 | Answer HTML | **Clean + absolute URLs** (no script/style/iframe/ids/classes/on*; semantic tags kept) |
| 5 | Images | **Keep absolute `<img src>`** pointing at the origin (CMS upload is phase 2) |
| 6 | Final workflow | **Save only** → item stays `In Progress` (no automatic Submit/Publish) |
| 7 | CMS list language | **Keep the destination page's active CMS value** (English by default); no Cola language selector |
| 8 | Build start | The user opens the **Faq List** page of the destination section and starts from the dock's FAQ tab |

---

## 3. Evidence gathered

### 3.1 Origin (DuPont page)

The public page uses the **Evergreen q4Faq** widget. The served HTML comes with empty
containers; the widget fills them via `POST /Services/FaqService.svc/GetFaq` with `serviceDto`
(`ViewType`, `ViewDate`, `RevisionNumber`, `LanguageId`, `Signature`) + `workflowId` (FAQ list
GUID).

The DuPont page declares 4 FAQ modules (4 blocks = 4 future FAQ lists):

| Block (`.ModuleTitle`) | `faqId` |
|---|---|
| Stockholder Q&A | `1a12cac9-6644-443d-b105-1970f5f1eeef` |
| Stockholder Services Q&A | `8b105916-b9eb-4914-bf5c-74c126840c61` |
| Stock and Dividends Q&A | `d3e56b1f-cf8a-43f2-8456-3188160bf48b` |
| Escheatment Q&A | `f92ef7e5-36e7-4b5e-86d3-a0c7b22100c0` |

Template rendered by the widget (class by class, from `evergreen.q4Faq.1.0.0.min.js`):

```
.evergreen-faq
  .ModuleTitle                      ← block name
  .evergreen-faq-item               ← repeated item
    .evergreen-faq-question-text    ← title ({{{question}}})
    .evergreen-faq-answer           ← content ({{{answer}}}, raw HTML)
```

Consequences for the plan:

- Answer content is **already in the DOM** even with the accordion closed (the toggle only
  hides), so post-render scraping is enough; there is no need to call the API (which has
  Cloudflare and would require cookies/session from the origin site).
- Links and images in answers may be relative to the origin domain → they must be
  absolutized at capture time.
- Auto-detection can recognize `.evergreen-faq-item` without any click.

### 3.2 Manual CMS flow (user steps 1–9 → automation phases)

| Step | Page | Element triggered | Engine phase |
|---|---|---|---|
| 1 | `faq-list.html` | grid `#_ctrl0_ctl19_UCFaq_dataGrid` | `locate` |
| 2 | list → new | `input#_ctrl0_ctl19_btnAddNew_submitButton` (submit) | `create-list` |
| 3 | `faq-list-new.html` | name `#_ctrl0_ctl19_UCNames_rtrNames_ctl00_txtName` + Save `a#_ctrl0_ctl19_ctl00_btnSave` | `set-name` |
| 4 | `faq-list-edit-*.html` | Add New question `#_ctrl0_ctl19_btnAddNew_submitButton` (submit) | `add-question` |
| 5 | `faq-question-add.html` | title `#_ctrl0_ctl19_txtQuestion` | `set-question` |
| 6 | `faq-question-add.html` | `#_ctrl0_ctl19_RADeditor1` (RadEditor) | `set-question` |
| 7 | question → edit | Save `input#_ctrl0_ctl19_btnSave` (submit) | `verify-question` |
| 8 | edit → list | Save `a#_ctrl0_ctl19_ctl00_btnSave` + Back `a#_ctrl0_ctl19_ctl00_btnBack` | `save-list` / `back-list` |
| 9 | repeat | — | `next-list` → loop |

### 3.3 Selectors and technical details observed

- IDs have a variable prefix (`_ctrl0_ctl19_...`): use **suffix/contains** selectors
  (`[id$="_UCFaq_dataGrid"]`, `[id$="_btnAddNew_submitButton"]`, `[id$="_txtQuestion"]`,
  `[id$="_RADeditor1"]`, `[id$="_ctl00_btnSave"]`…), never the full literal ID.
- **Same ID on different pages**: `btnAddNew_submitButton` exists in the listing and in the
  edit page; page detection combines more than one signal (grid vs. name field vs. RadEditor).
- **Submit inputs** (`btnAddNew`, question `btnSave`): `.click()` in the isolated world
  triggers the postback normally.
- **Anchors with `javascript:`** (list Save/Back and new-page Save): blocked by CSP in the
  isolated world; they need the MAIN world bridge (same solution as the existing
  `mainWorldSave`/`pagerPostBack` in `content-main.js`). The plan adds a generic
  `clickElementById` to the bridge.
- **RadEditor**: content is submitted by the `<textarea name="_ctrl0$ctl19$RADeditor1">`
  (`#..._RADeditor1ContentHiddenTextarea`), which the editor itself syncs from the iframe on
  `form.submit`/`__doPostBack`. The reliable path is `$find("<id>").set_html(html)`; fallback:
  write to `iframe#..._RADeditor1_contentIframe` + textarea and call `editor.saveContent()`.
- **Existing questions** (verification/append): `tr.question` with
  `[id*="rtrQuestions"][id$="_lblQuestion"]`; each row also has `txtWorkflowID` (numeric id).
- **Listing** (lookup/append): rows with `td.grid-list-action a.grid-list-action-edit`
  (href contains `ItemID=<guid>`), name in cell `td.DataGridItemBorder`; paging in
  `tr.DataGridPager` via `__doPostBack` (the MAIN world bridge already handles it).
- After saving the question the CMS returns to the edit page with `UserMessage=15`;
  confirmation is done by re-reading the question repeater.

---

## 4. Architecture

### 4.1 New engine `scripts/faq.js`

- IIFE in the isolated world, exposing `window.Q4Faq` (same pattern as `Q4BulkInact`/`Q4Page`).
- Responsibilities: CMS FAQ page detection, capture/picker on the origin, snapshot, build
  state machine, self-boot resume, progress overlay and report.
- Loaded in `manifest.json` **after `bulk-inactivate.js` and before `dock.js`** (the dock
  queries `window.Q4Faq`; `content.js` must not call it, as already happens with bulk).
- Self-boot resume **only in the owning tab** (`Q4TabBinding.owns('q4_faq_run', state)`), same
  as bulk-inactivate — prevents another tab from stealing the run.

### 4.2 FAQ tab in DevDock

- `TABS` gains `{ id: 'faq', icon: 'question', label: 'FAQ' }` (new icon in `ICONS`).
- `renderFaqTab()` is **context-aware**:
  - **Origin (any site)**: capture card, `Capture FAQ` button, picker, group list with counts,
    editable preview (rename, merge, remove question) and `Save capture`.
  - **CMS (FAQ pages)**: snapshot summary (`N lists · M questions`), options (clean/raw,
    append existing), `Build FAQ lists` button and run progress.
  - **During the run**: column C shows phase, `x of y` and Cancel/Resume buttons.
- `computeRun()` and the supported engine list in `renderColC()` gain `'faq'`.
- `refresh()`/`chrome.storage.onChanged` listener also observe `q4_faq_snapshot` and
  `q4_faq_run`.
- New actions: `faq-capture-start`, `faq-pick-reset`, `faq-group-toggle`, `faq-group-rename`,
  `faq-question-remove`, `faq-build-start`, `faq-run-cancel`, `faq-run-resume`, `faq-clear`.

### 4.3 MAIN world bridge (`content-main.js`)

- New handler `q4cloner:click:request` → `clickElementById(selector)` (clicks the real element,
  covering `javascript:` anchors), with response `q4cloner:click:response`.
- Reuses the existing `pagerPostBack` for listing pagination.
- `Q4Faq` calls via `Q4Cloner._callMain('click', { selector })` (existing method; only add the
  `action → request/response` mapping).

### 4.4 Storage keys (own namespace)

| Key | Content |
|---|---|
| `q4_faq_snapshot` | capture: `{ version, sourceUrl, sourceTitle, mode, groups[], stats, warnings[] }` |
| `q4_faq_selection` | options: `{ groupIds[], names{}, mapping{groupId→listName\|'new'}, clean, appendExisting, delayMs }` |
| `q4_faq_run` | execution: `{ phase, queue[], index, current{}, done[], errors[], trace[], tabToken, baseListUrl, sectionId, languageId, startedAt, updatedAt }` |
| `q4_faq_last` | report of the last execution |

Snapshot (`groups[]`): `{ id, name, sourceHint, questions: [{ title, htmlRaw, htmlClean, sortOrder }] }`.
Storing `htmlRaw` **and** `htmlClean` allows auditing and switching the policy later without
recapturing.

### 4.5 Manifest / version

- `manifest.json`: add `scripts/faq.js` to `content_scripts.js`; bump `0.13.12 → 0.14.0`.
- `package.json`: same version (`scripts/release.js` handles the package).

---

## 5. Phase A — Capture on the origin

### 5.1 Auto-detection

1. When opening the FAQ tab on a non-CMS page, try to auto-detect:
   - **Q4 Evergreen**: `.evergreen-faq-item` items; block = `.evergreen-faq`; name = `.ModuleTitle`;
     title = `.evergreen-faq-question-text`; content = `.evergreen-faq-answer`.
   - **Generic**: `details > summary`, `[aria-expanded]` + panel, `dl > dt/dd`, headings +
     sibling content. In those cases the result goes into the same preview for review.
2. Before capturing, **expand closed accordions** (`details:not([open])`,
   `[aria-expanded="false"]`) and wait for the DOM to stabilize (no mutations for ~500 ms,
   cap ~3 s).
3. If auto-detection finds 0 items (or the user clicks `Re-pick`), fall back to the picker.

### 5.2 2-click picker

1. The dock enters picker mode and shows instructions: *"Click the first question's title"* →
   *"Click the first answer's content"*. An overlay on the page highlights the element under
   the cursor (reuses `.q4-cloner-*` classes from `floating-toolbar.css`), `Esc` cancels.
2. With `qEl` (title) and `aEl` (content) captured:
   - **Repeated item**: lowest common ancestor of `qEl` and `aEl` whose parent has ≥ 2 children
     with the same signature (tag + classes). If none, fall back to `li/article/section/div/tr/details`.
   - **Relative selector** of the title and content inside the item (preferring id/class when
     unique; `:nth-of-type` only when needed).
   - **Blocks**: group items by the ancestor that has a heading (`h1–h6`) or
     `[class*="title" i]`/`.ModuleTitle`; group name = heading text. Without a heading, the
     name becomes `<page title> #N`, editable.
3. Extraction: `title = textContent` normalized (collapsed spaces); `content = innerHTML` raw.
4. Preview validations: items with an empty title or empty answer are flagged (and, by default,
   **do not** enter the build — minor decision #2 in §13).

### 5.3 Preview and editing (dock)

- Header: `N blocks · M questions · I images · L links`.
- Per block: checkbox (include or not), editable name, count, and `Merge ↑` (merges with the
  previous block) and `Preview` actions.
- Per question: inline editable title, `Remove`, and a warning when the answer contains a
  removed image/iframe/script.
- `Save capture` writes `q4_faq_snapshot` (survives reload and tab switch).

### 5.4 Snapshot — example

```js
{
  version: '0.14.0',
  sourceUrl: 'https://www.investors.dupont.com/investors/dupont-investors/faq/default.aspx',
  sourceTitle: 'DuPont de Nemours, Inc. - DowDuPont FAQ',
  mode: 'auto',                       // 'auto' | 'picker'
  groups: [{
    id: 'g1', name: 'Stockholder Q&A', sourceHint: '.evergreen-faq .ModuleTitle',
    questions: [{ title: '...', htmlRaw: '<p>...</p>', htmlClean: '<p>...</p>', sortOrder: 1 }]
  }],
  stats: { groups: 4, questions: 0, images: 0, links: 0 },
  warnings: []
}
```

---

## 6. Phase B — Build in the CMS

Precondition: the user is on the **Faq List** page of the destination section
(`admin/default.aspx?...&SectionId=<guid>`), with the snapshot saved, and clicks
`Build FAQ lists`.

### 6.1 Page detection (combined signals)

| Page | Signals |
|---|---|
| `list` | `[id$="_UCFaq_dataGrid"]` **and** `input[id$="_btnAddNew_submitButton"]` |
| `edit` (new or edit) | `input[id*="_UCNames_"][id$="_txtName"]` (and `select[id$="_ddlLanguage"]`, `a[id$="_ctl00_btnSave"]`) |
| `question` | `input[id$="_txtQuestion"]` **and** `[id$="_RADeditor1"]` |

### 6.2 State machine

Each step navigates (postback/reload) and **kills the JS context**; state is persisted before
the click and resume continues on the next load (same pattern as `page.js`/`bulk-inactivate.js`).

```
locate ──► create-list ──► set-name ──► add-question ──► set-question ──► verify-question
   ▲                                          ▲                                │
   │                                          └──────── (missing questions) ◄──┤
   │                                                                           ▼
   └── next-list ◄── back-list ◄── save-list ◄─────────────────────────── (list end)
```

| Phase | Page | Action | Persistence / verification |
|---|---|---|---|
| `locate` | list | Build the queue: for each group, scan the grid by normalized name; if found → `action: 'append'` + edit href; if not → `action: 'create'`. If not found and there is paging, walk pages (read-only, hop cap) and come back. | `queue[]`, `baseListUrl`, `sectionId` |
| `create-list` | list | `click(btnAddNew_submitButton)` | `current.action='create'` |
| `set-name` | new/edit | Fill `txtName` (group name), ensure `chkActive` is checked, keep `ddlLanguage` at the active CMS value; `click(ctl00_btnSave)` via MAIN world | Name + `phase='set-name'` |
| `add-question` | edit | If there are still missing questions → `click(btnAddNew_submitButton)` | Current question index |
| `set-question` | question | `txtQuestion.value = title` (+ `input`/`change` events); `$find(RADeditor1).set_html(htmlClean)`; `click(btnSave)` | Question serialized in state |
| `verify-question` | edit | Re-read `[id*="rtrQuestions"][id$="_lblQuestion"]`; confirm the title is there (case/space normalized). Failed → single retry; then record the error and continue | `done[]` / `errors[]` |
| `save-list` | edit | `click(ctl00_btnSave)` (MAIN world) | Waits for reload (`UserMessage=15`) |
| `back-list` | edit | `click(ctl00_btnBack)` (MAIN world) | Back to the grid |
| `next-list` | list | Confirm the list exists in the grid (by name); advance `index`; go back to `locate` for the next group | `done[]` |
| `done` | — | Write `q4_faq_last`, toast + completion overlay | Report |

Execution rules:

- **Wait for navigation**: after each click, poll the page "fingerprint" (`location.href` +
  presence of the target selectors) with a timeout (~15 s). No change → single re-click →
  clear error.
- **Async RadEditor**: before `set_html`, wait for `$find(id)` to exist (poll up to ~10 s).
  Fallback: iframe + textarea + `editor.saveContent()`; second fallback: textarea directly
  (only if the editor did not initialize — in that case the submit syncs from the iframe, so
  the iframe is also filled).
- **Delay between questions**: default ~1200 ms (configurable) to avoid hammering the CMS.
- **Per-question error**: records in `errors[]`, does **not** abort the rest; at the end the
  report lists what failed with a link to the list.
- **Per-list error** (e.g. name validation, expired session): aborts the list, marks the group
  as incomplete and moves to the next.
- **Expired session / login screen**: detect the absence of selectors + presence of a login
  form → pause the run and warn (`Resume` continues after login).
- **Cancel**: flag in `q4_faq_run.cancelled`; the next checkpoint stops, keeping progress.
- **Resume**: `faq.js` self-boot in the owning tab; manual `Resume` in the dock re-adopts the
  run (`Q4TabBinding.adopt`).

### 6.3 Append missing (existing list)

**Origin name ≠ destination name.** Real case: the DuPont "Stockholder Services Q&A" block
corresponds to the "Frequently Asked Questions" list in the CMS (same `workflowId`
`8b105916…`). That is why `locate` **does not trust the name alone**: when the build starts,
the dock scans the listing and offers, per group, a dropdown `New list | <existing lists
found>`; the default is a normalized name match, and the user can correct the mapping before
running. The chosen mapping is written to `q4_faq_selection.mapping[groupId]` and survives
reloads.

1. In `locate`, resolve each group's destination: manual mapping > normalized name match
   (trim, collapsed spaces, case-insensitive) > `create`. For `append`, navigate via the row's
   `a.grid-list-action-edit` (do not click Add New).
2. In `edit`, read the existing titles (`tr.question`).
3. Compute a **multiset diff**: for each snapshot question, if an equal title exists and has
   not been "consumed" in the list, skip; otherwise add (preserves legitimate duplicates from
   the origin).
4. No missing → `back-list` directly (does not touch the list, does not Save).
5. With missing → add normally and finish with `save-list` + `back-list`.
   Note: if the list was `Live`, saving creates/updates the `In Progress` revision —
   consistent with decision 6 (Save only), but it must appear in the report.

### 6.4 Verifications and report

- Per question: presence in the repeater after the save (normalized title).
- Per list: presence of the row in the grid after `back-list` (normalized name) + count of
  added questions.
- `q4_faq_last` report:

```js
{
  at, sourceUrl, targetSectionId,
  lists: [{ name, action: 'create'|'append'|'skip', added, skipped, errors[] }],
  totals: { lists, added, skipped, errors },
  cancelled: false
}
```

- Final toast/overlay + `Export JSON` (same pattern as the other engines) and an entry in the
  Audit log (`faq-create-list`, `faq-append-questions`) via `recordAudit`.

---

## 7. Content rules

**Title (`txtQuestion` field)**: `textContent` of the chosen element, collapsed spaces, trim.
No HTML (the field is an `<input type="text">`).

**Answer (`htmlClean`, default)**:

- Remove: `<script>`, `<style>`, `<link>`, `<meta>`, `<iframe>`, `<form>` and controls,
  `on*` attributes, `id`, `class`, `data-*`, `srcset`.
- Remove `style` attributes (except table `width`/`align`, which become attributes when
  possible).
- Absolutize relative `href`/`src` using the origin page URL.
- `javascript:` → remove the `href` (keep the text); `mailto:`/`tel:`/`#` kept.
- Links with `target="_blank"` get `rel="noopener noreferrer"`.
- `<img>`: keep absolute `src` (decision 5) and `alt`; discard `img` without `src`.
- Normalize spaces and remove empty paragraphs.
- Store the resulting HTML in `htmlClean`; `htmlRaw` stays in the snapshot for auditing/future
  toggle.

**`htmlRaw`**: exactly the captured `innerHTML` (used if the policy changes later).

---

## 8. Robustness and security

- **Tab binding**: run bound to the owning tab (`tabToken` in `sessionStorage`) — reloads
  continue, another tab does not steal it.
- **Single run**: `faq-build-start` is blocked if an active, non-cancelled `q4_faq_run`
  already exists.
- **Never assemble raw postbacks**: always click the real controls (viewstate, anti-CSRF and
  `__RequestVerificationToken` are the CMS's responsibility).
- **Session**: no credentials are read or stored; the extension depends on the CMS's
  logged-in session.
- **Fail safe**: on error, the run stops at the current list and preserves progress; nothing
  is deleted (the automation only creates/saves; `Flag as Deleted`, Delete and Reject are
  never triggered).
- **Blocking overlay** during the run (reuses `.q4-cloner-overlay`), with Cancel.

---

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| CMS IDs/structure change | automation stops | suffix selectors + combined detection + clear message; fixture test |
| RadEditor not initialized | empty answer | `$find` poll, iframe+textarea fallback, post-save verification |
| RadEditor size validation | question not saved | detect the validation message and record it in `errors[]` |
| Cloudflare/anti-bot on the origin | capture fails | capture is DOM in the user's browser (no external fetch); manual picker as fallback |
| Answers with widgets/iframes | content lost | warning in the preview and the report (clean removes; raw available) |
| Duplicate/variant names | wrong list | normalization + manual group → existing list mapping in the dock (default by name) + report of what was found |
| `Live` list being appended | becomes `In Progress` | explicit report; the user decides whether to republish |
| Many questions | session/time | configurable delay, persisted progress, resume after reload |
| Listing pagination | existing list not found | directed walk with a hop cap (bulk-inactivate pattern) |

---

## 10. Implementation plan (phases)

| Phase | Deliverable | Files |
|---|---|---|
| **P0 — Capture** | `Q4Faq` with Q4 detection + 2-click picker + snapshot + preview in the FAQ tab | `scripts/faq.js` (new), `scripts/dock.js`, `scripts/dock.css`, `manifest.json` |
| **P1 — Create list + 1 question** | `locate`/`create-list`/`set-name`/`add-question`/`set-question`/`verify-question` with resume | `scripts/faq.js`, `scripts/content-main.js` (click by id) |
| **P2 — Finish and iterate** | `save-list`/`back-list`/`next-list`, report, overlay, cancel/resume in the dock | `scripts/faq.js`, `scripts/dock.js` |
| **P3 — Multiple lists + append** | `locate` with pagination, append-missing, multiset diff, audit log | `scripts/faq.js`, `scripts/dock.js` |
| **P4 — Polish** | options (clean/raw), export JSON, warnings, README + PROGRESS, FAQ test-lab | `scripts/faq.js`, `scripts/dock.js`, `README.md`, `docs/redesign/PROGRESS.md`, `test-lab-faq.html` |

Each phase ends with a manual build in Chrome (`chrome://extensions` → reload) and a test in a
sandbox project (`dupont2026rd.s4.q4web.com`).

---

## 11. Tests

1. **Detection (local fixtures)**: open `-sources/faq/faq-list.html`, `faq-list-new.html`,
   `faq-list-edit-empty.html`, `faq-list-edit-populated.html` and `faq-question-add.html` via
   `file://` and validate that `isFaqListPage` / `isFaqEditPage` / `isFaqQuestionPage` match
   (the forms point at the real CMS; use them only for detection/reading).
2. **Capture**: capture the DuPont page (auto) and check 4 blocks, names, order, counts,
   absolute links and images; test the picker on a non-Q4 page (e.g. a FAQ with `<details>`).
3. **Dry-run**: the `Simulate` button in the preview generates the creation plan
   (list → questions) without touching the CMS — validates the state machine and the append
   diff.
4. **Sandbox E2E**: create 4 lists in a test section; check name, `In Progress`, question
   order, clean HTML, links; run again to validate the append (0 added, everything skipped);
   add 1 new question on the origin and run again (1 added).
5. **Interruption**: reload mid-run (resume continues), Cancel (progress preserved), close and
   reopen the tab (run is not stolen by another tab), try to start a duplicate run (blocked).
6. **Errors**: question with an empty answer; duplicate title on the origin; existing `Live`
   list; expired session (pause + message).
7. **Regression**: ensure the FAQ tab does not interfere with Modules/Page/People/Branding/Bulk/Audit
   (run the existing test-lab smoke).

---

## 12. Out of scope (v1) / future

- Uploading images to the CMS (download from the origin + file manager) — phase 2.
- Automatic Publish/Submit and publishing into multiple CMS languages.
- Creating the `q4Faq` module on the public page (only content lists are in v1).
- Background URL capture (without opening the page) — the origin may require session/JS.
- Reordering questions in the CMS (order is creation order, which is already the origin order).

---

## 13. Pending minor decisions (proposed defaults)

1. **Delay between questions**: 1200 ms (adjustable in the UI).
2. **Questions with an empty answer**: stay **out** of the build and appear in the report as
   `skipped` (an empty title always stays out).
3. **Block name without a heading**: `<page title> #N`, editable in the preview.
4. **`#` links (internal anchors)**: kept as text without `href`.
5. **`Save & Submit` / Publish**: never automatic in v1; the buttons exist in the CMS and are
   left to the user.

If any default does not work, just point it out — all are isolated points in the engine.
