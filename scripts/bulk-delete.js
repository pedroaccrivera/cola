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

  var VERSION = '0.9.0';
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
      try { console.log('[cola:bulk-delete][pager] ' + msg); } catch (_) {}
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

  // ---------- delete run (v0.8.4) ----------
  // q4_bulk_state: { listUrl, initials, phase:'delete'|'verify', visited:[],
  //   ellipsisUsed:{}, sweep:'up', staleArrivals, steps, done:[itemId],
  //   skip:[itemId], errors:{itemId:reason}, attempts:{}, current:{itemId,href},
  //   total, startedAt, updatedAt, trace[], verify:{visited:[],ellipsisUsed:{},sweep:'up',stale:0} }
  var DEL_KEY = 'q4_bulk_state';
  var LAST_KEY = 'q4_bulk_last';
  var MAX_DEL_ATTEMPTS = 3;

  function getDelState() { return getStore(DEL_KEY); }
  function cancelDelState() { return setStore(DEL_KEY, null); }

  function findComments() {
    try { return document.querySelector('textarea[id*="txtComments"]'); } catch (_) { return null; }
  }

  function setNativeValue(el, value) {
    try {
      var proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      var desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && typeof desc.set === 'function') desc.set.call(el, value);
      else el.value = value;
    } catch (_) { el.value = value; }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    try { if (window.jQuery) window.jQuery(el).trigger('change'); } catch (_) {}
  }

  function callMainDelete(timeoutMs) {
    return new Promise(function (resolve) {
      var id = Math.random().toString(36).slice(2);
      var done = false;
      function handler(e) {
        if (!e.data || e.data.type !== 'q4cloner:delete:response' || e.data.id !== id) return;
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
        window.postMessage({ type: 'q4cloner:delete:request', id: id }, '*');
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
    try { console.log('[cola:bulk-delete][go] → list'); } catch (_) {}
    setTimeout(function () { try { window.location.href = url; } catch (_) {} }, 400);
    return true;
  }

  function startDelete(initials) {
    if (!initials || !norm(initials)) throw new Error('Initials are required (Comments field).');
    if (!isListPage()) throw new Error('Open the list page first.');
    return getScan().then(function (scan) {
      if (!scan || !scan.done) throw new Error('Run Scan first.');
      if (!(scan.totals && scan.totals.pending > 0)) throw new Error('Nothing pending.');
      var st = {
        listUrl: '', initials: norm(initials), phase: 'delete',
        visited: [], ellipsisUsed: {}, sweep: 'up', staleArrivals: 0, steps: 0,
        done: [], skip: [], errors: {}, attempts: {}, current: null,
        lastPendingPage: null, gotoTarget: null, gotoHops: 0, unactionable: 0,
        total: scan.totals.pending, startedAt: new Date().toISOString(),
        updatedAt: null, trace: []
      };
      try { st.listUrl = window.location.href; } catch (_) {}
      trace(st, 'delete started: ' + st.total + ' pending, initials="' + st.initials + '"');
      return setStore(DEL_KEY, st).then(function () { return st; });
    });
  }

  function delProgress(st) {
    return 'Item ' + ((st.done || []).length + 1) + ' of ' + (st.total || '?') +
      ' • ' + (st.done || []).length + ' deleted' +
      (Object.keys(st.errors || {}).length ? ' • ' + Object.keys(st.errors).length + ' failed' : '');
  }

  function doDeleteResume(st) {
    if (isItemPage()) return doDeleteOnItem(st);
    if (isListPage()) return doDeleteOnList(st);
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
    var out = [], stats = { rows: 0, badged: 0, done: 0, skipped: 0, noLink: 0 };
    gridRows(found.table).forEach(function (tr) {
      var info = rowInfo(tr);
      stats.rows++;
      if (info.deleted) { stats.badged++; return; }
      if (!info.itemId) { stats.noLink++; return; }
      if ((st.done || []).indexOf(info.itemId) >= 0) { stats.done++; return; }
      if ((st.skip || []).indexOf(info.itemId) >= 0) { stats.skipped++; return; }
      out.push(info);
    });
    return { rows: out, table: found.table, stats: stats };
  }

  function statsLine(stats, pending) {
    return 'rows=' + stats.rows + ' pending=' + pending + ' badged=' + stats.badged +
      ' done=' + stats.done + ' skipped=' + stats.skipped + ' noLink=' + stats.noLink;
  }

  function verifyItemDeleted(st, itemId) {
    // Called on the listing after a delete round-trip: badge present?
    var found = findListGrid();
    if (!found.table) return false;
    var rows = gridRows(found.table);
    for (var i = 0; i < rows.length; i++) {
      var info = rowInfo(rows[i]);
      if (info.itemId === itemId) return !!info.deleted;
    }
    return false; // row gone entirely — treat as deleted below
  }

  function backToList(st) {
    goList(st);
    return Promise.resolve({ resumed: true, navigated: true });
  }

  function doDeleteOnList(st) {
    // v0.8.6: directed resume first — a pending gotoTarget wins over the walk.
    if (st.gotoTarget != null) return gotoPageStep(st);
    showOverlay('Deleting items. Please wait…', delProgress(st));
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
      // v0.8.6 Ariadne: every page declares itself.
      trace(st2, 'page ' + curPage + ': ' + statsLine(pr.stats, pr.rows.length));
      showOverlay('Deleting items. Please wait…',
        delProgress(st2) + ' — page ' + curPage + ': ' + pr.rows.length + ' pending');
      if (pr.rows.length) {
        var first = pr.rows[0];
        st2.current = { itemId: first.itemId, href: first.editHref };
        st2.lastPendingPage = curPage;
        trace(st2, 'deleting: ' + (first.title || first.itemId));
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
      return doDeletePagerWalk(st2);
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
    if (target == null) return doDeleteOnList(st);
    var found = findListGrid();
    if (!found.table) {
      trace(st, 'goto: grid gone, clearing target ' + target);
      st.gotoTarget = null;
      return setStore(DEL_KEY, st).then(function () { return doDeleteOnList(st); });
    }
    var pager = parsePagerRow(findPager(found.table));
    var cur = pager.current || 1;
    if (cur === target) {
      trace(st, 'goto: arrived at page ' + target);
      st.gotoTarget = null;
      return setStore(DEL_KEY, st).then(function () { return doDeleteOnList(st); });
    }
    st.gotoHops = (st.gotoHops || 0) + 1;
    if (st.gotoHops > 50) {
      trace(st, 'goto: hop cap — clearing target ' + target + ', normal walk resumes');
      st.gotoTarget = null;
      st.gotoHops = 0;
      return setStore(DEL_KEY, st).then(function () { return doDeleteOnList(st); });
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
      trace(st, 'goto: no way to page ' + target + ' — clearing, normal walk resumes');
      st.gotoTarget = null;
      st.gotoHops = 0;
      return setStore(DEL_KEY, st).then(function () { return doDeleteOnList(st); });
    }
    trace(st, 'goto: page ' + cur + ' → ' + (step.kind === 'page' ? ('page ' + step.page) : 'block') + ' (target ' + target + ')');
    return setStore(DEL_KEY, st).then(function () {
      showOverlay('Deleting items. Please wait…', delProgress(st) + ' — jumping to page ' + target + '…');
      var before = gridFingerprint(found.table);
      return pagerNavigate(step, st).then(function () {
        return pagerSettle(step, before, 12000);
      }).then(function (settled) {
        if (settled) return doDeleteResume(st);
        trace(st, 'goto hop unsettled — retrying from here');
        return setStore(DEL_KEY, st).then(function () { return gotoPageStep(st); });
      }, function () {
        trace(st, 'goto hop failed — clearing target, normal walk resumes');
        return getDelState().then(function (fresh) {
          var s2 = fresh || st;
          s2.gotoTarget = null;
          s2.gotoHops = 0;
          return setStore(DEL_KEY, s2).then(function () { return doDeleteOnList(s2); });
        });
      });
    });
  }

  /** Pager walk for the delete phase (extracted for clarity). */
  function doDeletePagerWalk(st) {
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
      showOverlay('Deleting items. Please wait…',
        delProgress(st) + ' — going to ' + (step.kind === 'page' ? ('page ' + step.page) : 'next block') + '…');
      var before = gridFingerprint(found.table);
      // v0.8.5: unified pager path; bridge failure routes to verify
      // (covered pages get confirmed) instead of stranding the run.
      return pagerNavigate(step, st).then(function () {
        return pagerSettle(step, before, 12000);
      }).then(function (settled) {
        if (settled) return doDeleteResume(st);
        trace(st, 'pager settled nowhere — routing to verify, progress kept');
        return beginVerify(st, 'pager unsettled');
      }, function () {
        return beginVerify(st, 'pager navigate failed');
      });
    });
  }

  function recordDelError(st, itemId, reason) {
    st.errors[itemId] = reason;
    if ((st.skip || []).indexOf(itemId) < 0) st.skip.push(itemId);
    trace(st, 'FAILED ' + itemId + ': ' + reason);
  }

  function doDeleteOnItem(st) {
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
    showOverlay('Deleting items. Please wait…', delProgress(st) + ' — filling comments…');
    var ta = findComments();
    if (!ta) {
      return setStore(DEL_KEY, st).then(function () {
        recordDelError(st, cur.itemId, 'comments field not found');
        return setStore(DEL_KEY, st).then(function () { return backToList(st); });
      });
    }
    if (norm(ta.value) !== st.initials) {
      setNativeValue(ta, st.initials);
    }
    if (!norm(ta.value)) {
      return setStore(DEL_KEY, st).then(function () {
        recordDelError(st, cur.itemId, 'comments stayed empty');
        return setStore(DEL_KEY, st).then(function () { return backToList(st); });
      });
    }
    var att = (st.attempts[cur.itemId] || 0) + 1;
    st.attempts[cur.itemId] = att;
    trace(st, 'delete click #' + att + ' for ' + cur.itemId);
    return setStore(DEL_KEY, st).then(function () {
      return callMainDelete();
    }).then(function (res) {
      if (!res || !res.ok) {
        return setStore(DEL_KEY, st).then(function () {
          if (att >= MAX_DEL_ATTEMPTS) {
            recordDelError(st, cur.itemId, 'delete click failed: ' + ((res && res.reason) || 'no MAIN response'));
            return setStore(DEL_KEY, st).then(function () { return backToList(st); });
          }
          trace(st, 'delete click failed, retrying once');
          return doDeleteOnItem(st);
        });
      }
      showOverlay('Deleting items. Please wait…', delProgress(st) + ' — confirming…');
      return awaitReload(15000).then(function (reloaded) {
        if (!reloaded) {
          // No navigation: the click may still have worked (dialog/partial).
          // Count the attempt so verification can terminally skip it, and
          // aim back at the pending page instead of re-walking from page 1.
          st.attempts[cur.itemId] = (st.attempts[cur.itemId] || 0) + 1;
          if (st.lastPendingPage != null) {
            st.gotoTarget = st.lastPendingPage;
            st.gotoHops = 0;
          }
          trace(st, 'no reload after delete click (attempt ' + st.attempts[cur.itemId] + ') — verifying via list');
          return setStore(DEL_KEY, st).then(function () { return backToList(st); });
        }
        return { resumed: true, waiting: true }; // resume verifies on the listing
      });
    });
  }

  /** After returning to the list, confirm the badge before counting done. */
  function confirmReturnedItem(st) {
    var cur = st.current;
    if (!cur || !cur.itemId) return Promise.resolve(st);
    if ((st.done || []).indexOf(cur.itemId) >= 0 || (st.skip || []).indexOf(cur.itemId) >= 0) {
      st.current = null;
      return setStore(DEL_KEY, st).then(function () { return st; });
    }
    if (verifyItemDeleted(st, cur.itemId)) {
      st.done.push(cur.itemId);
      trace(st, 'verified deleted: ' + cur.itemId + ' (' + st.done.length + '/' + (st.total || '?') + ')');
    } else {
      var att = st.attempts[cur.itemId] || 0;
      if (att >= MAX_DEL_ATTEMPTS) {
        recordDelError(st, cur.itemId, 'no delete badge after ' + att + ' attempts');
      } else {
        trace(st, 'not yet deleted, will retry: ' + cur.itemId);
      }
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
    showOverlay('Verifying deletions. Please wait…',
      (st.done || []).length + '/' + (st.total || '?') + ' deleted • ' +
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
    // Stragglers: rows without badge, not done/skipped, attempts left.
    var fresh = [];
    gridRows(found.table).forEach(function (tr) {
      var info = rowInfo(tr);
      if (!info.deleted && info.itemId &&
          (st.done || []).indexOf(info.itemId) < 0 &&
          (st.skip || []).indexOf(info.itemId) < 0 &&
          (st.attempts[info.itemId] || 0) < MAX_DEL_ATTEMPTS) {
        fresh.push(info.itemId);
      }
    });
    if (fresh.length) {
      trace(st, 'verify found ' + fresh.length + ' straggler(s) on page ' + cur + ' — jumping back, not re-walking');
      st.phase = 'delete';
      st.visited = [];
      st.ellipsisUsed = {};
      st.sweep = 'up';
      st.staleArrivals = 0;
      st.verify = null;
      st.gotoTarget = cur;
      st.gotoHops = 0;
      st.lastPendingPage = cur;
      return setStore(DEL_KEY, st).then(function () { return doDeleteResume(st); });
    }
    if (v.visited.indexOf(cur) < 0) { v.visited.push(cur); v.stale = 0; }
    else if ((v.sweep || 'up') !== 'down') { v.stale = (v.stale || 0) + 1; }
    var step = nextScanStep({ visited: v.visited, ellipsisUsed: v.ellipsisUsed, sweep: v.sweep }, pager, cur);
    if (!step || (v.stale || 0) >= 4) return finalizeDelete(st);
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
        return finalizeDelete(st);
      }, function () {
        trace(st, 'verify pager navigate failed — finalizing with coverage so far');
        return finalizeDelete(st);
      });
    });
  }

  function finalizeDelete(st) {
    var summary = {
      at: new Date().toISOString(),
      deleted: (st.done || []).length,
      errors: st.errors || {},
      unactionable: st.unactionable || 0,
      total: st.total || (st.done || []).length
    };
    trace(st, 'delete finished: ' + summary.deleted + '/' + summary.total + ' deleted, ' +
      Object.keys(summary.errors).length + ' failed, ' + summary.unactionable + ' unactionable');
    return setStore(LAST_KEY, summary).then(function () {
      return setStore(DEL_KEY, null);
    }).then(function () {
      var errCount = Object.keys(summary.errors).length;
      var extra = (errCount ? ', ' + errCount + ' failed' : '') +
        (summary.unactionable ? ', ' + summary.unactionable + ' without edit link' : '') + ' (see popup).';
      completeOverlay(errCount || summary.unactionable ? 'Delete finished — review report' : 'All items deleted!',
        summary.deleted + ' of ' + summary.total + ' deleted' + ((errCount || summary.unactionable) ? extra : '.'));
      toast(summary.deleted + ' items deleted' + ((errCount || summary.unactionable) ? ' (' + (errCount + summary.unactionable) + ' to review)' : '') + '!', (errCount || summary.unactionable) ? 'warn' : 'success');
      return { resumed: true, finished: true, summary: summary };
    });
  }
  var resumeRunning = false;
  function resumeBulk() {
    if (resumeRunning) return Promise.resolve({ resumed: false, reason: 'already running' });
    resumeRunning = true;
    function done(v) { resumeRunning = false; return v; }
    return getDelState().then(function (st) {
      if (st && st.phase) {
        trace(st, 'resume delete phase=' + st.phase + ' @ ' + (function () { try { return window.location.href.slice(0, 100); } catch (_) { return '?'; } })());
        if (st.phase === 'delete') return doDeleteResume(st).then(done, function (e) { resumeRunning = false; throw e; });
        if (st.phase === 'verify') return doVerifyResume(st).then(done, function (e) { resumeRunning = false; throw e; });
        return done({ resumed: false, reason: 'unknown phase' });
      }
      return getScan().then(function (scan) {
        if (scan && !scan.done) {
          trace(scan, 'resume scan @ ' + (function () { try { return window.location.href.slice(0, 100); } catch (_) { return '?'; } })());
          return setStore(SCAN_KEY, scan).then(function () { return scanStep(); }).then(done, function (e) { resumeRunning = false; throw e; });
        }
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
      startDelete: startDelete,
      getDelState: getDelState,
      cancelDelState: cancelDelState,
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
