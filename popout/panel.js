/**
 * Cola - detached host (v0.13.11)
 * Loads the same dock UI (scripts/dock.js) inside an extension window and binds
 * it to one CMS tab over the content-script message channel. Every engine module
 * the dock expects (Q4Cloner / Q4Page / Q4Person / Q4Branding / Q4BulkInact) is
 * re-exposed here as an async message proxy, so dock.js runs unmodified and the
 * engine stays untouched.
 */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var tabParam = params.get('tab');
  var tabId = (tabParam != null && /^\d+$/.test(tabParam)) ? Number(tabParam) : null;

  function send(action, extra) {
    return new Promise(function (resolve) {
      if (tabId == null) return resolve(null);
      try {
        chrome.tabs.sendMessage(tabId, Object.assign({ action: action }, extra || {}), function (r) {
          if (chrome.runtime.lastError) return resolve(null);
          resolve(r == null ? null : r);
        });
      } catch (_) { resolve(null); }
    });
  }
  function ok(r, fallback) {
    if (!r || !r.success) throw new Error((r && r.error) || fallback || 'Action failed.');
    return r;
  }
  function storeGet(keys) {
    return new Promise(function (res) { try { chrome.storage.local.get(keys, function (r) { res(r || {}); }); } catch (_) { res({}); } });
  }
  function storeSet(obj) {
    return new Promise(function (res) { try { chrome.storage.local.set(obj, res); } catch (_) { res(); } });
  }

  // The dock reports through Q4Cloner.showToast; render it inside this window.
  function showToast(message, type) {
    try {
      var host = document.getElementById('cola-host-toast');
      if (!host) {
        host = document.createElement('div');
        host.id = 'cola-host-toast';
        host.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483000;' +
          'display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;' +
          'font:600 12px/1.4 -apple-system,Segoe UI,Roboto,sans-serif';
        document.body.appendChild(host);
      }
      var color = type === 'warn' ? '#fbbf24' : type === 'info' ? '#67e8f9' : '#4ade80';
      var t = document.createElement('div');
      t.style.cssText = 'max-width:80vw;padding:8px 14px;border-radius:999px;background:#211f26;color:#e6e0e9;' +
        'border:1px solid ' + color + ';box-shadow:0 8px 24px rgba(0,0,0,.4)';
      t.textContent = (type === 'warn' ? '\u26A0 ' : '\u2713 ') + message;
      host.appendChild(t);
      setTimeout(function () { t.remove(); }, 3600);
    } catch (_) {}
  }

  // Mirror the engine's history write (shared chrome.storage).
  async function saveToHistory(moduleData) {
    try {
      var r = await storeGet(['q4_copy_history']);
      var history = r.q4_copy_history || [];
      var md = moduleData || {};
      var title = (md.topLevel && (md.topLevel.title || (md.topLevel.definition && md.topLevel.definition.text))) || 'Module';
      var newItem = {
        id: Date.now().toString(),
        title: title,
        definition: (md.topLevel && md.topLevel.definition && md.topLevel.definition.text) || 'Unknown',
        region: (md.topLevel && md.topLevel.region && md.topLevel.region.text) || 'ContentPane',
        propCount: md.propCount || Object.keys(md.properties || {}).length,
        contentType: (md.contentEditor && md.contentEditor.type) || null,
        contentLen: md.contentEditor ? ((md.contentEditor.html || md.contentEditor.raw || '').length) : 0,
        copiedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        data: md
      };
      var filtered = history.filter(function (h) {
        return h.title !== newItem.title || h.definition !== newItem.definition || h.contentType !== newItem.contentType;
      });
      await storeSet({ q4_copy_history: [newItem].concat(filtered).slice(0, 10) });
    } catch (_) {}
  }

  // ---- engine proxies ----
  window.Q4Cloner = {
    getStorage: function (key) { return storeGet([key]).then(function (r) { return r[key]; }); },
    setStorage: function (key, value) { var o = {}; o[key] = value; return storeSet(o); },
    saveToHistory: saveToHistory,
    showToast: showToast,
    isBrandingPage: async function () { var r = await send('BRANDING_PING'); return !!(r && r.isBrandingPage); },
    isPageEditPage: async function () { var r = await send('PAGE_PING'); return !!(r && r.isPageEditPage); },
    isPersonEditPage: async function () { var r = await send('PERSON_PING'); return !!(r && r.isPersonEditPage); },
    isModuleEditPage: async function () { var r = await send('PING'); return !!(r && r.isEditPage); },
    extractData: async function () { return ok(await send('EXTRACT_MODULE'), 'Copy failed.').data; },
    injectData: async function (data) { return await send('INJECT_MODULE', { data: data }); },
    brandingExtract: async function (selection) { return ok(await send('BRANDING_EXTRACT', { selection: selection }), 'Copy failed.').data; },
    brandingInject: async function (data, selection) { return await send('BRANDING_INJECT', { data: data, selection: selection }); },
    brandingLocate: async function (panel, id) {
      var r = await send('BRANDING_LOCATE', { panel: panel, id: id });
      return r && r.success ? { ok: true } : { ok: false, reason: r && r.error };
    },
    pageExtract: async function () { return ok(await send('PAGE_EXTRACT'), 'Page copy failed.').data; },
    pageInject: async function (data, selection) { return await send('PAGE_INJECT', { data: data, selection: selection }); },
    pageLocate: async function (id) {
      var r = await send('PAGE_LOCATE', { id: id });
      return r && r.success ? { ok: true } : { ok: false, reason: r && r.error };
    },
    personExtract: async function () { return ok(await send('PERSON_EXTRACT'), 'Copy failed.').data; },
    personInject: async function (data) { return await send('PERSON_INJECT', { data: data }); },
    personExportZip: async function (data) { return ok(await send('PERSON_EXPORT_ZIP', { data: data }), 'ZIP failed.').data; },
    personBulkStart: async function (owner) { return ok(await send('PERSON_BULK_START', { owner: owner }), 'Copy failed.'); },
    personBulkExportZip: async function () { return ok(await send('PERSON_BULK_EXPORT_ZIP'), 'ZIP failed.').data; },
    personBulkPasteStart: async function (owner) { return ok(await send('PERSON_BULK_PASTE_START', { owner: owner }), 'Paste failed.'); },
    // The CMS tab resumes its own runs on page load; a claim nudges it along.
    maybeResumePageCrawl: async function () { await send('PAGE_CRAWL_CLAIM'); return { resumed: true }; },
    maybeResumePagePaste: async function () { await send('PAGE_PASTE_CLAIM'); return { resumed: true }; },
    maybeResumePersonBulk: async function () { await send('PERSON_BULK_CLAIM'); return { resumed: true }; },
    maybeResumePersonBulkPaste: async function () { await send('PERSON_BULK_PASTE_CLAIM'); return { resumed: true }; }
  };

  window.Q4Page = {
    isPageEditPage: function () { return window.Q4Cloner.isPageEditPage(); },
    getSelection: function () {
      return storeGet(['q4_page_selection']).then(function (r) { return r.q4_page_selection || { props: true, modules: true }; });
    },
    setSelection: function (sel) { return storeSet({ q4_page_selection: sel }); },
    extractAll: async function () { var r = await send('PAGE_EXTRACT'); return r && r.data; },
    // queue[0].href is null: the CMS tab drives its own navigation (content.js
    // already navigates on start), so the dock must not navigate this window.
    startCrawl: async function () {
      var r = await send('PAGE_CRAWL_START');
      var total = (r && r.total) || 0;
      return { total: total, queue: total ? [{ href: null }] : [] };
    },
    cancelCrawl: async function () { await send('PAGE_CRAWL_CANCEL'); },
    startModulesPaste: async function (selection, owner, opts) {
      // v0.13.12: forward savePropsFirst so the CMS tab persists page
      // properties before the modules run navigates away.
      var r = await send('PAGE_PASTE_MODULES_START', { selection: selection, savePropsFirst: !!(opts && opts.savePropsFirst) });
      var total = (r && r.total) || 0;
      var phase = r && r.phase;
      return { phase: phase, total: total, queue: (phase === 'inactivate' && total) ? [{ href: null }] : [] };
    },
    cancelPasteState: async function () { await send('PAGE_PASTE_CANCEL'); },
    locateField: function (id) { return window.Q4Cloner.pageLocate(id); }
  };

  window.Q4Person = {
    isPersonEditPage: function () { return window.Q4Cloner.isPersonEditPage(); },
    isPersonListPage: async function () { var r = await send('PERSON_PING'); return !!(r && r.isPersonListPage); },
    extractAll: async function () { var r = await send('PERSON_EXTRACT'); return r && r.data; },
    cancelBulk: async function () { await send('PERSON_BULK_CANCEL'); },
    cancelBulkPaste: async function () { await send('PERSON_BULK_PASTE_CANCEL'); }
  };

  window.Q4Branding = {
    PANELS: [
      { id: 'settings', label: 'Settings' },
      { id: 'fonts', label: 'Fonts' },
      { id: 'colors', label: 'Colors' },
      { id: 'module-specific-styling', label: 'Module specific styling' },
      { id: 'global-component-styling', label: 'Global Component styling' },
      { id: 'navigation-styling', label: 'Navigation styling' },
      { id: 'banner-styling', label: 'Banner Styling' }
    ],
    getSelection: function () {
      return storeGet(['q4_branding_selection']).then(function (r) { return r.q4_branding_selection || []; });
    },
    setSelection: function (sel) { return storeSet({ q4_branding_selection: sel }); }
  };

  window.Q4BulkInact = {
    isListPage: async function () { var r = await send('BULK_PING'); return !!(r && r.isListPage); },
    startScan: async function (owner) { ok(await send('BULK_SCAN_START', { owner: owner }), 'Scan failed.'); },
    scanStep: function () { return Promise.resolve(); },
    cancelScan: async function () { await send('BULK_SCAN_CANCEL'); },
    resumeBulk: async function () { await send('BULK_RESUME'); },
    startInactivate: async function (owner) {
      var r = ok(await send('BULK_INACTIVATE_START', { owner: owner }), 'Inactivate failed.');
      return { total: (r && r.total) || 0 };
    },
    cancelInactState: async function () { await send('BULK_INACTIVATE_CANCEL'); },
    startReactivate: async function (owner, items) {
      var r = ok(await send('BULK_REACTIVATE_START', { owner: owner, items: items || [] }), 'Re-activate failed.');
      return { total: (r && r.total) || 0 };
    },
    cancelReactState: async function () { await send('BULK_REACTIVATE_CANCEL'); },
    hideOverlay: function () {}
  };

  // v0.14.0: FAQ cloner. The capture half runs on the bound tab too (it may be
  // an origin page); the build half runs on the CMS Faq List tab.
  window.Q4Faq = {
    isFaqListPage: async function () { var r = await send('FAQ_PING'); return !!(r && r.isFaqListPage); },
    isFaqEditPage: async function () { var r = await send('FAQ_PING'); return !!(r && r.isFaqEditPage); },
    isFaqNewPage: async function () { var r = await send('FAQ_PING'); return !!(r && r.isFaqNewPage); },
    isFaqQuestionPage: async function () { var r = await send('FAQ_PING'); return !!(r && r.isFaqQuestionPage); },
    isCmsFaqPage: async function () { var r = await send('FAQ_PING'); return !!(r && r.isCmsFaqPage); },
    getPageInfo: async function () { var r = await send('FAQ_PAGE_INFO'); return (r && r.result) || null; },
    sourceInfo: async function () { return await window.Q4Faq.getPageInfo(); },
    sourceHost: function (key) { return String(key || ''); },
    getSnapshot: async function () { var r = await send('FAQ_SNAPSHOT'); return (r && r.result) || null; },
    getSources: async function () { var v = await window.Q4Faq.getSnapshot(); return (v && v.sources) || []; },
    activeSource: async function () {
      var v = await window.Q4Faq.getSnapshot();
      if (!v) return null;
      var list = v.sources || [];
      for (var i = 0; i < list.length; i++) if (list[i].active) return list[i];
      return list[0] || null;
    },
    getSelection: async function () { var r = await send('FAQ_SELECTION_GET'); return (r && r.result) || null; },
    setSelection: async function (sel) { var r = await send('FAQ_SELECTION_SET', { selection: sel }); return (r && r.result) || null; },
    applyCapture: async function (cap, opts) { var r = await send('FAQ_CAPTURE_APPLY', { capture: cap || {}, opts: opts || {} }); return (r && r.result) || null; },
    switchSource: async function (id) { var r = await send('FAQ_SOURCE_SWITCH', { id: id }); return (r && r.result) || null; },
    removeSource: async function (id) { var r = await send('FAQ_SOURCE_REMOVE', { id: id }); return (r && r.result) || null; },
    clearSnapshot: async function (opts) { var r = await send('FAQ_CLEAR', { opts: opts || {} }); return (r && r.result) || null; },
    clearAllSnapshots: async function () { var r = await send('FAQ_CLEAR', { opts: { all: true } }); return (r && r.result) || null; },
    getPendingPick: async function () { var r = await send('FAQ_PENDING_GET'); return (r && r.result) || null; },
    applyPendingPick: async function () { var r = await send('FAQ_PENDING_APPLY'); return (r && r.result) || null; },
    discardPendingPick: async function () { var r = await send('FAQ_PENDING_DISCARD'); return (r && r.result) || null; },
    expandAll: async function () { var r = await send('FAQ_EXPAND_ALL'); return !!(r && r.success); },
    detectOriginGroups: async function () { var r = await send('FAQ_DETECT'); return (r && r.result) || null; },
    startPicker: async function (opts) { var r = await send('FAQ_PICK_START', { opts: opts || {} }); return (r && r.result) || null; },
    cancelPicker: async function () { var r = await send('FAQ_PICK_CANCEL'); return (r && r.result) || null; },
    isPicking: async function () { var r = await send('FAQ_PICK_STATE'); return !!(r && r.picking); },
    findExistingLists: async function () { var r = await send('FAQ_FIND_LISTS'); return (r && r.lists) || []; },
    buildPlan: async function () { return ok(await send('FAQ_PLAN'), 'Plan failed.').plan; },
    startBuild: async function (owner) { return ok(await send('FAQ_BUILD_START', { owner: owner }), 'Build failed.'); },
    resumeRun: async function () { var r = await send('FAQ_RESUME'); return (r && r.result) || null; },
    cancelRun: async function () { var r = await send('FAQ_CANCEL'); return (r && r.result) || null; },
    claimRun: async function (owner) { var r = await send('FAQ_CLAIM', { owner: owner }); return (r && r.result) || null; }
  };
})();
