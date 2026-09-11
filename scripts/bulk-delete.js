/**
 * Cola - Bulk delete for CMS list grids (v0.8.0)
 * Runs in the content-script isolated world. Handles list pages whose items
 * live in `table.grid-list[id$="_dataGrid"]` (fixture:
 * -sources/list/download-list.html), one row per item with
 * `td.DataGridItemBorderLeft.grid-list-action >
 * a.grid-list-action-icon.grid-list-action-edit`, deletion state in
 * `.badge-content--delete`, and pagination in `tr.DataGridPager` via
 * `javascript:__doPostBack('...','')` links (MAIN world only).
 *
 * v0.8.0 scope: READ-ONLY scan (count pending/deleted across all pages).
 * Item deletion (comments + Delete + confirm) lands in v0.8.1.
 *
 * Storage keys (own namespace):
 *   q4_bulk_scan     - { listUrl, pages:{<n>:{pending,deleted}}, visited:[n],
 *                        totals:{pending,deleted}, done, startedAt, updatedAt, trace[] }
 *   q4_bulk_state    - delete run (v0.8.1)
 *   q4_bulk_initials - user initials for the required Comments field
 */
(function () {
  if (typeof window !== 'undefined' && window.Q4Bulk) return;

  var VERSION = '0.8.3';
  var SCAN_KEY = 'q4_bulk_scan';

  function norm(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  }

  function clog(phase, msg) {
    try { console.log('[cola:bulk-delete][' + phase + '] ' + msg); } catch (_) {}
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
    try { return !!document.querySelector('textarea[id*="txtComments"]'); } catch (_) { return false; }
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

  function rowInfo(tr) {
    var out = { editHref: null, itemId: null, title: '', deleted: false, status: '' };
    try {
      var a = tr.querySelector('td.DataGridItemBorderLeft.grid-list-action a.grid-list-action-edit');
      if (a) {
        out.editHref = a.getAttribute('href');
        out.itemId = parseItemId(out.editHref);
      }
      out.deleted = !!tr.querySelector('.badge-content--delete');
      var cells = tr.querySelectorAll('td.DataGridItemBorder');
      if (cells && cells.length > 1) out.title = norm(cells[1].textContent).slice(0, 80);
      var st = tr.querySelector('.ToDoListLabel');
      if (st) out.status = norm(st.textContent).slice(0, 60);
    } catch (_) {}
    return out;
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

  // ---------- overlay (own classes in bulk-delete.css) ----------

  var overlayRoot = null;

  function ensureOverlay() {
    if (typeof document === 'undefined') return null;
    if (overlayRoot && document.body.contains(overlayRoot)) return overlayRoot;
    var root = document.createElement('div');
    root.className = 'q4bulk-overlay';
    root.innerHTML =
      '<div class="q4bulk-overlay-card" role="dialog" aria-modal="true" aria-live="polite">' +
        '<div class="q4bulk-overlay-spinner" aria-hidden="true"></div>' +
        '<div class="q4bulk-overlay-title"></div>' +
        '<div class="q4bulk-overlay-sub"></div>' +
        '<div class="q4bulk-overlay-actions"></div>' +
      '</div>';
    document.body.appendChild(root);
    overlayRoot = root;
    return root;
  }

  function showOverlay(title, sub) {
    var root = ensureOverlay();
    if (!root) return;
    root.querySelector('.q4bulk-overlay-spinner').style.display = '';
    root.querySelector('.q4bulk-overlay-title').textContent = title || 'Working…';
    root.querySelector('.q4bulk-overlay-sub').textContent = sub || '';
    root.querySelector('.q4bulk-overlay-actions').innerHTML = '';
  }

  function completeOverlay(title, sub) {
    var root = ensureOverlay();
    if (!root) return;
    root.querySelector('.q4bulk-overlay-spinner').style.display = 'none';
    root.querySelector('.q4bulk-overlay-title').textContent = title || 'Done!';
    root.querySelector('.q4bulk-overlay-sub').textContent = sub || '';
    var actions = root.querySelector('.q4bulk-overlay-actions');
    actions.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'q4bulk-overlay-btn';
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
    try { console.log('[cola:bulk-delete][toast] ' + msg); } catch (_) {}
  }

  // ---------- MAIN-world pager (postMessage bridge, like content-main) ----------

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
  function cancelScan() { return setStore(SCAN_KEY, null); }

  function summarizeScan(scan) {
    var pending = 0, deleted = 0;
    Object.keys(scan.pages || {}).forEach(function (p) {
      pending += scan.pages[p].pending || 0;
      deleted += scan.pages[p].deleted || 0;
    });
    scan.totals = { pending: pending, deleted: deleted };
    return scan;
  }

  function startScan() {
    var found = findListGrid();
    if (!found.table) throw new Error(found.error || 'Not a list page.');
    var scan = {
      listUrl: '', pages: {}, visited: [], totals: { pending: 0, deleted: 0 },
      done: false, startedAt: new Date().toISOString(), updatedAt: null, trace: []
    };
    try { scan.listUrl = window.location.href; } catch (_) {}
    return setStore(SCAN_KEY, scan).then(function () {
      trace(scan, 'scan started');
      return setStore(SCAN_KEY, scan).then(function () { return scan; });
    });
  }

  function countCurrentPage(scan) {
    var found = findListGrid();
    if (!found.table) throw new Error(found.error || 'List grid gone.');
    var pager = parsePagerRow(findPager(found.table));
    var page = pager.current || 1;
    var pending = 0, deleted = 0;
    gridRows(found.table).forEach(function (tr) {
      if (rowInfo(tr).deleted) deleted++;
      else pending++;
    });
    scan.pages[page] = { pending: pending, deleted: deleted };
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
    trace(scan, 'page ' + page + ': ' + pending + ' pending, ' + deleted + ' deleted');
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
    summarizeScan(scan);
    var note = scan.finishNote ? ' (' + scan.finishNote + ')' : '';
    trace(scan, 'scan done: ' + scan.totals.pending + ' pending, ' + scan.totals.deleted + ' deleted across ' + scan.visited.length + ' pages' + note);
    return setStore(SCAN_KEY, scan).then(function () {
      completeOverlay('Scan complete',
        scan.totals.pending + ' pending, ' + scan.totals.deleted + ' already deleted, across ' + scan.visited.length + ' page(s).' + note);
      toast('Scan complete: ' + scan.totals.pending + ' pending items.' + note, 'success');
      return { finished: true, scan: scan };
    });
  }

  function scanStep() {
    return getScan().then(function (scan) {
      if (!scan || scan.done) return { resumed: false };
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
        return callMainPager(step.target).then(function (res) {
          if (!res || !res.ok) {
            // MAIN bridge unavailable (or stale content-main): clean error, keep progress.
            trace(scan, 'pager postback failed: ' + ((res && res.reason) || 'no MAIN response (reload the extension?)'));
            return setStore(SCAN_KEY, scan).then(function () {
              throw new Error('Pager postback failed (' + ((res && res.reason) || 'no MAIN response') + '). Progress kept — Cancel or retry.');
            });
          }
          // Postback may reload fully (resume reboots) or settle in place.
          return pollFor(function () {
            var f = findListGrid();
            if (!f.table) return false;
            if (step.kind === 'page') {
              var p = parsePagerRow(findPager(f.table));
              return p.current === step.page;
            }
            return gridFingerprint(f.table) !== before;
          }, 12000).then(function (settled) {
            if (!settled) {
              return getScan().then(function (fresh) {
                var st = fresh || scan;
                trace(st, 'pager settled nowhere (timeout) — stopping, progress kept');
                return setStore(SCAN_KEY, st).then(function () {
                  throw new Error('Pager did not settle. Progress kept — Cancel or retry.');
                });
              });
            }
            // Settled in this context (partial postback): continue inline.
            return scanStep();
          });
        });
      });
    });
  }

  /**
   * Boot resume: active scan (not done) continues; full reloads land here,
   * partial postbacks continue inline via scanStep recursion.
   * Delete phase (v0.8.1) routes here too.
   * v0.8.1: reentrancy guard (single owner — see self-boot below).
   */
  var resumeRunning = false;
  function resumeBulk() {
    if (resumeRunning) return Promise.resolve({ resumed: false, reason: 'already running' });
    resumeRunning = true;
    function done(v) { resumeRunning = false; return v; }
    return getScan().then(function (scan) {
      if (scan && !scan.done) {
        trace(scan, 'resume scan @ ' + (function () { try { return window.location.href.slice(0, 100); } catch (_) { return '?'; } })());
        return setStore(SCAN_KEY, scan).then(function () { return scanStep(); }).then(done, function (e) { resumeRunning = false; throw e; });
      }
      return getStore('q4_bulk_state').then(function (st) {
        if (st && st.phase) return done({ resumed: false, reason: 'delete phase lands in v0.8.1' });
        return done({ resumed: false });
      });
    }, function (e) { resumeRunning = false; throw e; });
  }

  if (typeof window !== 'undefined') {
    window.Q4Bulk = {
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
      startScan: startScan,
      getScan: getScan,
      cancelScan: cancelScan,
      scanStep: scanStep,
      resumeBulk: resumeBulk,
      getInitials: function () { return getStore('q4_bulk_initials'); },
      setInitials: function (v) { return setStore('q4_bulk_initials', v); },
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
      nextScanStep: nextScanStep
    };
  }

  // v0.8.1 self-boot: SOLE owner of resume. content.js must NOT call
  // resumeBulk (it executes before this file, when Q4Bulk is undefined).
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
