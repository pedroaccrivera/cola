/**
 * Cola - DevDock (v0.13.x)
 * Bottom dock shell injected by the content script, same isolated world as
 * content.js, so it can reuse window.Q4Cloner / Q4Page / Q4Person / Q4Branding
 * / Q4BulkInact directly. The engine is NOT touched.
 *
 * Phase 0: mount + collapse/expand + reserved space + context chip + module
 *          copy/paste through the existing handler.
 * Phase 1 (this file, section marked) adds the tab strip, 3 columns, lanes,
 *          read-only run console, status bar and resize persistence.
 */
(function () {
  'use strict';
  if (window.__colaDockBooted) return;
  window.__colaDockBooted = true;

  var DEFAULT_H = 320;
  var MIN_H = 200;
  var COLLAPSED_H = 42;
  var KEYS = {
    shell: 'q4_shell',
    enabled: 'q4_dock_enabled',
    state: 'q4_dock_state',
    theme: 'q4_theme',
    module: 'q4_copied_module',
    page: 'q4_page_snapshot',
    person: 'q4_person_snapshot',
    branding: 'q4_branding_snapshot',
    history: 'q4_copy_history',
    presets: 'q4_presets',
    crawl: 'q4_page_crawl',
    pagePaste: 'q4_page_paste',
    bulkScan: 'q4_bulk_inact_scan',
    bulkState: 'q4_bulk_inact_state',
    personBulk: 'q4_person_bulk',
    personPaste: 'q4_person_paste'
  };

  var ICONS = {
    palette: 'M200.77,53.89A103.27,103.27,0,0,0,128,24h-1.07A104,104,0,0,0,24,128c0,43,26.58,79.06,69.36,94.17A32,32,0,0,0,136,192a16,16,0,0,1,16-16h46.21a31.81,31.81,0,0,0,31.2-24.88,104.43,104.43,0,0,0,2.59-24A103.28,103.28,0,0,0,200.77,53.89Zm13,93.71A15.89,15.89,0,0,1,198.21,160H152a32,32,0,0,0-32,32,16,16,0,0,1-21.31,15.07C62.49,194.3,40,164,40,128a88,88,0,0,1,87.09-88h.9a88.35,88.35,0,0,1,88,87.25A88.86,88.86,0,0,1,213.81,147.6ZM140,76a12,12,0,1,1-12-12A12,12,0,0,1,140,76ZM96,100A12,12,0,1,1,84,88,12,12,0,0,1,96,100Zm0,56a12,12,0,1,1-12-12A12,12,0,0,1,96,156Zm88-56a12,12,0,1,1-12-12A12,12,0,0,1,184,100Z',
    copy: 'M216,32H88a8,8,0,0,0-8,8V80H40a8,8,0,0,0-8,8V216a8,8,0,0,0,8,8H168a8,8,0,0,0,8-8V176h40a8,8,0,0,0,8-8V40A8,8,0,0,0,216,32ZM160,208H48V96H160Zm48-48H176V88a8,8,0,0,0-8-8H96V48H208Z',
    clipboard: 'M200,32H163.74a47.92,47.92,0,0,0-71.48,0H56A16,16,0,0,0,40,48V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V48A16,16,0,0,0,200,32Zm-72,0a32,32,0,0,1,32,32H96A32,32,0,0,1,128,32Zm72,184H56V48H82.75A47.93,47.93,0,0,0,80,64v8a8,8,0,0,0,8,8h80a8,8,0,0,0,8-8V64a47.93,47.93,0,0,0-2.75-16H200Z',
    caretDown: 'M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,53.66,90.34L128,164.69l74.34-74.35a8,8,0,0,1,11.32,11.32Z',
    caretRight: 'M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66A8,8,0,0,1,101.66,42.34l80,80A8,8,0,0,1,181.66,133.66Z',
    squareOut: 'M224,104a8,8,0,0,1-16,0V59.32l-66.33,66.34a8,8,0,0,1-11.32-11.32L196.68,48H152a8,8,0,0,1,0-16h64a8,8,0,0,1,8,8Zm-40,24a8,8,0,0,0-8,8v72H48V80h72a8,8,0,0,0,0-16H48A16,16,0,0,0,32,80V208a16,16,0,0,0,16,16H176a16,16,0,0,0,16-16V136A8,8,0,0,0,184,128Z',
    warning: 'M236.8,188.09,149.35,36.22h0a24.76,24.76,0,0,0-42.7,0L19.2,188.09a23.51,23.51,0,0,0,0,23.72A24.35,24.35,0,0,0,40.55,224h174.9a24.35,24.35,0,0,0,21.33-12.19A23.51,23.51,0,0,0,236.8,188.09ZM222.93,203.8a8.5,8.5,0,0,1-7.48,4.2H40.55a8.5,8.5,0,0,1-7.48-4.2,7.59,7.59,0,0,1,0-7.72L120.52,44.21a8.75,8.75,0,0,1,15,0l87.45,151.87A7.59,7.59,0,0,1,222.93,203.8ZM120,144V104a8,8,0,0,1,16,0v40a8,8,0,0,1-16,0Zm20,36a12,12,0,1,1-12-12A12,12,0,0,1,140,180Z',
    gear: 'M128,80a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Zm109.94-52.79a8,8,0,0,0-3.89-5.4l-29.83-17-.12-33.62a8,8,0,0,0-2.83-6.08,111.91,111.91,0,0,0-36.72-20.67,8,8,0,0,0-6.46.59L128,41.85,97.88,25a8,8,0,0,0-6.47-.6A112.1,112.1,0,0,0,54.73,45.15a8,8,0,0,0-2.83,6.07l-.15,33.65-29.83,17a8,8,0,0,0-3.89,5.4,106.47,106.47,0,0,0,0,41.56,8,8,0,0,0,3.89,5.4l29.83,17,.12,33.62a8,8,0,0,0,2.83,6.08,111.91,111.91,0,0,0,36.72,20.67,8,8,0,0,0,6.46-.59L128,214.15,158.12,231a7.91,7.91,0,0,0,3.9,1,8.09,8.09,0,0,0,2.57-.42,112.1,112.1,0,0,0,36.68-20.73,8,8,0,0,0,2.83-6.07l.15-33.65,29.83-17a8,8,0,0,0,3.89-5.4A106.47,106.47,0,0,0,237.94,107.21Zm-15,34.91-28.57,16.25a8,8,0,0,0-3,3c-.58,1-1.19,2.06-1.81,3.06a7.94,7.94,0,0,0-1.22,4.21l-.15,32.25a95.89,95.89,0,0,1-25.37,14.3L134,199.13a8,8,0,0,0-3.91-1h-.19c-1.21,0-2.43,0-3.64,0a8.08,8.08,0,0,0-4.1,1l-28.84,16.1A96,96,0,0,1,67.88,201l-.11-32.2a8,8,0,0,0-1.22-4.22c-.62-1-1.23-2-1.8-3.06a8.09,8.09,0,0,0-3-3.06l-28.6-16.29a90.49,90.49,0,0,1,0-28.26L61.67,97.63a8,8,0,0,0,3-3c.58-1,1.19-2.06,1.81-3.06a7.94,7.94,0,0,0,1.22-4.21l.15-32.25a95.89,95.89,0,0,1,25.37-14.3L122,56.87a8,8,0,0,0,4.1,1c1.21,0,2.43,0,3.64,0a8.08,8.08,0,0,0,4.1-1l28.84-16.1A96,96,0,0,1,188.12,55l.11,32.2a8,8,0,0,0,1.22,4.22c.62,1,1.23,2,1.8,3.06a8.09,8.09,0,0,0,3,3.06l28.6,16.29A90.49,90.49,0,0,1,222.9,142.12Z',
    x: 'M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z',
    // Phase 1
    squaresFour: 'M104,40H56A16,16,0,0,0,40,56v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,104,40Zm0,64H56V56h48v48Zm96-64H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm0,64H152V56h48v48Zm-96,32H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm0,64H56V152h48v48Zm96-64H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,200,136Zm0,64H152V152h48v48Z',
    fileText: 'M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-32-80a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,136Zm0,32a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,168Z',
    usersThree: 'M244.8,150.4a8,8,0,0,1-11.2-1.6A51.6,51.6,0,0,0,192,128a8,8,0,0,1-7.37-4.89,8,8,0,0,1,0-6.22A8,8,0,0,1,192,112a24,24,0,1,0-23.24-30,8,8,0,1,1-15.5-4A40,40,0,1,1,219,117.51a67.94,67.94,0,0,1,27.43,21.68A8,8,0,0,1,244.8,150.4ZM190.92,212a8,8,0,1,1-13.84,8,57,57,0,0,0-98.16,0,8,8,0,1,1-13.84-8,72.06,72.06,0,0,1,33.74-29.92,48,48,0,1,1,58.36,0A72.06,72.06,0,0,1,190.92,212ZM128,176a32,32,0,1,0-32-32A32,32,0,0,0,128,176ZM72,120a8,8,0,0,0-8-8A24,24,0,1,1,87.24,82a8,8,0,1,0,15.5-4A40,40,0,1,0,37,117.51,67.94,67.94,0,0,0,9.6,139.19a8,8,0,1,0,12.8,9.61A51.6,51.6,0,0,1,64,128,8,8,0,0,0,72,120Z',
    listChecks: 'M224,128a8,8,0,0,1-8,8H128a8,8,0,0,1,0-16h88A8,8,0,0,1,224,128ZM128,72h88a8,8,0,0,0,0-16H128a8,8,0,0,0,0,16Zm88,112H128a8,8,0,0,0,0,16h88a8,8,0,0,0,0-16ZM82.34,42.34,56,68.69,45.66,58.34A8,8,0,0,0,34.34,69.66l16,16a8,8,0,0,0,11.32,0l32-32A8,8,0,0,0,82.34,42.34Zm0,64L56,132.69,45.66,122.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32,0l32-32a8,8,0,0,0-11.32-11.32Zm0,64L56,196.69,45.66,186.34a8,8,0,0,0-11.32,11.32l16,16a8,8,0,0,0,11.32,0l32-32a8,8,0,0,0-11.32-11.32Z',
    shieldCheck: 'M208,40H48A16,16,0,0,0,32,56v56c0,52.72,25.52,84.67,46.93,102.19,23.06,18.86,46,25.26,47,25.53a8,8,0,0,0,4.2,0c1-.27,23.91-6.67,47-25.53C198.48,196.67,224,164.72,224,112V56A16,16,0,0,0,208,40Zm0,72c0,37.07-13.66,67.16-40.6,89.42A129.3,129.3,0,0,1,128,223.62a128.25,128.25,0,0,1-38.92-21.81C61.82,179.51,48,149.3,48,112l0-56,160,0ZM82.34,141.66a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35a8,8,0,0,1,11.32,11.32l-56,56a8,8,0,0,1-11.32,0Z',
    arrowClockwise: 'M240,56v48a8,8,0,0,1-8,8H184a8,8,0,0,1,0-16H211.4L184.81,71.64l-.25-.24a80,80,0,1,0-1.67,114.78,8,8,0,0,1,11,11.63A95.44,95.44,0,0,1,128,224h-1.32A96,96,0,1,1,195.75,60L224,85.8V56a8,8,0,1,1,16,0Z',
    pause: 'M200,32H160a16,16,0,0,0-16,16V208a16,16,0,0,0,16,16h40a16,16,0,0,0,16-16V48A16,16,0,0,0,200,32Zm0,176H160V48h40ZM96,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16H96a16,16,0,0,0,16-16V48A16,16,0,0,0,96,32Zm0,176H56V48H96Z',
    magnifier: 'M229.66,218.34l-50.07-50.06a88.11,88.11,0,1,0-11.31,11.31l50.06,50.07a8,8,0,0,0,11.32-11.32ZM40,112a72,72,0,1,1,72,72A72.08,72.08,0,0,1,40,112Z',
    checkCircle: 'M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34ZM232,128A104,104,0,1,1,128,24,104.11,104.11,0,0,1,232,128Zm-16,0a88,88,0,1,0-88,88A88.1,88.1,0,0,0,216,128Z',
    download: 'M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0Zm-101.66,5.66a8,8,0,0,0,11.32,0l40-40a8,8,0,0,0-11.32-11.32L136,124.69V32a8,8,0,0,0-16,0v92.69L93.66,98.34a8,8,0,0,0-11.32,11.32Z',
    check: 'M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z'
  };

  function ic(name, cls) {
    var d = ICONS[name] || ICONS.warning;
    return '<span class="ic ' + (cls || '') + '"><svg viewBox="0 0 256 256" aria-hidden="true"><path d="' + d + '"/></svg></span>';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  function storageGet(keys) {
    return new Promise(function (resolve) {
      try { chrome.storage.local.get(keys, function (r) { resolve(r || {}); }); }
      catch (_) { resolve({}); }
    });
  }
  function storageSet(obj) {
    return new Promise(function (resolve) {
      try { chrome.storage.local.set(obj, resolve); }
      catch (_) { resolve(); }
    });
  }

  var TABS = [
    { id: 'modules', icon: 'squaresFour', label: 'Modules' },
    { id: 'page', icon: 'fileText', label: 'Page' },
    { id: 'people', icon: 'usersThree', label: 'People' },
    { id: 'branding', icon: 'palette', label: 'Branding' },
    { id: 'bulk', icon: 'listChecks', label: 'Bulk' },
    { id: 'audit', icon: 'shieldCheck', label: 'Audit' }
  ];

  var Dock = {
    el: null,
    state: { collapsed: false, height: DEFAULT_H, tab: 'modules', theme: 'dark', groups: null },
    ctxData: { kind: 'unknown', label: 'Unknown page' },
    lanes: { module: null, page: null, person: null, branding: null },
    history: [],
    presets: [],
    run: null,
    scrollRoot: null,
    ready: false,

    // ---------- context ----------
    detectContext() {
      try {
        if (window.Q4Cloner && window.Q4Cloner.isBrandingPage && window.Q4Cloner.isBrandingPage())
          return { kind: 'branding', label: 'Global Branding' };
        if (window.Q4Cloner && window.Q4Cloner.isPageEditPage && window.Q4Cloner.isPageEditPage())
          return { kind: 'page', label: 'Page editor' };
        if (window.Q4Cloner && window.Q4Cloner.isPersonEditPage && window.Q4Cloner.isPersonEditPage())
          return { kind: 'person', label: 'Person editor' };
        if (document.querySelector('table.grid-list[id$="_dataGrid"]'))
          return { kind: 'listgrid', label: 'List grid' };
        if (document.querySelector('div[id*="_divEdit"]'))
          return { kind: 'module', label: 'Module editor' };
      } catch (_) {}
      return { kind: 'unknown', label: 'Unknown page' };
    },

    // ---------- lanes ----------
    laneSummary(kind, snap) {
      if (!snap) return null;
      try {
        if (kind === 'module') {
          var title = (snap.topLevel && (snap.topLevel.title || (snap.topLevel.definition && snap.topLevel.definition.text))) || 'Module';
          var n = snap.propCount || (snap.properties && Object.keys(snap.properties).length) || 0;
          return { title: title, sub: n + ' props' + (snap.contentEditor ? ' · ' + snap.contentEditor.type : '') };
        }
        if (kind === 'page') {
          var pc = (snap.properties && snap.properties.count) || 0;
          var mc = (snap.counts && snap.counts.modules) || 0;
          return { title: snap.label || 'Page snapshot', sub: pc + ' props · ' + mc + ' modules' };
        }
        if (kind === 'person') {
          var fn = (snap.counts && snap.counts.fields) || 0;
          var im = (snap.counts && snap.counts.images) || 0;
          return { title: (snap.name || snap.label || 'Person snapshot'), sub: fn + ' fields · ' + im + ' images' };
        }
        if (kind === 'branding') {
          var panels = snap.panels ? Object.keys(snap.panels).length : 0;
          return { title: 'Branding snapshot', sub: panels + ' panels · ' + (snap.totalCount || 0) + ' fields' };
        }
      } catch (_) {}
      return { title: kind, sub: 'snapshot loaded' };
    },

    async refresh() {
      var keys = [KEYS.module, KEYS.page, KEYS.person, KEYS.branding, KEYS.history, KEYS.presets];
      var r = await storageGet(keys);
      this.lanes.module = r[KEYS.module] || null;
      this.lanes.page = r[KEYS.page] || null;
      this.lanes.person = r[KEYS.person] || null;
      this.lanes.branding = r[KEYS.branding] || null;
      this.history = r[KEYS.history] || [];
      this.presets = r[KEYS.presets] || [];
      this.run = await this.computeRun();
      this.ctxData = this.detectContext();
      this.render();
    },

    async computeRun() {
      var r = await storageGet([KEYS.crawl, KEYS.pagePaste, KEYS.bulkScan, KEYS.bulkState, KEYS.personBulk, KEYS.personPaste]);
      function doneLen(s) { return (s && (s.done && s.done.length)) || 0; }
      function total(s) { return (s && (s.total || (s.queue && s.queue.length) || (s.createQueue && s.createQueue.length))) || 0; }
      var s;
      s = r[KEYS.crawl];
      if (s && s.queue && s.queue.length) return { engine: 'crawl', label: 'Copying page contents', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.pagePaste];
      if (s && s.phase) return { engine: 'page-paste', label: s.phase === 'create' ? 'Provisioning modules' : 'Pasting page modules', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.bulkState];
      if (s && s.phase) return { engine: 'bulk-inact', label: s.phase === 'verify' ? 'Verifying inactivation' : 'Inactivating list items', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.bulkScan];
      if (s && !s.done) return { engine: 'bulk-scan', label: 'Scanning list', phase: 'running', done: (s.visited && s.visited.length) || 0, total: null };
      s = r[KEYS.personPaste];
      if (s && s.queue && !s.finished) return { engine: 'dept-paste', label: 'Copying department in', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.personBulk];
      if (s && s.queue && !s.finished) return { engine: 'dept-copy', label: 'Copying department', phase: 'running', done: doneLen(s), total: total(s) };
      return null;
    },

    // ---------- module actions (reuse the engine) ----------
    async copyModule() {
      if (!window.Q4Cloner) { this.toast('Engine not loaded on this page.', 'warn'); return; }
      try {
        var data = await window.Q4Cloner.extractData();
        await window.Q4Cloner.setStorage(KEYS.module, data);
        if (window.Q4Cloner.saveToHistory) await window.Q4Cloner.saveToHistory(data);
        var t = (data.topLevel && (data.topLevel.title || (data.topLevel.definition && data.topLevel.definition.text))) || 'Module';
        this.toast('Copied: "' + t + '" (' + (data.propCount || 0) + ' props)', 'success');
        await this.refresh();
      } catch (e) { this.toast('Copy failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async pasteModule() {
      if (!window.Q4Cloner) { this.toast('Engine not loaded on this page.', 'warn'); return; }
      var snap = this.lanes.module || (await storageGet([KEYS.module]))[KEYS.module];
      if (!snap) { this.toast('No module in clipboard. Copy a module first.', 'warn'); return; }
      var filtered = this.filterSnapshot(snap);
      try {
        var res = await window.Q4Cloner.injectData(filtered);
        if (res && res.appliedCount != null) {
          var missed = (res.missedProps && res.missedProps.length) || 0;
          this.toast(res.appliedCount + ' fields pasted' + (missed ? ' (' + missed + ' skipped)' : ''), missed ? 'warn' : 'success');
        }
      } catch (e) { this.toast('Paste failed: ' + ((e && e.message) || e), 'warn'); }
    },

    toast(msg, type) {
      try { if (window.Q4Cloner && window.Q4Cloner.showToast) window.Q4Cloner.showToast(msg, type || 'success'); } catch (_) {}
    },

    // ---------- Module tab: selective injection (doc 08) ----------
    moduleGroupDefs: [
      { id: 'metadata', label: 'Metadata', hint: 'title · definition · region' },
      { id: 'layout', label: 'Layout', hint: 'grid widths · padding' },
      { id: 'content', label: 'Content editor', hint: 'WYSIWYG / HTML' },
      { id: 'text', label: 'Text & headlines', hint: '' },
      { id: 'cta', label: 'CTAs & links', hint: '' },
      { id: 'style', label: 'Style & classes', hint: '' },
      { id: 'slider', label: 'Slider & config', hint: '' },
      { id: 'rest', label: 'Other', hint: '' }
    ],
    groupForProperty(name) {
      var n = String(name || '').toLowerCase();
      if (/cta|button|link|url|href|action|target|email|phone|mailto|tel:/.test(n)) return 'cta';
      if (/slider|carousel|autoplay|auto-?play|speed|interval|delay|duration|transition|animation|rotate|loop|paging|dots/.test(n)) return 'slider';
      if (/class|style|color|colour|font|size|weight|align|margin|padding|border|background|shadow|radius|width|height|display|opacity|z-index|css|position/.test(n)) return 'style';
      if (/title|heading|headline|subtitle|text|caption|description|body|label|summary|intro|content|name/.test(n)) return 'text';
      return 'rest';
    },
    moduleGroups(snap) {
      var counts = { metadata: 0, layout: 0, content: 0, text: 0, cta: 0, style: 0, slider: 0, rest: 0 };
      if (snap) {
        if (snap.topLevel) counts.metadata = 1;
        if (snap.grid && Object.keys(snap.grid).length) counts.layout = 1;
        if (snap.contentEditor) counts.content = 1;
        var props = snap.properties || {};
        Object.keys(props).forEach(function (k) { counts[this.groupForProperty(k)]++; }, this);
      }
      return this.moduleGroupDefs.map(function (d) {
        return { id: d.id, label: d.label, hint: d.hint, count: counts[d.id] || 0 };
      });
    },
    selectedGroups() {
      var all = this.moduleGroupDefs.map(function (d) { return d.id; });
      if (!this.state.groups) return all;
      return this.state.groups.filter(function (id) { return all.indexOf(id) >= 0; });
    },
    toggleGroup(id) {
      var sel = this.selectedGroups();
      var i = sel.indexOf(id);
      if (i >= 0) sel.splice(i, 1); else sel.push(id);
      this.state.groups = sel;
      this.saveState();
      this.render();
    },
    setAllGroups(on) {
      this.state.groups = on ? this.moduleGroupDefs.map(function (d) { return d.id; }) : [];
      this.saveState();
      this.render();
    },
    filterSnapshot(snap) {
      if (!snap) return snap;
      var sel = this.selectedGroups();
      function has(id) { return sel.indexOf(id) >= 0; }
      var out = {};
      Object.keys(snap).forEach(function (k) { out[k] = snap[k]; });
      if (!has('metadata')) delete out.topLevel;
      if (!has('layout')) delete out.grid;
      if (!has('content')) delete out.contentEditor;
      var props = snap.properties || {};
      var kept = {}, n = 0;
      Object.keys(props).forEach(function (k) {
        if (has(this.groupForProperty(k))) { kept[k] = props[k]; n++; }
      }, this);
      out.properties = kept;
      out.propCount = n;
      return out;
    },

    // ---------- Module tab: clipboard / history / presets ----------
    async clearClipboard() { await storageSet({ [KEYS.module]: null }); this.toast('Clipboard cleared.', 'success'); await this.refresh(); },
    async loadHistory(index) {
      var h = (await storageGet([KEYS.history]))[KEYS.history] || [];
      var item = h[index]; if (!item) return;
      await storageSet({ [KEYS.module]: item.data });
      this.toast('Loaded "' + (item.title || 'module') + '" into clipboard.', 'success');
      await this.refresh();
    },
    async pasteHistory(index) {
      var h = (await storageGet([KEYS.history]))[KEYS.history] || [];
      var item = h[index]; if (!item || !window.Q4Cloner) return;
      try {
        var res = await window.Q4Cloner.injectData(this.filterSnapshot(item.data));
        var missed = (res && res.missedProps && res.missedProps.length) || 0;
        if (res && res.appliedCount != null) this.toast(res.appliedCount + ' fields pasted' + (missed ? ' (' + missed + ' skipped)' : ''), missed ? 'warn' : 'success');
      } catch (e) { this.toast('Paste failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async deleteHistory(index) {
      var h = (await storageGet([KEYS.history]))[KEYS.history] || [];
      h.splice(index, 1);
      await storageSet({ [KEYS.history]: h });
      await this.refresh();
    },
    async clearHistory() { await storageSet({ [KEYS.history]: [] }); this.toast('History cleared.', 'success'); await this.refresh(); },
    async savePreset() {
      var input = this.el && this.el.querySelector('[data-cola-preset-input]');
      var name = input ? String(input.value || '').trim() : '';
      if (!name) { this.toast('Enter a preset name.', 'warn'); return; }
      if (!this.lanes.module) { this.toast('Copy a module first.', 'warn'); return; }
      var p = (await storageGet([KEYS.presets]))[KEYS.presets] || [];
      p.push({ name: name, createdAt: new Date().toISOString(), data: this.lanes.module });
      await storageSet({ [KEYS.presets]: p });
      if (input) input.value = '';
      this.toast('Preset "' + name + '" saved.', 'success');
      await this.refresh();
    },
    async loadPreset(index) {
      var p = (await storageGet([KEYS.presets]))[KEYS.presets] || [];
      var item = p[index]; if (!item) return;
      await storageSet({ [KEYS.module]: item.data });
      this.toast('Preset "' + item.name + '" loaded.', 'success');
      await this.refresh();
    },
    async deletePreset(index) {
      var p = (await storageGet([KEYS.presets]))[KEYS.presets] || [];
      p.splice(index, 1);
      await storageSet({ [KEYS.presets]: p });
      await this.refresh();
    },

    // ---------- Module tab: export / import ----------
    exportJson() {
      var snap = this.lanes.module;
      if (!snap) { this.toast('No module to export.', 'warn'); return; }
      try {
        var title = ((snap.topLevel && snap.topLevel.title) || 'module').replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
        var blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'q4-module-' + title + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        this.toast('Module JSON exported.', 'success');
      } catch (e) { this.toast('Export failed: ' + ((e && e.message) || e), 'warn'); }
    },
    triggerImport() {
      var inp = this.el && this.el.querySelector('[data-cola-import-file]');
      if (inp) inp.click();
    },
    async handleImport(file) {
      if (!file) return;
      try {
        var text = await file.text();
        var data = JSON.parse(text);
        if (!data.properties && !data.topLevel) throw new Error('Invalid JSON schema');
        await storageSet({ [KEYS.module]: data });
        if (window.Q4Cloner && window.Q4Cloner.saveToHistory) await window.Q4Cloner.saveToHistory(data);
        this.toast('Module imported into clipboard.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Import failed: ' + ((e && e.message) || e), 'warn'); }
    },

    // ---------- reserve space (occlusion mitigation) ----------
    findScrollRoot() {
      var best = null, bestArea = 0;
      var nodes = document.querySelectorAll('main, div, section');
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        try {
          var cs = getComputedStyle(n);
          if (!/auto|scroll/.test(cs.overflowY)) continue;
          if (n.clientHeight < 200) continue;
          if (n.scrollHeight <= n.clientHeight + 20) continue;
          var area = n.clientWidth * n.clientHeight;
          if (area > bestArea) { bestArea = area; best = n; }
        } catch (_) {}
      }
      return best || document.scrollingElement || document.body;
    },
    applyReserve() {
      try {
        if (!this.scrollRoot) this.scrollRoot = this.findScrollRoot();
        var root = this.scrollRoot;
        if (!root) return;
        if (root.dataset.colaDockBasePad == null) {
          root.dataset.colaDockBasePad = String(parseFloat(getComputedStyle(root).paddingBottom) || 0);
        }
        var base = parseFloat(root.dataset.colaDockBasePad) || 0;
        var h = this.state.collapsed ? COLLAPSED_H : this.state.height;
        root.style.paddingBottom = (base + h) + 'px';
      } catch (_) {}
    },

    // ---------- render ----------
    setHeight(h) {
      h = Math.max(MIN_H, Math.min(MAXH(), Math.round(h)));
      this.state.height = h;
      if (this.el) this.el.style.setProperty('--cola-dock-h', h + 'px');
      this.applyReserve();
      this.saveState();
    },
    setCollapsed(c) {
      this.state.collapsed = !!c;
      if (this.el) this.el.setAttribute('data-collapsed', String(this.state.collapsed));
      this.applyReserve();
      this.saveState();
    },
    setTab(t) { this.state.tab = t; this.saveState(); this.render(); },

    async saveState() {
      await storageSet({ [KEYS.state]: { collapsed: this.state.collapsed, height: this.state.height, tab: this.state.tab, groups: this.state.groups } });
    },

    mount() {
      if (this.el) return;
      var d = el('div', 'cola-dock');
      d.id = 'cola-dock-root';
      d.setAttribute('data-theme', this.state.theme || 'dark');
      d.setAttribute('data-collapsed', String(this.state.collapsed));
      d.style.setProperty('--cola-dock-h', this.state.height + 'px');
      document.body.appendChild(d);
      this.el = d;
      this.render();
      this.applyReserve();
      this.wireEvents();
      this.ready = true;
    },

    wireEvents() {
      var d = this.el;
      // collapse toggle (both bar and strip)
      d.addEventListener('click', (e) => {
        var t = e.target.closest('[data-cola-action]');
        if (!t) return;
        var a = t.getAttribute('data-cola-action');
        var idx = parseInt(t.getAttribute('data-cola-index'), 10);
        if (a === 'collapse') this.setCollapsed(true);
        else if (a === 'expand') this.setCollapsed(false);
        else if (a === 'tab') this.setTab(t.getAttribute('data-cola-tab'));
        else if (a === 'copy-module') this.copyModule();
        else if (a === 'paste-module') this.pasteModule();
        else if (a === 'clear-clipboard') this.clearClipboard();
        else if (a === 'group') this.toggleGroup(t.getAttribute('data-cola-group'));
        else if (a === 'groups-all') this.setAllGroups(true);
        else if (a === 'groups-none') this.setAllGroups(false);
        else if (a === 'history-load') this.loadHistory(idx);
        else if (a === 'history-paste') this.pasteHistory(idx);
        else if (a === 'history-delete') this.deleteHistory(idx);
        else if (a === 'clear-history') this.clearHistory();
        else if (a === 'preset-save') this.savePreset();
        else if (a === 'preset-load') this.loadPreset(idx);
        else if (a === 'preset-delete') this.deletePreset(idx);
        else if (a === 'export') this.exportJson();
        else if (a === 'import') this.triggerImport();
      });
      d.addEventListener('change', (e) => {
        if (e.target && e.target.matches && e.target.matches('[data-cola-import-file]')) {
          this.handleImport(e.target.files && e.target.files[0]);
        }
      });
      // resize grip
      var grip = d.querySelector('.cola-dock__grip');
      if (grip) {
        var self = this;
        grip.addEventListener('mousedown', function (ev) {
          ev.preventDefault();
          var startY = ev.clientY, startH = self.state.height;
          function move(m) { self.setHeight(startH + (startY - m.clientY)); }
          function up() { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); }
          document.addEventListener('mousemove', move);
          document.addEventListener('mouseup', up);
        });
      }
      window.addEventListener('resize', () => { this.setHeight(this.state.height); this.render(); });
    },

    render() {
      if (!this.el) return;
      var ctx = this.ctxData;
      var lane = this.laneSummary('module', this.lanes.module);
      var run = this.run;

      // collapsed bar
      var bar =
        '<div class="cola-dock__bar">' +
          '<span class="cola-dock__brandx">' + ic('palette', 'ic--lg') + 'Cola</span>' +
          '<span class="cola-ctxchip"><span class="cola-ctxchip__dot"></span>' + esc(ctx.label) + '</span>' +
          (run ? '<span class="cola-muted">' + ic('arrowClockwise', 'ic--sm') + ' ' + esc(run.label) + ' ' + (run.total ? run.done + '/' + run.total : '') + '</span>' : '') +
          '<span class="cola-grow"></span>' +
          '<button class="cola-iconbtn" data-cola-action="expand" title="Expand dock" aria-label="Expand dock">' + ic('caretDown') + '</button>' +
        '</div>';

      // tab strip
      var tabs =
        '<div class="cola-dock__tabs" role="tablist">' +
          '<span class="cola-dock__brand">' + ic('palette', 'ic--lg') + 'Cola</span>' +
          '<span class="cola-dock__badge">DevDock</span>' +
          TABS.map(function (t) {
            return '<button class="cola-tab" role="tab" data-cola-action="tab" data-cola-tab="' + t.id + '" aria-selected="' + (t.id === this.state.tab) + '">' +
              ic(t.icon, 'ic--sm') + esc(t.label) + '</button>';
          }, this).join('') +
          '<span class="cola-dock__spacer"></span>' +
          '<span class="cola-ctxchip"><span class="cola-ctxchip__dot"></span>' + esc(ctx.label) + '</span>' +
          '<button class="cola-iconbtn" data-cola-action="collapse" title="Collapse dock" aria-label="Collapse dock">' + ic('caretDown') + '</button>' +
        '</div>';

      // body: Phase 1 = 3 columns
      var body =
        '<div class="cola-dock__cols">' +
          this.renderColA() +
          this.renderColB() +
          this.renderColC() +
        '</div>';

      var status =
        '<div class="cola-dock__status">' +
          '<span class="w">Cola DevDock v' + esc(this.version || '') + '</span><span class="sep">·</span>' +
          '<span class="acc">' + esc((TABS.filter(function (t) { return t.id === this.state.tab; }, this)[0] || {}).label || '') + '</span><span class="sep">·</span>' +
          '<span>bound: this tab</span>' +
          '<span class="cola-grow"></span>' +
          (lane ? '<span class="ok">' + ic('checkCircle', 'ic--sm') + 'module ready</span>' : '<span>module lane empty</span>') +
        '</div>';

      this.el.innerHTML = bar + '<div class="cola-dock__grip"></div>' + tabs + body + status;
    },

    renderColA() {
      var lanes = [
        { k: 'module', icon: 'squaresFour', name: 'Module', snap: this.lanes.module },
        { k: 'page', icon: 'fileText', name: 'Page', snap: this.lanes.page },
        { k: 'person', icon: 'usersThree', name: 'Person', snap: this.lanes.person },
        { k: 'branding', icon: 'palette', name: 'Branding', snap: this.lanes.branding }
      ];
      var isModule = this.ctxData.kind === 'module';
      var copyLabel = this.ctxData.kind === 'page' ? 'Copy page' : this.ctxData.kind === 'person' ? 'Copy person' : this.ctxData.kind === 'branding' ? 'Copy branding' : 'Copy module';
      var pasteLabel = this.ctxData.kind === 'page' ? 'Paste page' : this.ctxData.kind === 'person' ? 'Paste person' : this.ctxData.kind === 'branding' ? 'Paste branding' : 'Paste module';
      var canPaste = !!(this.lanes.module || this.lanes.page || this.lanes.person || this.lanes.branding);
      return '<section class="cola-col" aria-label="Context">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('shieldCheck', 'ic--sm') + 'Active target</span>' +
          '<span class="cola-pill ' + (isModule ? 'cola-pill--ready' : 'cola-pill--empty') + '">' + esc(this.ctxData.label) + '</span></div>' +
        '<div class="cola-col__scroll">' +
          '<div class="cola-card">' +
            '<div class="cola-kv"><span class="cola-kv__k">Context</span><span class="cola-kv__v">' + esc(this.ctxData.kind) + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Bound</span><span class="cola-kv__v">this tab</span></div>' +
          '</div>' +
          '<div class="cola-col__head" style="padding-top:2px"><span class="cola-col__lbl">' + ic('squaresFour', 'ic--sm') + 'Clipboard lanes</span><span class="cola-muted">4 domains</span></div>' +
          lanes.map(function (l) {
            var s = this.laneSummary(l.k, l.snap);
            return '<div class="cola-lane cola-lane--' + l.k + '"><span class="cola-lane__ic">' + ic(l.icon, 'ic--sm') + '</span>' +
              '<span class="cola-lane__meta"><span class="cola-lane__name">' + esc(l.name) +
                ' <span class="cola-pill ' + (s ? 'cola-pill--ready' : 'cola-pill--empty') + '">' + (s ? 'Ready' : 'Empty') + '</span></span>' +
                '<span class="cola-lane__sub">' + esc(s ? s.title + ' · ' + s.sub : 'Nothing copied yet') + '</span></span></div>';
          }, this).join('') +
        '</div>' +
        '<div class="cola-split">' +
          '<button class="cola-split__half" data-cola-action="copy-module">' + esc(copyLabel) + '</button>' +
          '<button class="cola-split__half cola-split__half--primary" data-cola-action="paste-module"' + (canPaste ? '' : ' disabled') + '>' + esc(pasteLabel) + '</button>' +
        '</div>' +
      '</section>';
    },

    renderModulesTab() {
      var snap = this.lanes.module;
      var summary = this.laneSummary('module', snap);
      var groups = this.moduleGroups(snap);
      var sel = this.selectedGroups();
      var selCount = 0;
      groups.forEach(function (g) { if (sel.indexOf(g.id) >= 0) selCount += g.count; });
      var hist = this.history || [];
      var pres = this.presets || [];

      var clip = snap
        ? '<div class="cola-card">' +
            '<div class="cola-kv"><span class="cola-kv__k">Title</span><span class="cola-kv__v">' + esc(summary.title) + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Definition</span><span class="cola-kv__v">' + esc((snap.topLevel && snap.topLevel.definition && snap.topLevel.definition.text) || 'none') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Region</span><span class="cola-kv__v">' + esc((snap.topLevel && snap.topLevel.region && snap.topLevel.region.text) || 'none') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Editor</span><span class="cola-kv__v">' + esc(snap.contentEditor ? snap.contentEditor.type : 'none') + '</span></div>' +
          '</div>'
        : '<div class="cola-banner cola-banner--info">' + ic('warning', 'ic--sm') + '<span>No module in the clipboard. Open a module editor and click Copy.</span></div>';

      var groupChecks = groups.map(function (g) {
        var on = sel.indexOf(g.id) >= 0;
        return '<button class="cola-check ' + (on ? 'on' : '') + '" data-cola-action="group" data-cola-group="' + g.id + '">' +
          '<span class="cola-check__box">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-check__t"><span class="cola-check__n">' + esc(g.label) + '</span>' +
          '<span class="cola-check__s">' + (g.count ? g.count + (g.count === 1 ? ' field' : ' fields') + (g.hint ? ' · ' + esc(g.hint) : '') : 'none') + '</span></span>' +
        '</button>';
      }).join('');

      var histRows = hist.length
        ? hist.map(function (item, i) {
            return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(item.title || 'Module') + '</span><br>' +
              '<span class="cola-row__s">' + esc((item.propCount || 0) + ' props · ' + (item.copiedAt || '')) + '</span></span>' +
              '<span class="cola-row__acts">' +
                '<button class="cola-btn cola-btn--sm" data-cola-action="history-load" data-cola-index="' + i + '">Load</button>' +
                '<button class="cola-btn cola-btn--sm" data-cola-action="history-paste" data-cola-index="' + i + '">Paste</button>' +
                '<button class="cola-iconbtn" data-cola-action="history-delete" data-cola-index="' + i + '" aria-label="Delete">' + ic('x', 'ic--sm') + '</button>' +
              '</span></div>';
          }).join('')
        : '<div class="cola-muted">No history yet.</div>';

      var presetRows = pres.length
        ? pres.map(function (item, i) {
            return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(item.name) + '</span><br>' +
              '<span class="cola-row__s">' + esc((item.data && item.data.propCount) || 0) + ' props</span></span>' +
              '<span class="cola-row__acts">' +
                '<button class="cola-btn cola-btn--sm" data-cola-action="preset-load" data-cola-index="' + i + '">Load</button>' +
                '<button class="cola-iconbtn" data-cola-action="preset-delete" data-cola-index="' + i + '" aria-label="Delete">' + ic('x', 'ic--sm') + '</button>' +
              '</span></div>';
          }).join('')
        : '<div class="cola-muted">No presets yet.</div>';

      return '<section class="cola-col" aria-label="Modules">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('squaresFour', 'ic--sm') + 'Module</span>' +
          '<span class="cola-muted">' + (snap ? selCount + ' of ' + (snap.propCount || 0) + ' fields' : 'empty') + '</span></div>' +
        '<div class="cola-col__scroll">' +
          '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Clipboard</span>' +
            (snap ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="clear-clipboard">Clear</button>' : '') + '</div>' +
          clip +
          '<div class="cola-col__head"><span class="cola-col__lbl">Inject groups</span>' +
            '<span class="cola-col__toggles"><button class="cola-minibtn" data-cola-action="groups-all">All</button><button class="cola-minibtn" data-cola-action="groups-none">None</button></span></div>' +
          '<div class="cola-checks">' + groupChecks + '</div>' +
          (snap ? '<button class="cola-btn cola-btn--primary cola-btn--block" data-cola-action="paste-module">' + ic('clipboard', 'ic--sm') + 'Paste selected</button>' : '') +
          '<div class="cola-col__head"><span class="cola-col__lbl">History</span>' +
            (hist.length ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="clear-history">Clear all</button>' : '') + '</div>' +
          '<div>' + histRows + '</div>' +
          '<div class="cola-col__head"><span class="cola-col__lbl">Presets</span><span class="cola-muted">' + pres.length + ' saved</span></div>' +
          '<div>' + presetRows + '</div>' +
          '<div class="cola-inputrow"><input class="cola-input" type="text" placeholder="Save as preset..." data-cola-preset-input /><button class="cola-btn cola-btn--sm" data-cola-action="preset-save">Save</button></div>' +
          '<div class="cola-io">' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="export">' + ic('download', 'ic--sm') + 'Export JSON</button>' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="import">Import JSON</button>' +
            '<input type="file" accept=".json" data-cola-import-file style="display:none" />' +
          '</div>' +
        '</div>' +
      '</section>';
    },

    renderColB() {
      var t = this.state.tab;
      if (t === 'modules') return this.renderModulesTab();
      var stubs = {
        page: ['Page', 'fileText', 'Properties, modules list, crawl and paste gate arrive in Phase 3.'],
        people: ['People', 'usersThree', 'Person, department copy/paste and ZIP arrive in Phase 4.'],
        branding: ['Branding', 'palette', 'The 7 panels and skipped-field review arrive in Phase 5.'],
        bulk: ['Bulk inactivate', 'listChecks', 'Scope, scan and inactivate arrive in Phase 6.'],
        audit: ['Audit', 'shieldCheck', 'Timeline, diff and restore points arrive in Phase 9.']
      }[t];
      return '<section class="cola-col" aria-label="Workspace">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic(stubs[1], 'ic--sm') + esc(stubs[0]) + '</span></div>' +
        '<div class="cola-banner cola-banner--info">' + ic('warning', 'ic--sm') + '<span>' + esc(stubs[2]) + '</span></div>' +
      '</section>';
    },

    renderColC() {
      var run = this.run;
      var runHtml = run
        ? '<div class="cola-run" role="progressbar" aria-valuemin="0" aria-valuemax="' + (run.total || 0) + '" aria-valuenow="' + (run.done || 0) + '" aria-label="' + esc(run.label) + '">' +
            '<div class="cola-run__top">' + ic('arrowClockwise', 'ic--sm') + '<span class="cola-run__title">' + esc(run.label) + '</span><span class="cola-run__phase">' + esc(run.phase) + '</span></div>' +
            '<div class="cola-run__bar"><i style="width:' + (run.total ? Math.round(run.done / run.total * 100) : 8) + '%"></i></div>' +
            '<div class="cola-run__step">' + (run.total ? esc(run.done + ' of ' + run.total) : 'in progress') + '</div>' +
            '<div class="cola-run__ctrls"><button class="cola-btn cola-btn--danger cola-btn--sm" disabled title="Controls arrive with the tab that owns the run">' + ic('pause', 'ic--sm') + 'Cancel</button></div>' +
          '</div>'
        : '<div class="cola-banner cola-banner--ok">' + ic('checkCircle', 'ic--sm') + '<span>No run active on this tab.</span></div>';
      return '<section class="cola-col" aria-label="Runs">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('arrowClockwise', 'ic--sm') + 'Runs</span><span class="cola-muted">' + (run ? '1 active' : 'idle') + '</span></div>' +
        '<div class="cola-col__scroll">' +
          runHtml +
          '<div class="cola-col__head" style="padding-top:2px"><span class="cola-col__lbl">' + ic('clipboard', 'ic--sm') + 'Recent</span><span class="cola-muted">' + ((this.history || []).length) + ' items</span></div>' +
          ((this.history || []).length
            ? (this.history || []).slice(0, 5).map(function (item, i) {
                return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(item.title || 'Module') + '</span><br>' +
                  '<span class="cola-row__s">' + esc((item.propCount || 0) + ' props · ' + (item.copiedAt || '')) + '</span></span>' +
                  '<button class="cola-btn cola-btn--sm" data-cola-action="history-load" data-cola-index="' + i + '">Load</button></div>';
              }).join('')
            : '<div class="cola-muted">No copies yet.</div>') +
        '</div>' +
      '</section>';
    }
  };

  function MAXH() { return Math.max(240, Math.round((window.innerHeight || 800) * 0.8)); }

  // ---------- boot ----------
  async function boot() {
    try {
      var pref = await storageGet([KEYS.shell, KEYS.enabled, KEYS.state, KEYS.theme]);
      // Feature flag: q4_shell === 'popup' disables the dock; default dock on.
      if (pref[KEYS.shell] === 'popup') return;
      if (pref[KEYS.enabled] === false) return;
      var st = pref[KEYS.state] || {};
      Dock.state.collapsed = !!st.collapsed;
      Dock.state.height = Math.max(MIN_H, Math.min(MAXH(), st.height || DEFAULT_H));
      Dock.state.tab = st.tab || 'modules';
      Dock.state.groups = Array.isArray(st.groups) ? st.groups : null;
      Dock.state.theme = (pref[KEYS.theme] === 'light') ? 'light' : 'dark';
      try { Dock.version = (chrome.runtime.getManifest && chrome.runtime.getManifest().version) || ''; } catch (_) {}
      document.documentElement.classList.add('cola-dock-on');
      Dock.mount();
      await Dock.refresh();
      // live refresh on storage changes from the engine / other surfaces
      try {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area !== 'local') return;
          Object.keys(changes).forEach(function (k) {
            if (k === KEYS.crawl || k === KEYS.pagePaste || k === KEYS.bulkScan || k === KEYS.bulkState ||
                k === KEYS.personBulk || k === KEYS.personPaste || k === KEYS.module || k === KEYS.page ||
                k === KEYS.person || k === KEYS.branding || k === KEYS.history || k === KEYS.presets) {
              Dock.refresh();
            }
          });
        });
      } catch (_) {}
      // context can change after CMS postbacks that swap content without reload
      var ctxTimer = null;
      try {
        new MutationObserver(function () {
          if (ctxTimer) return;
          ctxTimer = setTimeout(function () { ctxTimer = null; var c = Dock.detectContext(); if (c.kind !== Dock.ctxData.kind) Dock.refresh(); }, 400);
        }).observe(document.body, { childList: true, subtree: true });
      } catch (_) {}
    } catch (e) {
      try { console.warn('[cola:dock] boot failed', e); } catch (_) {}
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
