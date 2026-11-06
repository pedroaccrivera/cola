/**
 * Cola - Bulk inactivate for CMS list grids (v0.10.0)
 * Runs in the content-script isolated world. Handles list pages whose items
 * live in `table.grid-list[id$="_dataGrid"]` (fixture:
 * -sources/list/download-list.html), one row per item with
 * `td.DataGridItemBorderLeft.grid-list-action >
 * a.grid-list-action-icon.grid-list-action-edit`, inactive state in
 * `.badge-content--inactive` (legacy `.badge-content--delete` also counts
 * as out of scope), and pagination in `tr.DataGridPager` via
 * `javascript:__doPostBack('...','')` links (MAIN world only).
 *
 * v0.8.0 scope: READ-ONLY scan (count pending/inactivated across all pages).
 * v0.10.0: per-item action is UNCHECK `input[id*="chkActive"]` + Save
 * (ref: -sources/press-release/press-release.html), replacing the old
 * Comments + Delete flow. Success is verified by re-reading the checkbox
 * on the reloaded item page (same pattern as page.js doInactivateResume).
 * v0.11.0: page scope — scan and run honor `q4_bulk_scope` ('single' =
 * this page only, default; 'all' = pager sweep). Scope is stamped on the
 * scan and inherited by the run; single-page mode never sweeps, returning
 * to the scope page via the directed goto jump when a round-trip lands
 * elsewhere.
 * v0.11.2: date-range filter — the scan detects the list's date column from
 * the header (`Report Date`, `Data`…; override via `q4_bulk_date_col`) and
 * snapshots `q4_bulk_date_filter` ({ mode:'all'|'before'|'between'|'after',
 * from, to }). Only rows whose date is in range (inclusive bounds) count as
 * pending and enter the run; items without a parseable date are excluded and
 * reported. Inherited by the run exactly like scope.
 * v0.11.3: "Test" junk filter (pref `q4_bulk_junk_filter`, default ON) — a row
 * whose NAME starts a "Test" word and whose AUTHOR is neither the current CMS
 * user (span#Q4UserAdmin / `Q4WebUserInfo.UserName`) nor the system accounts
 * `system` / `magneto` is not pending, so colleagues' throwaway test items are
 * skipped by default. Name/author columns are detected from the header.
 *
 * Storage keys (own namespace):
 *   q4_bulk_scope          - pref 'single'|'all' (absent = 'single')
 *   q4_bulk_date_filter    - pref { mode, from:'YYYY-MM-DD', to } (absent = all)
 *   q4_bulk_date_col       - pref { index, label } override (absent = auto)
 *   q4_bulk_junk_filter    - pref bool (absent = true; skip others' "Test" rows)
 *   q4_bulk_inact_scan     - { listUrl, pages:{<n>:{pending,inactivated,noDate,junk}}, visited:[n],
 *                        totals:{pending,inactivated,noDate,junk}, done, startedAt, updatedAt, trace[],
 *                        scope, scopePage, headers, dateCol, dateFilter,
 *                        nameCol, authorCol, junkFilter, currentUser }
 *   q4_bulk_inact_state    - inactivate run (incl. scope/scopePage, dateCol, dateFilter, nameCol, authorCol, junkFilter, currentUser)
 *   q4_bulk_inact_last     - last run summary { at, inactivated, errors, unactionable, noDate, junk, total, scope, scopePage, dateRange, dateCol }
 */
(function () {
  if (typeof window !== 'undefined' && window.Q4BulkInact) return;

  var VERSION = '0.11.3';
  var SCAN_KEY = 'q4_bulk_inact_scan';
  var DATE_FILTER_KEY = 'q4_bulk_date_filter';
  var DATE_COL_KEY = 'q4_bulk_date_col';
  var JUNK_FILTER_KEY = 'q4_bulk_junk_filter';
  var SYSTEM_AUTHORS = ['system', 'magneto'];

  function norm(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  }

  function clog(phase, msg) {
    try { console.log('[cola:bulk-inactivate][' + phase + '] ' + msg); } catch (_) {}
  }

  function trace(state, msg) {
    try {
      clog('trace', msg);
      if (state) {
        state.trace = state.trace || [];
        state.trace.push({ t: new Date().toISOString(), msg: String(msg).slice(0, 160) });
        if (state.trace.length > 25) state.trace = state.trace.slice(-25);
        state.updatedAt = new Date().toISOString();
      }
    } catch (_) {}
    return state;
  }

  // ---------- storage ----------
  function getStore(key) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise(function (res) { chrome.storage.local.get([key], function (o) { res(o[key]); }); });
    }
    try { var v = localStorage.getItem(key); return Promise.resolve(v ? JSON.parse(v) : null); }
    catch (_) { return Promise.resolve(null); }
  }
  function setStore(key, value) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise(function (res) { chrome.storage.local.set({ [key]: value }, res); });
    }
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
    return Promise.resolve();
  }

  // ---------- tab binding (v0.12.4): runs resume only on the owner tab ----------
  function tabBindRun(key, state, owner) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) window.Q4TabBinding.bind(key, state, owner || null);
    } catch (_) {}
    return state;
  }
  function tabOwnsRun(key, state) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) return window.Q4TabBinding.owns(key, state);
    } catch (_) {}
    return true;
  }
  function tabReleaseRun(key) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) window.Q4TabBinding.release(key);
    } catch (_) {}
  }
  function tabAdoptRun(key, state, owner) {
    try {
      if (typeof window !== 'undefined' && window.Q4TabBinding) window.Q4TabBinding.adopt(key, state, owner || null);
    } catch (_) {}
    return state;
  }

  function claimBulk(owner) {
    return getInactState().then(function (st) {
      if (st && st.phase) {
        tabAdoptRun(DEL_KEY, st, owner);
        return setStore(DEL_KEY, st).then(function () { return { claimed: 'inactivate', state: st }; });
      }
      return getScan().then(function (scan) {
        if (!scan || scan.done) throw new Error('No active bulk run to claim.');
        tabAdoptRun(SCAN_KEY, scan, owner);
        return setStore(SCAN_KEY, scan).then(function () { return { claimed: 'scan', state: scan }; });
      });
    });
  }

  // ---------- detection ----------

  /** All candidate item grids on this page. */
  function findGrids() {
    if (typeof document === 'undefined') return [];
    try { return Array.prototype.slice.call(document.querySelectorAll('table.grid-list[id$="_dataGrid"]')); }
    catch (_) { return []; }
  }

  /**
   * Single-grid rule (user decision): 0 → not a list page; >1 → refuse
   * with the diagnosis instead of operating on the wrong grid.
   */
  function findListGrid() {
    var grids = findGrids();
    if (!grids.length) return { table: null, error: 'not a list page (no item grid found)' };
    if (grids.length > 1) {
      return {
        table: null,
        error: 'multiple item grids (' + grids.length + '): ' +
          grids.map(function (g) { return (g.id || '?') + ' (' + gridRows(g).length + ' rows)'; }).join(' | ')
      };
    }
    return { table: grids[0], error: null };
  }

  function isListPage() {
    return !!findListGrid().table;
  }

  function isItemPage() {
    if (typeof document === 'undefined') return false;
    try { return !!document.querySelector('input[type="checkbox"][id*="chkActive"]'); } catch (_) { return false; }
  }

  function findActiveCheckbox() {
    try { return document.querySelector('input[type="checkbox"][id*="chkActive"]'); } catch (_) { return null; }
  }

  /** Data rows: trs carrying the Edit-action cell (header/pager excluded). */
  function gridRows(table) {
    if (!table) return [];
    try {
      return Array.prototype.slice.call(table.querySelectorAll('tr')).filter(function (tr) {
        return !!tr.querySelector('td.DataGridItemBorderLeft.grid-list-action');
      });
    } catch (_) { return []; }
  }

  function parseItemId(href) {
    if (!href) return null;
    try {
      var u = new URL(href, (typeof window !== 'undefined' && window.location.href) || 'http://x/');
      return u.searchParams.get('ItemID') || u.searchParams.get('ItemId') ||
             u.searchParams.get('itemId') || u.searchParams.get('itemid');
    } catch (_) { return null; }
  }

  // `cols` is optional: { date, name, author } — each { index, label } or null.
  function rowInfo(tr, cols) {
    cols = cols || {};
    var out = { editHref: null, itemId: null, title: '', name: '', author: '', inactivated: false, status: '', dateRaw: '', dateMs: null };
    try {
      var a = tr.querySelector('td.DataGridItemBorderLeft.grid-list-action a.grid-list-action-edit');
      if (a) {
        out.editHref = a.getAttribute('href');
        out.itemId = parseItemId(out.editHref);
      }
      out.inactivated = !!tr.querySelector('.badge-content--inactive, .badge-content--delete');
      var cells = tr.querySelectorAll('td.DataGridItemBorder');
      if (cells && cells.length > 1) out.title = norm(cells[1].textContent).slice(0, 80);
      var st = tr.querySelector('.ToDoListLabel');
      if (st) out.status = norm(st.textContent).slice(0, 60);
      var tds = tr.children;
      if (cols.date && cols.date.index != null && tds && tds[cols.date.index]) {
        out.dateRaw = norm(tds[cols.date.index].textContent).slice(0, 40);
        out.dateMs = parseListDate(out.dateRaw);
      }
      if (cols.name && cols.name.index != null && tds && tds[cols.name.index]) {
        out.name = norm(tds[cols.name.index].textContent).slice(0, 120);
      }
      if (cols.author && cols.author.index != null && tds && tds[cols.author.index]) {
        out.author = norm(tds[cols.author.index].textContent).slice(0, 80);
      }
    } catch (_) {}
    if (!out.name) out.name = out.title; // best-effort fallback for the junk filter
    return out;
  }

  /** Column descriptor bundle for scan/state (missing entries are null). */
  function colsOf(src) {
    src = src || {};
    return { date: src.dateCol || null, name: src.nameCol || null, author: src.authorCol || null };
  }

  // ---------- date filter (v0.11.2, pure helpers below) ----------

  /** Header cells of the grid (first row), indexed by raw <td>/<th> position. */
  function headerCols(table) {
    if (!table) return [];
    try {
      var tr = table.querySelector('tr');
      if (!tr) return [];
      return Array.prototype.slice.call(tr.children).filter(function (c) {
        var tag = (c.tagName || '').toLowerCase();
        return tag === 'td' || tag === 'th';
      }).map(function (cell, i) {
        return { index: i, label: norm(cell.textContent).slice(0, 60) };
      });
    } catch (_) { return []; }
  }

  /** First header whose label matches `re`, or null. */
  function detectColumnByHeader(table, re) {
    var cols = headerCols(table);
    for (var i = 0; i < cols.length; i++) {
      if (re.test(cols[i].label)) return { index: cols[i].index, label: cols[i].label };
    }
    return null;
  }

  /** First header whose label names a date ('Report Date', 'Data'…), or null. */
  function detectDateColumn(table) {
    return detectColumnByHeader(table, /\bdate\b|\bdata\b/i);
  }

  /** First header whose label names the item title ('Report Title', 'Name'…). */
  function detectNameColumn(table) {
    return detectColumnByHeader(table, /\btitle\b|\bname\b|\bsubject\b/i);
  }

  /** First header naming the row author ('Last Modified By', 'Author'…). */
  function detectAuthorColumn(table) {
    return detectColumnByHeader(table, /\bmodified by\b|\bauthor\b|\bcreated by\b|\bowner\b/i);
  }

  /** Auto-detected column, unless the user override still matches this list. */
  function resolveDateColumn(table, override) {
    if (override && override.label) {
      var cols = headerCols(table);
      for (var i = 0; i < cols.length; i++) {
        if (norm(cols[i].label) === norm(override.label)) return { index: cols[i].index, label: cols[i].label };
      }
    }
    return detectDateColumn(table);
  }

  /** 'MM/DD/YYYY' (list format) or ISO 'YYYY-MM-DD' → local midnight ms, else null. */
  function parseListDate(text) {
    var s = norm(text);
    if (!s) return null;
    // Trailing time/zone tolerated ("08/19/2026 9:00 AM" → 08/19/2026).
    var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
    if (m) {
      var mo = parseInt(m[1], 10), d = parseInt(m[2], 10), y = parseInt(m[3], 10);
      var dt = new Date(y, mo - 1, d);
      if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
      return dt.getTime();
    }
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) {
      var dt2 = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
      return isNaN(dt2.getTime()) ? null : dt2.getTime();
    }
    return null;
  }

  /** 'YYYY-MM-DD' (from <input type="date">) → local midnight ms, else null. */
  function parseFilterDate(value) {
    var m = String(value == null ? '' : value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    var dt = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    return isNaN(dt.getTime()) ? null : dt.getTime();
  }

  function normalizeDateFilter(raw) {
    var f = (raw && typeof raw === 'object') ? raw : {};
    var mode = (f.mode === 'before' || f.mode === 'between' || f.mode === 'after') ? f.mode : 'all';
    return { mode: mode, from: f.from || '', to: f.to || '' };
  }

  function isDateFilterActive(filter) {
    return !!filter && filter.mode !== 'all';
  }

  /**
   * Date predicate. Inclusive bounds: between = [from,to]; before = strictly
   * before `from`; after = strictly after `to`. A null date is excluded
   * whenever a filter is active.
   */
  function dateInRange(ms, filter) {
    var f = normalizeDateFilter(filter);
    if (f.mode === 'all') return true;
    if (ms == null) return false;
    var from = parseFilterDate(f.from), to = parseFilterDate(f.to);
    if (f.mode === 'before') return from == null ? true : ms < from;
    if (f.mode === 'after') return to == null ? true : ms > to;
    if (from != null && ms < from) return false;
    if (to != null && ms > to) return false;
    return true;
  }

  /** Short human label for the active filter, or '' when 'all'. */
  function dateFilterLabel(filter) {
    var f = normalizeDateFilter(filter);
    if (f.mode === 'all') return '';
    function pad2(n) { return (n < 10 ? '0' : '') + n; }
    function pt(v) {
      var ms = parseFilterDate(v);
      if (ms == null) return v || '?';
      var d = new Date(ms);
      return pad2(d.getMonth() + 1) + '/' + pad2(d.getDate()) + '/' + d.getFullYear();
    }
    if (f.mode === 'before') return 'before ' + pt(f.from);
    if (f.mode === 'after') return 'after ' + pt(f.to);
    return pt(f.from) + ' – ' + pt(f.to);
  }

  // ---------- "Test" junk filter (v0.11.3, pure helpers below) ----------

  function normalizeJunkFilter(raw) {
    return raw === false ? false : true; // absent or anything else → ON
  }

  /** True when the item name contains a "Test" word (not "Latest"/"Contest"). */
  function isJunkName(name) {
    return /\btest/i.test(String(name == null ? '' : name));
  }

  /** Case-insensitive author comparison, tolerant of display-name vs login. */
  function sameUser(a, b) {
    function normUser(s) { return norm(s).toLowerCase(); }
    var x = normUser(a), y = normUser(b);
    if (!x || !y) return false;
    if (x === y) return true;
    var xl = x.split('@')[0], yl = y.split('@')[0];
    return !!xl && xl === yl;
  }

  /**
   * Junk rule: a row is junk when its NAME contains a "Test" word AND its
   * AUTHOR is neither the current user nor a system account (system/magneto).
   * Rows without a detectable author are kept (not classified).
   */
  function isJunkRow(info, currentUser) {
    info = info || {};
    if (!isJunkName(info.name || info.title)) return false;
    var author = norm(info.author).toLowerCase();
    if (!author) return false; // can't classify without an author
    if (sameUser(author, currentUser)) return false;
    for (var i = 0; i < SYSTEM_AUTHORS.length; i++) {
      if (sameUser(author, SYSTEM_AUTHORS[i])) return false;
    }
    return true;
  }

  /** Current CMS user (span#Q4UserAdmin or Q4WebUserInfo.UserName), or ''. */
  function currentUserName() {
    try {
      if (typeof window !== 'undefined' && window.Q4WebUserInfo && window.Q4WebUserInfo.UserName) {
        var wu = norm(window.Q4WebUserInfo.UserName);
        if (wu) return wu;
      }
    } catch (_) {}
    try {
      if (typeof document !== 'undefined') {
        var el = document.querySelector('#Q4UserAdmin, [id$="Q4UserAdmin"], .username-word-break');
        if (el) { var t = norm(el.textContent); if (t) return t; }
      }
    } catch (_) {}
    return '';
  }

  // ---------- pager (pure helpers, node-testable) ----------

  /** eventtarget out of `javascript:__doPostBack('target','')`. */
  function parsePagerHref(href) {
    if (!href) return null;
    try {
      var m = String(href).match(/__doPostBack\('([^']*)'\s*,\s*'([^']*)'\s*\)/);
      return m ? { target: m[1], arg: m[2] } : null;
    } catch (_) { return null; }
  }

  /**
   * Read the pager row: { current, links:[{label, page|null, target, dir}] }.
   * Numbered links carry their page; '...' links carry null plus direction
   * (v0.8.3): 'back' when before the current-page span, 'fwd' when after.
   */
  function parsePagerRow(pagerTr) {
    var out = { current: null, links: [] };
    if (!pagerTr) return out;
    try {
      var cell = pagerTr.querySelector('td');
      if (!cell) return out;
      var seenCurrent = false;
      Array.prototype.forEach.call(cell.childNodes, function (n) {
        if (!n || n.nodeType !== 1) return;
        var tag = (n.tagName || '').toLowerCase();
        if (tag === 'span') {
          var cur = parseInt(norm(n.textContent), 10);
          if (!isNaN(cur)) { out.current = cur; seenCurrent = true; }
        } else if (tag === 'a') {
          var label = norm(n.textContent);
          var parsed = parsePagerHref(n.getAttribute('href'));
          if (!parsed) return;
          var pg = parseInt(label, 10);
          out.links.push({ label: label, page: isNaN(pg) ? null : pg, target: parsed.target,
            dir: isNaN(pg) ? (seenCurrent ? 'fwd' : 'back') : null });
        }
      });
      // v0.8.3: current unknown → don't strand the run; treat as forward.
      if (out.current == null) {
        out.links.forEach(function (l) { if (l.page == null) l.dir = 'fwd'; });
      }
    } catch (_) {}
    return out;
  }

  function findPager(table) {
    if (!table) return null;
    try { return table.querySelector('tr.DataGridPager'); } catch (_) { return null; }
  }

  function gridFingerprint(table) {
    // First edit-link href identifies the grid contents (change detection).
    try {
      var rows = gridRows(table);
      if (!rows.length) return 'empty';
      var info = rowInfo(rows[0]);
      return (info.itemId || info.editHref || '?') + '#' + rows.length;
    } catch (_) { return '?'; }
  }

  function pollFor(condFn, timeoutMs, stepMs) {
    timeoutMs = timeoutMs || 10000;
    stepMs = stepMs || 300;
    return new Promise(function (resolve) {
      var deadline = Date.now() + timeoutMs;
      (function tick() {
        var ok = false;
        try { ok = !!condFn(); } catch (_) {}
        if (ok) { resolve(true); return; }
        if (Date.now() >= deadline) { resolve(false); return; }
        setTimeout(tick, stepMs);
      })();
    });
  }

  // ---------- overlay (own classes in bulk-inactivate.css) ----------

  var overlayRoot = null;

  function ensureOverlay() {
    if (typeof document === 'undefined') return null;
    if (overlayRoot && document.body.contains(overlayRoot)) return overlayRoot;
    var root = document.createElement('div');
    root.className = 'q4inact-overlay';
    root.innerHTML =
      '<div class="q4inact-overlay-card" role="dialog" aria-modal="true" aria-live="polite">' +
        '<div class="q4inact-overlay-spinner" aria-hidden="true"></div>' +
        '<div class="q4inact-overlay-title"></div>' +
        '<div class="q4inact-overlay-sub"></div>' +
        '<div class="q4inact-overlay-actions"></div>' +
      '</div>';
    document.body.appendChild(root);
    overlayRoot = root;
    return root;
  }

  function showOverlay(title, sub) {
    var root = ensureOverlay();
    if (!root) return;
    root.querySelector('.q4inact-overlay-spinner').style.display = '';
    root.querySelector('.q4inact-overlay-title').textContent = title || 'Working…';
    root.querySelector('.q4inact-overlay-sub').textContent = sub || '';
    var actions = root.querySelector('.q4inact-overlay-actions');
    actions.innerHTML = '';
    // v0.12.5: Cancel lives on the overlay itself — the popup may be closed
    // and the FAB collapsed mid-run, leaving the run unstoppable otherwise.
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'q4inact-overlay-btn q4inact-overlay-btn-cancel';
    cancel.textContent = 'Cancel run';
    cancel.addEventListener('click', function () {
      cancel.disabled = true;
      cancel.textContent = 'Cancelling…';
      cancelBulkRun().then(function () {
        try { hideOverlay(); } catch (_) {}
        toast('Bulk run cancelled. Progress so far is kept.', 'success');
      }).catch(function (e) {
        try { hideOverlay(); } catch (_) {}
        toast('Cancel failed: ' + String((e && e.message) || e), 'warn');
      });
    });
    actions.appendChild(cancel);
  }

  /** Cancel whichever bulk run is active (scan and/or inactivate). Idempotent. */
  function cancelBulkRun() {
    return cancelInactState().then(function () { return cancelScan(); });
  }

  function completeOverlay(title, sub) {
    var root = ensureOverlay();
    if (!root) return;
    root.querySelector('.q4inact-overlay-spinner').style.display = 'none';
    root.querySelector('.q4inact-overlay-title').textContent = title || 'Done!';
    root.querySelector('.q4inact-overlay-sub').textContent = sub || '';
    var actions = root.querySelector('.q4inact-overlay-actions');
    actions.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'q4inact-overlay-btn';
    btn.textContent = 'Close';
    btn.addEventListener('click', hideOverlay);
    actions.appendChild(btn);
  }

  function hideOverlay() {
    if (overlayRoot && overlayRoot.parentNode) overlayRoot.parentNode.removeChild(overlayRoot);
    overlayRoot = null;
  }

  function toast(msg, type) {
    try {
      if (typeof window !== 'undefined' && window.Q4Cloner && window.Q4Cloner.showToast) {
        window.Q4Cloner.showToast(msg, type || 'success');
        return;
      }
    } catch (_) {}
    try { console.log('[cola:bulk-inactivate][toast] ' + msg); } catch (_) {}
  }

  // ---------- MAIN-world pager (postMessage bridge, like content-main) ----------

  function bulkPing(timeoutMs) {
    return new Promise(function (resolve) {
      var id = Math.random().toString(36).slice(2);
      var done = false;
      function handler(e) {
        if (!e.data || e.data.type !== 'q4cloner:ping:response' || e.data.id !== id) return;
        done = true;
        try { window.removeEventListener('message', handler); } catch (_) {}
        try { clearTimeout(timer); } catch (_) {}
        resolve(e.data.result || null);
      }
      try { window.addEventListener('message', handler); } catch (_) {}
      var timer = setTimeout(function () {
        if (!done) {
          try { window.removeEventListener('message', handler); } catch (_) {}
          resolve(null);
        }
      }, timeoutMs || 2000);
      try {
        window.postMessage({ type: 'q4cloner:ping:request', id: id }, '*');
      } catch (_) {
        try { clearTimeout(timer); } catch (_) {}
        try { window.removeEventListener('message', handler); } catch (_) {}
        resolve(null);
      }
    });
  }

  /**
   * v0.8.5: THE single pager path for scan/delete/verify (identical
   * navigation everywhere). Ping (bridge liveness) → call (6s) → one
   * retry → throw with diagnosis. Resolves { ok:true } once the postback
   * was ACCEPTED; callers then poll settle (partial postback) or die on
   * reload (boot resume continues).
   */
  function pagerNavigate(step, traceState) {
    var t0 = Date.now();
    function bread(msg) {
      try { console.log('[cola:bulk-inactivate][pager] ' + msg); } catch (_) {}
      if (traceState) trace(traceState, msg);
    }
    bread('postback target=' + step.target + ' (' + step.kind + ')');
    return bulkPing(2000).then(function (ping) {
      if (!ping || !ping.ok) {
        bread('bridge ping FAILED — content-main may be stale (reload the extension?)');
      }
      function attempt(n) {
        return callMainPager(step.target, 6000).then(function (res) {
          if (res && res.ok) {
            bread('accepted in ' + (Date.now() - t0) + 'ms' + (n > 1 ? ' (retry #' + n + ')' : ''));
            return { ok: true };
          }
          if (res && !res.ok) {
            bread('explicit failure: ' + (res.reason || '?'));
            throw new Error('Pager postback refused: ' + (res.reason || 'unknown') + '. Progress kept — Cancel or retry.');
          }
          bread('attempt #' + n + ': no MAIN response');
          if (n >= 2) {
            throw new Error('Pager postback got no MAIN response twice (bridge stale? reload the extension). Progress kept — Cancel or retry.');
          }
          return new Promise(function (r) { setTimeout(r, 500); }).then(function () { return attempt(n + 1); });
        });
      }
      return attempt(1);
    });
  }

  /** Settle poll shared by all flows: true = grid reached the target state. */
  function pagerSettle(step, beforeFp, timeoutMs) {
    return pollFor(function () {
      var f = findListGrid();
      if (!f.table) return false;
      if (step.kind === 'page') return parsePagerRow(findPager(f.table)).current === step.page;
      return gridFingerprint(f.table) !== beforeFp;
    }, timeoutMs || 12000);
  }

  function callMainPager(eventTarget, timeoutMs) {
    return new Promise(function (resolve) {
      var id = Math.random().toString(36).slice(2);
      var done = false;
      function handler(e) {
        if (!e.data || e.data.type !== 'q4cloner:pager:response' || e.data.id !== id) return;
        done = true;
        try { window.removeEventListener('message', handler); } catch (_) {}
        try { clearTimeout(timer); } catch (_) {}
        resolve(e.data.result || null);
      }
      try { window.addEventListener('message', handler); } catch (_) {}
      var timer = setTimeout(function () {
        if (!done) {
          try { window.removeEventListener('message', handler); } catch (_) {}
          resolve(null);
        }
      }, timeoutMs || 3000);
      try {
        window.postMessage({ type: 'q4cloner:pager:request', id: id, target: eventTarget }, '*');
      } catch (_) {
        try { clearTimeout(timer); } catch (_) {}
        try { window.removeEventListener('message', handler); } catch (_) {}
        resolve(null);
      }
    });
  }

  // ---------- scan (v0.8.0, read-only) ----------

  function getScan() { return getStore(SCAN_KEY); }
  function cancelScan() { tabReleaseRun(SCAN_KEY); return setStore(SCAN_KEY, null); }

  function summarizeScan(scan) {
    var pending = 0, inactivated = 0, noDate = 0, junk = 0;
    Object.keys(scan.pages || {}).forEach(function (p) {
      pending += scan.pages[p].pending || 0;
      inactivated += scan.pages[p].inactivated || 0;
      noDate += scan.pages[p].noDate || 0;
      junk += scan.pages[p].junk || 0;
    });
    scan.totals = { pending: pending, inactivated: inactivated, noDate: noDate, junk: junk };
    return scan;
  }

  function startScan(owner) {
    var found = findListGrid();
    if (!found.table) throw new Error(found.error || 'Not a list page.');
    // v0.11.0: page scope pref ('single' = this page, default; 'all').
    // v0.11.2: date column (override → auto) + date filter snapshot.
    // v0.11.3: name/author columns + "Test" junk filter snapshot.
    return Promise.all([
      getStore('q4_bulk_scope'),
      getStore(DATE_FILTER_KEY),
      getStore(DATE_COL_KEY),
      getStore(JUNK_FILTER_KEY)
    ]).then(function (vals) {
      var scope = (vals[0] === 'all') ? 'all' : 'single';
      var filter = normalizeDateFilter(vals[1]);
      var dateCol = resolveDateColumn(found.table, vals[2] || null);
      if (isDateFilterActive(filter) && !dateCol) {
        throw new Error('This list has no date column to filter by. Clear the date filter or scan a dated list.');
      }
      var junkFilter = normalizeJunkFilter(vals[3]);
      var nameCol = detectNameColumn(found.table);
      var authorCol = detectAuthorColumn(found.table);
      var currentUser = currentUserName();
      var scopePage = currentPageNumber(found.table);
      var scan = {
        listUrl: '', pages: {}, visited: [], totals: { pending: 0, inactivated: 0, noDate: 0, junk: 0 },
        done: false, startedAt: new Date().toISOString(), updatedAt: null, trace: [],
        scope: scope, scopePage: scopePage,
        headers: headerCols(found.table), dateCol: dateCol, dateFilter: filter,
        nameCol: nameCol, authorCol: authorCol, junkFilter: junkFilter, currentUser: currentUser
      };
      try { scan.listUrl = window.location.href; } catch (_) {}
      tabBindRun(SCAN_KEY, scan, owner);
      return setStore(SCAN_KEY, scan).then(function () {
        trace(scan, 'scan started (scope=' + scope + (scope === 'single' ? ', page ' + scopePage : '') +
          (dateCol ? ', date=' + dateCol.label : ', no date column') +
          (isDateFilterActive(filter) ? ', filter=' + dateFilterLabel(filter) : '') +
          (junkFilter ? ', junk=on' + (authorCol ? ' (' + authorCol.label + ')' : ' (no author column)') + (currentUser ? ' as ' + currentUser : '') : ', junk=off') + ')');
        return setStore(SCAN_KEY, scan).then(function () { return scan; });
      });
    });
  }

  function countCurrentPage(scan) {
    var found = findListGrid();
    if (!found.table) throw new Error(found.error || 'List grid gone.');
    var pager = parsePagerRow(findPager(found.table));
    var page = pager.current || 1;
    var filter = normalizeDateFilter(scan.dateFilter);
    var active = isDateFilterActive(filter);
    var junkActive = normalizeJunkFilter(scan.junkFilter);
    var cols = colsOf(scan);
    var pending = 0, inactivated = 0, noDate = 0, junk = 0;
    gridRows(found.table).forEach(function (tr) {
      var info = rowInfo(tr, cols);
      if (info.inactivated) { inactivated++; return; }
      if (active) {
        if (info.dateMs == null) { noDate++; return; }
        if (!dateInRange(info.dateMs, filter)) return;
      }
      if (junkActive && isJunkRow(info, scan.currentUser)) { junk++; return; }
      pending++;
    });
    scan.pages[page] = { pending: pending, inactivated: inactivated, noDate: noDate, junk: junk };
    if (scan.visited.indexOf(page) < 0) {
      scan.visited.push(page);
      scan.staleArrivals = 0;
    } else if ((scan.sweep || 'up') !== 'down') {
      // v0.8.2: arrival with no novelty — cycle detector input.
      // v0.8.3: down-phase transit through visited blocks is legitimate
      // (monotonic descent terminates via one-shot rules), so don't count.
      scan.staleArrivals = (scan.staleArrivals || 0) + 1;
    }
    summarizeScan(scan);
    trace(scan, 'page ' + page + ': ' + pending + ' pending, ' + inactivated + ' inactivated' +
      (noDate ? ', ' + noDate + ' no date' : '') + (junk ? ', ' + junk + ' junk' : '') +
      (active ? ' [filter: ' + dateFilterLabel(filter) + ']' : ''));
    return { scan: scan, pager: pager, page: page };
  }

  /**
   * v0.8.2: guaranteed termination building blocks (one-shot numbered,
   * one-shot (fromPage:target) ellipsis, stale-arrivals backstop).
   * v0.8.3: directed two-phase sweep. Phase 'up' (default): numbered, then
   * forward `...`. When neither offers anything new and pages may exist
   * below (minVisited > 1), phase 'down': numbered, then backward `...`
   * only. Backward `...` with minVisited == 1 can only revisit, so the
   * last page finalizes immediately instead of bouncing back.
   * Null (→ finalize) when nothing new remains anywhere.
   */
  function nextScanStep(scan, pager, currentPage) {
    var visited = scan.visited || [];
    scan.ellipsisUsed = scan.ellipsisUsed || {};
    var sweep = scan.sweep || 'up';
    var numbered = (pager.links || []).filter(function (l) { return l.page != null; });
    for (var i = 0; i < numbered.length; i++) {
      if (visited.indexOf(numbered[i].page) < 0) {
        return { kind: 'page', page: numbered[i].page, target: numbered[i].target };
      }
    }
    var minVisited = visited.length ? Math.min.apply(null, visited) : Infinity;
    var ell = (pager.links || []).filter(function (l) { return l.page == null; });
    // No direction info (old callers/tests) → assume forward (usable).
    var candidates;
    if (sweep === 'down') {
      candidates = ell.filter(function (l) { return (l.dir || 'fwd') === 'back'; });
    } else {
      candidates = ell.filter(function (l) { return (l.dir || 'fwd') === 'fwd'; });
      if (!candidates.length && minVisited > 1) {
        candidates = ell.filter(function (l) { return (l.dir || 'fwd') === 'back'; });
      }
    }
    for (var j = candidates.length - 1; j >= 0; j--) {
      var key = currentPage + ':' + candidates[j].target;
      if (!scan.ellipsisUsed[key]) {
        return { kind: 'ellipsis', target: candidates[j].target, key: key, dir: candidates[j].dir || 'fwd' };
      }
    }
    return null;
  }

  function finalizeScan(scan) {
    scan.done = true;
    tabReleaseRun(SCAN_KEY);
    summarizeScan(scan);
    var note = scan.finishNote ? ' (' + scan.finishNote + ')' : '';
    var single = (scan.scope || 'all') === 'single';
    var where = single ? ' on page ' + (scan.scopePage != null ? scan.scopePage : '?') : ' across ' + scan.visited.length + ' pages';
    trace(scan, 'scan done: ' + scan.totals.pending + ' pending, ' + scan.totals.inactivated + ' inactivated' + where + note);
    return setStore(SCAN_KEY, scan).then(function () {
      completeOverlay('Scan complete',
        scan.totals.pending + ' pending, ' + scan.totals.inactivated + ' already inactivated, ' +
        (single ? ('on page ' + (scan.scopePage != null ? scan.scopePage : '?') + '.') : ('across ' + scan.visited.length + ' page(s).')) + note);
      toast('Scan complete: ' + scan.totals.pending + ' pending items' + (single ? ' (this page).' : '.') + note, 'success');
      return { finished: true, scan: scan };
    });
  }

  function scanStep() {
    return getScan().then(function (scan) {
      if (!scan || scan.done) return { resumed: false };
      // v0.12.4 tab binding: only the owner tab walks the pager.
      if (!tabOwnsRun(SCAN_KEY, scan)) return { resumed: false, reason: 'not owner tab' };
      var counted;
      try {
        counted = countCurrentPage(scan);
        scan = counted.scan;
      } catch (e) {
        return setStore(SCAN_KEY, scan).then(function () {
          throw new Error(String((e && e.message) || e));
        });
      }
      var step = nextScanStep(scan, counted.pager, counted.page);
      // v0.11.0: single-page scope — one page counted, no pager walk.
      if ((scan.scope || 'all') === 'single') return finalizeScan(scan);
      if (!step) return finalizeScan(scan);
      // v0.8.2: cycle backstop — arrivals with no novelty end the run.
      if ((scan.staleArrivals || 0) >= 4) {
        scan.finishNote = 'stopped: pager cycled with no new pages';
        trace(scan, 'cycle detected — finalizing');
        return finalizeScan(scan);
      }
      if (step.kind === 'ellipsis' && step.key) {
        scan.ellipsisUsed = scan.ellipsisUsed || {};
        scan.ellipsisUsed[step.key] = 1;
        // v0.8.3: heading down — lock the sweep so forward `...` stops
        // pulling us back up into visited territory.
        if (step.dir === 'back' && scan.sweep !== 'down') {
          scan.sweep = 'down';
          trace(scan, 'sweep phase: down');
        }
      }
      // Step cap is a pure backstop now (termination is structural);
      // sized for hundreds of pages (v0.8.2: 200 → 5000).
      scan.steps = (scan.steps || 0) + 1;
      if (scan.steps > 5000) {
        trace(scan, 'step cap reached — finalizing with partial coverage');
        return finalizeScan(scan);
      }
      return setStore(SCAN_KEY, scan).then(function () {
        showOverlay('Scanning list. Please wait…',
          'Page ' + counted.page + ' done — going to ' + (step.kind === 'page' ? ('page ' + step.page) : 'next block') + '…');
        var before = gridFingerprint(findListGrid().table);
        // v0.8.5: unified pager path; bridge failure finalizes with note
        // (never strands the run with state but no driver).
        return pagerNavigate(step, scan).then(function () {
          // Postback may reload fully (resume reboots) or settle in place.
          return pagerSettle(step, before, 12000);
        }).then(function (settled) {
          if (!settled) {
            return getScan().then(function (fresh) {
              var st = fresh || scan;
              st.finishNote = 'stopped: pager settled nowhere';
              trace(st, 'pager settled nowhere (timeout) — finalizing with coverage so far');
              return finalizeScan(st);
            });
          }
          // Settled in this context (partial postback): continue inline.
          return scanStep();
        }, function (navErr) {
          return getScan().then(function (fresh) {
            var st = fresh || scan;
            st.finishNote = 'stopped: ' + String((navErr && navErr.message) || navErr).slice(0, 120);
            trace(st, 'pager navigate failed — finalizing with coverage so far');
            return finalizeScan(st);
          });
        });
      });
    });
  }

  // ---------- inactivate run (v0.10.0; delete run before it: v0.8.4–v0.9.0) ----------
  // q4_bulk_inact_state: { listUrl, phase:'inactivate'|'verify', visited:[],
  //   ellipsisUsed:{}, sweep:'up', staleArrivals, steps, done:[itemId],
  //   skip:[itemId], errors:{itemId:reason}, attempts:{}, current:{itemId,href},
  //   total, startedAt, updatedAt, trace[], verify:{visited:[],ellipsisUsed:{},sweep:'up',stale:0},
  //   scope:'all'|'single', scopePage, awaitingReload:{item,boot} }
  var DEL_KEY = 'q4_bulk_inact_state';
  var LAST_KEY = 'q4_bulk_inact_last';
  var MAX_INACT_ATTEMPTS = 3;

  function getInactState() { return getStore(DEL_KEY); }
  function cancelInactState() { tabReleaseRun(DEL_KEY); return setStore(DEL_KEY, null); }

  function callMainInactivate(timeoutMs) {
    return new Promise(function (resolve) {
      var id = Math.random().toString(36).slice(2);
      var done = false;
      function handler(e) {
        if (!e.data || e.data.type !== 'q4cloner:inactivate:response' || e.data.id !== id) return;
        done = true;
        try { window.removeEventListener('message', handler); } catch (_) {}
        try { clearTimeout(timer); } catch (_) {}
        resolve(e.data.result || null);
      }
      try { window.addEventListener('message', handler); } catch (_) {}
      var timer = setTimeout(function () {
        if (!done) {
          try { window.removeEventListener('message', handler); } catch (_) {}
          resolve(null);
        }
      }, timeoutMs || 3000);
      try {
        window.postMessage({ type: 'q4cloner:inactivate:request', id: id }, '*');
      } catch (_) {
        try { clearTimeout(timer); } catch (_) {}
        try { window.removeEventListener('message', handler); } catch (_) {}
        resolve(null);
      }
    });
  }

  function awaitReload(timeoutMs) {
    return new Promise(function (resolve) {
      var reloaded = false;
      function onUnload() { reloaded = true; }
      try { window.addEventListener('beforeunload', onUnload); } catch (_) {}
      var deadline = Date.now() + (timeoutMs || 15000);
      (function tick() {
        if (reloaded) { resolve(true); return; }
        if (Date.now() >= deadline) {
          try { window.removeEventListener('beforeunload', onUnload); } catch (_) {}
          resolve(false);
          return;
        }
        setTimeout(tick, 300);
      })();
    });
  }

  function goList(st) {
    var url = st.listUrl || (function () { try { return window.location.href; } catch (_) { return ''; } })();
    if (!url) return false;
    try { console.log('[cola:bulk-inactivate][go] → list'); } catch (_) {}
    setTimeout(function () { try { window.location.href = url; } catch (_) {} }, 400);
    return true;
  }

  function startInactivate(owner) {
    if (!isListPage()) throw new Error('Open the list page first.');
    return getScan().then(function (scan) {
      if (!scan || !scan.done) throw new Error('Run Scan first.');
      if (!(scan.totals && scan.totals.pending > 0)) throw new Error('Nothing pending.');
      // v0.11.0: scope comes from the scan (single source of truth —
      // changing the selector afterwards needs a new Scan to take effect).
      // v0.11.2: date filter/column ride along the same way.
      var scope = (scan.scope === 'single') ? 'single' : 'all';
      var scopePage = scan.scopePage;
      var dateFilter = normalizeDateFilter(scan.dateFilter);
      var dateCol = scan.dateCol || null;
      var dateActive = isDateFilterActive(dateFilter);
      var junkFilter = normalizeJunkFilter(scan.junkFilter);
      var nameCol = scan.nameCol || null;
      var authorCol = scan.authorCol || null;
      var currentUser = scan.currentUser || '';
      var total = scan.totals.pending;
      if (scope === 'single') {
        var here = findListGrid();
        var curPage = currentPageNumber(here.table);
        if (scopePage == null || scopePage !== curPage) {
          // Navigated between Scan and Start: adopt the current page.
          scopePage = curPage;
        }
        var census = pendingRows({
          done: [], skip: [],
          dateCol: dateCol, dateFilter: dateFilter,
          nameCol: nameCol, authorCol: authorCol, junkFilter: junkFilter, currentUser: currentUser
        });
        if (census.error) throw new Error(census.error);
        total = census.rows.length;
        if (!total) throw new Error('Nothing pending on page ' + scopePage + (dateActive ? ' for this date range' : '') + '.');
      }
      var st = {
        listUrl: '', phase: 'inactivate',
        visited: [], ellipsisUsed: {}, sweep: 'up', staleArrivals: 0, steps: 0,
        done: [], skip: [], errors: {}, attempts: {}, current: null,
        lastPendingPage: null, gotoTarget: null, gotoHops: 0, unactionable: 0,
        noDate: (scan.totals && scan.totals.noDate) || 0,
        junk: (scan.totals && scan.totals.junk) || 0,
        total: total, startedAt: new Date().toISOString(),
        updatedAt: null, trace: [],
        scope: scope, scopePage: scopePage, awaitingReload: null,
        dateCol: dateCol, dateFilter: dateFilter,
        nameCol: nameCol, authorCol: authorCol, junkFilter: junkFilter, currentUser: currentUser
      };
      try { st.listUrl = window.location.href; } catch (_) {}
      tabBindRun(DEL_KEY, st, owner);
      trace(st, 'inactivate started: ' + st.total + ' pending' + (scope === 'single' ? ' (scope=single, page ' + scopePage + ')' : ' (scope=all)') +
        (dateActive ? ' [filter: ' + dateFilterLabel(dateFilter) + (dateCol ? ' on ' + dateCol.label : '') + ']' : '') +
        (junkFilter ? ' [junk filter on' + (authorCol ? ' on ' + authorCol.label : '') + ']' : ''));
      return setStore(DEL_KEY, st).then(function () { return st; });
    });
  }

  function inactProgress(st) {
    return 'Item ' + ((st.done || []).length + 1) + ' of ' + (st.total || '?') +
      ' • ' + (st.done || []).length + ' inactivated' +
      (Object.keys(st.errors || {}).length ? ' • ' + Object.keys(st.errors).length + ' failed' : '');
  }

  function doInactivateResume(st) {
    if (isItemPage()) return doInactivateOnItem(st);
    if (isListPage()) return doInactivateOnList(st);
    // v0.8.5: loud stop instead of silent stall — state persists, user
    // navigates back to the list and hits Resume (or Cancel).
    trace(st, 'paused: landed on a non-list, non-item page — run held, nothing lost');
    toast('Bulk run paused: unexpected page. Go back to the list and press Resume (or Cancel).', 'warn');
    return Promise.resolve({ resumed: false, reason: 'neither list nor item page' });
  }

  /** Pending rows + per-page census (v0.8.6: fail-loud breakdown). */
  function pendingRows(st) {
    var found = findListGrid();
    if (!found.table) return { error: found.error || 'List grid gone.' };
    var filter = normalizeDateFilter(st.dateFilter);
    var active = isDateFilterActive(filter);
    var junkActive = normalizeJunkFilter(st.junkFilter);
    var cols = colsOf(st);
    var out = [], stats = { rows: 0, badged: 0, done: 0, skipped: 0, noLink: 0, outOfRange: 0, noDate: 0, junk: 0 };
    gridRows(found.table).forEach(function (tr) {
      var info = rowInfo(tr, cols);
      stats.rows++;
      if (info.inactivated) { stats.badged++; return; }
      if (!info.itemId) { stats.noLink++; return; }
      if ((st.done || []).indexOf(info.itemId) >= 0) { stats.done++; return; }
      if ((st.skip || []).indexOf(info.itemId) >= 0) { stats.skipped++; return; }
      if (active) {
        if (info.dateMs == null) { stats.noDate++; return; }
        if (!dateInRange(info.dateMs, filter)) { stats.outOfRange++; return; }
      }
      if (junkActive && isJunkRow(info, st.currentUser)) { stats.junk++; return; }
      out.push(info);
    });
    return { rows: out, table: found.table, stats: stats };
  }

  function statsLine(stats, pending) {
    return 'rows=' + stats.rows + ' pending=' + pending + ' badged=' + stats.badged +
      ' done=' + stats.done + ' skipped=' + stats.skipped + ' noLink=' + stats.noLink +
      (stats.outOfRange ? ' outOfRange=' + stats.outOfRange : '') +
      (stats.noDate ? ' noDate=' + stats.noDate : '') +
      (stats.junk ? ' junk=' + stats.junk : '');
  }

  function backToList(st) {
    goList(st);
    return Promise.resolve({ resumed: true, navigated: true });
  }

  function doInactivateOnList(st) {
    // v0.8.6: directed resume first — a pending gotoTarget wins over the walk.
    if (st.gotoTarget != null) return gotoPageStep(st);
    showOverlay('Inactivating items. Please wait…', inactProgress(st));
    // Reconcile the item we return from FIRST: badge → done, exhausted
    // attempts → skip+error. Without this, done never grows and failures
    // loop forever (v0.8.4 fix).
    return confirmReturnedItem(st).then(function (st2) {
      var pr = pendingRows(st2);
      if (pr.error) {
        trace(st2, 'list grid gone: ' + pr.error);
        return setStore(DEL_KEY, st2).then(function () {
          throw new Error(pr.error);
        });
      }
      var curPage = currentPageNumber(pr.table);
      // v0.11.1: single-page scope guard FIRST — a save round-trip reloads
      // listUrl (no pager state), typically landing on page 1. Never touch
      // rows off the scope page; head straight back to it instead.
      if ((st2.scope || 'all') === 'single' && st2.scopePage != null && curPage !== st2.scopePage) {
        st2.gotoTarget = st2.scopePage;
        st2.gotoHops = 0;
        trace(st2, 'single scope: on page ' + curPage + ', returning to page ' + st2.scopePage + ' (' + pr.rows.length + ' local rows ignored)');
        return setStore(DEL_KEY, st2).then(function () { return gotoPageStep(st2); });
      }
      // v0.8.6 Ariadne: every page declares itself.
      trace(st2, 'page ' + curPage + ': ' + statsLine(pr.stats, pr.rows.length));
      showOverlay('Inactivating items. Please wait…',
        inactProgress(st2) + ' — page ' + curPage + ': ' + pr.rows.length + ' pending');
      if (pr.rows.length) {
        var first = pr.rows[0];
        st2.current = { itemId: first.itemId, href: first.editHref };
        st2.lastPendingPage = curPage;
        trace(st2, 'inactivating: ' + (first.title || first.itemId));
        return setStore(DEL_KEY, st2).then(function () {
          setTimeout(function () { try { window.location.href = first.editHref; } catch (_) {} }, 400);
          return { resumed: true, navigated: true };
        });
      }
      // v0.8.6: fail loud on unactionable rows (all filtered, none pending).
      if (pr.stats.noLink > 0) {
        trace(st2, 'page ' + curPage + ': ' + pr.stats.noLink + ' row(s) without usable edit link — skipping page');
        toast('Page ' + curPage + ': ' + pr.stats.noLink + ' rows without edit link (skipped, reported at the end).', 'warn');
        st2.unactionable = (st2.unactionable || 0) + pr.stats.noLink;
      }
      // v0.8.6: jump back to known pending work instead of re-walking.
      if (st2.lastPendingPage != null && st2.lastPendingPage !== curPage &&
          (st2.visited || []).indexOf(st2.lastPendingPage) < 0) {
        st2.gotoTarget = st2.lastPendingPage;
        trace(st2, 'resuming at last pending page ' + st2.lastPendingPage);
        return setStore(DEL_KEY, st2).then(function () { return gotoPageStep(st2); });
      }
      // v0.11.0: single-page scope — never sweep. Off-scope arrivals are
      // already bounced back by the guard above; reaching here means we
      // are ON the scope page with nothing pending → verify, not walk.
      if ((st2.scope || 'all') === 'single') {
        return beginVerify(st2, 'single page done');
      }
      return doInactivatePagerWalk(st2);
    });
  }

  function currentPageNumber(table) {
    try { return parsePagerRow(findPager(table)).current || 1; }
    catch (_) { return 1; }
  }

  /**
   * v0.8.6: directed page jump with minimal effort. From the current pager,
   * step toward gotoTarget (numbered if visible, else `...` in range);
   * persists every hop so reloads resume the jump. Arrival clears the
   * target and re-enters the normal flow.
   */
  function gotoPageStep(st) {
    var target = st.gotoTarget;
    if (target == null) return doInactivateOnList(st);
    var found = findListGrid();
    if (!found.table) {
      trace(st, 'goto: grid gone, clearing target ' + target);
      st.gotoTarget = null;
      return setStore(DEL_KEY, st).then(function () { return doInactivateOnList(st); });
    }
    var pager = parsePagerRow(findPager(found.table));
    var cur = pager.current || 1;
    if (cur === target) {
      trace(st, 'goto: arrived at page ' + target);
      st.gotoTarget = null;
      return setStore(DEL_KEY, st).then(function () { return doInactivateOnList(st); });
    }
    st.gotoHops = (st.gotoHops || 0) + 1;
    if (st.gotoHops > 50) {
      trace(st, 'goto: hop cap — clearing target ' + target);
      st.gotoTarget = null;
      st.gotoHops = 0;
      // v0.11.0: single scope never falls back to the full walk.
      if ((st.scope || 'all') === 'single') return beginVerify(st, 'could not return to page ' + target);
      trace(st, 'goto: hop cap — normal walk resumes');
      return setStore(DEL_KEY, st).then(function () { return doInactivateOnList(st); });
    }
    var step = null;
    var numbered = (pager.links || []).filter(function (l) { return l.page != null; });
    for (var i = 0; i < numbered.length; i++) {
      if (numbered[i].page === target) { step = { kind: 'page', page: target, target: numbered[i].target }; break; }
    }
    if (!step) {
      var ell = (pager.links || []).filter(function (l) { return l.page == null; });
      var wantFwd = target > cur;
      var inDir = ell.filter(function (l) { return (l.dir || 'fwd') === (wantFwd ? 'fwd' : 'back'); });
      var pool = inDir.length ? inDir : ell;
      // Reuse is fine here (directed, capped); still prefer unused.
      pool.sort(function (a, b) {
        var ka = cur + ':' + a.target, kb = cur + ':' + b.target;
        return ((st.ellipsisUsed || {})[ka] ? 1 : 0) - ((st.ellipsisUsed || {})[kb] ? 1 : 0);
      });
      if (pool.length) {
        var pick = pool[wantFwd ? pool.length - 1 : 0];
        step = { kind: 'ellipsis', target: pick.target, key: cur + ':' + pick.target, dir: pick.dir || 'fwd' };
        st.ellipsisUsed = st.ellipsisUsed || {};
        st.ellipsisUsed[step.key] = 1;
      }
    }
    if (!step) {
      trace(st, 'goto: no way to page ' + target + ' — clearing');
      st.gotoTarget = null;
      st.gotoHops = 0;
      // v0.11.0: single scope never falls back to the full walk.
      if ((st.scope || 'all') === 'single') return beginVerify(st, 'could not return to page ' + target);
      trace(st, 'goto: normal walk resumes');
      return setStore(DEL_KEY, st).then(function () { return doInactivateOnList(st); });
    }
    trace(st, 'goto: page ' + cur + ' → ' + (step.kind === 'page' ? ('page ' + step.page) : 'block') + ' (target ' + target + ')');
    return setStore(DEL_KEY, st).then(function () {
      showOverlay('Inactivating items. Please wait…', inactProgress(st) + ' — jumping to page ' + target + '…');
      var before = gridFingerprint(found.table);
      return pagerNavigate(step, st).then(function () {
        return pagerSettle(step, before, 12000);
      }).then(function (settled) {
        if (settled) return doInactivateResume(st);
        trace(st, 'goto hop unsettled — retrying from here');
        return setStore(DEL_KEY, st).then(function () { return gotoPageStep(st); });
      }, function () {
        trace(st, 'goto hop failed — clearing target');
        return getInactState().then(function (fresh) {
          var s2 = fresh || st;
          s2.gotoTarget = null;
          s2.gotoHops = 0;
          // v0.11.0: single scope never falls back to the full walk.
          if ((s2.scope || 'all') === 'single') return beginVerify(s2, 'could not return to page ' + target);
          trace(s2, 'goto hop failed — normal walk resumes');
          return setStore(DEL_KEY, s2).then(function () { return doInactivateOnList(s2); });
        });
      });
    });
  }

  /** Pager walk for the inactivate phase (extracted for clarity). */
  function doInactivatePagerWalk(st) {
    // No pending rows on this page: pager walk (same termination rules).
    var found = findListGrid();
    var pager = parsePagerRow(findPager(found.table));
    var cur = pager.current || 1;
    if ((st.visited || []).indexOf(cur) < 0) { st.visited.push(cur); st.staleArrivals = 0; }
    else if ((st.sweep || 'up') !== 'down') { st.staleArrivals = (st.staleArrivals || 0) + 1; }
    var step = nextScanStep(st, pager, cur);
    if (!step) return beginVerify(st, 'walk exhausted');
    if ((st.staleArrivals || 0) >= 4) return beginVerify(st, 'cycle backstop');
    if (step.kind === 'ellipsis' && step.key) {
      st.ellipsisUsed = st.ellipsisUsed || {};
      st.ellipsisUsed[step.key] = 1;
      if (step.dir === 'back' && st.sweep !== 'down') {
        st.sweep = 'down';
        trace(st, 'sweep phase: down');
      }
    }
    st.steps = (st.steps || 0) + 1;
    if (st.steps > 5000) return beginVerify(st, 'step cap');
    return setStore(DEL_KEY, st).then(function () {
      showOverlay('Inactivating items. Please wait…',
        inactProgress(st) + ' — going to ' + (step.kind === 'page' ? ('page ' + step.page) : 'next block') + '…');
      var before = gridFingerprint(found.table);
      // v0.8.5: unified pager path; bridge failure routes to verify
      // (covered pages get confirmed) instead of stranding the run.
      return pagerNavigate(step, st).then(function () {
        return pagerSettle(step, before, 12000);
      }).then(function (settled) {
        if (settled) return doInactivateResume(st);
        trace(st, 'pager settled nowhere — routing to verify, progress kept');
        return beginVerify(st, 'pager unsettled');
      }, function () {
        return beginVerify(st, 'pager navigate failed');
      });
    });
  }

  function recordInactError(st, itemId, reason) {
    st.errors[itemId] = reason;
    if ((st.skip || []).indexOf(itemId) < 0) st.skip.push(itemId);
    trace(st, 'FAILED ' + itemId + ': ' + reason);
  }

  // Context boot id: distinguishes a post-reload resume (fresh server
  // render — checkbox state is trustworthy) from a same-context retry
  // (local DOM only — an unchecked box may be an unsaved local uncheck).
  var BOOT_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);

  /** True when an unchecked box on this item page reflects server state. */
  function uncheckTrusted(st, itemId) {
    var w = st.awaitingReload;
    if (!w || w.item !== itemId) return true; // fresh adopt, no save pending
    return w.boot !== BOOT_ID; // same boot = no reload since our save
  }

  function doInactivateOnItem(st) {
    var urlItem = null;
    try { urlItem = parseItemId(window.location.href); } catch (_) {}
    var cur = st.current;
    if (!cur || cur.itemId !== urlItem) {
      // Adopt the open item (e.g. resumed mid-item).
      if (!urlItem) {
        trace(st, 'item page without ItemID — back to list');
        return backToList(st);
      }
      cur = st.current = { itemId: urlItem, href: '' };
      trace(st, 'adopted open item ' + urlItem);
    }
    if ((st.done || []).indexOf(cur.itemId) >= 0) return backToList(st);
    if ((st.skip || []).indexOf(cur.itemId) >= 0) return backToList(st);
    showOverlay('Inactivating items. Please wait…', inactProgress(st) + ' — checking Active…');
    var chk = findActiveCheckbox();
    if (!chk) {
      return setStore(DEL_KEY, st).then(function () {
        recordInactError(st, cur.itemId, 'Active checkbox not found');
        st.current = null;
        st.awaitingReload = null;
        return setStore(DEL_KEY, st).then(function () { return backToList(st); });
      });
    }
    if (!chk.checked && uncheckTrusted(st, cur.itemId)) {
      // Fresh server render shows inactive → verified done (page.js pattern).
      st.done.push(cur.itemId);
      st.current = null;
      st.awaitingReload = null;
      trace(st, 'verified inactive: ' + cur.itemId + ' (' + st.done.length + '/' + (st.total || '?') + ')');
      return setStore(DEL_KEY, st).then(function () { return backToList(st); });
    }
    var att = (st.attempts[cur.itemId] || 0) + 1;
    st.attempts[cur.itemId] = att;
    if (att > MAX_INACT_ATTEMPTS) {
      return setStore(DEL_KEY, st).then(function () {
        recordInactError(st, cur.itemId, 'still active after ' + MAX_INACT_ATTEMPTS + ' saves');
        st.current = null;
        st.awaitingReload = null;
        return setStore(DEL_KEY, st).then(function () { return backToList(st); });
      });
    }
    trace(st, 'inactivate click #' + att + ' for ' + cur.itemId);
    st.awaitingReload = { item: cur.itemId, boot: BOOT_ID };
    return setStore(DEL_KEY, st).then(function () {
      return callMainInactivate();
    }).then(function (res) {
      if (!res || !res.ok) {
        return setStore(DEL_KEY, st).then(function () {
          trace(st, 'inactivate click failed (' + ((res && res.reason) || 'no MAIN response') + '), retrying');
          return doInactivateOnItem(st);
        });
      }
      showOverlay('Inactivating items. Please wait…', inactProgress(st) + ' — saving…');
      return awaitReload(15000).then(function (reloaded) {
        if (!reloaded) {
          // No navigation: the save may not have persisted (same DOM —
          // an unchecked box here proves nothing). Aim back at the pending
          // page instead of re-walking from page 1; attempts cap the loop.
          if (st.lastPendingPage != null) {
            st.gotoTarget = st.lastPendingPage;
            st.gotoHops = 0;
          }
          trace(st, 'no reload after inactivate click (attempt ' + st.attempts[cur.itemId] + ') — back to list');
          return setStore(DEL_KEY, st).then(function () { return backToList(st); });
        }
        return { resumed: true, waiting: true }; // resume verifies on the reloaded item
      });
    });
  }

  /**
   * After returning to the list, clear any stale current pointer.
   * done/skip are authoritative (marked on the item page itself, only
   * after a reload proves the server state). An unresolved current means
   * we left the item without resolving — the row will show up pending
   * again and the attempts cap keeps the loop finite.
   */
  function confirmReturnedItem(st) {
    var cur = st.current;
    if (!cur || !cur.itemId) return Promise.resolve(st);
    if ((st.done || []).indexOf(cur.itemId) >= 0 || (st.skip || []).indexOf(cur.itemId) >= 0) {
      st.current = null;
      return setStore(DEL_KEY, st).then(function () { return st; });
    }
    var att = st.attempts[cur.itemId] || 0;
    if (att >= MAX_INACT_ATTEMPTS) {
      recordInactError(st, cur.itemId, 'left item unresolved after ' + att + ' attempts');
    } else {
      trace(st, 'returned with item unresolved, will retry: ' + cur.itemId);
    }
    st.current = null;
    return setStore(DEL_KEY, st).then(function () { return st; });
  }

  function beginVerify(st, why) {
    st.phase = 'verify';
    st.verify = { visited: [], ellipsisUsed: {}, sweep: 'up', stale: 0 };
    trace(st, 'verify phase (' + why + ')');
    return setStore(DEL_KEY, st).then(function () { return doVerifyResume(st); });
  }

  function doVerifyResume(st) {
    if (!isListPage()) {
    // Only list pages matter for verification; hop back and finish there.
    if (isItemPage()) return backToList(st);
    trace(st, 'paused: verify needs the list page — run held, nothing lost');
    toast('Bulk run paused: unexpected page. Go back to the list and press Resume (or Cancel).', 'warn');
    return Promise.resolve({ resumed: false, reason: 'neither list nor item page' });
    }
    showOverlay('Verifying inactivations. Please wait…',
      (st.done || []).length + '/' + (st.total || '?') + ' inactivated • ' +
      Object.keys(st.errors || {}).length + ' failed');
    var v = st.verify || { visited: [], ellipsisUsed: {}, sweep: 'up', stale: 0 };
    st.verify = v;
    var found = findListGrid();
    if (!found.table) {
      trace(st, 'verify: grid gone');
      return setStore(DEL_KEY, st).then(function () {
        throw new Error(found.error || 'List grid gone.');
      });
    }
    var pager = parsePagerRow(findPager(found.table));
    var cur = pager.current || 1;
    // v0.11.0: single scope verifies the scope page only — anywhere else,
    // head back to it through the normal flow instead of sweeping.
    if ((st.scope || 'all') === 'single' && st.scopePage != null && cur !== st.scopePage) {
      trace(st, 'verify: off scope page ' + cur + ' — returning to page ' + st.scopePage);
      st.phase = 'inactivate';
      st.verify = null;
      st.gotoTarget = st.scopePage;
      st.gotoHops = 0;
      return setStore(DEL_KEY, st).then(function () { return doInactivateResume(st); });
    }
    // Stragglers: rows without badge, not done/skipped, attempts left.
    // v0.11.2: out-of-range / dateless rows are not stragglers under a filter.
    var vFilter = normalizeDateFilter(st.dateFilter);
    var vActive = isDateFilterActive(vFilter);
    var vJunk = normalizeJunkFilter(st.junkFilter);
    var vCols = colsOf(st);
    var fresh = [];
    gridRows(found.table).forEach(function (tr) {
      var info = rowInfo(tr, vCols);
      if (!info.inactivated && info.itemId &&
          (st.done || []).indexOf(info.itemId) < 0 &&
          (st.skip || []).indexOf(info.itemId) < 0 &&
          (st.attempts[info.itemId] || 0) < MAX_INACT_ATTEMPTS) {
        if (vActive && (info.dateMs == null || !dateInRange(info.dateMs, vFilter))) return;
        if (vJunk && isJunkRow(info, st.currentUser)) return;
        fresh.push(info.itemId);
      }
    });
    if (fresh.length) {
      trace(st, 'verify found ' + fresh.length + ' straggler(s) on page ' + cur + ' — jumping back, not re-walking');
      st.phase = 'inactivate';
      st.visited = [];
      st.ellipsisUsed = {};
      st.sweep = 'up';
      st.staleArrivals = 0;
      st.verify = null;
      st.gotoTarget = cur;
      st.gotoHops = 0;
      st.lastPendingPage = cur;
      return setStore(DEL_KEY, st).then(function () { return doInactivateResume(st); });
    }
    if (v.visited.indexOf(cur) < 0) { v.visited.push(cur); v.stale = 0; }
    else if ((v.sweep || 'up') !== 'down') { v.stale = (v.stale || 0) + 1; }
    // v0.11.0: single scope never sweeps the pager — one page verifies once.
    if ((st.scope || 'all') === 'single') return finalizeInactivate(st);
    var step = nextScanStep({ visited: v.visited, ellipsisUsed: v.ellipsisUsed, sweep: v.sweep }, pager, cur);
    if (!step || (v.stale || 0) >= 4) return finalizeInactivate(st);
    if (step.kind === 'ellipsis' && step.key) {
      v.ellipsisUsed[step.key] = 1;
      if (step.dir === 'back') v.sweep = 'down';
    }
    return setStore(DEL_KEY, st).then(function () {
      var before = gridFingerprint(found.table);
      // v0.8.5: unified pager path; any failure finalizes with coverage.
      return pagerNavigate(step, st).then(function () {
        return pagerSettle(step, before, 12000);
      }).then(function (settled) {
        if (settled) return doVerifyResume(st);
        trace(st, 'verify pager unsettled — finalizing');
        return finalizeInactivate(st);
      }, function () {
        trace(st, 'verify pager navigate failed — finalizing with coverage so far');
        return finalizeInactivate(st);
      });
    });
  }

  function finalizeInactivate(st) {
    var filter = normalizeDateFilter(st.dateFilter);
    var filterNote = isDateFilterActive(filter) ? ' [filter: ' + dateFilterLabel(filter) + ']' : '';
    var summary = {
      at: new Date().toISOString(),
      inactivated: (st.done || []).length,
      errors: st.errors || {},
      unactionable: st.unactionable || 0,
      noDate: st.noDate || 0,
      junk: st.junk || 0,
      total: st.total || (st.done || []).length,
      scope: st.scope || 'all',
      scopePage: (st.scope === 'single') ? st.scopePage : null,
      dateRange: isDateFilterActive(filter) ? dateFilterLabel(filter) : null,
      dateCol: (st.dateCol && st.dateCol.label) || null
    };
    var where = summary.scope === 'single' && summary.scopePage != null ? ' (page ' + summary.scopePage + ')' : '';
    trace(st, 'inactivate finished: ' + summary.inactivated + '/' + summary.total + ' inactivated' + where + filterNote + ', ' +
      Object.keys(summary.errors).length + ' failed, ' + summary.unactionable + ' unactionable, ' + summary.noDate + ' no date, ' + summary.junk + ' junk skipped');
    return setStore(LAST_KEY, summary).then(function () {
      tabReleaseRun(DEL_KEY);
      return setStore(DEL_KEY, null);
    }).then(function () {
      var errCount = Object.keys(summary.errors).length;
      var extra = (errCount ? ', ' + errCount + ' failed' : '') +
        (summary.unactionable ? ', ' + summary.unactionable + ' without edit link' : '') +
        (summary.noDate ? ', ' + summary.noDate + ' without a date' : '') + ' (see popup).';
      var noisy = errCount || summary.unactionable || summary.noDate;
      var junkNote = summary.junk ? (', ' + summary.junk + ' "Test" item(s) skipped') : '';
      completeOverlay(noisy ? 'Inactivate finished — review report' : 'All items inactivated!',
        summary.inactivated + ' of ' + summary.total + ' inactivated' + where + filterNote + (noisy ? extra : '.') + junkNote);
      toast(summary.inactivated + ' items inactivated' + where + filterNote + (noisy ? ' (' + (errCount + summary.unactionable + summary.noDate) + ' to review)' : '') + junkNote + '!', noisy ? 'warn' : 'success');
      return { resumed: true, finished: true, summary: summary };
    });
  }
  var resumeRunning = false;
  function resumeBulk() {
    if (resumeRunning) return Promise.resolve({ resumed: false, reason: 'already running' });
    resumeRunning = true;
    function done(v) { resumeRunning = false; return v; }
    return getInactState().then(function (st) {
      if (st && st.phase) {
        // v0.12.4 tab binding: only the owner tab drives the run.
        if (!tabOwnsRun(DEL_KEY, st)) return done({ resumed: false, reason: 'not owner tab' });
        trace(st, 'resume inactivate phase=' + st.phase + ' @ ' + (function () { try { return window.location.href.slice(0, 100); } catch (_) { return '?'; } })());
        if (st.phase === 'inactivate') return doInactivateResume(st).then(done, function (e) { resumeRunning = false; throw e; });
        if (st.phase === 'verify') return doVerifyResume(st).then(done, function (e) { resumeRunning = false; throw e; });
        return done({ resumed: false, reason: 'unknown phase' });
      }
      return getScan().then(function (scan) {
        if (scan && !scan.done) {
          // v0.12.4 tab binding: only the owner tab walks the pager.
          if (!tabOwnsRun(SCAN_KEY, scan)) return done({ resumed: false, reason: 'not owner tab' });
          trace(scan, 'resume scan @ ' + (function () { try { return window.location.href.slice(0, 100); } catch (_) { return '?'; } })());
          return setStore(SCAN_KEY, scan).then(function () { return scanStep(); }).then(done, function (e) { resumeRunning = false; throw e; });
        }
        return done({ resumed: false });
      });
    }, function (e) { resumeRunning = false; throw e; });
  }

  if (typeof window !== 'undefined') {
    window.Q4BulkInact = {
      VERSION: VERSION,
      isListPage: isListPage,
      isItemPage: isItemPage,
      findGrids: findGrids,
      findListGrid: findListGrid,
      gridRows: gridRows,
      rowInfo: rowInfo,
      parsePagerHref: parsePagerHref,
      parsePagerRow: parsePagerRow,
      parseItemId: parseItemId,
      headerCols: headerCols,
      detectDateColumn: detectDateColumn,
      resolveDateColumn: resolveDateColumn,
      parseListDate: parseListDate,
      dateInRange: dateInRange,
      normalizeDateFilter: normalizeDateFilter,
      dateFilterLabel: dateFilterLabel,
      detectNameColumn: detectNameColumn,
      detectAuthorColumn: detectAuthorColumn,
      isJunkName: isJunkName,
      isJunkRow: isJunkRow,
      normalizeJunkFilter: normalizeJunkFilter,
      currentUserName: currentUserName,
      startScan: startScan,
      getScan: getScan,
      cancelScan: cancelScan,
      scanStep: scanStep,
      claimBulk: claimBulk,
      resumeBulk: resumeBulk,
      startInactivate: startInactivate,
      getInactState: getInactState,
      cancelInactState: cancelInactState,
      showOverlay: showOverlay,
      hideOverlay: hideOverlay,
      completeOverlay: completeOverlay
    };
  }

  // Export pure helpers for node-based fixture tests.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      VERSION: VERSION,
      parsePagerHref: parsePagerHref,
      parsePagerRow: parsePagerRow,
      parseItemId: parseItemId,
      nextScanStep: nextScanStep,
      headerCols: headerCols,
      detectDateColumn: detectDateColumn,
      resolveDateColumn: resolveDateColumn,
      parseListDate: parseListDate,
      parseFilterDate: parseFilterDate,
      dateInRange: dateInRange,
      normalizeDateFilter: normalizeDateFilter,
      dateFilterLabel: dateFilterLabel,
      detectNameColumn: detectNameColumn,
      detectAuthorColumn: detectAuthorColumn,
      isJunkName: isJunkName,
      sameUser: sameUser,
      isJunkRow: isJunkRow,
      normalizeJunkFilter: normalizeJunkFilter
    };
  }

  // v0.8.1 self-boot: SOLE owner of resume. content.js must NOT call
  // resumeBulk (it executes before this file, when Q4BulkInact is undefined).
  // document_idle guarantees a complete DOM.
  if (typeof document !== 'undefined') {
    try {
      clog('boot', (function () { try { return window.location.href.slice(0, 120); } catch (_) { return '?'; } })());
    } catch (_) {}
    try {
      Promise.resolve(resumeBulk()).catch(function (e) {
        try {
          if (typeof window !== 'undefined' && window.Q4Cloner && window.Q4Cloner.showToast) {
            window.Q4Cloner.showToast('Bulk resume failed: ' + String((e && e.message) || e), 'warn');
          }
        } catch (_) {}
        try { hideOverlay(); } catch (_) {}
      });
    } catch (_) {}
  }
})();
