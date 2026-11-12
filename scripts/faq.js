/**
 * Cola - FAQ cloner (v0.15.6)
 *
 * Two halves:
 *
 * 1. CAPTURE (any page, e.g. an investor site): auto-detect FAQ widgets
 *    (Q4 Evergreen `.evergreen-faq`, <details>, <dl>, [aria-expanded]) or let
 *    the user 2-click pick the title + answer of any repeated item. Answers
 *    keep the original HTML, cleaned (script/style/iframe/ids/classes/on*
 *    dropped) with URLs absolutized; <img src> keeps pointing at the origin.
 *    Captures are scoped by origin (normalized hostname): captures from a
 *    different origin are archived, never merged into the active one.
 *
 * 2. BUILD (CMS Faq List page): drives the manual flow end-to-end —
 *    Add New -> name + Save -> Add question -> title + RadEditor HTML -> Save
 *    (repeat) -> final Save -> Back — for one or more FAQ lists per run.
 *    Existing lists with the same normalized name are appended to with the
 *    missing questions (multiset diff by normalized title). Runs survive the
 *    WebForms postbacks: state + phase live in chrome.storage and the owner
 *    tab (Q4TabBinding) resumes on every load. Final state is Save only —
 *    nothing is submitted or published.
 *
 * Storage keys (own namespace):
 *   q4_faq_snapshot  - v3 archive:
 *                      { version:3, activeSourceId, previousSourceId,
 *                        sources:[{ id, key, host, sourceUrl, sourceTitle,
 *                        mode, capturedAt, groups:[{id,name,sourceHint,
 *                        questions:[...]}], stats, warnings, mixed,
 *                        selection:{groupIds,names,mapping,clean} }] }
 *   q4_faq_selection - mirror of the active source selection (compatibility)
 *   q4_faq_run       - build run state machine (phase, queue, done, errors, trace)
 *   q4_faq_last      - last run summary
 *
 * Selector notes (fixtures -sources/faq/*.html; the `_ctrl0_ctl19_` prefix is
 * variable, so everything matches by suffix):
 *   list     : table[id$="_UCFaq_dataGrid"] + input[type=submit][id$="_btnAddNew_submitButton"]
 *   new      : input[id$="_txtName"] (no Add New question button yet)
 *   edit     : input[id$="_txtName"] + input[type=submit][id$="_btnAddNew_submitButton"]
 *   question : input[id$="_txtQuestion"] + div[id$="_RADeditor1"]
 *   Save/Back on new/edit are <a href="javascript:WebForm_DoPostBackWithOptions(...)">
 *   (MAIN world only); Add New and the question Save are submit inputs.
 *   RadEditor content posts through textarea[name$="RADeditor1"]; the reliable
 *   path is $find(id).set_html(html) in the MAIN world + iframe/textarea sync.
 */
(function () {
  'use strict';
  if (typeof window !== 'undefined' && window.Q4Faq) return;

  var VERSION = '0.15.6';
  var SNAPSHOT_VERSION = 3;
  var MIXED_WARNING = 'This legacy capture mixes origins. Clear it and capture the page again.';
  var KEY_SNAPSHOT = 'q4_faq_snapshot';
  var KEY_SELECTION = 'q4_faq_selection';
  var KEY_RUN = 'q4_faq_run';
  var KEY_LAST = 'q4_faq_last';
  var MAX_PAGER_HOPS = 6;
  var MAX_STEPS = 400;
  var NAV_WAIT_MS = 9000;
  var EDITOR_WAIT_TRIES = 16;
  var QUESTION_GAP_MS = 1200;

  // ---------------------------------------------------------------- utils
  function norm(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }
  function sleep(ms) {
    return new Promise(function (res) { setTimeout(res, ms); });
  }
  function nowIso() { return new Date().toISOString(); }
  function uid(prefix) {
    return (prefix || 'g') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  }
  function clog(phase, msg) {
    try { console.log('[cola:faq][' + phase + '] ' + msg); } catch (_) {}
  }
  function trace(st, msg) {
    try {
      clog('trace', msg);
      if (st) {
        st.trace = st.trace || [];
        st.trace.push({ t: nowIso(), msg: String(msg).slice(0, 180) });
        if (st.trace.length > 30) st.trace = st.trace.slice(-30);
        st.updatedAt = nowIso();
      }
    } catch (_) {}
    return st;
  }
  function q(sel, root) {
    try { return (root || document).querySelector(sel); } catch (_) { return null; }
  }
  function qa(sel, root) {
    try { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); } catch (_) { return []; }
  }
  // The dock, its palette, the toast host and the picker overlay live in the
  // SAME page as the origin content. Page scans and synthetic expansion must
  // never touch the extension's own UI: expandAll() clicking the dock's context
  // chip (aria-expanded="false") would open its function menu instead of the
  // page's accordions — and the chip would be captured as FAQ content.
  var EXT_UI_SEL = '#cola-dock-root, .cola-dock, #q4faq-toast-host, .q4faq-toast-host, .q4faq-pick, .cola-palette';
  function isExtUi(el) {
    try { return !!(el && el.closest && el.closest(EXT_UI_SEL)); } catch (_) { return false; }
  }
  function qaPage(sel, root) {
    return qa(sel, root).filter(function (el) { return !isExtUi(el); });
  }
  function qPage(sel, root) {
    var list = qaPage(sel, root);
    return list.length ? list[0] : null;
  }
  function byId(id) {
    try { return document.getElementById(id); } catch (_) { return null; }
  }
  function cssEscape(v) {
    try { if (window.CSS && window.CSS.escape) return window.CSS.escape(v); } catch (_) {}
    return String(v).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }
  function isVisible(el) {
    try {
      if (!el) return false;
      if (el.offsetParent !== null) return true;
      var st = window.getComputedStyle ? window.getComputedStyle(el) : null;
      return !!(st && st.display !== 'none' && st.visibility !== 'hidden');
    } catch (_) { return false; }
  }
  function toast(msg, type) {
    try {
      if (window.Q4Cloner && window.Q4Cloner.showToast) {
        window.Q4Cloner.showToast(msg, type || 'success');
        return;
      }
    } catch (_) {}
    // Fallback for origin pages where only the FAQ bundle was injected (the
    // full content.js toast renderer is not present there).
    try {
      var host = byId('q4faq-toast-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'q4faq-toast-host';
        host.className = 'q4faq-toast-host';
        (document.body || document.documentElement).appendChild(host);
      }
      var item = document.createElement('div');
      item.className = 'q4faq-toast q4faq-toast--' + (type === 'warn' ? 'warn' : (type === 'error' ? 'error' : 'success'));
      item.textContent = String(msg == null ? '' : msg);
      host.appendChild(item);
      setTimeout(function () { try { item.remove(); } catch (_) {} }, 4200);
    } catch (_) {}
  }

  // ---------------------------------------------------------------- storage
  function getStore(key) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise(function (res) { chrome.storage.local.get([key], function (o) { res(o ? o[key] : null); }); });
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
  function delStore(key) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise(function (res) { chrome.storage.local.remove(key, res); });
    }
    try { localStorage.removeItem(key); } catch (_) {}
    return Promise.resolve();
  }

  // ---------------------------------------------------------------- tab binding
  function tabBindRun(key, state, owner) {
    try { if (window.Q4TabBinding) window.Q4TabBinding.bind(key, state, owner || null); } catch (_) {}
    return state;
  }
  function tabOwnsRun(key, state) {
    try { if (window.Q4TabBinding) return window.Q4TabBinding.owns(key, state); } catch (_) {}
    return true;
  }
  function tabReleaseRun(key) {
    try { if (window.Q4TabBinding) window.Q4TabBinding.release(key); } catch (_) {}
  }
  function tabAdoptRun(key, state, owner) {
    try { if (window.Q4TabBinding) window.Q4TabBinding.adopt(key, state, owner || null); } catch (_) {}
    return state;
  }

  // ---------------------------------------------------------------- page detection
  function listGrid() { return q('table[id$="_UCFaq_dataGrid"]') || q('[id$="_UCFaq_dataGrid"]'); }
  function addNewBtn() { return q('input[type="submit"][id$="_btnAddNew_submitButton"]') || q('input[id$="_btnAddNew_submitButton"]'); }
  function nameField() { return q('input[id*="_UCNames_"][id$="_txtName"]') || q('input[id$="_txtName"]'); }
  function activeChk() { return q('input[type="checkbox"][id*="chkActive"]'); }
  function langSelect() { return q('select[id$="_ddlLanguage"]'); }
  function questionField() { return q('input[id$="_txtQuestion"]'); }
  function editorWrap() { return q('div[id$="_RADeditor1"]') || q('[id$="_RADeditor1"]'); }
  function editSaveAnchor() { return q('a[id$="_ctl00_btnSave"]'); }
  function editBackAnchor() { return q('a[id$="_ctl00_btnBack"]'); }
  function questionSaveInput() { return q('input[type="submit"][id$="_btnSave"]'); }
  function questionBackInput() { return q('input[type="submit"][id$="_btnBack"]'); }
  function userMessage() { return q('[id$="_ucMessages_UserMessage"]'); }
  function validationSummary() { return q('[id$="_ucMessages_validationsummary"]'); }

  function isFaqListPage() { return !!(listGrid() && addNewBtn()); }
  function isFaqEditPage() { return !!(nameField() && addNewBtn()); }
  function isFaqNewPage() { return !!(nameField() && !addNewBtn()); }
  function isFaqQuestionPage() { return !!(questionField() && editorWrap()); }
  function isCmsFaqPage() { return isFaqListPage() || isFaqEditPage() || isFaqNewPage() || isFaqQuestionPage(); }

  /** 'list' | 'edit' | 'new' | 'question' | 'unknown' */
  function detectPage() {
    if (isFaqQuestionPage()) return 'question';
    if (isFaqEditPage()) return 'edit';
    if (isFaqNewPage()) return 'new';
    if (isFaqListPage()) return 'list';
    return 'unknown';
  }

  // ---------------------------------------------------------------- list grid
  function gridRows() {
    var t = listGrid();
    if (!t) return [];
    return qa('tr', t).filter(function (tr) {
      return !!tr.querySelector('td.grid-list-action a.grid-list-action-edit, a.grid-list-action-edit');
    });
  }
  function rowName(tr) {
    var td = tr.querySelector('td.DataGridItemBorder');
    return td ? norm(td.textContent) : '';
  }
  function rowHref(tr) {
    var a = tr.querySelector('a.grid-list-action-edit');
    return a ? a.getAttribute('href') : null;
  }
  function findExistingLists() {
    return gridRows().map(function (tr) {
      return { name: rowName(tr), href: rowHref(tr) };
    }).filter(function (r) { return !!r.name; });
  }
  function findRowByName(name) {
    var n = norm(name).toLowerCase();
    if (!n) return null;
    var rows = gridRows();
    for (var i = 0; i < rows.length; i++) {
      if (rowName(rows[i]).toLowerCase() === n) return rows[i];
    }
    return null;
  }
  function parsePostBackTarget(href) {
    var m = /__doPostBack\('([^']+)'/.exec(href || '');
    return m ? m[1] : null;
  }
  function pagerTargets() {
    var tr = q('tr.DataGridPager');
    if (!tr) return [];
    var out = [];
    qa('a', tr).forEach(function (a) {
      var t = parsePostBackTarget(a.getAttribute('href'));
      if (t && out.indexOf(t) < 0) out.push(t);
    });
    return out;
  }
  function questionTitles() {
    return qa('[id*="rtrQuestions"][id$="_lblQuestion"]').map(function (el) { return norm(el.textContent); });
  }

  // ---------------------------------------------------------------- MAIN bridge
  function mainCall(action, payload) {
    try {
      if (window.Q4Cloner && typeof window.Q4Cloner._callMain === 'function') {
        return window.Q4Cloner._callMain(action, payload);
      }
    } catch (_) {}
    return Promise.resolve(null);
  }

  // ---------------------------------------------------------------- capture: clean HTML
  function absolutize(el, attr, base) {
    if (!el.hasAttribute(attr)) return;
    var v = el.getAttribute(attr) || '';
    if (!v) return;
    if (/^(mailto:|tel:|#|data:)/i.test(v)) return;
    if (/^javascript:/i.test(v)) { el.removeAttribute(attr); return; }
    try { el.setAttribute(attr, new URL(v, base).href); } catch (_) {}
  }

  /** Strip scripts/styles/iframe/ids/classes/on* and absolutize URLs. */
  function cleanHtml(html, base) {
    var raw = String(html == null ? '' : html);
    if (!raw) return '';
    var doc;
    try { doc = document.implementation.createHTMLDocument('q4faq'); } catch (_) { return raw; }
    var root = doc.body;
    root.innerHTML = raw;
    qa('script,style,link,meta,iframe,form,noscript,object,embed,canvas', root).forEach(function (n) { n.remove(); });
    qa('*', root).forEach(function (el) {
      var attrs = Array.prototype.slice.call(el.attributes || []);
      attrs.forEach(function (at) {
        var n = (at.name || '').toLowerCase();
        if (n.indexOf('on') === 0 || n === 'id' || n === 'class' || n.indexOf('data-') === 0 ||
            n === 'style' || n === 'role' || n === 'tabindex' || n === 'aria-hidden' || n === 'aria-controls' ||
            n === 'aria-expanded' || n === 'contenteditable' || n === 'draggable' || n === 'srcset' || n === 'sizes') {
          try { el.removeAttribute(at.name); } catch (_) {}
        }
      });
      absolutize(el, 'href', base);
      absolutize(el, 'src', base);
      absolutize(el, 'poster', base);
      if (el.tagName === 'A') {
        try {
          if (el.getAttribute('target') === '_blank') el.setAttribute('rel', 'noopener noreferrer');
        } catch (_) {}
      }
      if (el.tagName === 'IMG' && !el.getAttribute('src')) { try { el.remove(); } catch (_) {} }
    });
    // Drop empty paragraphs (whitespace-only) and leading/trailing <br>.
    qa('p', root).forEach(function (p) {
      if (!norm(p.textContent) && !p.querySelector('img,br,table,ul,ol')) { try { p.remove(); } catch (_) {} }
    });
    var out = root.innerHTML;
    // Trim leading/trailing breaks and whitespace.
    out = out.replace(/^(\s*<br\s*\/?>\s*)+/i, '').replace(/(\s*<br\s*\/?>\s*)+$/i, '');
    return out.trim();
  }

  function makeQuestion(title, html, i, base) {
    var raw = String(html == null ? '' : html);
    var clean = cleanHtml(raw, base || (function () { try { return location.href; } catch (_) { return ''; } })());
    return { title: norm(title), htmlRaw: raw, htmlClean: clean, sortOrder: i + 1 };
  }

  /** An answer is usable when it has text or a kept media/table element. */
  function answerHasContent(html) {
    var h = String(html || '');
    if (/<(img|video|audio|iframe|svg|table|object|embed)\b/i.test(h)) return true;
    var text = h.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
    return !!norm(text);
  }
  function isUsableQuestion(qq) {
    return !!(qq && qq.title && answerHasContent(qq.htmlClean));
  }

  // ---------------------------------------------------------------- source identity
  function pageUrlNow() {
    try { return location.href; } catch (_) { return ''; }
  }
  function pageTitleNow() {
    try { return document.title; } catch (_) { return ''; }
  }
  function stripHash(url) {
    return String(url == null ? '' : url).split('#')[0];
  }
  /**
   * Origin key: normalized hostname (lowercase, no port). file:// pages use the
   * decoded path as a fallback, since every local file shares an empty host.
   */
  function sourceKeyFromUrl(url) {
    var raw = String(url == null ? '' : url).trim();
    if (!raw) return '';
    try {
      var u = new URL(raw, pageUrlNow() || undefined);
      if (u.protocol === 'file:') {
        var p = u.pathname || '';
        try { p = decodeURIComponent(p); } catch (_) {}
        return 'file:' + p;
      }
      return String(u.hostname || '').toLowerCase();
    } catch (_) {
      var s = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[\/?#]/)[0];
      return s.toLowerCase();
    }
  }
  function sourceOriginFromUrl(url) {
    try {
      var u = new URL(url, pageUrlNow() || undefined);
      if (u.protocol === 'file:') return 'file://';
      return u.protocol + '//' + u.host;
    } catch (_) { return ''; }
  }
  function sourceHostFromKey(key) {
    var k = String(key || '');
    return k.indexOf('file:') === 0 ? 'file://' + k.slice(5) : k;
  }
  function sourceInfo(url) {
    var key = sourceKeyFromUrl(url || pageUrlNow());
    return { key: key, host: sourceHostFromKey(key), origin: sourceOriginFromUrl(url || pageUrlNow()), url: stripHash(url || pageUrlNow()) };
  }
  /** Identity of the page the engine runs on (used by the detached cockpit). */
  function getPageInfo() {
    var info = sourceInfo(pageUrlNow());
    info.title = pageTitleNow();
    return info;
  }
  function sourceHash(key) {
    var s = String(key || ''), h = 0;
    for (var i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function sourceIdForKey(key) { return 'src_' + (sourceHash(key) || '0'); }

  /** URL embedded in a legacy picker hint (`picker:<sel>@<name>@<url>`). */
  function hintUrlOf(group) {
    if (!group) return '';
    if (group.sourceUrl && /^(https?|file):/i.test(String(group.sourceUrl))) return String(group.sourceUrl);
    var h = String(group.sourceHint || '');
    var m = /@((?:https?|file):\/\/[^@]+)$/i.exec(h);
    if (m) return m[1];
    m = /((?:https?|file):\/\/[^\s@]+)/i.exec(h);
    return m ? m[1] : '';
  }

  /**
   * Section identity shared by picker and auto hints (`picker:<sel>~s<n>@…` /
   * `sectioned:<sel>~s<n>`). Captures for the same section replace each other
   * instead of duplicating groups in the preview.
   */
  function sectionHintKey(hint) {
    var m = /^(?:picker|sectioned):(.+?)~s(\d+)(?:@|$)/.exec(String(hint || ''));
    return m ? m[1] + '~s' + m[2] : '';
  }

  function findSourceById(archive, id) {
    if (!archive || !id) return null;
    for (var i = 0; i < (archive.sources || []).length; i++) {
      if (archive.sources[i].id === id) return archive.sources[i];
    }
    return null;
  }
  function findSourceByKey(archive, key) {
    if (!archive) return null;
    for (var i = 0; i < (archive.sources || []).length; i++) {
      if (archive.sources[i].key === key) return archive.sources[i];
    }
    return null;
  }
  function activeSource(archive) {
    if (!archive) return null;
    return findSourceById(archive, archive.activeSourceId) || (archive.sources && archive.sources[0]) || null;
  }
  function newSource(cap) {
    cap = cap || {};
    var url = stripHash(cap.sourceUrl || cap.url || '');
    var key = cap.sourceKey || cap.key || sourceKeyFromUrl(url);
    var src = {
      id: cap.id || sourceIdForKey(key),
      key: key,
      host: sourceHostFromKey(key),
      origin: sourceOriginFromUrl(url),
      sourceUrl: url,
      sourceTitle: cap.sourceTitle || cap.title || '',
      mode: cap.mode || 'auto',
      capturedAt: cap.capturedAt || nowIso(),
      updatedAt: cap.updatedAt || nowIso(),
      groups: Array.isArray(cap.groups) ? cap.groups : [],
      stats: cap.stats || null,
      warnings: Array.isArray(cap.warnings) ? cap.warnings.slice() : [],
      mixed: !!cap.mixed,
      legacy: !!cap.legacy,
      selection: null
    };
    (src.groups || []).forEach(function (g) {
      if (!g) return;
      if (!g.sourceKey) g.sourceKey = src.key;
      if (!g.pageUrl) g.pageUrl = url;
    });
    src.selection = reconcileSelection(src, cap.selection || null);
    return src;
  }
  function sourceSummary(src) {
    return {
      id: src.id,
      key: src.key,
      host: src.host,
      origin: src.origin,
      sourceUrl: src.sourceUrl,
      sourceTitle: src.sourceTitle,
      mode: src.mode,
      capturedAt: src.capturedAt,
      updatedAt: src.updatedAt,
      stats: src.stats || null,
      warnings: (src.warnings || []).slice(),
      mixed: !!src.mixed,
      legacy: !!src.legacy,
      groups: (src.groups || []).length,
      active: false
    };
  }
  function emptyArchive() {
    return { version: SNAPSHOT_VERSION, activeSourceId: null, previousSourceId: null, sources: [] };
  }
  /** Active-source view with source summaries; keeps the pre-0.15 API shape. */
  function snapshotView(archive) {
    if (!archive) return null;
    var src = activeSource(archive);
    if (!src) return null;
    var view = {};
    Object.keys(src).forEach(function (k) { view[k] = src[k]; });
    view.version = SNAPSHOT_VERSION;
    view.activeSourceId = archive.activeSourceId || src.id;
    view.previousSourceId = archive.previousSourceId || null;
    view.sourceId = src.id;
    view.sourceKey = src.key;
    view.sourceHost = src.host;
    view.selection = src.selection || null;
    view.sources = archive.sources.map(function (s) {
      var sum = sourceSummary(s);
      sum.active = s.id === view.activeSourceId;
      return sum;
    });
    view.isMultiSource = archive.sources.length > 1;
    return view;
  }

  /**
   * Normalize any stored shape into the v3 archive. Legacy (v1/v2) captures
   * are split by the origin embedded in picker hints when possible. When an
   * auto-detected group cannot be attributed to an origin, the source is
   * flagged `mixed` and the build refuses it until the user recaptures.
   */
  function normalizeSnapshot(raw, legacySelection) {
    if (!raw || typeof raw !== 'object') return null;
    var archive, src, i;

    if (Array.isArray(raw.sources) && !Array.isArray(raw.groups)) {
      archive = emptyArchive();
      var seen = {};
      raw.sources.forEach(function (s) {
        if (!s || !Array.isArray(s.groups)) return;
        src = newSource(s);
        if (!src.key) src.key = sourceKeyFromUrl(src.sourceUrl);
        src.id = s.id || sourceIdForKey(src.key);
        var dup = seen[src.key];
        if (dup) {
          (src.groups || []).forEach(function (g) {
            var at = -1;
            (dup.groups || []).forEach(function (x, j) { if (x.sourceHint && x.sourceHint === g.sourceHint) at = j; });
            if (at >= 0) dup.groups[at] = g; else dup.groups.push(g);
          });
          if (!dup.selection && src.selection) dup.selection = src.selection;
          return;
        }
        seen[src.key] = src;
        archive.sources.push(src);
      });
      if (!archive.sources.length) return null;
      archive.activeSourceId = raw.activeSourceId || archive.sources[0].id;
      if (!findSourceById(archive, archive.activeSourceId)) archive.activeSourceId = archive.sources[0].id;
      archive.previousSourceId = (raw.previousSourceId && findSourceById(archive, raw.previousSourceId)) ? raw.previousSourceId : null;
      archive.sources.forEach(function (s) {
        if (!s.stats) recount(s);
        s.selection = reconcileSelection(s, s.selection || (s.id === archive.activeSourceId ? legacySelection : null));
        if (!s.stats) recount(s);
      });
      return archive;
    }

    // v1/v2: top-level snapshot -> one or more sources.
    var groups = Array.isArray(raw.groups) ? raw.groups : [];
    var topUrl = stripHash(raw.sourceUrl || '');
    var topKey = raw.sourceKey || sourceKeyFromUrl(topUrl);
    var hintKeys = [];
    var hinted = groups.map(function (g) {
      var url = hintUrlOf(g);
      var k = url ? sourceKeyFromUrl(url) : '';
      if (k && hintKeys.indexOf(k) < 0) hintKeys.push(k);
      return { g: g, url: url, key: k };
    });
    var allHinted = hinted.length > 0 && hinted.every(function (x) { return !!x.key; });
    var mixed = !!raw.mixed;
    if (!mixed) {
      if (hintKeys.length > 1 && !allHinted) mixed = true;
      else if (hintKeys.length === 1 && !allHinted && topKey && hintKeys[0] !== topKey) mixed = true;
      // The old picker appended groups to whatever was already saved while
      // switching `mode` to picker. A picker snapshot with non-picker groups
      // is the historical mixed-origin state.
      else if (raw.mode === 'picker' && hinted.some(function (x) {
        return String(x.g.sourceHint || '').indexOf('picker:') !== 0;
      })) mixed = true;
    }

    archive = emptyArchive();
    if (!groups.length) {
      src = newSource({
        id: raw.id,
        sourceKey: topKey || hintKeys[0] || '',
        sourceUrl: topUrl,
        sourceTitle: raw.sourceTitle,
        mode: raw.mode,
        capturedAt: raw.capturedAt,
        groups: [],
        warnings: raw.warnings,
        stats: raw.stats,
        mixed: mixed,
        selection: legacySelection,
        legacy: true
      });
      archive.sources.push(src);
      archive.activeSourceId = src.id;
      return archive;
    }

    // Clean split: every group carries its own origin in the picker hint.
    if (!mixed && allHinted && hintKeys.length > 0) {
      var buckets = {};
      hinted.forEach(function (x) {
        if (!buckets[x.key]) buckets[x.key] = { key: x.key, url: x.url || '', groups: [] };
        buckets[x.key].groups.push(x.g);
      });
      var activeKey = buckets[topKey] ? topKey : hintKeys[0];
      Object.keys(buckets).forEach(function (k) {
        var b = buckets[k];
        archive.sources.push(newSource({
          sourceKey: k,
          sourceUrl: b.url || (k === topKey ? topUrl : ''),
          sourceTitle: k === activeKey ? raw.sourceTitle : '',
          mode: raw.mode,
          capturedAt: raw.capturedAt,
          groups: b.groups,
          warnings: raw.warnings,
          stats: k === activeKey ? raw.stats : null,
          selection: k === activeKey ? legacySelection : null,
          legacy: true
        }));
      });
      src = findSourceByKey(archive, activeKey) || archive.sources[0];
      archive.activeSourceId = src.id;
      return archive;
    }

    src = newSource({
      id: raw.id,
      sourceKey: topKey || hintKeys[0] || '',
      sourceUrl: topUrl,
      sourceTitle: raw.sourceTitle,
      mode: raw.mode,
      capturedAt: raw.capturedAt,
      groups: groups,
      warnings: raw.warnings,
      stats: raw.stats,
      mixed: mixed,
      selection: legacySelection,
      legacy: true
    });
    archive.sources.push(src);
    archive.activeSourceId = src.id;
    return archive;
  }

  function recount(snap) {
    snap.stats = { groups: 0, questions: 0, images: 0, links: 0, empty: 0 };
    snap.warnings = [];
    var base = snap.sourceUrl || pageUrlNow();
    (snap.groups || []).forEach(function (g) {
      snap.stats.groups++;
      var kept = [];
      (g.questions || []).forEach(function (qq) {
        // Defensive: snapshots created by an importer (or an older build) may
        // carry only htmlRaw. Compute the cleaned variant once, here.
        if (qq.htmlClean == null && qq.htmlRaw != null) qq.htmlClean = cleanHtml(qq.htmlRaw, base);
        if (!qq.title) { snap.stats.empty++; return; }
        if (!answerHasContent(qq.htmlClean)) {
          // Skip + report: never create a CMS question with an empty answer.
          snap.stats.empty++;
          if (snap.warnings.length < 18) snap.warnings.push('Skipped a question with an empty answer: ' + qq.title.slice(0, 90));
          return;
        }
        qq.sortOrder = kept.length + 1;
        kept.push(qq);
        snap.stats.questions++;
        var h = qq.htmlClean || '';
        snap.stats.images += (h.match(/<img\b/gi) || []).length;
        snap.stats.links += (h.match(/<a\b/gi) || []).length;
      });
      g.questions = kept;
    });
    if (snap.mixed) snap.warnings.push(MIXED_WARNING);
    return snap;
  }

  // ---------------------------------------------------------------- capture: auto-detect
  function headingText(root, exclude) {
    if (!root) return '';
    var candidates = qa('h1,h2,h3,h4,h5,h6,.ModuleTitle,[class*="module-title"],[class*="ModuleTitle"]', root);
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (exclude && (c === exclude || exclude.contains(c))) continue;
      var t = norm(c.textContent);
      if (t) return t;
    }
    return '';
  }

  function detectOriginGroups() {
    var groups = [];
    var skippedEmpty = 0;
    var pageTitle = (function () { try { return norm(document.title) || 'FAQ'; } catch (_) { return 'FAQ'; } })();
    function usable(list) {
      var out = list.filter(isUsableQuestion);
      skippedEmpty += list.length - out.length;
      return out;
    }

    // 1. Q4 Evergreen FAQ widget
    var modules = qaPage('.evergreen-faq');
    modules.forEach(function (m, i) {
      var items = qa('.evergreen-faq-item', m);
      if (!items.length) return;
      var titleEl = q('.ModuleTitle', m);
      var name = norm(titleEl && titleEl.textContent) || (pageTitle + ' #' + (i + 1));
      var questions = usable(items.map(function (it, j) {
        var t = q('.evergreen-faq-question-text', it) || q('.evergreen-accordion-title', it) || q('button,a', it);
        var a = q('.evergreen-faq-answer', it) || q('.evergreen-accordion-content-text', it);
        return makeQuestion(t ? t.textContent : '', a ? a.innerHTML : '', j);
      }));
      if (!questions.length) return;
      groups.push({
        id: uid('g'),
        name: name,
        sourceHint: 'evergreen:' + (m.id || i),
        questions: questions
      });
    });
    if (groups.length) return { mode: 'auto', groups: groups, skippedEmpty: skippedEmpty };

    // 2. <details> blocks
    var details = qaPage('details');
    if (details.length >= 2) {
      var questions2 = usable(details.map(function (d, j) {
        var summary = d.querySelector('summary');
        var clone = d.cloneNode(true);
        var cs = clone.querySelector('summary');
        if (cs) cs.remove();
        return makeQuestion(summary ? summary.textContent : '', clone.innerHTML, j);
      }));
      if (questions2.length >= 2) {
        var root2 = details[0].parentElement;
        groups.push({
          id: uid('g'),
          name: headingText(root2, details[0]) || pageTitle,
          sourceHint: 'details',
          questions: questions2
        });
      }
    }

    // 3. definition lists
    var dl = qPage('dl');
    if (dl) {
      var dts = qa('dt', dl);
      var dds = qa('dd', dl);
      var questions3 = usable(dts.map(function (dt, j) {
        return makeQuestion(dt.textContent, dds[j] ? dds[j].innerHTML : '', j);
      }));
      if (questions3.length >= 2) {
        groups.push({
          id: uid('g'),
          name: headingText(dl.parentElement, dl) || pageTitle,
          sourceHint: 'dl',
          questions: questions3
        });
      }
    }

    // 4. repeated accordion/list items split by heading markers (e.g. a page
    // with several FAQ sections that share the same item structure).
    if (!groups.length) {
      var sectioned = detectSectionedGroups(pageTitle);
      if (sectioned) {
        skippedEmpty += sectioned.skippedEmpty;
        return { mode: 'auto', groups: sectioned.groups, skippedEmpty: skippedEmpty };
      }
    }

    // 5. aria-expanded toggles with a panel
    var toggles = qaPage('[aria-expanded]');
    if (toggles.length >= 2) {
      var raw4 = [];
      toggles.forEach(function (t, j) {
        var panel = null;
        var ac = t.getAttribute('aria-controls');
        if (ac) panel = byId(ac);
        if (!panel && t.nextElementSibling) panel = t.nextElementSibling;
        if (!panel) return;
        raw4.push(makeQuestion(t.textContent, panel.innerHTML, j));
      });
      var questions4 = usable(raw4);
      if (questions4.length >= 2) {
        groups.push({
          id: uid('g'),
          name: headingText(toggles[0].parentElement, toggles[0]) || pageTitle,
          sourceHint: 'aria',
          questions: questions4
        });
      }
    }

    if (!groups.length) return null;
    return { mode: 'auto', groups: groups, skippedEmpty: skippedEmpty };
  }

  /** Expand collapsed FAQ widgets before capturing. */
  async function expandAll() {
    var changed = 0;
    qaPage('details:not([open])').forEach(function (d) { try { d.open = true; changed++; } catch (_) {} });
    qaPage('[aria-expanded="false"]').forEach(function (b) {
      try { b.click(); changed++; } catch (_) {}
    });
    if (changed) {
      // Accordions animate; give layouts a moment to settle. The FAQ content
      // is usually already in the DOM (collapsed panels are display-only), so
      // this is a best-effort expansion, not a requirement.
      await sleep(1000);
    }
    return changed;
  }

  // ---------------------------------------------------------------- capture: picker
  // DevTools-style element picker: a fixed overlay outlines the hovered element
  // (immune to page CSS, z-index and overflow), a label shows its selector and
  // box size, and page interactions are swallowed while picking. Two picks:
  // the question title, then its answer. After the title pick we try to expand
  // the item so collapsed accordions can be captured too.
  var pick = {
    active: false,
    step: null,          // 'title' | 'answer'
    qEl: null,
    aEl: null,
    hover: null,
    synthetic: false,
    overlay: null,
    box: null,
    tip: null,
    touched: [],
    msg: null,
    onMove: null,
    onClick: null,
    onKey: null,
    onGuard: null,
    onScroll: null,
    replaceSource: false
  };
  // Cross-origin pick awaiting confirmation in the dock. The capture is kept
  // in memory (never silently written) so Cancel loses nothing.
  var pendingPick = null;
  var PICK_STATE_CLASS = /^(active|open|opened|show|shown|visible|expanded|collapsed|selected|current|focus|focused|hover|hovered|disabled|hidden|in|out)$/i;

  function classListOf(el) {
    try {
      var c = el && el.className;
      if (typeof c === 'string') return c.split(/\s+/).filter(Boolean);
      if (c && typeof c.baseVal === 'string') return c.baseVal.split(/\s+/).filter(Boolean);
    } catch (_) {}
    return [];
  }
  function stableClasses(el, limit) {
    return classListOf(el).filter(function (c) {
      return c && c.length < 50 && !PICK_STATE_CLASS.test(c) &&
        !/^(is-|has-|js-|q4faq-)/i.test(c);
    }).slice(0, limit == null ? 3 : limit);
  }
  function sigOf(el) {
    if (!el) return '';
    var cls = stableClasses(el).slice(0, 3).join('.');
    return el.tagName + (cls ? '.' + cls : '');
  }
  function childrenOf(el) {
    return el ? Array.prototype.slice.call(el.children) : [];
  }
  function commonAncestor(a, b) {
    var cur = a;
    var guard = 0;
    while (cur && guard++ < 50) {
      if (cur.contains && cur.contains(b)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  function segFor(el, tagOnly) {
    var s = el.tagName.toLowerCase();
    if (!tagOnly) {
      var cls = stableClasses(el, 2);
      if (cls.length) s += cls.map(function (c) { return '.' + cssEscape(c); }).join('');
    }
    var parent = el.parentElement;
    if (parent) {
      var same = childrenOf(parent).filter(function (c) { return c.tagName === el.tagName; });
      if (same.length > 1) s += ':nth-of-type(' + (same.indexOf(el) + 1) + ')';
    }
    return s;
  }
  function relSelector(root, el, tagOnly) {
    var parts = [];
    var cur = el;
    var guard = 0;
    while (cur && cur !== root && guard++ < 40) {
      parts.unshift(segFor(cur, tagOnly));
      cur = cur.parentElement;
    }
    if (cur !== root) return null;
    return parts.join(' > ');
  }
  /** Unique tag-only path from body; stable across picks of the same block. */
  function absSelector(el) {
    var parts = [];
    var cur = el;
    var guard = 0;
    while (cur && cur !== document.body && cur !== document.documentElement && guard++ < 40) {
      parts.unshift(segFor(cur, true));
      cur = cur.parentElement;
    }
    return parts.join(' > ');
  }
  function describeEl(el) {
    if (!el) return '';
    var s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    else {
      var cls = stableClasses(el, 2);
      if (cls.length) s += '.' + cls.join('.');
    }
    return s.length > 90 ? s.slice(0, 87) + '…' : s;
  }
  function isPickerUI(el) {
    return !!(el && el.closest && el.closest('#q4faq-pickbar, #q4faq-pick-layer, .cola-dock'));
  }

  function ensurePickLayer() {
    if (pick.overlay && pick.overlay.parentNode) return pick.overlay;
    var layer = document.createElement('div');
    layer.id = 'q4faq-pick-layer';
    layer.className = 'q4faq-pick-layer';
    layer.innerHTML = '<div class="q4faq-pick-box"><span class="q4faq-pick-tip"></span></div>';
    (document.body || document.documentElement).appendChild(layer);
    pick.overlay = layer;
    pick.box = layer.querySelector('.q4faq-pick-box');
    pick.tip = layer.querySelector('.q4faq-pick-tip');
    return layer;
  }
  function positionPickBox(el) {
    if (!el || !pick.box) return;
    var r;
    try { r = el.getBoundingClientRect(); } catch (_) { return; }
    var pad = 2;
    var left = Math.max(0, r.left - pad);
    var top = Math.max(0, r.top - pad);
    var w = Math.max(1, Math.min(window.innerWidth || 9999, r.right + pad) - left);
    var h = Math.max(1, Math.min(window.innerHeight || 9999, r.bottom + pad) - top);
    pick.box.style.left = left + 'px';
    pick.box.style.top = top + 'px';
    pick.box.style.width = w + 'px';
    pick.box.style.height = h + 'px';
    pick.box.classList.add('on');
    if (pick.tip) {
      pick.tip.textContent = describeEl(el) + '  ' + Math.round(r.width) + ' × ' + Math.round(r.height);
      pick.tip.classList.toggle('below', top < 28);
    }
  }
  function highlight(el) {
    if (!el || el.nodeType !== 1 || isPickerUI(el)) return;
    pick.hover = el;
    ensurePickLayer();
    positionPickBox(el);
  }
  function markPicked(el) {
    if (!el) return;
    try { el.classList.add('q4faq-pick-picked'); } catch (_) {}
  }
  function unmarkPicked(el) {
    if (!el) return;
    try { el.classList.remove('q4faq-pick-picked'); } catch (_) {}
  }
  function removePickLayer() {
    if (pick.overlay && pick.overlay.parentNode) pick.overlay.parentNode.removeChild(pick.overlay);
    pick.overlay = null;
    pick.box = null;
    pick.tip = null;
    pick.hover = null;
  }
  function restoreTouched() {
    (pick.touched || []).forEach(function (t) {
      try {
        if (t.hidden != null) t.el.hidden = t.hidden;
        if (t.aria != null) t.el.setAttribute('aria-hidden', t.aria);
        if (t.display != null) t.el.style.display = t.display;
        if (t.visibility != null) t.el.style.visibility = t.visibility;
        if (t.maxHeight != null) t.el.style.maxHeight = t.maxHeight;
        if (t.height != null) t.el.style.height = t.height;
      } catch (_) {}
    });
    pick.touched = [];
  }
  function clearPickUI() {
    unmarkPicked(pick.qEl);
    unmarkPicked(pick.aEl);
    removePickLayer();
    removeBar();
    restoreTouched();
    try { document.documentElement.classList.remove('q4faq-picking'); } catch (_) {}
  }

  function showPanel(panel) {
    if (!panel) return false;
    var changed = false;
    try {
      if (panel.hidden) {
        pick.touched.push({ el: panel, hidden: panel.hidden });
        panel.hidden = false;
        changed = true;
      }
      var cs = window.getComputedStyle ? window.getComputedStyle(panel) : null;
      if (cs && cs.display === 'none') {
        pick.touched.push({ el: panel, display: panel.style.display || '' });
        panel.style.display = 'block';
        changed = true;
      }
      if (cs && cs.visibility === 'hidden') {
        pick.touched.push({ el: panel, visibility: panel.style.visibility || '' });
        panel.style.visibility = 'visible';
        changed = true;
      }
      // Collapse animations often keep display:block with max-height/height 0,
      // which would still hide the answer from the picker.
      if (cs && panel.offsetHeight === 0 && (parseFloat(cs.maxHeight) === 0 || parseFloat(cs.height) === 0)) {
        pick.touched.push({
          el: panel,
          maxHeight: panel.style.maxHeight || '',
          height: panel.style.height || ''
        });
        panel.style.maxHeight = 'none';
        panel.style.height = 'auto';
        changed = true;
      }
      if (panel.getAttribute('aria-hidden') === 'true') {
        pick.touched.push({ el: panel, aria: 'true' });
        panel.setAttribute('aria-hidden', 'false');
        changed = true;
      }
    } catch (_) {}
    return changed;
  }
  function safeToggle(el) {
    if (!el) return false;
    var tag = (el.tagName || '').toUpperCase();
    if (tag === 'BUTTON' || tag === 'SUMMARY') return true;
    if (el.getAttribute && el.getAttribute('role') === 'button') return true;
    if (tag === 'A') {
      var href = el.getAttribute('href') || '';
      return href === '' || href.charAt(0) === '#';
    }
    return false;
  }
  /** Best-effort reveal of a collapsed answer for the clicked title. */
  function revealForPick(el) {
    var changed = false;
    try {
      var summary = el.closest && el.closest('summary');
      if (summary && summary.parentElement && summary.parentElement.tagName === 'DETAILS') {
        summary.parentElement.open = true;
        changed = true;
      }
      var toggle = (el.closest && el.closest('[aria-expanded="false"]')) || null;
      if (!toggle && el.querySelector) {
        toggle = el.querySelector('button[aria-expanded="false"], [role="button"][aria-expanded="false"]');
      }
      if (toggle && safeToggle(toggle)) {
        // Synthetic click: our capture listener ignores it, a one-shot guard
        // swallows the default action (hash jump/form submit) while the site's
        // own toggle handler still runs.
        var guard = function (ev) { try { ev.preventDefault(); } catch (_) {} };
        pick.synthetic = true;
        try { toggle.addEventListener('click', guard, true); } catch (_) {}
        try { toggle.click(); } catch (_) {}
        try { toggle.removeEventListener('click', guard, true); } catch (_) {}
        pick.synthetic = false;
        changed = true;
      }
      var ctrl = el.closest && el.closest('[aria-controls]');
      if (ctrl) {
        var panel = byId(ctrl.getAttribute('aria-controls'));
        if (panel && showPanel(panel)) changed = true;
      }
      // Common collapsed answer wrappers near the title.
      var item = el.parentElement;
      var guard2 = 0;
      while (item && guard2++ < 3 && !changed) {
        var panels = qa('[class*="answer"], [class*="accordion"], [class*="panel"]', item);
        for (var i = 0; i < panels.length; i++) {
          var p = panels[i];
          if (p.contains(el)) continue;
          var csp = window.getComputedStyle ? window.getComputedStyle(p) : null;
          if (csp && (csp.display === 'none' || csp.visibility === 'hidden')) {
            if (showPanel(p)) { changed = true; break; }
          }
        }
        item = item.parentElement;
      }
    } catch (_) {}
    return changed;
  }

  function headingIn(el) {
    if (!el || !el.querySelector) return '';
    if (el.matches && el.matches('h1,h2,h3,h4,h5,h6,.ModuleTitle,[class*="module-title"],[class*="section-title"]')) {
      var own = norm(el.textContent);
      if (own) return own;
    }
    var h = q('h1,h2,h3,h4,h5,h6,.ModuleTitle,[class*="module-title"],[class*="section-title"]', el);
    return h ? norm(h.textContent) : '';
  }

  var SECTION_HEAD_SEL = 'h1,h2,h3,h4,h5,h6,[role="heading"],.ModuleTitle,[class*="module-title"],[class*="section-title"],[class*="containerTitle"]';
  var SECTION_ITEM_TITLE_SEL = 'h1,h2,h3,h4,h5,h6,[role="heading"],.title,[class*="question"],[class*="Question"],button,summary';
  var SECTION_ITEM_ANSWER_SEL = '.info,[class*="answer"],[class*="Answer"],[class*="content"],[class*="Content"],[class*="panel"],[class*="Panel"],[class*="body"],[class*="Body"]';

  /** Text of a section marker, or '' when the element is (or holds) an item. */
  function sectionMarkerText(el, items) {
    if (!el || !el.tagName) return '';
    if (isPickerUI(el)) return '';
    for (var i = 0; i < (items || []).length; i++) {
      var it = items[i];
      if (it === el || it.contains(el) || el.contains(it)) return '';
    }
    var text = '';
    if (el.matches && el.matches(SECTION_HEAD_SEL)) text = norm(el.textContent);
    if (!text) {
      var h = q(SECTION_HEAD_SEL, el);
      if (h) text = norm(h.textContent);
    }
    return text;
  }

  /**
   * Split the direct children of `container` into sections. Each marker child
   * opens a section; the repeated items that follow belong to it. Returns null
   * when there is no marker at all, so callers can keep the old whole-block
   * behavior.
   */
  function sectionRuns(container, items) {
    if (!container || !items || !items.length) return null;
    var runs = [];
    var current = { marker: '', markerEl: null, items: [] };
    var sawMarker = false;
    function flush() {
      if (!current.items.length) return;
      current.index = runs.length;
      runs.push(current);
    }
    childrenOf(container).forEach(function (kid) {
      if (items.indexOf(kid) >= 0) {
        current.items.push(kid);
        return;
      }
      var marker = sectionMarkerText(kid, items);
      if (!marker) return;
      sawMarker = true;
      if (current.items.length) {
        flush();
        current = { marker: marker, markerEl: kid, items: [] };
      } else {
        // Consecutive markers: the closest one wins.
        current.marker = marker;
        current.markerEl = kid;
      }
    });
    flush();
    return sawMarker ? runs : null;
  }

  function sectionRunFor(runs, item) {
    for (var i = 0; i < (runs || []).length; i++) {
      if (runs[i].items.indexOf(item) >= 0) return runs[i];
    }
    return null;
  }

  /** Whether an element/ancestor names itself as a FAQ or accordion block. */
  function isFaqish(el) {
    var cur = el;
    for (var i = 0; cur && i < 4; i++, cur = cur.parentElement) {
      var name = '';
      try { name = String(cur.id || '') + ' ' + String(cur.className || ''); } catch (_) {}
      if (/faq|accordion|question|collapse|perguntas|d[uú]vidas/i.test(name)) return true;
    }
    return false;
  }

  /** Title and answer of a generic FAQ item, used by auto-detection. */
  function autoItemParts(item) {
    if (!item) return null;
    var titleEl = q(SECTION_ITEM_TITLE_SEL, item);
    if (!titleEl) return null;
    var title = norm(titleEl.textContent);
    if (!title) return null;
    var answerEl = null;
    var candidates = qa(SECTION_ITEM_ANSWER_SEL, item);
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (c === titleEl || titleEl.contains(c) || c.contains(titleEl)) continue;
      if (answerHasContent(answerHtml(c))) { answerEl = c; break; }
    }
    if (!answerEl) {
      var sib = titleEl.nextElementSibling;
      while (sib) {
        if (answerHasContent(answerHtml(sib))) { answerEl = sib; break; }
        sib = sib.nextElementSibling;
      }
    }
    if (!answerEl) return null;
    return { titleEl: titleEl, answerEl: answerEl, title: title };
  }

  /**
   * Find repeated direct siblings that are split by heading markers (e.g. the
   * Petrobras FAQ: .containerTitle + .container--accordion repeated). Returns
   * one group per section, or null when the page is not shaped like that.
   */
  function detectSectionedGroups(pageTitle) {
    var candidates = [];
    qaPage('h1,h2,h3,h4,h5,h6,[role="heading"]').forEach(function (h) {
      var cur = h;
      for (var depth = 0; depth < 4 && cur && cur !== document.body; depth++) {
        var parent = cur.parentElement;
        if (parent && parent !== document.body && parent !== document.documentElement && candidates.indexOf(parent) < 0) {
          candidates.push(parent);
        }
        cur = parent;
      }
    });
    var best = null;
    candidates.forEach(function (container) {
      var kids = childrenOf(container);
      if (kids.length < 3) return;
      var bySig = {};
      kids.forEach(function (kid) {
        var sig = sigOf(kid);
        if (!sig) return;
        if (!bySig[sig]) bySig[sig] = [];
        bySig[sig].push(kid);
      });
      Object.keys(bySig).forEach(function (sig) {
        var list = bySig[sig];
        if (list.length < 2) return;
        var good = [];
        list.forEach(function (it) {
          if (autoItemParts(it)) good.push(it);
        });
        if (good.length < 2) return;
        var runs = sectionRuns(container, good);
        if (!runs || !runs.length) return;
        var total = 0;
        var marked = 0;
        runs.forEach(function (run) {
          total += run.items.length;
          if (run.marker) marked++;
        });
        if (total < 2) return;
        // One marked run is only trusted when the markup calls itself a FAQ or
        // accordion; this avoids treating generic heading + card grids as FAQs.
        if (marked < 2 && !isFaqish(container) && !good.some(isFaqish)) return;
        var score = total * 100 + runs.length;
        if (!best || score > best.score) best = { container: container, runs: runs, score: score };
      });
    });
    if (!best) return null;
    var groups = [];
    var skipped = 0;
    best.runs.forEach(function (run) {
      var questions = [];
      run.items.forEach(function (it, j) {
        var parts = autoItemParts(it);
        if (!parts) return;
        var qq = makeQuestion(parts.title, answerHtml(parts.answerEl), j);
        if (isUsableQuestion(qq)) questions.push(qq);
        else skipped++;
      });
      if (!questions.length) return;
      questions.forEach(function (qq, i) { qq.sortOrder = i + 1; });
      groups.push({
        id: uid('g'),
        name: run.marker || headingText(best.container.parentElement, best.container) || pageTitle,
        sourceHint: 'sectioned:' + absSelector(best.container) + '~s' + run.index,
        questions: questions
      });
    });
    return groups.length ? { groups: groups, skippedEmpty: skipped } : null;
  }

  /** Heading for the FAQ block, ignoring headings inside the repeated items. */
  function blockName(items, start) {
    var cur = start;
    var guard = 0;
    while (cur && cur !== document.body && guard++ < 9) {
      var heads = qa('h1,h2,h3,h4,h5,h6,.ModuleTitle,[class*="module-title"],[class*="section-title"]', cur);
      for (var i = 0; i < heads.length; i++) {
        var h = heads[i];
        var inside = false;
        for (var j = 0; j < items.length; j++) {
          if (items[j] === h || items[j].contains(h) || h.contains(items[j])) { inside = true; break; }
        }
        if (inside) continue;
        var t = norm(h.textContent);
        if (t) return t;
      }
      var prev = cur.previousElementSibling;
      var hops = 0;
      while (prev && hops++ < 6) {
        var pt = headingIn(prev);
        if (pt) return pt;
        prev = prev.previousElementSibling;
      }
      cur = cur.parentElement;
    }
    return '';
  }

  /** Nearest repeated container that holds the picked title. */
  function repeatedTitleBlock(el) {
    var sig = sigOf(el);
    var tag = el.tagName.toLowerCase();
    var cur = el;
    var guard = 0;
    while (cur && cur !== document.body && guard++ < 9) {
      var parent = cur.parentElement;
      if (!parent) break;
      var sibs = childrenOf(parent).filter(function (c) { return c.tagName === cur.tagName; });
      if (sibs.length >= 2) {
        var matches = 0;
        sibs.forEach(function (sib) {
          try {
            var found = qa(tag, sib).some(function (x) { return sigOf(x) === sig; });
            if (found) matches++;
          } catch (_) {}
        });
        if (matches >= 2) return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  /** Preserve block/media wrappers when the pick landed on a leaf element. */
  function answerHtml(el) {
    if (!el) return '';
    var tag = String(el.tagName || '').toLowerCase();
    if (/^(p|li|h[1-6]|blockquote|pre|figure|figcaption|table|thead|tbody|tfoot|tr|td|th|ul|ol|dl|dt|dd|img|picture|video|audio|iframe|svg|object|embed|hr)$/.test(tag)) {
      return el.outerHTML;
    }
    return el.innerHTML;
  }

  /** Build the repeated group from the title + answer picks. */
  function derivePickGroup(qEl, aEl) {
    if (!qEl || !aEl) return { error: 'missing' };
    if (qEl === aEl) return { error: 'same', message: 'Title and answer are the same element. Click the answer content.' };
    if (qEl.contains(aEl)) return { error: 'answer-in-title', message: 'The answer is inside the title. Click the answer container, not the title text.' };
    if (aEl.contains(qEl)) return { error: 'title-in-answer', message: 'The title is inside the answer. Click the answer content only.' };
    var qBlock = repeatedTitleBlock(qEl);
    if (qBlock && !qBlock.contains(aEl)) {
      return { error: 'different-item', message: 'Those picks are in different FAQ items. Click the answer inside the same item as the title.' };
    }
    var item = commonAncestor(qEl, aEl);
    if (!item || item === document.body || item === document.documentElement) {
      return { error: 'no-item', message: 'The two picks do not share an item. Click the title, then the answer of the SAME item.' };
    }
    var best = null;
    for (var cur = item, depth = 0; cur && cur !== document.body && depth < 10; cur = cur.parentElement, depth++) {
      var parent = cur.parentElement;
      if (!parent) break;
      var sibs = childrenOf(parent).filter(function (c) { return c.tagName === cur.tagName; });
      if (sibs.length < 2) continue;
      var variants = [
        { t: relSelector(cur, qEl, false), a: relSelector(cur, aEl, false) },
        { t: relSelector(cur, qEl, true), a: relSelector(cur, aEl, true) }
      ];
      for (var vi = 0; vi < variants.length; vi++) {
        var tSel = variants[vi].t, aSel = variants[vi].a;
        if (!tSel || !aSel) continue;
        var matching = [];
        sibs.forEach(function (sib) {
          try {
            if (sib.querySelector(tSel) && sib.querySelector(aSel)) matching.push(sib);
          } catch (_) {}
        });
        if (matching.length >= 2) {
          best = { item: cur, items: matching, titleSel: tSel, answerSel: aSel, single: false };
          break;
        }
      }
      if (best) break;
    }
    if (!best) {
      // Single-item fallback: capture the picked block even when the page has
      // no detectable siblings. The toast reports the question count.
      var t0 = relSelector(item, qEl, false) || relSelector(item, qEl, true);
      var a0 = relSelector(item, aEl, false) || relSelector(item, aEl, true);
      if (!t0 || !a0) return { error: 'no-pattern', message: 'Could not build a selector for those picks. Try a different title/answer element.' };
      best = { item: item, items: [item], titleSel: t0, answerSel: a0, single: true };
    }
    var container = best.item.parentElement || best.item;
    var absSel = absSelector(container);
    var pageUrl = (function () { try { return location.href.split('#')[0].slice(0, 120); } catch (_) { return ''; } })();
    // When the repeated items are split by section headings, capture the
    // section the user picked plus its sibling sections of the same container,
    // so one pick completes the whole page. Without markers this reduces to
    // the old whole-block behavior.
    var runs = sectionRuns(container, best.items);
    var pickedRun = runs ? sectionRunFor(runs, best.item) : null;
    var sectionItems = pickedRun ? pickedRun.items : best.items;

    function runQuestions(runItems) {
      var qs = runItems.map(function (it, i) {
        var t = it.querySelector(best.titleSel);
        var a = it.querySelector(best.answerSel);
        return makeQuestion(t ? t.textContent : '', answerHtml(a), i);
      });
      var skippedN = qs.length - qs.filter(isUsableQuestion).length;
      qs = qs.filter(isUsableQuestion);
      qs.forEach(function (qq, i) { qq.sortOrder = i + 1; });
      return { questions: qs, skipped: skippedN };
    }
    function sectionName(run, runItems) {
      var n = run && run.marker ? run.marker : '';
      if (!n && run) n = headingText(container.parentElement, container);
      if (!n) n = blockName(runItems, container) || norm(document.title) || 'FAQ';
      return n;
    }

    var main = runQuestions(sectionItems);
    if (!main.questions.length) return { error: 'empty', message: 'No usable question found (empty title or answer).' };
    var name = sectionName(pickedRun, sectionItems);
    var groups = [{
      id: uid('g'),
      name: name,
      sourceHint: 'picker:' + absSel + (pickedRun ? '~s' + pickedRun.index : '') + '@' + name + '@' + pageUrl,
      questions: main.questions,
      skippedEmpty: main.skipped,
      picked: { title: best.titleSel, answer: best.answerSel, single: !!best.single || sectionItems.length === 1 }
    }];
    var count = main.questions.length;
    var skipped = main.skipped;
    if (pickedRun && runs.length > 1) {
      runs.forEach(function (run) {
        if (run === pickedRun) return;
        var rj = runQuestions(run.items);
        if (!rj.questions.length) { skipped += rj.skipped; return; }
        var n = sectionName(run, run.items);
        groups.push({
          id: uid('g'),
          name: n,
          sourceHint: 'picker:' + absSel + '~s' + run.index + '@' + n + '@' + pageUrl,
          questions: rj.questions,
          skippedEmpty: rj.skipped,
          picked: { title: best.titleSel, answer: best.answerSel, single: false }
        });
        count += rj.questions.length;
        skipped += rj.skipped;
      });
    }
    var single = groups.length === 1 && (!!best.single || sectionItems.length === 1);
    return {
      group: groups[0],
      groups: groups,
      count: count,
      skipped: skipped,
      single: single
    };
  }

  function pickerBar(text) {
    var bar = byId('q4faq-pickbar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'q4faq-pickbar';
      bar.className = 'q4faq-pickbar';
      bar.innerHTML =
        '<div class="q4faq-pickbar__t"><span class="q4faq-pickbar__dot"></span>FAQ element picker</div>' +
        '<div class="q4faq-pickbar__s"></div>' +
        '<div class="q4faq-pickbar__h">Hover to inspect · click to select · Backspace: retry title · Esc: cancel</div>' +
        '<div class="q4faq-pickbar__a"><button type="button" data-q4faq="cancel">Cancel</button></div>';
      (document.body || document.documentElement).appendChild(bar);
      bar.querySelector('[data-q4faq="cancel"]').addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        cancelPicker();
      }, true);
    }
    var sub = bar.querySelector('.q4faq-pickbar__s');
    if (sub) sub.textContent = text || '';
    return bar;
  }
  function removeBar() {
    var bar = byId('q4faq-pickbar');
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
  }
  function setPickMessage(msg) {
    if (pick.msg === msg) return;
    pick.msg = msg;
    pickerBar(msg);
  }
  function stopPickerListeners() {
    try { document.removeEventListener('mousemove', pick.onMove, true); } catch (_) {}
    try { window.removeEventListener('click', pick.onClick, true); } catch (_) {}
    try { window.removeEventListener('mousedown', pick.onGuard, true); } catch (_) {}
    try { window.removeEventListener('mouseup', pick.onGuard, true); } catch (_) {}
    try { window.removeEventListener('contextmenu', pick.onGuard, true); } catch (_) {}
    try { document.removeEventListener('keydown', pick.onKey, true); } catch (_) {}
    try { window.removeEventListener('scroll', pick.onScroll, true); } catch (_) {}
    try { window.removeEventListener('resize', pick.onScroll, true); } catch (_) {}
    pick.onMove = pick.onClick = pick.onGuard = pick.onKey = pick.onScroll = null;
  }
  function stopPicker() {
    stopPickerListeners();
    clearPickUI();
    pick.active = false;
    pick.step = null;
    pick.msg = null;
    pick.qEl = null;
    pick.aEl = null;
    pick.synthetic = false;
  }
  function cancelPicker() {
    if (!pick.active) return { cancelled: false };
    stopPicker();
    toast('FAQ picker cancelled.', 'warn');
    return { cancelled: true };
  }
  function isPicking() { return !!pick.active; }

  function finishPick(res) {
    var group = res.group;
    var groups = (res.groups && res.groups.length) ? res.groups : [group];
    var replaceSource = !!pick.replaceSource;
    stopPicker();
    var cap = {
      mode: 'picker',
      sourceUrl: pageUrlNow(),
      sourceTitle: pageTitleNow(),
      capturedAt: nowIso(),
      groups: groups
    };
    applyCapture(cap, { replaceSource: replaceSource }).then(function (r) {
      if (!r) return;
      if (r.requiresConfirmation) {
        pendingPick = { capture: cap, active: r.active, incoming: r.incoming, count: res.count };
        toast('Captured ' + res.count + ' question(s) in ' + groups.length + ' section(s) from ' +
          (r.incoming.host || 'this page') + '. Confirm in the Cola dock to switch sources.', 'warn');
        return;
      }
      var msg = 'Captured ' + res.count + ' question(s)';
      msg += groups.length > 1 ? ' in ' + groups.length + ' sections.' : ' in "' + group.name + '".';
      if (res.skipped) msg += ' ' + res.skipped + ' empty answer(s) skipped.';
      if (res.single) msg += ' Only one item was found — check the page or pick again to merge more items.';
      if (r.switched) msg += ' Previous capture kept in the source list.';
      toast(msg, res.single ? 'warn' : 'success');
    });
  }

  function startPicker(opts) {
    if (pick.active) return { active: true };
    pick.replaceSource = !!(opts && opts.replaceSource);
    pick.active = true;
    pick.step = 'title';
    pick.qEl = null;
    pick.aEl = null;
    pick.hover = null;
    pick.msg = null;
    pick.touched = [];
    pick.synthetic = false;
    ensurePickLayer();
    try { document.documentElement.classList.add('q4faq-picking'); } catch (_) {}

    pick.onMove = function (e) {
      var el = null;
      try { el = document.elementFromPoint(e.clientX, e.clientY); } catch (_) { el = e.target; }
      if (!el || el.nodeType !== 1 || isPickerUI(el)) return;
      highlight(el);
      setPickMessage(pick.step === 'title'
        ? 'Click the question TITLE (any item).'
        : 'Now click the ANSWER of that same item.');
    };
    pick.onClick = function (e) {
      if (pick.synthetic) return;
      var el = e.target;
      if (!el || el.nodeType !== 1 || isPickerUI(el)) return;
      e.preventDefault();
      e.stopPropagation();
      try { e.stopImmediatePropagation(); } catch (_) {}

      if (pick.step === 'title') {
        pick.qEl = el;
        pick.aEl = null;
        markPicked(el);
        pick.step = 'answer';
        var revealed = revealForPick(el);
        setPickMessage(revealed
          ? 'Question picked — the answer was expanded. Click its content now.'
          : 'Question picked. Click its answer (expand it first if it is collapsed).');
        highlight(el);
        return;
      }

      if (pick.qEl && (el === pick.qEl || pick.qEl.contains(el))) {
        setPickMessage('That is the title. Click the ANSWER content (a different element).');
        return;
      }
      var res = derivePickGroup(pick.qEl, el);
      if (!res || res.error) {
        setPickMessage((res && res.message) || 'Could not match a repeated pattern. Try the answer container, not a child.');
        return;
      }
      pick.aEl = el;
      markPicked(el);
      finishPick(res);
    };
    pick.onKey = function (e) {
      if (e.key === 'Escape' || e.keyCode === 27) {
        e.preventDefault();
        e.stopPropagation();
        cancelPicker();
        return;
      }
      if ((e.key === 'Backspace' || e.keyCode === 8) && pick.step === 'answer') {
        e.preventDefault();
        e.stopPropagation();
        unmarkPicked(pick.qEl);
        pick.qEl = null;
        pick.aEl = null;
        pick.step = 'title';
        setPickMessage('Click the question TITLE (any item).');
        return;
      }
      // Swallow typing/page shortcuts while picking; browser combos (Ctrl/
      // Cmd/Alt) still work.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      try { e.preventDefault(); } catch (_) {}
      try { e.stopPropagation(); } catch (_) {}
      try { e.stopImmediatePropagation(); } catch (_) {}
    };
    pick.onGuard = function (e) {
      if (pick.synthetic) return;
      if (isPickerUI(e.target)) return;
      try { e.preventDefault(); } catch (_) {}
      try { e.stopPropagation(); } catch (_) {}
      try { e.stopImmediatePropagation(); } catch (_) {}
    };
    pick.onScroll = function () {
      if (pick.hover) positionPickBox(pick.hover);
    };

    document.addEventListener('mousemove', pick.onMove, true);
    window.addEventListener('click', pick.onClick, true);
    window.addEventListener('mousedown', pick.onGuard, true);
    window.addEventListener('mouseup', pick.onGuard, true);
    window.addEventListener('contextmenu', pick.onGuard, true);
    document.addEventListener('keydown', pick.onKey, true);
    window.addEventListener('scroll', pick.onScroll, true);
    window.addEventListener('resize', pick.onScroll, true);
    setPickMessage('Click the question TITLE (any item).');
    return { active: true };
  }

  // ---------------------------------------------------------------- snapshot / selection
  function reconcileSelection(snap, sel) {
    var groups = (snap && snap.groups) || [];
    var ids = groups.map(function (g) { return g.id; });
    var next = sel
      ? {
          sourceId: (snap && snap.id) || sel.sourceId || null,
          groupIds: (sel.groupIds || []).slice(),
          names: Object.assign({}, sel.names || {}),
          mapping: Object.assign({}, sel.mapping || {}),
          clean: sel.clean !== false,
          snapshotAt: (snap && snap.capturedAt) || sel.snapshotAt || null,
          updatedAt: sel.updatedAt || nowIso()
        }
      : defaultSelection(snap);
    // A group is "known" when the selection already has a name entry or the id
    // was explicitly listed. New groups are selected by default; ids that no
    // longer exist in the snapshot are dropped.
    var known = {};
    Object.keys(next.names).forEach(function (id) { known[id] = true; });
    ((sel && sel.groupIds) || []).forEach(function (id) { known[id] = true; });
    next.groupIds = next.groupIds.filter(function (id) { return ids.indexOf(id) >= 0; });
    Object.keys(next.names).forEach(function (id) {
      if (ids.indexOf(id) < 0) { delete next.names[id]; delete known[id]; }
    });
    Object.keys(next.mapping).forEach(function (id) {
      if (ids.indexOf(id) < 0) delete next.mapping[id];
    });
    groups.forEach(function (g) {
      if (!next.names[g.id]) next.names[g.id] = g.name;
      if (!known[g.id]) next.groupIds.push(g.id);
    });
    next.sourceId = (snap && snap.id) || next.sourceId || null;
    return next;
  }
  function persistArchive(archive) {
    if (!archive || !archive.sources || !archive.sources.length) {
      return Promise.all([delStore(KEY_SNAPSHOT), delStore(KEY_SELECTION)]).then(function () { return null; });
    }
    archive.version = SNAPSHOT_VERSION;
    var src = activeSource(archive);
    if (!src) {
      return Promise.all([delStore(KEY_SNAPSHOT), delStore(KEY_SELECTION)]).then(function () { return null; });
    }
    archive.activeSourceId = src.id;
    src.selection = reconcileSelection(src, src.selection || null);
    return setStore(KEY_SNAPSHOT, archive)
      .then(function () { return setStore(KEY_SELECTION, src.selection); })
      .then(function () { return archive; });
  }
  function loadArchive() {
    return Promise.all([getStore(KEY_SNAPSHOT), getStore(KEY_SELECTION)]).then(function (r) {
      var raw = r[0], legacySelection = r[1];
      if (!raw || typeof raw !== 'object') return null;
      var archive = normalizeSnapshot(raw, legacySelection);
      if (!archive) return null;
      if (raw.version === SNAPSHOT_VERSION && Array.isArray(raw.sources)) return archive;
      // Persist the migration once, so source ids and selections stay stable.
      return persistArchive(archive).then(function () { return archive; });
    });
  }
  function getSnapshot() {
    return loadArchive().then(function (archive) { return snapshotView(archive); });
  }
  function saveSnapshot(snap, opts) {
    opts = opts || {};
    if (!snap) return Promise.resolve(null);
    // Full v3 archive (e.g. import): every source must keep its groups.
    if (Array.isArray(snap.sources) && !Array.isArray(snap.groups)) {
      var full = normalizeSnapshot(snap, null);
      if (!full) return persistArchive(null);
      full.sources.forEach(function (s) { recount(s); });
      return persistArchive(full).then(function () { return snapshotView(full); });
    }
    return loadArchive().then(function (archive) {
      archive = archive || emptyArchive();
      var url = stripHash(snap.sourceUrl || pageUrlNow());
      var key = snap.sourceKey || sourceKeyFromUrl(url);
      var previous = activeSource(archive);
      var src = findSourceByKey(archive, key);
      var isNew = !src;
      if (isNew) {
        src = newSource({
          id: snap.id,
          sourceKey: key,
          sourceUrl: url,
          sourceTitle: snap.sourceTitle,
          mode: snap.mode,
          capturedAt: snap.capturedAt,
          groups: snap.groups || [],
          warnings: snap.warnings,
          mixed: snap.mixed,
          selection: snap.selection || null
        });
        archive.sources.push(src);
      } else {
        if (Array.isArray(snap.groups)) src.groups = snap.groups;
        if (snap.sourceTitle) src.sourceTitle = snap.sourceTitle;
        if (snap.mode) src.mode = snap.mode;
        if (snap.mixed != null) src.mixed = !!snap.mixed;
        src.sourceUrl = url || src.sourceUrl;
        src.origin = sourceOriginFromUrl(src.sourceUrl);
        src.capturedAt = snap.capturedAt || nowIso();
        src.updatedAt = nowIso();
      }
      (src.groups || []).forEach(function (g) {
        if (!g) return;
        if (!g.sourceKey) g.sourceKey = src.key;
        if (!g.pageUrl) g.pageUrl = url || src.sourceUrl;
      });
      src.selection = reconcileSelection(src, snap.selection || src.selection || null);
      if (opts.activate !== false) {
        if (previous && previous.id !== src.id) archive.previousSourceId = previous.id;
        archive.activeSourceId = src.id;
      }
      recount(src);
      return persistArchive(archive).then(function () { return snapshotView(archive); });
    });
  }
  function clearSnapshot(opts) {
    opts = opts || {};
    if (opts.all) return persistArchive(null);
    return removeSource(opts.sourceId || null);
  }
  function clearAllSnapshots() { return persistArchive(null); }
  function defaultSelection(snap) {
    var sel = {
      sourceId: (snap && snap.id) || null,
      snapshotAt: (snap && snap.capturedAt) || null,
      updatedAt: nowIso(),
      groupIds: [],
      names: {},
      mapping: {},
      clean: true
    };
    (snap && snap.groups || []).forEach(function (g) {
      sel.groupIds.push(g.id);
      sel.names[g.id] = g.name;
    });
    return sel;
  }
  function getSelection() {
    return loadArchive().then(function (archive) {
      if (!archive) return getStore(KEY_SELECTION);
      var src = activeSource(archive);
      return src ? reconcileSelection(src, src.selection || null) : null;
    });
  }
  function setSelection(sel) {
    if (!sel) return Promise.resolve(null);
    return loadArchive().then(function (archive) {
      if (!archive || !activeSource(archive)) {
        sel.updatedAt = nowIso();
        return setStore(KEY_SELECTION, sel).then(function () { return sel; });
      }
      var src = activeSource(archive);
      var next = reconcileSelection(src, sel);
      src.selection = next;
      return persistArchive(archive).then(function () { return next; });
    });
  }
  function switchSource(id) {
    return loadArchive().then(function (archive) {
      if (!archive) return null;
      var src = findSourceById(archive, id);
      if (!src) throw new Error('FAQ source not found.');
      var current = activeSource(archive);
      if (current && current.id !== src.id) archive.previousSourceId = current.id;
      archive.activeSourceId = src.id;
      src.selection = reconcileSelection(src, src.selection || null);
      return persistArchive(archive).then(function () { return snapshotView(archive); });
    });
  }
  function removeSource(id) {
    return loadArchive().then(function (archive) {
      if (!archive) return null;
      var target = id ? findSourceById(archive, id) : activeSource(archive);
      if (!target) return snapshotView(archive);
      archive.sources = archive.sources.filter(function (s) { return s.id !== target.id; });
      if (archive.previousSourceId === target.id) archive.previousSourceId = null;
      if (archive.activeSourceId === target.id) {
        var next = archive.previousSourceId ? findSourceById(archive, archive.previousSourceId) : null;
        if (!next) next = archive.sources[archive.sources.length - 1] || null;
        archive.activeSourceId = next ? next.id : null;
        archive.previousSourceId = null;
      }
      if (!archive.sources.length) return persistArchive(null);
      return persistArchive(archive).then(function () { return snapshotView(archive); });
    });
  }
  function mergeCaptureIntoSource(src, cap) {
    var pageUrl = stripHash(cap.sourceUrl || '');
    var incoming = cap.groups || [];
    var groups = src.groups || [];
    if ((cap.mode || 'auto') === 'auto') {
      // Re-detect refreshes the auto groups of the same page. Auto groups from
      // other pages of the origin and manual picks are preserved.
      groups = groups.filter(function (g) {
        if (String(g.sourceHint || '').indexOf('picker:') === 0) return true;
        var gp = stripHash(g.pageUrl || '');
        return !!gp && gp !== pageUrl;
      });
    }
    incoming.forEach(function (g) {
      if (!g) return;
      g.sourceKey = src.key;
      if (!g.pageUrl) g.pageUrl = pageUrl;
      var at = -1;
      var gKey = sectionHintKey(g.sourceHint);
      groups.forEach(function (x, i) {
        if ((g.id && x.id === g.id) || (x.sourceHint && x.sourceHint === g.sourceHint)) at = i;
        else if (gKey && x.sourceHint && sectionHintKey(x.sourceHint) === gKey) at = i;
      });
      if (at >= 0) groups[at] = g; else groups.push(g);
    });
    src.groups = groups;
  }
  function applyCapture(cap, opts) {
    opts = opts || {};
    return loadArchive().then(function (archive) {
      var url = stripHash(cap.sourceUrl || pageUrlNow());
      var key = cap.sourceKey || sourceKeyFromUrl(url);
      var host = sourceHostFromKey(key);
      var active = archive && activeSource(archive);
      var existing = archive && findSourceByKey(archive, key);
      // A brand-new origin never replaces the current capture without an
      // explicit confirmation. Re-capturing an archived origin is safe: it
      // only activates that source again (nothing is lost).
      if (active && active.key !== key && !existing && !opts.replaceSource) {
        return {
          requiresConfirmation: true,
          active: sourceSummary(active),
          incoming: { key: key, host: host, url: url },
          archive: archive
        };
      }
      if (!archive) archive = emptyArchive();
      var src = existing;
      var switched = false;
      if (!src) {
        src = newSource({
          sourceKey: key,
          sourceUrl: url,
          sourceTitle: cap.sourceTitle,
          mode: cap.mode,
          capturedAt: cap.capturedAt,
          groups: []
        });
        archive.sources.push(src);
      }
      if (active && active.id !== src.id) {
        archive.previousSourceId = active.id;
        switched = true;
      }
      // A mixed legacy capture cannot be attributed group by group. A fresh
      // capture of its origin replaces it instead of inheriting stale groups.
      if (src.mixed) src.groups = [];
      mergeCaptureIntoSource(src, cap);
      src.sourceUrl = url || src.sourceUrl;
      src.origin = sourceOriginFromUrl(src.sourceUrl);
      if (cap.sourceTitle) src.sourceTitle = cap.sourceTitle;
      src.mode = cap.mode || src.mode || 'auto';
      src.capturedAt = cap.capturedAt || nowIso();
      src.updatedAt = nowIso();
      src.mixed = false;
      src.selection = reconcileSelection(src, src.selection || null);
      archive.activeSourceId = src.id;
      recount(src);
      return persistArchive(archive).then(function () {
        return {
          archive: archive,
          view: snapshotView(archive),
          source: sourceSummary(src),
          switched: switched,
          previousSourceId: archive.previousSourceId || null
        };
      });
    });
  }
  function getPendingPick() {
    if (!pendingPick) return null;
    return { active: pendingPick.active, incoming: pendingPick.incoming, count: pendingPick.count };
  }
  function applyPendingPick() {
    if (!pendingPick) return Promise.resolve(null);
    var cap = pendingPick.capture;
    pendingPick = null;
    return applyCapture(cap, { replaceSource: true });
  }
  function discardPendingPick() {
    pendingPick = null;
    return Promise.resolve(null);
  }
  function groupSelected(sel, gid) {
    if (!sel || !Array.isArray(sel.groupIds)) return true;
    return sel.groupIds.indexOf(gid) >= 0;
  }
  function selectionName(sel, g) {
    return norm((sel && sel.names && sel.names[g.id]) || '') || g.name;
  }

  // ---------------------------------------------------------------- plan (dry run)
  function findListByName(list, name) {
    var n = norm(name).toLowerCase();
    for (var i = 0; i < (list || []).length; i++) {
      if (norm(list[i].name).toLowerCase() === n) return list[i];
    }
    return null;
  }
  function buildPlan() {
    return loadArchive().then(function (archive) {
      var snap = archive && activeSource(archive);
      var sel = snap ? reconcileSelection(snap, snap.selection || null) : null;
      var plan = { lists: [], totals: { lists: 0, questions: 0, skipped: 0 } };
      if (!snap || !snap.groups || !snap.groups.length) {
        plan.error = 'No FAQ capture saved yet.';
        return plan;
      }
      plan.source = sourceSummary(snap);
      if (snap.mixed) {
        plan.error = 'This capture mixes origins. Clear it in the FAQ tab and capture the page again.';
        return plan;
      }
      var existing = findExistingLists();
      snap.groups.forEach(function (g) {
        if (!groupSelected(sel, g.id)) return;
        var name = selectionName(sel, g);
        var map = (sel && sel.mapping && sel.mapping[g.id]) || null;
        var action = 'create';
        var target = null;
        if (map && map !== 'new') {
          target = findListByName(existing, map);
          action = target ? 'append' : 'create';
        } else if (!map) {
          target = findListByName(existing, name);
          action = target ? 'append' : 'create';
        }
        plan.lists.push({
          groupId: g.id,
          name: action === 'append' ? target.name : name,
          action: action,
          targetName: target ? target.name : null,
          questions: (g.questions || []).length,
          mapped: !!(map && map !== 'new')
        });
        plan.totals.lists++;
        plan.totals.questions += (g.questions || []).length;
      });
      return plan;
    });
  }

  // ---------------------------------------------------------------- run state
  function getRun() { return getStore(KEY_RUN); }
  function getLast() { return getStore(KEY_LAST); }
  function saveRun(st) {
    st.updatedAt = nowIso();
    return setStore(KEY_RUN, st);
  }
  function sectionIdFromUrl() {
    try {
      var m = /[?&]SectionId=([^&]+)/i.exec(location.href);
      return m ? decodeURIComponent(m[1]) : null;
    } catch (_) { return null; }
  }

  async function startBuild(owner) {
    var archive = await loadArchive();
    var snap = archive && activeSource(archive);
    if (!snap || !snap.groups || !snap.groups.length) throw new Error('No FAQ capture saved. Capture a page first.');
    if (snap.mixed) throw new Error('This capture mixes origins. Clear it in the FAQ tab and capture the page again.');
    // Defensive re-count: fills htmlClean for snapshots that only carry
    // htmlRaw (imported/older captures) before anything is pushed to the CMS.
    recount(snap);
    var sel = reconcileSelection(snap, snap.selection || null);
    snap.selection = sel;
    await persistArchive(archive);
    if (!isFaqListPage()) throw new Error('Open the destination Faq List page first.');
    var active = await getRun();
    if (active && !active.finished && !active.cancelled) throw new Error('A FAQ run is already active. Cancel or finish it first.');
    var groups = (snap.groups || []).filter(function (g) { return groupSelected(sel, g.id) && (g.questions || []).length; });
    if (!groups.length) throw new Error('No FAQ lists selected (or they have no questions).');
    var queue = groups.map(function (g) {
      return {
        groupId: g.id,
        name: selectionName(sel, g),
        action: 'auto',
        mapping: (sel && sel.mapping && sel.mapping[g.id]) || null,
        editHref: null,
        existingName: null,
        questions: (g.questions || []).map(function (qq) {
          var clean = !sel || sel.clean !== false;
          return { title: qq.title, html: (clean ? (qq.htmlClean || qq.htmlRaw) : (qq.htmlRaw || qq.htmlClean)) || '' };
        }),
        missing: null,
        added: [],
        skipped: [],
        questionIndex: 0,
        status: 'pending',
        returned: false,
        warning: null,
        lastTitle: null,
        nameRetries: 0,
        saveRetries: 0,
        verifyFails: 0
      };
    });
    var st = {
      version: VERSION,
      startedAt: nowIso(),
      updatedAt: nowIso(),
      baseListUrl: (function () { try { return location.href; } catch (_) { return ''; } })(),
      sectionId: sectionIdFromUrl(),
      languageId: (function () {
        try {
          var s = langSelect();
          return s ? s.value : null;
        } catch (_) { return null; }
      })(),
      queue: queue,
      index: 0,
      phase: 'list-start',
      retries: 0,
      pagerWalk: null,
      cancelled: false,
      finished: false,
      done: [],
      errors: [],
      trace: []
    };
    tabBindRun(KEY_RUN, st, owner);
    trace(st, 'start: ' + queue.length + ' list(s) from ' + (snap.host || snap.sourceUrl || '?'));
    await saveRun(st);
    // Fire and forget: the first click navigates, so the response goes first.
    setTimeout(function () {
      resumeRun().catch(function (e) {
        try { toast('FAQ build failed: ' + String((e && e.message) || e), 'warn'); } catch (_) {}
        try { failOverlay(String((e && e.message) || e)); } catch (_) {}
      });
    }, 30);
    return { total: queue.length, queue: queue.map(function (x) { return { name: x.name, questions: x.questions.length }; }) };
  }

  async function cancelRun() {
    var st = await getRun();
    if (!st || st.finished) return { cancelled: false };
    st.cancelled = true;
    st.updatedAt = nowIso();
    await saveRun(st);
    try { hideOverlay(); } catch (_) {}
    return { cancelled: true };
  }

  async function claimRun(owner) {
    var st = await getRun();
    if (!st || st.finished || st.cancelled) return { claimed: false };
    tabAdoptRun(KEY_RUN, st, owner);
    await saveRun(st);
    return { claimed: true };
  }

  var driving = false;
  async function resumeRun() {
    var st = await getRun();
    if (!st || st.finished || st.cancelled) return { resumed: false, reason: 'no active run' };
    if (!tabOwnsRun(KEY_RUN, st)) return { resumed: false, reason: 'not owner tab' };
    if (driving) return { resumed: false, reason: 'already driving' };
    driving = true;
    try {
      updateOverlayFor(st);
      return await drive(st);
    } finally {
      driving = false;
    }
  }

  // ---------------------------------------------------------------- fingerprint / clicking
  function fingerprint() {
    var out = [];
    try { out.push(location.href); } catch (_) {}
    out.push(detectPage());
    var nf = nameField();
    if (nf) out.push('name=' + norm(nf.value).slice(0, 60));
    var qf = questionField();
    if (qf) out.push('q=' + norm(qf.value).slice(0, 60));
    out.push('rows=' + questionTitles().length);
    return out.join('|');
  }
  async function waitChange(before, ms) {
    var t0 = Date.now();
    // Full WebForms postbacks replace the whole document; a marker on
    // <html> disappears on the new document even when the URL and the DOM
    // text are identical (e.g. Save on the edit page). This is the primary
    // signal; readyState/URL/fingerprint cover partial updates.
    var marker = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    try { document.documentElement.setAttribute('data-q4faq-nav', marker); } catch (_) {}
    while (Date.now() - t0 < ms) {
      await sleep(200);
      try {
        if (document.readyState === 'loading') return true;
        if (!document.documentElement || document.documentElement.getAttribute('data-q4faq-nav') !== marker) return true;
        if (fingerprint() !== before) return true;
      } catch (_) { return true; }
    }
    return false;
  }
  function idSelector(el) {
    if (el && el.id) return '#' + cssEscape(el.id);
    return null;
  }
  function isJsAnchor(el) {
    return !!(el && el.tagName === 'A' && /^\s*javascript:/i.test(el.getAttribute('href') || ''));
  }
  async function clickControl(sel) {
    var el = q(sel);
    if (!el) return false;
    if (isJsAnchor(el)) {
      var idSel = idSelector(el);
      if (idSel) {
        var r = await mainCall('click', { selector: idSel });
        if (r && r.ok) return true;
      }
      var target = parsePostBackTarget(el.getAttribute('href'));
      if (target) {
        var r2 = await mainCall('postback', { target: target });
        if (r2 && r2.ok) return true;
      }
      // Last resort: fire the inline handlers + click from the isolated world.
      try { el.click(); return true; } catch (_) {}
      return false;
    }
    try { el.click(); return true; } catch (_) {}
    try {
      var r3 = await mainCall('click', { selector: idSelector(el) || sel });
      return !!(r3 && r3.ok);
    } catch (_) {}
    return false;
  }

  async function clickAndExpect(st, selector, nextPhase, opts) {
    opts = opts || {};
    var item = st.queue[st.index];
    var prevPhase = st.phase;
    var prevReturn = item ? !!item.returned : false;
    st.phase = nextPhase;
    if (item && opts.markReturn) item.returned = true;
    trace(st, 'click ' + selector + ' -> ' + nextPhase);
    await saveRun(st);
    var before = fingerprint();
    var ok = await clickControl(selector);
    if (!ok) {
      st.phase = prevPhase;
      if (item) item.returned = prevReturn;
      st.retries = (st.retries || 0) + 1;
      await saveRun(st);
      if (st.retries > 2) return { error: 'Could not click ' + selector };
      return { advanced: true };
    }
    var changed = await waitChange(before, NAV_WAIT_MS);
    if (!changed) {
      st.phase = prevPhase;
      if (item) item.returned = prevReturn;
      st.retries = (st.retries || 0) + 1;
      trace(st, 'no navigation after ' + selector + ' (retry ' + st.retries + ')');
      await saveRun(st);
      if (st.retries > 2) return { error: 'Postback did not navigate: ' + selector };
      return { advanced: true };
    }
    st.retries = 0;
    return { navigated: true };
  }

  function navigateTo(href) {
    try {
      // Test seam (test/faq-e2e.js): jsdom cannot navigate, so the harness
      // swaps the document itself. Never present on a real CMS page.
      if (window.__Q4FAQ_TEST__ && typeof window.__q4faqNavigate === 'function') {
        window.__q4faqNavigate(href);
        return;
      }
      window.location.href = href;
    } catch (_) {}
  }

  // ---------------------------------------------------------------- form filling
  function setInputValue(input, value) {
    if (!input) return false;
    try {
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.blur();
      return true;
    } catch (_) {
      try { input.value = value; return true; } catch (__) { return false; }
    }
  }
  function ensureActive() {
    var chk = activeChk();
    if (!chk) return;
    try {
      if (!chk.checked) {
        chk.click();
        if (!chk.checked) { chk.checked = true; }
        chk.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } catch (_) {}
  }
  function setLanguage(langId) {
    if (!langId) return;
    var sel = langSelect();
    if (!sel) return;
    var val = String(langId);
    if (String(sel.value) === val) return;
    var found = false;
    for (var i = 0; i < sel.options.length; i++) {
      if (String(sel.options[i].value) === val) { found = true; break; }
    }
    if (!found) return;
    try {
      sel.value = val;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (_) {}
  }

  async function waitEditorReady(id) {
    // Without the MAIN bridge we cannot reach $find; use the iframe/textarea
    // fallback immediately instead of polling for 10s.
    if (!window.Q4Cloner || typeof window.Q4Cloner._callMain !== 'function') return false;
    for (var i = 0; i < EDITOR_WAIT_TRIES; i++) {
      var r = await mainCall('faqeditor', { id: id, probe: true });
      if (r && r.found) return true;
      await sleep(250);
    }
    return false;
  }
  async function setEditorHtml(html) {
    var w = editorWrap();
    if (!w) return { ok: false, reason: 'editor not found' };
    var id = w.id;
    var ready = await waitEditorReady(id);
    var mode = null;
    if (ready) {
      var r = await mainCall('faqeditor', { id: id, html: html });
      if (r && r.ok) mode = r.mode || 'api';
    }
    if (!mode) {
      var ifr = q('iframe[id$="RADeditor1_contentIframe"]');
      try {
        if (ifr && ifr.contentDocument && ifr.contentDocument.body) {
          ifr.contentDocument.body.innerHTML = html;
          mode = 'iframe';
        }
      } catch (_) {}
    }
    var ta = q('textarea[id$="RADeditor1ContentHiddenTextarea"]') || q('textarea[name$="RADeditor1"]');
    if (ta) {
      try { ta.value = html; if (!mode) mode = 'textarea'; } catch (_) {}
    }
    return { ok: !!mode, mode: mode };
  }
  async function fillQuestion(qq) {
    setInputValue(questionField(), qq.title || '');
    var r = await setEditorHtml(qq.html || '');
    return r;
  }

  function computeMissing(item) {
    var pool = questionTitles();
    item.missing = [];
    item.skipped = [];
    (item.questions || []).forEach(function (qq) {
      var t = norm(qq.title);
      var at = pool.indexOf(t);
      if (at >= 0) {
        pool.splice(at, 1);
        item.skipped.push(qq.title);
      } else {
        item.missing.push(qq);
      }
    });
    return item.missing;
  }

  /** First source question not attempted yet, or -1. Index-based so that two
   *  source questions with the same title are both added. */
  function nextUnattempted(item) {
    var at = item.attemptedIdx || [];
    for (var i = 0; i < item.missing.length; i++) {
      if (at.indexOf(i) < 0) return i;
    }
    return -1;
  }

  // ---------------------------------------------------------------- pager walk
  function startPagerWalk(st, item, reason) {
    if (item._walked) return false;
    var targets = pagerTargets();
    if (!targets.length) { item._walked = true; return false; }
    st.pagerWalk = { reason: reason, targets: targets, idx: 0, visited: [] };
    return true;
  }
  async function doPagerWalk(st) {
    var w = st.pagerWalk;
    var item = st.queue[st.index];
    if (!w || !item) { st.pagerWalk = null; return { advanced: true }; }
    while (w.idx < w.targets.length && (w.visited || []).length < MAX_PAGER_HOPS) {
      var target = w.targets[w.idx++];
      if (w.visited.indexOf(target) >= 0) continue;
      w.visited.push(target);
      st.phase = 'list-walk';
      trace(st, 'pager walk -> ' + target);
      await saveRun(st);
      var r = await mainCall('postback', { target: target });
      if (r && r.ok) return { navigated: true };
      // Fallback when the MAIN bridge is unavailable (offline lab / bridge
      // blocked): click the matching pager link from this world.
      var link = qa('tr.DataGridPager a').filter(function (a) {
        return parsePostBackTarget(a.getAttribute('href')) === target;
      })[0];
      if (link) {
        try { link.click(); return { navigated: true }; } catch (_) {}
      }
      break;
    }
    // exhausted
    item._walked = true;
    st.pagerWalk = null;
    st.phase = 'list-start';
    await saveRun(st);
    return { advanced: true };
  }

  // ---------------------------------------------------------------- run steps
  function mismatch(st, page, expected) {
    trace(st, 'waiting: expected ' + expected + ' page, got ' + page);
    return { waiting: true, reason: 'Expected the ' + expected + ' page, got ' + page + '.' };
  }

  function resolveAction(st, item) {
    if (item.mapping === 'new') { item.action = 'create'; return 'create'; }
    if (typeof item.mapping === 'string' && item.mapping) {
      var row = findRowByName(item.mapping);
      if (row) {
        item.action = 'append';
        item.editHref = rowHref(row);
        item.existingName = rowName(row);
        return 'append';
      }
      if (startPagerWalk(st, item, 'mapping')) return 'walk';
      item.action = 'create';
      item.warning = 'Mapped list "' + item.mapping + '" was not found; creating "' + item.name + '".';
      return 'create';
    }
    var row2 = findRowByName(item.name);
    if (row2) {
      item.action = 'append';
      item.editHref = rowHref(row2);
      item.existingName = rowName(row2);
      return 'append';
    }
    if (startPagerWalk(st, item, 'name')) return 'walk';
    item.action = 'create';
    return 'create';
  }

  async function stepListStart(st, page) {
    if (page !== 'list') return mismatch(st, page, 'list');
    var item = st.queue[st.index];
    if (!item) return finishRun(st);
    if (item.returned) {
      item.returned = false;
      item.status = 'done';
      var lookup = (item.action === 'append' && item.existingName) ? item.existingName : item.name;
      var row = findRowByName(lookup);
      if (row) {
        item.verified = true;
        trace(st, 'verified on grid: ' + lookup);
      } else if (item.action === 'create') {
        item.warning = item.warning || ('Created, but the row is not visible on this grid page.');
        trace(st, 'warning: ' + item.warning);
      }
      st.done.push({
        groupId: item.groupId,
        name: item.name,
        action: item.action,
        added: (item.added || []).length,
        skipped: (item.skipped || []).length,
        warning: item.warning || null
      });
      st.index++;
      st.pagerWalk = null;
      st.retries = 0;
      updateOverlayFor(st);
      await saveRun(st);
      return { advanced: true };
    }
    if (!item.action || item.action === 'auto') {
      var res = resolveAction(st, item);
      if (res === 'walk') { await saveRun(st); return await doPagerWalk(st); }
      await saveRun(st);
    }
    if (item.action === 'append') {
      if (!item.editHref) {
        item.action = 'auto';
        item._walked = false;
        return { advanced: true };
      }
      st.phase = 'edit-add';
      trace(st, 'open existing list: ' + (item.existingName || item.name));
      await saveRun(st);
      navigateTo(item.editHref);
      return { navigated: true };
    }
    if (item.action === 'create') {
      st.phase = 'list-create';
      await saveRun(st);
      return await clickAndExpect(st, 'input[type="submit"][id$="_btnAddNew_submitButton"]', 'edit-name');
    }
    return { waiting: true, reason: 'Unresolved action for ' + item.name };
  }

  async function stepListCreate(st, page) {
    if (page !== 'list') return mismatch(st, page, 'list');
    return await clickAndExpect(st, 'input[type="submit"][id$="_btnAddNew_submitButton"]', 'edit-name');
  }

  async function stepListWalk(st, page) {
    if (page !== 'list') return mismatch(st, page, 'list');
    var item = st.queue[st.index];
    if (!item) { st.pagerWalk = null; st.phase = 'list-start'; return { advanced: true }; }
    var name = (item.mapping && item.mapping !== 'new') ? item.mapping : item.name;
    var row = findRowByName(name);
    if (row) {
      item.action = 'append';
      item.editHref = rowHref(row);
      item.existingName = rowName(row);
      st.pagerWalk = null;
      st.phase = 'list-start';
      await saveRun(st);
      return { advanced: true };
    }
    return await doPagerWalk(st);
  }

  async function stepEditName(st, page) {
    if (page !== 'edit' && page !== 'new') return mismatch(st, page, 'edit');
    var item = st.queue[st.index];
    setInputValue(nameField(), item.name);
    ensureActive();
    setLanguage(st.languageId);
    await sleep(150);
    trace(st, 'set list name: ' + item.name);
    return await clickAndExpect(st, 'a[id$="_ctl00_btnSave"]', 'after-name-save');
  }

  async function stepAfterNameSave(st, page) {
    var item = st.queue[st.index];
    if (!item) return finishRun(st);
    if (page === 'edit') {
      st.phase = 'edit-add';
      trace(st, 'list saved (edit page): ' + item.name);
      await saveRun(st);
      return { advanced: true };
    }
    if (page === 'new') {
      item.nameRetries = (item.nameRetries || 0) + 1;
      if (item.nameRetries > 1) return { error: 'Could not save the new list name: ' + item.name };
      st.phase = 'edit-name';
      await saveRun(st);
      return { advanced: true };
    }
    if (page === 'list') {
      var row = findRowByName(item.name);
      if (row) {
        item.action = 'append';
        item.editHref = rowHref(row);
        item.existingName = rowName(row);
        st.phase = 'edit-add';
        trace(st, 'list saved (back on grid), opening editor: ' + item.name);
        await saveRun(st);
        navigateTo(item.editHref);
        return { navigated: true };
      }
      return { waiting: true, reason: 'New list saved but not found in the grid: ' + item.name };
    }
    return mismatch(st, page, 'edit');
  }

  async function stepEditAdd(st, page) {
    if (page !== 'edit' && page !== 'new') return mismatch(st, page, 'edit');
    var item = st.queue[st.index];
    if (!item) return finishRun(st);
    if (page === 'new') {
      st.phase = 'edit-name';
      await saveRun(st);
      return { advanced: true };
    }
    if (!item.missing) {
      computeMissing(item);
      trace(st, 'missing on "' + item.name + '": ' + item.missing.length + ' of ' + item.questions.length +
        (item.skipped.length ? ' (' + item.skipped.length + ' already present)' : ''));
    }
    if (!item.missing.length) {
      return await clickAndExpect(st, 'a[id$="_ctl00_btnBack"]', 'list-start', { markReturn: true });
    }
    // CMS "between questions" throttle (default 1200 ms). Only after the first
    // question of the list; the very first Add New runs immediately.
    if ((item.attemptedIdx || []).length) await sleep(QUESTION_GAP_MS);
    return await clickAndExpect(st, 'input[type="submit"][id$="_btnAddNew_submitButton"]', 'question-fill');
  }

  async function stepQuestionFill(st, page) {
    if (page !== 'question') return mismatch(st, page, 'question');
    var item = st.queue[st.index];
    if (!item) return finishRun(st);
    if (!item.missing) computeMissing(item);
    var qq = item.missing[item.questionIndex];
    if (!qq) {
      st.phase = 'after-question-save';
      await saveRun(st);
      return { advanced: true };
    }
    var r = await fillQuestion(qq);
    trace(st, 'fill question ' + (item.questionIndex + 1) + '/' + item.missing.length + ': ' + qq.title.slice(0, 80) + ' [editor:' + ((r && r.mode) || 'none') + ']');
    if (!r || !r.ok) return { error: 'Could not fill the answer editor for: ' + qq.title };
    item.attemptedIdx = item.attemptedIdx || [];
    if (item.attemptedIdx.indexOf(item.questionIndex) < 0) item.attemptedIdx.push(item.questionIndex);
    item.lastTitle = qq.title;
    await sleep(150);
    return await clickAndExpect(st, 'input[type="submit"][id$="_btnSave"]', 'after-question-save');
  }

  function questionSaveLooksDone(item) {
    var vs = validationSummary();
    if (vs && isVisible(vs) && norm(vs.textContent)) return false;
    return true;
  }

  async function stepAfterQuestionSave(st, page) {
    var item = st.queue[st.index];
    if (!item) return finishRun(st);
    if (page === 'edit') {
      st.phase = 'edit-verify';
      await saveRun(st);
      return { advanced: true };
    }
    if (page === 'question') {
      if (!questionSaveLooksDone(item)) {
        item.saveRetries = (item.saveRetries || 0) + 1;
        if (item.saveRetries > 1) return { error: 'Question save was rejected: ' + (item.lastTitle || '') };
        st.phase = 'question-fill';
        await saveRun(st);
        return { advanced: true };
      }
      item.saveRetries = 0;
      var next = nextUnattempted(item);
      updateOverlayFor(st);
      if (next >= 0) {
        item.questionIndex = next;
        // Stay-on-question-page path: the next question is filled on this same
        // page, so apply the between-questions throttle here.
        await sleep(QUESTION_GAP_MS);
        st.phase = 'question-fill';
        await saveRun(st);
        return { advanced: true };
      }
      return await clickAndExpect(st, 'input[type="submit"][id$="_btnBack"]', 'edit-verify');
    }
    return mismatch(st, page, 'question');
  }

  async function stepEditVerify(st, page) {
    if (page !== 'edit' && page !== 'new') return mismatch(st, page, 'edit');
    var item = st.queue[st.index];
    if (!item) return finishRun(st);
    var titles = questionTitles();
    // Verify every question attempted for this list, not just the last one: a
    // silent save failure on an earlier question must not hide behind a later
    // success. (The edit grid shows all questions of the list.)
    var attemptedIdx = (item.attemptedIdx || []).slice();
    if (!attemptedIdx.length && item.lastTitle) {
      for (var k = 0; k < item.missing.length; k++) {
        if (norm(item.missing[k].title) === norm(item.lastTitle)) { attemptedIdx = [k]; break; }
      }
    }
    var abandoned = item.abandonedIdx || [];
    var absent = attemptedIdx.filter(function (i) {
      if (abandoned.indexOf(i) >= 0) return false;
      var qq = item.missing[i];
      return !qq || titles.indexOf(norm(qq.title)) < 0;
    });
    if (absent.length) {
      var first = absent[0];
      item.verifyFails = (item.verifyFails || 0) + 1;
      if (first >= 0 && item.verifyFails <= 2) {
        item.questionIndex = first;
        item.lastTitle = item.missing[first].title;
        trace(st, 'verify failed for "' + item.lastTitle.slice(0, 60) + '", re-adding (' + item.verifyFails + '/2)');
        st.phase = 'edit-add';
        await saveRun(st);
        return { advanced: true };
      }
      var badTitle = (item.missing[first] && item.missing[first].title) || ('#' + first);
      trace(st, 'ERROR: question not verified: ' + badTitle.slice(0, 60));
      st.errors.push({ groupId: item.groupId, name: item.name, message: 'Question not verified: ' + badTitle });
      item.warning = item.warning || ('Question not verified: ' + badTitle);
      // Keep it in attemptedIdx (so it is not retried) and remember that it was
      // abandoned; re-enter this step to verify the remaining questions.
      item.abandonedIdx = (item.abandonedIdx || []).concat([first]);
      await saveRun(st);
      return { advanced: true };
    }
    item.verifyFails = 0;
    attemptedIdx.forEach(function (i) {
      if ((item.abandonedIdx || []).indexOf(i) >= 0) return;
      var qq = item.missing[i];
      if (qq && item.added.indexOf(qq.title) < 0) item.added.push(qq.title);
    });
    // Next un-attempted question (source order; handles duplicate titles).
    var next = nextUnattempted(item);
    if (next >= 0) {
      item.questionIndex = next;
      st.phase = 'edit-add';
      await saveRun(st);
      return { advanced: true };
    }
    item.questionIndex = item.missing.length;
    st.phase = 'edit-save';
    await saveRun(st);
    return { advanced: true };
  }

  async function stepEditSave(st, page) {
    if (page !== 'edit' && page !== 'new') return mismatch(st, page, 'edit');
    return await clickAndExpect(st, 'a[id$="_ctl00_btnSave"]', 'edit-back');
  }

  async function stepEditBack(st, page) {
    if (page === 'list') {
      // The final Save already returned to the grid (some CMS versions redirect
      // instead of reloading the editor). Treat Back as done.
      var item = st.queue[st.index];
      if (item) item.returned = true;
      st.phase = 'list-start';
      trace(st, 'already back on the grid after Save');
      await saveRun(st);
      return { advanced: true };
    }
    if (page !== 'edit' && page !== 'new') return mismatch(st, page, 'edit');
    return await clickAndExpect(st, 'a[id$="_ctl00_btnBack"]', 'list-start', { markReturn: true });
  }

  async function step(st, page) {
    switch (st.phase) {
      case 'list-start': return await stepListStart(st, page);
      case 'list-create': return await stepListCreate(st, page);
      case 'list-walk': return await stepListWalk(st, page);
      case 'edit-name': return await stepEditName(st, page);
      case 'after-name-save': return await stepAfterNameSave(st, page);
      case 'edit-add': return await stepEditAdd(st, page);
      case 'question-fill': return await stepQuestionFill(st, page);
      case 'after-question-save': return await stepAfterQuestionSave(st, page);
      case 'edit-verify': return await stepEditVerify(st, page);
      case 'edit-save': return await stepEditSave(st, page);
      case 'edit-back': return await stepEditBack(st, page);
      default: return { waiting: true, reason: 'Unknown phase ' + st.phase };
    }
  }

  async function drive(st) {
    for (var guard = 0; guard < MAX_STEPS; guard++) {
      if (st.finished || st.cancelled) break;
      var page = detectPage();
      var r;
      try {
        r = await step(st, page);
      } catch (e) {
        r = { error: String((e && e.message) || e) };
      }
      if (r && r.error) {
        var item = st.queue[st.index];
        trace(st, 'ERROR: ' + r.error);
        st.errors.push({ groupId: item ? item.groupId : null, name: item ? item.name : null, message: r.error });
        if (item) { item.status = 'error'; item.returned = false; }
        st.index++;
        st.phase = 'list-start';
        st.pagerWalk = null;
        st.retries = 0;
        await saveRun(st);
        updateOverlayFor(st);
        if (st.index >= st.queue.length) { await finishRun(st); return { resumed: true, finished: true }; }
        if (page === 'list') continue;
        if (page === 'edit' || page === 'new') {
          var r2 = await clickAndExpect(st, 'a[id$="_ctl00_btnBack"]', 'list-start');
          if (r2 && r2.navigated) return { resumed: true, navigated: true };
          continue;
        }
        if (page === 'question') {
          var r3 = await clickAndExpect(st, 'input[type="submit"][id$="_btnBack"]', 'list-start');
          if (r3 && r3.navigated) return { resumed: true, navigated: true };
          continue;
        }
        return { resumed: true, waiting: true, reason: r.error };
      }
      if (!r || r.advanced) { await saveRun(st); continue; }
      if (r.waiting) { await saveRun(st); return { resumed: true, waiting: true, reason: r.reason || '' }; }
      if (r.navigated) return { resumed: true, navigated: true };
      if (r.finished) return { resumed: true, finished: true };
      break;
    }
    await saveRun(st);
    return { resumed: true, finished: !!st.finished, waiting: !st.finished };
  }

  async function finishRun(st) {
    st.finished = true;
    st.phase = 'done';
    await saveRun(st);
    var added = 0, skipped = 0;
    (st.done || []).forEach(function (d) { added += d.added || 0; skipped += d.skipped || 0; });
    var summary = {
      at: nowIso(),
      total: st.queue.length,
      lists: (st.done || []).length,
      added: added,
      skipped: skipped,
      errors: (st.errors || []).length,
      warnings: (st.done || []).filter(function (d) { return d.warning; }).length,
      source: st.baseListUrl
    };
    await setStore(KEY_LAST, summary);
    tabReleaseRun(KEY_RUN);
    try {
      completeOverlay({
        title: 'FAQ build finished',
        lines: [
          summary.lists + ' of ' + summary.total + ' list(s) processed',
          summary.added + ' question(s) added' + (summary.skipped ? ', ' + summary.skipped + ' already present' : ''),
          summary.errors ? summary.errors + ' error(s) — check the FAQ tab' : 'No errors',
          'Items are saved but stay In Progress (nothing was submitted or published).'
        ]
      });
    } catch (_) {}
    toast('FAQ build finished: ' + summary.added + ' question(s) added in ' + summary.lists + ' list(s).' +
      (summary.errors ? ' ' + summary.errors + ' error(s).' : ''), summary.errors ? 'warn' : 'success');
    return { finished: true, summary: summary };
  }

  // ---------------------------------------------------------------- overlay
  var overlay = { root: null, spinAnim: null };
  function ensureOverlay() {
    if (overlay.root && document.body.contains(overlay.root)) return overlay.root;
    var root = document.createElement('div');
    root.className = 'q4-cloner-overlay';
    root.innerHTML =
      '<div class="q4-cloner-overlay-card" role="dialog" aria-modal="true" aria-live="polite">' +
        '<div class="q4-cloner-overlay-spinner" aria-hidden="true"></div>' +
        '<div class="q4-cloner-overlay-icon" aria-hidden="true"></div>' +
        '<div class="q4-cloner-overlay-title"></div>' +
        '<div class="q4-cloner-overlay-sub"></div>' +
        '<div class="q4-cloner-overlay-actions"></div>' +
      '</div>';
    (document.body || document.documentElement).appendChild(root);
    overlay.root = root;
    try {
      var sp = root.querySelector('.q4-cloner-overlay-spinner');
      if (sp && typeof sp.animate === 'function') {
        overlay.spinAnim = sp.animate(
          [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
          { duration: 800, iterations: Infinity, easing: 'linear' }
        );
      }
    } catch (_) {}
    return root;
  }
  function hideOverlay() {
    try { if (overlay.spinAnim) { overlay.spinAnim.cancel(); overlay.spinAnim = null; } } catch (_) {}
    if (overlay.root && overlay.root.parentNode) overlay.root.parentNode.removeChild(overlay.root);
    overlay.root = null;
  }
  function showOverlay(title, sub) {
    var root = ensureOverlay();
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.remove('is-done', 'is-error');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = '';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '';
    root.querySelector('.q4-cloner-overlay-title').textContent = title || 'Working. Please wait…';
    root.querySelector('.q4-cloner-overlay-sub').textContent = sub || '';
    var actions = root.querySelector('.q4-cloner-overlay-actions');
    actions.innerHTML = '';
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'q4-cloner-overlay-btn';
    cancel.textContent = 'Cancel run';
    cancel.addEventListener('click', function () {
      cancel.disabled = true;
      cancel.textContent = 'Cancelling…';
      cancelRun().then(function () {
        hideOverlay();
        toast('FAQ run cancelled. Progress so far is kept.', 'success');
      }, function (e) {
        hideOverlay();
        toast('Cancel failed: ' + String((e && e.message) || e), 'warn');
      });
    });
    actions.appendChild(cancel);
  }
  function updateOverlayFor(st) {
    if (!st || st.finished || st.cancelled) return;
    var item = st.queue && st.queue[st.index];
    var doneCount = (st.done || []).length;
    var total = (st.queue || []).length;
    var qDone = item ? (item.questionIndex || 0) : 0;
    var qTotal = item ? ((item.missing && item.missing.length) || (item.questions || []).length) : 0;
    var sub = doneCount + ' of ' + total + ' list(s) done';
    if (item) sub += ' · ' + item.name + (qTotal ? ' (' + qDone + '/' + qTotal + ' questions)' : '');
    showOverlay('Cloning FAQ lists…', sub);
  }
  function completeOverlay(opts) {
    opts = opts || {};
    var root = ensureOverlay();
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.add('is-done');
    card.classList.remove('is-error');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = 'none';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '✓';
    root.querySelector('.q4-cloner-overlay-title').textContent = opts.title || 'Done!';
    root.querySelector('.q4-cloner-overlay-sub').textContent = (opts.lines || []).join('\n');
    var actions = root.querySelector('.q4-cloner-overlay-actions');
    actions.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'q4-cloner-overlay-btn';
    btn.textContent = 'Close';
    btn.addEventListener('click', hideOverlay);
    actions.appendChild(btn);
  }
  function failOverlay(message) {
    var root = ensureOverlay();
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.add('is-error');
    card.classList.remove('is-done');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = 'none';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '✕';
    root.querySelector('.q4-cloner-overlay-title').textContent = 'FAQ build failed';
    root.querySelector('.q4-cloner-overlay-sub').textContent = String(message || 'Unknown error');
    var actions = root.querySelector('.q4-cloner-overlay-actions');
    actions.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'q4-cloner-overlay-btn';
    btn.textContent = 'Close';
    btn.addEventListener('click', hideOverlay);
    actions.appendChild(btn);
  }

  // ---------------------------------------------------------------- public API
  if (typeof window !== 'undefined') {
    window.Q4Faq = {
      VERSION: VERSION,
      // detection
      isFaqListPage: isFaqListPage,
      isFaqEditPage: isFaqEditPage,
      isFaqNewPage: isFaqNewPage,
      isFaqQuestionPage: isFaqQuestionPage,
      isCmsFaqPage: isCmsFaqPage,
      detectPage: detectPage,
      // capture
      detectOriginGroups: detectOriginGroups,
      expandAll: expandAll,
      startPicker: startPicker,
      cancelPicker: cancelPicker,
      isPicking: isPicking,
      // source identity / archive
      sourceKey: sourceKeyFromUrl,
      sourceInfo: sourceInfo,
      sourceHost: sourceHostFromKey,
      getPageInfo: getPageInfo,
      activeSource: function () { return getSnapshot().then(function (view) { return view ? sourceSummary(view) : null; }); },
      getSources: function () { return getSnapshot().then(function (view) { return (view && view.sources) || []; }); },
      switchSource: switchSource,
      removeSource: removeSource,
      applyCapture: applyCapture,
      getPendingPick: getPendingPick,
      applyPendingPick: applyPendingPick,
      discardPendingPick: discardPendingPick,
      // snapshot / selection
      getSnapshot: getSnapshot,
      saveSnapshot: saveSnapshot,
      clearSnapshot: clearSnapshot,
      clearAllSnapshots: clearAllSnapshots,
      getSelection: getSelection,
      setSelection: setSelection,
      defaultSelection: defaultSelection,
      normalizeSnapshot: normalizeSnapshot,
      // build
      findExistingLists: findExistingLists,
      findRowByName: findRowByName,
      questionTitles: questionTitles,
      buildPlan: buildPlan,
      startBuild: startBuild,
      resumeRun: resumeRun,
      cancelRun: cancelRun,
      claimRun: claimRun,
      getRun: getRun,
      getLast: getLast,
      // overlay
      showOverlay: showOverlay,
      hideOverlay: hideOverlay,
      // test helpers
      _cleanHtml: cleanHtml,
      _norm: norm,
      _parsePostBackTarget: parsePostBackTarget
    };
  }

  // ---------------------------------------------------------------- lite bridge
  // The toolbar icon injects only the FAQ bundle on non-Q4 origin pages, where
  // content.js is absent. Provide the FAQ_* message contract here so the dock
  // (and the detached cockpit bound to this tab) can drive capture in place.
  function installLiteFaqBridge() {
    if (typeof window === 'undefined') return;
    if (window.Q4Cloner) return; // full content.js router already present
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.onMessage) return;
    chrome.runtime.onMessage.addListener(function (req, sender, sendResponse) {
      if (!req || typeof req.action !== 'string' || req.action.indexOf('FAQ_') !== 0) return;
      function respond(p, map) {
        p.then(function (r) { sendResponse(map ? map(r) : { success: true, result: r }); })
          .catch(function (e) { sendResponse({ success: false, error: String((e && e.message) || e) }); });
      }
      try {
        switch (req.action) {
          case 'FAQ_PING':
            sendResponse({
              success: true,
              isFaqListPage: !!isFaqListPage(),
              isFaqEditPage: !!isFaqEditPage(),
              isFaqNewPage: !!isFaqNewPage(),
              isFaqQuestionPage: !!isFaqQuestionPage(),
              isCmsFaqPage: !!isCmsFaqPage()
            });
            return;
          case 'FAQ_PAGE_INFO':
            sendResponse({ success: true, result: getPageInfo() });
            return;
          case 'FAQ_SNAPSHOT':
            respond(getSnapshot());
            return true;
          case 'FAQ_SELECTION_GET':
            respond(getSelection());
            return true;
          case 'FAQ_SELECTION_SET':
            respond(setSelection(req.selection || null));
            return true;
          case 'FAQ_CAPTURE_APPLY':
            respond(applyCapture(req.capture || {}, req.opts || {}));
            return true;
          case 'FAQ_SOURCE_SWITCH':
            respond(switchSource(req.id));
            return true;
          case 'FAQ_SOURCE_REMOVE':
            respond(removeSource(req.id || null));
            return true;
          case 'FAQ_CLEAR':
            respond(clearSnapshot(req.opts || {}));
            return true;
          case 'FAQ_PENDING_GET':
            sendResponse({ success: true, result: getPendingPick() });
            return;
          case 'FAQ_PENDING_APPLY':
            respond(applyPendingPick());
            return true;
          case 'FAQ_PENDING_DISCARD':
            respond(discardPendingPick());
            return true;
          case 'FAQ_DETECT':
            sendResponse({ success: true, result: detectOriginGroups() });
            return;
          case 'FAQ_EXPAND_ALL':
            respond(expandAll(), function () { return { success: true }; });
            return true;
          case 'FAQ_PICK_START':
            sendResponse({ success: true, result: startPicker() });
            return;
          case 'FAQ_PICK_CANCEL':
            sendResponse({ success: true, result: cancelPicker() });
            return;
          case 'FAQ_PICK_STATE':
            sendResponse({ success: true, picking: isPicking() });
            return;
          case 'FAQ_FIND_LISTS':
            sendResponse({ success: true, lists: findExistingLists() });
            return;
          case 'FAQ_PLAN':
            respond(buildPlan(), function (plan) { return { success: true, plan: plan }; });
            return true;
          case 'FAQ_BUILD_START':
            respond(startBuild(req.owner || null), function (r) { return { success: true, total: r.total, queue: r.queue }; });
            return true;
          case 'FAQ_RESUME':
            respond(resumeRun());
            return true;
          case 'FAQ_CANCEL':
            respond(cancelRun());
            return true;
          case 'FAQ_CLAIM':
            respond(claimRun(req.owner || null).then(function () { return resumeRun(); }));
            return true;
        }
      } catch (e) {
        try { sendResponse({ success: false, error: String((e && e.message) || e) }); } catch (_) {}
      }
    });
  }
  installLiteFaqBridge();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      VERSION: VERSION,
      norm: norm,
      cleanHtml: cleanHtml,
      parsePostBackTarget: parsePostBackTarget
    };
  }

  // ---------------------------------------------------------------- self boot
  // Sole owner of resume. Only CMS FAQ pages auto-resume; other pages (e.g.
  // the origin site) just keep the state until the user comes back.
  if (typeof document !== 'undefined') {
    try {
      clog('boot', (function () { try { return location.href.slice(0, 120); } catch (_) { return '?'; } })());
      if (isCmsFaqPage()) {
        getRun().then(function (st) {
          if (st && !st.finished && !st.cancelled && tabOwnsRun(KEY_RUN, st)) {
            resumeRun().catch(function (e) {
              try { failOverlay(String((e && e.message) || e)); } catch (_) {}
            });
          }
        });
      }
    } catch (_) {}
  }
})();
