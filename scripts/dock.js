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
  var COLLAPSED_H = 56;
  var MIN_W = 300;
  var MAX_W = 900;
  var COLLAPSED_W = 44;
  var KEYS = {
    shell: 'q4_shell',
    enabled: 'q4_dock_enabled',
    state: 'q4_dock_state',
    theme: 'q4_theme',
    module: 'q4_copied_module',
    page: 'q4_page_snapshot',
    pageSel: 'q4_page_selection',
    person: 'q4_person_snapshot',
    branding: 'q4_branding_snapshot',
    brandingSel: 'q4_branding_selection',
    ctxOverride: 'q4_ctx_override',
    history: 'q4_copy_history',
    presets: 'q4_presets',
    crawl: 'q4_page_crawl',
    pagePaste: 'q4_page_paste',
    bulkScan: 'q4_bulk_inact_scan',
    bulkState: 'q4_bulk_inact_state',
    bulkLast: 'q4_bulk_inact_last',
    bulkScope: 'q4_bulk_scope',
    bulkDateFilter: 'q4_bulk_date_filter',
    bulkDateCol: 'q4_bulk_date_col',
    bulkJunkFilter: 'q4_bulk_junk_filter',
    auditLog: 'q4_audit_log',
    restorePoints: 'q4_restore_points',
    personBulk: 'q4_person_bulk',
    personPaste: 'q4_person_paste',
    faqSnapshot: 'q4_faq_snapshot',
    faqSelection: 'q4_faq_selection',
    faqRun: 'q4_faq_run',
    faqLast: 'q4_faq_last'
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
    check: 'M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z',
    gitDiff: 'M112,152a8,8,0,0,0-8,8v28.69L66.34,151A8,8,0,0,1,64,145.37V95a32,32,0,1,0-16,0v50.38a23.85,23.85,0,0,0,7,17L92.69,200H64a8,8,0,0,0,0,16h48a8,8,0,0,0,8-8V160A8,8,0,0,0,112,152ZM40,64A16,16,0,1,1,56,80,16,16,0,0,1,40,64Zm168,97V110.63a23.85,23.85,0,0,0-7-17L163.31,56H192a8,8,0,0,0,0-16H144a8,8,0,0,0-8,8V96a8,8,0,0,0,16,0V67.31L189.66,105a8,8,0,0,1,2.34,5.66V161a32,32,0,1,0,16,0Zm-8,47a16,16,0,1,1,16-16A16,16,0,0,1,200,208Z',
    sidebarSimple: 'M216,40H40A16,16,0,0,0,24,56V200a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A16,16,0,0,0,216,40ZM40,56H80V200H40ZM216,200H96V56H216V200Z',
    splitHorizontal: 'M200,40H56A16,16,0,0,0,40,56V200a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40ZM56,56h64V200H56ZM200,200H136V56h64V200Z',
    books: 'M231.65,194.55,198.46,36.75a16,16,0,0,0-19-12.39L132.65,34.42a16.08,16.08,0,0,0-12.3,19l33.19,157.8A16,16,0,0,0,169.16,224a16.25,16.25,0,0,0,3.38-.36l46.81-10.06A16.09,16.09,0,0,0,231.65,194.55ZM136,50.15c0-.06,0-.09,0-.09l46.8-10,3.33,15.87L139.33,66Zm6.62,31.47,46.82-10.05,3.34,15.9L146,97.53Zm6.64,31.57,46.82-10.06,13.3,63.24-46.82,10.06ZM216,197.94l-46.8,10-3.33-15.87L212.67,182,216,197.85C216,197.91,216,197.94,216,197.94ZM104,32H56A16,16,0,0,0,40,48V208a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V48A16,16,0,0,0,104,32ZM56,48h48V64H56Zm0,32h48v96H56Zm48,128H56V192h48v16Z',
    // Phase 10 (v0.14.0): FAQ cloner
    question: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm0-136c-16.54,0-30,11.66-30,26v2a8,8,0,0,0,16,0v-2c0-5.51,6.28-10,14-10s14,4.49,14,10-6.28,10-14,10a8,8,0,0,0-8,8v8a8,8,0,0,0,16,0v-1.07c13.63-2.87,22-12.16,22-24.93C158,91.66,144.54,80,128,80Z'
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
    { id: 'faq', icon: 'question', label: 'FAQ' },
    { id: 'branding', icon: 'palette', label: 'Branding' },
    { id: 'bulk', icon: 'listChecks', label: 'Bulk' },
    { id: 'audit', icon: 'shieldCheck', label: 'Audit' },
    { id: 'library', icon: 'books', label: 'Library' }
  ];

  // V6 destinations (doc 14 §7): the 8 surfaces fold into 3, plus the ⌘K palette.
  var NAV = [
    { id: 'now', label: 'Now' },
    { id: 'library', label: 'Library' },
    { id: 'activity', label: 'Activity' }
  ];

  // the V6 LED glyph (context chip + Ready badge): outlined box with a signal-ink dot
  var LED_SVG = '<svg class="cola-chipled" width="15" height="10" viewBox="0 0 15 10" aria-hidden="true">' +
    '<rect x="1" y="1" width="13" height="8" rx="2" fill="none" stroke="currentColor" stroke-opacity=".45"/>' +
    '<circle cx="7.5" cy="5" r="2" fill="currentColor"/></svg>';

  var Dock = {
    el: null,
    state: { collapsed: false, height: DEFAULT_H, width: 400, tab: 'modules', destination: 'now', nowView: 'payload', theme: 'dark', groups: null, mode: 'bottom', prevMode: 'bottom', paletteOpen: false, paletteQuery: '', paletteIndex: 0, ctxMenuOpen: false, libQuery: '' },
    ctxData: { kind: 'unknown', label: 'Unknown page' },
    lanes: { module: null, page: null, person: null, branding: null },
    history: [],
    presets: [],
    pageSel: null,
    pageGate: null,
    pageDry: null,
    pageShowDismissed: false,
    barPasteMenu: false,
    brandingSel: null,
    brandingShowDismissed: false,
    bulkScan: null,
    bulkState: null,
    bulkLast: null,
    bulkScope: 'single',
    bulkDateFilter: null,
    bulkDateCol: null,
    bulkJunkFilter: null,
    auditLog: [],
    restorePoints: [],
    auditSelected: null,
    auditDiffLines: null,
    auditSession: null,
    faqSnapshot: null,
    faqSelection: null,
    faqRun: null,
    faqLast: null,
    faqDraft: null,
    faqLists: null,
    faqGroupsOpen: {},
    faqPicking: false,
    faqPickConfirm: null,
    faqPendingPick: null,
    faqRemoveConfirm: null,
    run: null,
    _pasteDepth: 0,           // sync pastes currently under the shader overlay
    _pasteOverlayAuto: false, // auto-collapsed once for the current paste run
    scrollRoot: null,
    ready: false,

    // ---------- context ----------
    // On the page the engine modules answer synchronously. In the detached host
    // window they are async message proxies, so this is async either way.
    async detectContext() {
      if (!document.documentElement.hasAttribute('data-cola-host')) {
        try {
          if (window.Q4Faq && window.Q4Faq.isFaqQuestionPage && window.Q4Faq.isFaqQuestionPage())
            return { kind: 'faqquestion', label: 'FAQ question' };
          if (window.Q4Faq && window.Q4Faq.isFaqEditPage && window.Q4Faq.isFaqEditPage())
            return { kind: 'faqedit', label: 'FAQ editor' };
          if (window.Q4Faq && window.Q4Faq.isFaqNewPage && window.Q4Faq.isFaqNewPage())
            return { kind: 'faqnew', label: 'New FAQ list' };
          if (window.Q4Faq && window.Q4Faq.isFaqListPage && window.Q4Faq.isFaqListPage())
            return { kind: 'faqlist', label: 'FAQ list' };
          if (window.Q4Cloner && window.Q4Cloner.isBrandingPage && window.Q4Cloner.isBrandingPage())
            return { kind: 'branding', label: 'Global Branding' };
          if (window.Q4Cloner && window.Q4Cloner.isPageEditPage && window.Q4Cloner.isPageEditPage())
            return { kind: 'page', label: 'Page editor' };
          if (window.Q4Cloner && window.Q4Cloner.isPersonEditPage && window.Q4Cloner.isPersonEditPage())
            return { kind: 'person', label: 'Person editor' };
          if (window.Q4Person && window.Q4Person.isPersonListPage && window.Q4Person.isPersonListPage())
            return { kind: 'personlist', label: 'Person list' };
          if (window.Q4BulkInact && window.Q4BulkInact.isListPage && window.Q4BulkInact.isListPage())
            return { kind: 'listgrid', label: 'List grid' };
          if (document.querySelector('table.grid-list[id$="_dataGrid"]'))
            return { kind: 'listgrid', label: 'List grid' };
          if (document.querySelector('div[id*="_divEdit"]'))
            return { kind: 'module', label: 'Module editor' };
        } catch (_) {}
        return { kind: 'unknown', label: 'Unknown page' };
      }
      // Detached host: ask the bound CMS tab over the message channel.
      try {
        if (await this.hostPing('isFaqQuestionPage')) return { kind: 'faqquestion', label: 'FAQ question' };
        if (await this.hostPing('isFaqEditPage')) return { kind: 'faqedit', label: 'FAQ editor' };
        if (await this.hostPing('isFaqNewPage')) return { kind: 'faqnew', label: 'New FAQ list' };
        if (await this.hostPing('isFaqListPage')) return { kind: 'faqlist', label: 'FAQ list' };
        if (await this.hostPing('isBrandingPage')) return { kind: 'branding', label: 'Global Branding' };
        if (await this.hostPing('isPageEditPage')) return { kind: 'page', label: 'Page editor' };
        if (await this.hostPing('isPersonEditPage')) return { kind: 'person', label: 'Person editor' };
        if (await this.hostPing('isPersonListPage')) return { kind: 'personlist', label: 'Person list' };
        if (await this.hostPing('isListPage')) return { kind: 'listgrid', label: 'List grid' };
        if (await this.hostPing('isModuleEditPage')) return { kind: 'module', label: 'Module editor' };
      } catch (_) {}
      return { kind: 'unknown', label: 'Unknown page' };
    },
    async hostPing(name) {
      try {
        if (window.Q4Faq && window.Q4Faq[name]) return !!(await window.Q4Faq[name]());
        if (window.Q4Cloner && window.Q4Cloner[name]) return !!(await window.Q4Cloner[name]());
        if (window.Q4Person && window.Q4Person[name]) return !!(await window.Q4Person[name]());
        if (window.Q4BulkInact && window.Q4BulkInact[name]) return !!(await window.Q4BulkInact[name]());
      } catch (_) {}
      return false;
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
      var keys = [KEYS.module, KEYS.page, KEYS.person, KEYS.branding, KEYS.history, KEYS.presets, KEYS.pageSel, KEYS.personBulk, KEYS.personPaste, KEYS.brandingSel, KEYS.bulkScan, KEYS.bulkState, KEYS.bulkLast, KEYS.bulkScope, KEYS.bulkDateFilter, KEYS.bulkDateCol, KEYS.bulkJunkFilter, KEYS.auditLog, KEYS.restorePoints, KEYS.state,
        KEYS.faqSnapshot, KEYS.faqSelection, KEYS.faqRun, KEYS.faqLast, KEYS.ctxOverride];
      var r = await storageGet(keys);
      this.lanes.module = r[KEYS.module] || null;
      this.lanes.page = r[KEYS.page] || null;
      this.lanes.person = r[KEYS.person] || null;
      this.lanes.branding = r[KEYS.branding] || null;
      this.ctxOverride = r[KEYS.ctxOverride] || null;
      this.history = r[KEYS.history] || [];
      this.presets = r[KEYS.presets] || [];
      this.pageSel = r[KEYS.pageSel] || this.pageSel || null;
      this.personBulk = r[KEYS.personBulk] || null;
      this.personPaste = r[KEYS.personPaste] || null;
      if (Array.isArray(r[KEYS.brandingSel]) && r[KEYS.brandingSel].length) this.brandingSel = r[KEYS.brandingSel];
      this.bulkScan = r[KEYS.bulkScan] || null;
      this.bulkState = r[KEYS.bulkState] || null;
      this.bulkLast = r[KEYS.bulkLast] || null;
      this.bulkScope = (r[KEYS.bulkScope] === 'all') ? 'all' : 'single';
      this.bulkDateFilter = r[KEYS.bulkDateFilter] || null;
      this.bulkDateCol = r[KEYS.bulkDateCol] || null;
      this.bulkJunkFilter = (r[KEYS.bulkJunkFilter] === false) ? false : true;
      this.auditLog = r[KEYS.auditLog] || [];
      this.restorePoints = r[KEYS.restorePoints] || [];
      this.faqSnapshot = r[KEYS.faqSnapshot] || null;
      this.faqSelection = r[KEYS.faqSelection] || null;
      if (window.Q4Faq && window.Q4Faq.getSnapshot) {
        try {
          this.faqSnapshot = await window.Q4Faq.getSnapshot();
          this.faqSelection = await window.Q4Faq.getSelection();
        } catch (_) {}
      }
      this.faqRun = r[KEYS.faqRun] || null;
      this.faqLast = r[KEYS.faqLast] || null;
      try {
        this.faqPendingPick = (window.Q4Faq && window.Q4Faq.getPendingPick && window.Q4Faq.getPendingPick()) || null;
      } catch (_) { this.faqPendingPick = null; }
      var st = r[KEYS.state] || {};
      if (st.mode && st.mode !== this.state.mode) {
        this.state.mode = st.mode;
        if (st.mode !== 'detached') this.state.prevMode = st.mode;
      }
      if (st.prevMode) this.state.prevMode = st.prevMode;
      this.applyModeAttr();
      this.run = await this.computeRun();
      this.syncOverlay();
      this.patchEngineOverlays();
      this.ctxData = await this.detectContext();
      this.ctxTarget = this.resolveCtxTarget();
      try {
        this.faqPicking = !!(window.Q4Faq && window.Q4Faq.isPicking && await window.Q4Faq.isPicking());
      } catch (_) { this.faqPicking = false; }
      if (this.ctxData.kind === 'faqlist' && window.Q4Faq && window.Q4Faq.findExistingLists) {
        try { this.faqLists = await window.Q4Faq.findExistingLists(); }
        catch (_) { this.faqLists = this.faqLists || []; }
      }
      this.render();
    },

    async computeRun() {
      var r = await storageGet([KEYS.crawl, KEYS.pagePaste, KEYS.bulkScan, KEYS.bulkState, KEYS.personBulk, KEYS.personPaste, KEYS.faqRun]);
      function doneLen(s) { return (s && (s.done && s.done.length)) || 0; }
      function total(s) { return (s && (s.total || (s.queue && s.queue.length) || (s.createQueue && s.createQueue.length))) || 0; }
      var s;
      s = r[KEYS.crawl];
      if (s && s.queue && s.queue.length) return { engine: 'crawl', label: 'Copying page contents', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.pagePaste];
      if (s && s.phase) return { engine: 'page-paste', label: s.phase === 'mother-save' ? 'Saving page properties' : (s.phase === 'create' ? 'Provisioning modules' : 'Pasting page modules'), phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.bulkState];
      if (s && s.phase) return { engine: 'bulk-inact', label: s.phase === 'verify' ? 'Verifying inactivation' : 'Inactivating list items', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.bulkScan];
      if (s && !s.done) return { engine: 'bulk-scan', label: 'Scanning list', phase: 'running', done: (s.visited && s.visited.length) || 0, total: null };
      s = r[KEYS.personPaste];
      if (s && s.queue && !s.finished) return { engine: 'dept-paste', label: 'Pasting department', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.personBulk];
      if (s && s.queue && !s.finished) return { engine: 'dept-copy', label: 'Copying department', phase: 'running', done: doneLen(s), total: total(s) };
      s = r[KEYS.faqRun];
      if (s && !s.finished && !s.cancelled) {
        var item = s.queue && s.queue[s.index];
        return {
          engine: 'faq',
          label: 'Cloning FAQ lists',
          phase: item ? ('list ' + ((s.index || 0) + 1) + '/' + (s.queue || []).length + ' · ' + (item.name || '')) : 'running',
          done: doneLen(s),
          total: total(s)
        };
      }
      return null;
    },

    // ---------- paste shader overlay ----------
    // The "scan" overlay covers the CMS content while a paste is running. It
    // lives OUTSIDE .cola-dock (appended to document.body) so --cola-* tokens
    // are not in scope — colors are hardcoded like the FAQ picker. The dock
    // (z 2147482000) stays clickable above it (overlay z 2147481990).
    pasteOverlayOn(label) {
      this._pasteDepth = (this._pasteDepth || 0) + 1;
      this.showOverlay(label || 'Pasting…');
    },
    pasteOverlayOff() {
      this._pasteDepth = Math.max(0, (this._pasteDepth || 0) - 1);
      if (this._pasteDepth > 0) return;
      var run = this.run;
      if (run && (run.engine === 'page-paste' || run.engine === 'dept-paste')) return; // run keeps the overlay up
      this.hideOverlay();
    },
    syncOverlay() {
      var run = this.run;
      if (run && (run.engine === 'page-paste' || run.engine === 'dept-paste' || run.engine === 'crawl' || run.engine === 'dept-copy')) {
        // auto-collapse once, on the rising edge only — never fight the user
        // if they expand mid-run (flag resets when the paste run ends).
        if (!this._pasteOverlayAuto) {
          this._pasteOverlayAuto = true;
          if (this.state.mode !== 'detached' && !this.state.collapsed) this.setCollapsed(true);
        }
        this.showOverlay(run.label + (run.total ? ' ' + (run.done || 0) + '/' + run.total : ''));
        this.showRunToast(run);
        return;
      }
      if (this._pasteOverlayAuto) this._pasteOverlayAuto = false;
      if ((this._pasteDepth || 0) > 0) return; // sync paste still in flight
      this.hideOverlay();
      this.hideRunToast();
    },
    // persistent run toast while the shader covers the page: Pause/Resume live
    // here (user decision — the modal is gone, the toast is the control)
    showRunToast(run) {
      var host = document.getElementById('q4faq-toast-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'q4faq-toast-host';
        host.className = 'q4faq-toast-host';
        (document.body || document.documentElement).appendChild(host);
      }
      var t = document.getElementById('cola-run-toast');
      if (!t) {
        t = document.createElement('div');
        t.id = 'cola-run-toast';
        t.className = 'q4faq-toast q4-run-toast';
        var self = this;
        var mk = function (label, action) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'q4-run-toast__btn';
          b.textContent = label;
          b.addEventListener('click', function () { try { self[action](); } catch (_) {} });
          return b;
        };
        t.appendChild(mk('Pause', 'cancelRun'));
        t.appendChild(mk('Resume', 'resumeRun'));
        host.appendChild(t);
      }
      var lab = t.querySelector('.q4-run-toast__label');
      if (!lab) {
        lab = document.createElement('span');
        lab.className = 'q4-run-toast__label';
        t.insertBefore(lab, t.firstChild);
      }
      lab.textContent = (run.label || 'Run') + (run.total ? ' ' + (run.done || 0) + '/' + run.total : '') + ' — running';
    },
    hideRunToast() {
      var t = document.getElementById('cola-run-toast');
      if (t) { try { t.remove(); } catch (_) {} }
    },
    // The engines each render their own modal overlay (showOverlay /
    // setOverlayProgress / completeOverlay / failOverlay). The shader replaces
    // that modal: these wrappers route every engine overlay call into the
    // shader. Same isolated world — pure UI delegation, engine logic intact.
    patchEngineOverlays() {
      var self = this;
      [window.Q4Branding, window.Q4Page, window.Q4BulkInact, window.Q4Person, window.Q4Cloner].forEach(function (ns) {
        if (!ns || ns.__colaShaderPatched) return;
        if (typeof ns.showOverlay !== 'function') return;
        ns.__colaShaderPatched = true;
        ns.showOverlay = function (a) {
          var m = typeof a === 'string' ? a : '';
          // branding passes bare modes; the other engines pass full sentences
          var label = (m === 'copy') ? 'Copying branding…' : (m === 'paste') ? 'Pasting branding…' : (m || 'Working…');
          self.showOverlay(label);
        };
        if (typeof ns.setOverlayProgress === 'function') {
          ns.setOverlayProgress = function (msg) { self.showOverlay(String(msg || 'Working…')); };
        }
        if (typeof ns.completeOverlay === 'function') {
          ns.completeOverlay = function (opts) {
            opts = opts || {};
            self.showOverlay('✓ ' + (opts.title || 'Done'));
            self.toast((opts.title || 'Done') + ((opts.lines || []).length ? ' — ' + opts.lines.join(' ') : ''), 'success');
            setTimeout(function () { self.hideOverlay(); }, 1600);
          };
        }
        if (typeof ns.failOverlay === 'function') {
          ns.failOverlay = function (msg) {
            self.showOverlay('✕ Operation failed');
            self.toast(String(msg || 'Operation failed'), 'error');
            setTimeout(function () { self.hideOverlay(); }, 2600);
          };
        }
        if (typeof ns.hideOverlay === 'function') ns.hideOverlay = function () { self.hideOverlay(); };
      });
    },
    showOverlay(caption) {
      var ov = document.getElementById('cola-shader');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'cola-shader';
        ov.className = 'cola-shader';
        ov.innerHTML =
          '<canvas class="cola-shader__dots"></canvas>' +
          '<div class="cola-shader__cap"><span class="cola-shader__dot"></span><span class="cola-shader__caplabel"></span></div>';
        (document.body || document.documentElement).appendChild(ov);
      }
      var lab = ov.querySelector('.cola-shader__caplabel');
      if (lab) lab.textContent = caption || 'Working…';
      ov.classList.remove('cola-shader--off');
      this._shaderRun(ov);
    },
    // dot-matrix wave (user reference video): a grid of dots over a near-black
    // veil; a diagonal wavefront sweeps left→right lighting dots up near the
    // front, which then fade back to a dim base state. Canvas + rAF so the
    // whole viewport animates at compositor cost.
    _shaderRun(ov) {
      if (this._shaderRAF) return;
      var reduced = false;
      try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
      var canvas = ov.querySelector('.cola-shader__dots');
      var ctx = null;
      try { ctx = canvas.getContext && canvas.getContext('2d'); } catch (_) { ctx = null; }
      if (!ctx) return; // no 2D context (sandboxed/test env): the veil + caption still show
      var dpr = Math.min(1.5, window.devicePixelRatio || 1);
      var SPACING = 28 * dpr, WAVE = 300 * dpr, SPEED = 0.42; // sweep ≈ 2.4 viewport-widths… px/ms normalized below
      var dots = [];
      function build() {
        canvas.width = Math.floor(window.innerWidth * dpr);
        canvas.height = Math.floor(window.innerHeight * dpr);
        dots.length = 0;
        for (var y = SPACING; y < canvas.height; y += SPACING) {
          for (var x = SPACING; x < canvas.width; x += SPACING) {
            // deterministic color per dot: mostly signal purples, rare amber
            var h = ((x / SPACING) * 7 + (y / SPACING) * 13) % 17;
            dots.push({ x: x, y: y, c: h === 3 ? [255, 181, 71] : (h % 2 ? [167, 139, 250] : [122, 108, 255]) });
          }
        }
      }
      build();
      var self = this;
      var t0 = performance.now();
      function paint(now) {
        if (!document.getElementById('cola-shader') || ov.classList.contains('cola-shader--off')) {
          self._shaderRAF = null;
          return;
        }
        var w = canvas.width, h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        var front = ((now - t0) * (w * 0.00042)) % (w + WAVE * 2) - WAVE; // px, wraps
        for (var i = 0; i < dots.length; i++) {
          var d = dots[i];
          var k = 1 - (front - d.x + (d.y - h / 2) * 0.55) / WAVE; // diagonal tilt
          var glow = Math.max(0, Math.min(1, k));
          var a = 0.12 + glow * 0.85;
          var r = (0.9 + glow * 1.7) * dpr;
          ctx.fillStyle = 'rgba(' + d.c[0] + ',' + d.c[1] + ',' + d.c[2] + ',' + a.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(d.x, d.y, r, 0, 6.2832);
          ctx.fill();
        }
        self._shaderRAF = requestAnimationFrame(paint);
      }
      if (reduced) {
        paint(t0); // static dim grid
        self._shaderRAF = null;
      } else {
        this._shaderRAF = requestAnimationFrame(paint);
      }
    },
    hideOverlay() {
      var ov = document.getElementById('cola-shader');
      if (!ov || ov.classList.contains('cola-shader--off')) return;
      ov.classList.add('cola-shader--off');
      setTimeout(function () {
        // only remove if it wasn't re-shown in the meantime (run hand-off)
        if (ov.classList.contains('cola-shader--off')) { try { ov.remove(); } catch (_) {} }
      }, 220);
    },

    // ---------- module actions (reuse the engine) ----------
    async copyModule() {
      if (!window.Q4Cloner) { this.toast('Engine not loaded on this page.', 'warn'); return; }
      this.pasteOverlayOn('Copying module');
      try {
        var data = await window.Q4Cloner.extractData();
        // F2: identification metadata — where/when this payload was captured,
        // so the payload card can name it unambiguously later.
        try {
          data._meta = {
            capturedAt: Date.now(),
            host: (window.location && window.location.hostname) || '',
            path: (window.location && window.location.pathname) || ''
          };
        } catch (_) {}
        await window.Q4Cloner.setStorage(KEYS.module, data);
        if (window.Q4Cloner.saveToHistory) await window.Q4Cloner.saveToHistory(data);
        try {
          console.log('[cola:clone][copy-dock] contentEditor=' +
            (data.contentEditor ? data.contentEditor.type + ':' + String(data.contentEditor.html || data.contentEditor.raw || '').length + ' chars' : 'none'));
        } catch (_) {}
        var t = (data.topLevel && (data.topLevel.title || (data.topLevel.definition && data.topLevel.definition.text))) || 'Module';
        this.toast('Copied: "' + t + '" (' + (data.propCount || 0) + ' props)', 'success');
        // land on the payload review after copying (F2)
        this.state.nowView = 'payload';
        if (this.state.destination !== 'now') this.state.destination = 'now';
        this.saveState();
        await this.refresh();
      } catch (e) { this.toast('Copy failed: ' + ((e && e.message) || e), 'warn'); }
      finally { this.pasteOverlayOff(); }
    },
    async pasteModule() {
      if (!window.Q4Cloner) { this.toast('Engine not loaded on this page.', 'warn'); return; }
      var snap = this.lanes.module || (await storageGet([KEYS.module]))[KEYS.module];
      if (!snap) { this.toast('No module in clipboard. Copy a module first.', 'warn'); return; }
      var filtered = this.filterSnapshot(snap);
      try {
        console.log('[cola:clone][paste-dock] groups=' + JSON.stringify(this.selectedGroups()) +
          ' contentEditor=' + (filtered.contentEditor ? 'kept:' + filtered.contentEditor.type : (snap.contentEditor ? 'FILTERED-OUT' : 'none-in-snapshot')));
      } catch (_) {}
      var label = (snap.topLevel && (snap.topLevel.title || (snap.topLevel.definition && snap.topLevel.definition.text))) || 'Module';
      var rpId = null;
      try { rpId = await this.captureRestorePoint('module', label, await window.Q4Cloner.extractData()); } catch (_) {}
      this.pasteOverlayOn('Pasting module');
      try {
        var res = await window.Q4Cloner.injectData(filtered);
        if (res && res.appliedCount != null) {
          var missed = (res.missedProps && res.missedProps.length) || 0;
          this.toast(res.appliedCount + ' fields pasted' + (missed ? ' (' + missed + ' skipped)' : ''), missed ? 'warn' : 'success');
          await this.recordAudit({ action: 'paste-module', target: label, summary: res.appliedCount + ' fields' + (missed ? ' · ' + missed + ' skipped' : ''), ok: true, restoreId: rpId });
        }
      } catch (e) {
        this.toast('Paste failed: ' + ((e && e.message) || e), 'warn');
        await this.recordAudit({ action: 'paste-module', target: label, summary: 'failed', ok: false });
      } finally { this.pasteOverlayOff(); }
    },

    toast(msg, type) {
      try {
        if (window.Q4Cloner && window.Q4Cloner.showToast) {
          window.Q4Cloner.showToast(msg, type || 'success');
          return;
        }
      } catch (_) {}
      // Fallback for pages where the dock was injected without content.js
      // (origin sites opened from the toolbar icon).
      try {
        var host = document.getElementById('q4faq-toast-host');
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
        var filtered = this.filterSnapshot(item.data);
        try {
          console.log('[cola:clone][paste-history] groups=' + JSON.stringify(this.selectedGroups()) +
            ' contentEditor=' + (filtered.contentEditor ? 'kept:' + filtered.contentEditor.type : (item.data && item.data.contentEditor ? 'FILTERED-OUT' : 'none-in-snapshot')));
        } catch (_) {}
        var res = await window.Q4Cloner.injectData(filtered);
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

    // ---------- context-aware primary actions ----------
    primaryCopy() {
      var k = this.nowKind();
      if (k === 'page') return this.copyPage();
      if (k === 'person') return this.copyPerson();
      if (k === 'personlist') return this.copyDepartment();
      if (k === 'branding') return this.copyBranding();
      if (k === 'listgrid') return this.bulkScanStart();
      if (k === 'faq' || k === 'faqlist' || k === 'faqedit' || k === 'faqnew' || k === 'faqquestion') return this.faqDetect();
      return this.copyModule();
    },
    primaryPaste() {
      var k = this.nowKind();
      if (k === 'page') return this.pastePage();
      if (k === 'person') return this.pastePerson();
      if (k === 'personlist') return this.pasteDepartment();
      if (k === 'branding') return this.pasteBranding();
      if (k === 'listgrid') return this.bulkInactivate();
      if (k === 'faqlist') return this.faqBuildStart();
      if (k === 'faq' || k === 'faqedit' || k === 'faqnew' || k === 'faqquestion') return; // build starts on the Faq List page
      return this.pasteModule();
    },
    // primary Copy/Paste gates (rail, collapsed bar, palette, sidebar GO):
    // FAQ capture only runs on the origin page, and the build only on faqlist.
    canPrimaryCopy() {
      var k = this.nowKind();
      if (k === 'faqlist' || k === 'faqedit' || k === 'faqnew' || k === 'faqquestion') return false;
      return true;
    },
    canPrimaryPaste() {
      var k = this.nowKind();
      if (k === 'listgrid') return !!(this.bulkScan || this.bulkState);
      if (k === 'faqlist') {
        if (this.faqRun && !this.faqRun.finished && !this.faqRun.cancelled) return false;
        var sel = this.faqSelectionOrDefault();
        return !!(this.faqSnapshot && this.faqSnapshot.groups && this.faqSnapshot.groups.length && sel && sel.groupIds.length && !this.faqSnapshot.mixed);
      }
      if (k === 'faq' || k === 'faqedit' || k === 'faqnew' || k === 'faqquestion') return false;
      return !!(this.lanes.module || this.lanes.page || this.lanes.person || this.lanes.branding);
    },
    // context-named quick actions (rail + collapsed bar + chip menu). They
    // speak the RESOLVED view context (nowKind), not the raw page kind — on an
    // origin page with a branding payload loaded, the actions say Branding.
    primaryLabels() {
      var k = this.nowKind();
      if (k === 'page') return { copy: 'Copy page', paste: 'Paste page' };
      if (k === 'person') return { copy: 'Copy person', paste: 'Paste person' };
      if (k === 'personlist') return { copy: 'Copy people', paste: 'Paste people' };
      if (k === 'branding') return { copy: 'Copy branding', paste: 'Paste branding' };
      if (k === 'listgrid') return { copy: 'Scan', paste: 'Inactivate' };
      if (k === 'faq' || k === 'faqlist' || k === 'faqedit' || k === 'faqnew' || k === 'faqquestion') return { copy: 'Capture FAQ', paste: 'Build FAQ' };
      return { copy: 'Copy module', paste: 'Paste module' };
    },

    // ---------- Page tab (Phase 3) ----------
    async copyPage() {
      if (!window.Q4Cloner) return this.toast('Engine not loaded on this page.', 'warn');
      try {
        var snap = await window.Q4Cloner.pageExtract();
        // F2 pattern: identification metadata (when/where), additive, dock-level
        try {
          var cur = await storageGet([KEYS.page]);
          if (cur && cur[KEYS.page]) {
            cur[KEYS.page]._meta = {
              capturedAt: Date.now(),
              host: (window.location && window.location.hostname) || '',
              path: (window.location && window.location.pathname) || ''
            };
            await storageSet({ [KEYS.page]: cur[KEYS.page] });
          }
        } catch (_) {}
        this.toast('Page copied: ' + ((snap.properties && snap.properties.count) || 0) + ' properties, ' + ((snap.counts && snap.counts.modules) || 0) + ' active modules.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Page copy failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async copyContents() {
      try {
        if (!window.Q4Page) throw new Error('Page module not loaded. Reload the page.');
        var st = await window.Q4Page.startCrawl(null);
        this.toast('Crawling ' + (st.total || 0) + ' module(s)… the tab will navigate.', 'success');
        if (st.queue && st.queue.length && st.queue[0] && st.queue[0].href) {
          var first = st.queue[0];
          setTimeout(function () { try { window.location.href = first.href; } catch (_) {} }, 400);
        } else {
          var r = await window.Q4Cloner.maybeResumePageCrawl();
          if (!r || !r.resumed) this.toast('Nothing to crawl.', 'warn');
        }
      } catch (e) { this.toast('Crawl failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async pastePage() {
      var snap = this.lanes.page;
      if (!snap) return this.toast('No page snapshot. Copy a page first.', 'warn');
      var sel = this.pageSel || { props: true, modules: true };
      if (!sel.props && !sel.modules) return this.toast('Select Properties or Modules.', 'warn');
      var modsCount = Object.keys((snap.modules && snap.modules.data) || {}).length;
      if (sel.modules && modsCount > 0) {
        this.pageGate = { selection: sel, modsCount: modsCount, propsCount: (snap.properties && snap.properties.count) || 0 };
        this.render();
        return;
      }
      if (sel.modules && modsCount === 0) return this.toast('Modules selected but no contents copied. Run Copy contents first (or uncheck Modules).', 'warn');
      this.pasteOverlayOn('Pasting page properties');
      try {
        var res = await window.Q4Cloner.pageInject(snap, { props: true, modules: false });
        var skipped = (res.missedProps || []).filter(function (m) { return m.panel !== 'modules'; });
        this.toast(res.appliedCount + ' fields pasted' + (skipped.length ? ', ' + skipped.length + ' skipped' : '') + '. Review, then Save.', skipped.length ? 'warn' : 'success');
        await this.recordAudit({ action: 'paste-page', target: snap.label || 'Page', summary: res.appliedCount + ' props' + (skipped.length ? ' · ' + skipped.length + ' skipped' : ''), ok: true });
        await this.refresh();
      } catch (e) { this.toast('Page paste failed: ' + ((e && e.message) || e), 'warn'); }
      finally { this.pasteOverlayOff(); }
    },
    async pageGateProceed() {
      var g = this.pageGate; if (!g) return;
      var snap = this.lanes.page;
      // the props injection runs under the overlay; the engine run (set up by
      // startModulesPaste) then takes over the caption via syncOverlay
      this.pasteOverlayOn(g.selection.props ? 'Pasting page properties' : 'Pasting page modules');
      try {
        if (g.selection.props) {
          var r1 = await window.Q4Cloner.pageInject(snap, { props: true, modules: false });
          if (!r1 || !r1.success) { this.toast('Properties paste failed.', 'warn'); return; }
        }
        this.pageGate = null;
        if (!window.Q4Page) throw new Error('Page module not loaded. Reload the page.');
        // v0.13.12: properties were just injected — save the page before the
        // modules run navigates away, otherwise they are discarded on reload.
        var st = await window.Q4Page.startModulesPaste(g.selection, null, { savePropsFirst: !!g.selection.props });
        this.toast(st.phase === 'mother-save'
          ? 'Saving page properties… the tab will reload, then modules go.'
          : (st.total ? 'Inactivating ' + st.total + ' modules… the tab will navigate.' : 'Nothing to inactivate.'), 'success');
        await this.recordAudit({ action: 'paste-page-modules', target: snap.label || 'Page', summary: (st.total || 0) + ' modules (inactivate + provision)', ok: true });
        if (st.phase === 'inactivate' && st.queue && st.queue.length && st.queue[0] && st.queue[0].href) {
          var first = st.queue[0];
          setTimeout(function () { try { window.location.href = first.href; } catch (_) {} }, 400);
        } else {
          await window.Q4Cloner.maybeResumePagePaste();
        }
      } catch (e) { this.toast('Modules paste failed: ' + ((e && e.message) || e), 'warn'); }
      finally { this.pasteOverlayOff(); }
      await this.refresh();
    },
    async pageDryRun() {
      var snap = this.lanes.page;
      if (!snap) return this.toast('Copy a page first.', 'warn');
      try {
        var dest = window.Q4Page ? await window.Q4Page.extractAll() : null;
        this.pageDry = {
          props: (snap.properties && snap.properties.count) || 0,
          inactivate: (dest && dest.counts) ? dest.counts.modules : null,
          provision: Object.keys((snap.modules && snap.modules.data) || {}).length || ((snap.modules && snap.modules.meta) || []).length,
          at: new Date().toLocaleTimeString()
        };
        this.toast('Dry run: preview only, nothing was changed.', 'success');
        this.render();
      } catch (e) { this.toast('Dry run failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async togglePageOpt(which) {
      if (!window.Q4Page) return;
      var sel = await window.Q4Page.getSelection();
      sel[which] = !sel[which];
      await window.Q4Page.setSelection(sel);
      this.pageSel = sel;
      this.render();
    },
    async pageSetAllOpts(on) {
      if (!window.Q4Page) return;
      await window.Q4Page.setSelection({ props: !!on, modules: !!on });
      this.pageSel = { props: !!on, modules: !!on };
      this.render();
    },
    async clearPage() { await storageSet({ [KEYS.page]: null }); this.pageGate = null; this.pageDry = null; this.toast('Page snapshot cleared.', 'success'); await this.refresh(); },
    async pageSetDismissed(index, dismissed) {
      var snap = this.lanes.page;
      if (!snap || !snap.lastPaste || !snap.lastPaste.missed || !snap.lastPaste.missed[index]) return;
      if (dismissed) snap.lastPaste.missed[index].dismissed = true; else delete snap.lastPaste.missed[index].dismissed;
      await storageSet({ [KEYS.page]: snap });
      await this.refresh();
    },
    async pageDismissAll() {
      var snap = this.lanes.page; var rep = snap && snap.lastPaste;
      if (!rep || !rep.missed) return;
      var n = 0;
      rep.missed.forEach(function (m) { if (!m.dismissed && m.panel !== 'modules') { m.dismissed = true; n++; } });
      if (n) await storageSet({ [KEYS.page]: snap });
      this.toast(n + ' item(s) dismissed.', 'success');
      await this.refresh();
    },
    async pageClearReport() {
      var snap = this.lanes.page;
      if (snap && snap.lastPaste) { delete snap.lastPaste; await storageSet({ [KEYS.page]: snap }); }
      this.toast('Report cleared.', 'success');
      await this.refresh();
    },
    async pageLocate(id) {
      try {
        var r = await window.Q4Cloner.pageLocate(id);
        this.toast((r && r.ok) ? 'Field located.' : ((r && r.reason) || 'Field not found.'), (r && r.ok) ? 'success' : 'warn');
      } catch (e) { this.toast('Locate failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async pageCopyReport() {
      var snap = this.lanes.page; var rep = snap && snap.lastPaste;
      if (!rep || !rep.missed) return this.toast('No report to copy.', 'warn');
      var real = rep.missed.filter(function (m) { return m.panel !== 'modules'; });
      var lines = ['Cola page paste report — ' + (rep.at || '')];
      lines.push('Applied: ' + (rep.applied || 0) + ' · Skipped: ' + real.length);
      real.forEach(function (m) { lines.push('- ' + (m.dismissed ? '[dismissed] ' : '') + (m.label || m.id || 'field') + (m.reason ? ' — ' + m.reason : '')); });
      try { await navigator.clipboard.writeText(lines.join('\n')); this.toast('Report copied.', 'success'); }
      catch (e) { this.toast('Copy failed.', 'warn'); }
    },
    exportPageJson() {
      var snap = this.lanes.page;
      if (!snap) return this.toast('No page snapshot to export.', 'warn');
      try {
        var blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'q4-page-' + String(snap.projectId || 'snapshot').replace(/[^a-z0-9_-]/gi, '_').toLowerCase() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        this.toast('Page JSON exported.', 'success');
      } catch (e) { this.toast('Export failed: ' + ((e && e.message) || e), 'warn'); }
    },
    triggerPageImport() { var inp = this.el && this.el.querySelector('[data-cola-page-import-file]'); if (inp) inp.click(); },
    async handlePageImport(file) {
      if (!file) return;
      try {
        var data = JSON.parse(await file.text());
        if (!data.properties && !data.modules) throw new Error('Invalid page JSON schema');
        await storageSet({ [KEYS.page]: data });
        this.toast('Page snapshot imported.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Import failed: ' + ((e && e.message) || e), 'warn'); }
    },

    // ---------- run console controls (Phase 3: page runs; bulk rides along) ----------
    async cancelRun() {
      var run = this.run; if (!run) return;
      try {
        if (run.engine === 'crawl' && window.Q4Page) await window.Q4Page.cancelCrawl();
        else if (run.engine === 'page-paste' && window.Q4Page) await window.Q4Page.cancelPasteState();
        else if (run.engine === 'bulk-scan' && window.Q4BulkInact) await window.Q4BulkInact.cancelScan();
        else if (run.engine === 'bulk-inact' && window.Q4BulkInact) await window.Q4BulkInact.cancelInactState();
        else if (run.engine === 'dept-copy' && window.Q4Person) await window.Q4Person.cancelBulk();
        else if (run.engine === 'dept-paste' && window.Q4Person) await window.Q4Person.cancelBulkPaste();
        else if (run.engine === 'faq' && window.Q4Faq) await window.Q4Faq.cancelRun();
        else return this.toast('This run is controlled from its own tab.', 'warn');
        this.toast('Run cancelled. Progress so far is kept.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Cancel failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async resumeRun() {
      var run = this.run; if (!run) return;
      try {
        if (run.engine === 'crawl') await window.Q4Cloner.maybeResumePageCrawl();
        else if (run.engine === 'page-paste') await window.Q4Cloner.maybeResumePagePaste();
        else if ((run.engine === 'bulk-scan' || run.engine === 'bulk-inact') && window.Q4BulkInact) await window.Q4BulkInact.resumeBulk();
        else if (run.engine === 'dept-copy') await window.Q4Cloner.maybeResumePersonBulk();
        else if (run.engine === 'dept-paste') await window.Q4Cloner.maybeResumePersonBulkPaste();
        else if (run.engine === 'faq' && window.Q4Faq) await window.Q4Faq.resumeRun();
        else return this.toast('This run is controlled from its own tab.', 'warn');
        this.toast('Resume requested.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Resume failed: ' + ((e && e.message) || e), 'warn'); }
    },

    // ---------- People tab (Phase 4) ----------
    async copyPerson() {
      if (!window.Q4Cloner) return this.toast('Engine not loaded on this page.', 'warn');
      this.pasteOverlayOn('Copying person');
      try {
        var snap = await window.Q4Cloner.personExtract();
        var n = (snap.counts && snap.counts.fields) || 0;
        var im = (snap.counts && snap.counts.images) || 0;
        this.toast('Person copied: ' + n + ' fields' + (im ? ' + ' + im + ' images' : '') + '.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Person copy failed: ' + ((e && e.message) || e), 'warn'); }
      finally { this.pasteOverlayOff(); }
    },
    async pastePerson() {
      var snap = this.lanes.person;
      if (!snap) return this.toast('No person snapshot. Copy a person first.', 'warn');
      var label = snap.name || 'Person';
      var rpId = null;
      try { if (window.Q4Person) rpId = await this.captureRestorePoint('person', label, await window.Q4Person.extractAll()); } catch (_) {}
      this.pasteOverlayOn('Pasting person');
      try {
        var res = await window.Q4Cloner.personInject(snap);
        var missed = (res.missedProps && res.missedProps.length) || 0;
        this.toast((res.appliedCount || 0) + ' person fields pasted' + (missed ? ' (' + missed + ' need review)' : ''), missed ? 'warn' : 'success');
        await this.recordAudit({ action: 'paste-person', target: label, summary: (res.appliedCount || 0) + ' fields' + (missed ? ' · ' + missed + ' skipped' : ''), ok: true, restoreId: rpId });
      } catch (e) {
        this.toast('Person paste failed: ' + ((e && e.message) || e), 'warn');
        await this.recordAudit({ action: 'paste-person', target: label, summary: 'failed', ok: false });
      } finally { this.pasteOverlayOff(); }
    },
    downloadBase64(filename, base64, mime) {
      try {
        var bin = atob(base64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 0xFF;
        var blob = new Blob([bytes], { type: mime || 'application/zip' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = filename; a.style.display = 'none';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
        return true;
      } catch (e) { this.toast('Download failed: ' + ((e && e.message) || e), 'warn'); return false; }
    },
    async downloadPersonZip() {
      var snap = this.lanes.person;
      if (!snap) return this.toast('No person snapshot. Copy a person first.', 'warn');
      try {
        var zip = await window.Q4Cloner.personExportZip(snap);
        if (zip && zip.base64) { this.downloadBase64(zip.filename, zip.base64, 'application/zip'); this.toast('ZIP saved: ' + zip.filename, 'success'); }
        else this.toast('ZIP build returned no data.', 'warn');
      } catch (e) { this.toast('ZIP failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async clearPerson() { await storageSet({ [KEYS.person]: null }); this.toast('Person cleared.', 'success'); await this.refresh(); },
    async copyDepartment() {
      try {
        if (!window.Q4Cloner) throw new Error('Engine not loaded.');
        await window.Q4Cloner.personBulkStart(null);
        var r = await window.Q4Cloner.maybeResumePersonBulk();
        if (r && r.error) this.toast('Department copy: ' + r.error, 'warn');
        await this.refresh();
      } catch (e) { this.toast('Department copy failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async cancelDepartment() {
      try { if (window.Q4Person) await window.Q4Person.cancelBulk(); this.toast('Department copy cancelled. Progress kept.', 'success'); await this.refresh(); }
      catch (e) { this.toast('Cancel failed.', 'warn'); }
    },
    async resumeDepartment() {
      try { await window.Q4Cloner.maybeResumePersonBulk(); this.toast('Resume requested.', 'success'); await this.refresh(); }
      catch (e) { this.toast('Resume failed.', 'warn'); }
    },
    async downloadDepartmentZip() {
      try {
        var zip = await window.Q4Cloner.personBulkExportZip();
        if (zip && zip.base64) { this.downloadBase64(zip.filename, zip.base64, 'application/zip'); this.toast('ZIP saved: ' + zip.filename, 'success'); }
        else this.toast('ZIP build returned no data.', 'warn');
      } catch (e) { this.toast('ZIP failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async loadBulkPerson(id) {
      var bulk = this.personBulk;
      if (!bulk || !bulk.persons || !bulk.persons[id]) return;
      await storageSet({ [KEYS.person]: bulk.persons[id] });
      this.toast('Loaded "' + (bulk.persons[id].name || id) + '" into the person clipboard.', 'success');
      await this.refresh();
    },
    async pasteDepartment() {
      try {
        await window.Q4Cloner.personBulkPasteStart(null);
        await this.recordAudit({ action: 'paste-department', target: (this.personBulk && this.personBulk.department && this.personBulk.department.text) || 'Department', summary: 'bulk paste started', ok: true });
        await window.Q4Cloner.maybeResumePersonBulkPaste();
        await this.refresh();
      } catch (e) { this.toast('Department paste failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async cancelDepartmentPaste() {
      try { if (window.Q4Person) await window.Q4Person.cancelBulkPaste(); this.toast('Department paste cancelled.', 'success'); await this.refresh(); }
      catch (e) { this.toast('Cancel failed.', 'warn'); }
    },
    async resumeDepartmentPaste() {
      try { await window.Q4Cloner.maybeResumePersonBulkPaste(); this.toast('Resume requested.', 'success'); await this.refresh(); }
      catch (e) { this.toast('Resume failed.', 'warn'); }
    },
    exportPersonJson() {
      var snap = this.lanes.person;
      if (!snap) return this.toast('No person snapshot to export.', 'warn');
      try {
        var blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'q4-person-' + String(snap.name || 'person').replace(/[^a-z0-9_-]/gi, '_').toLowerCase() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        this.toast('Person JSON exported.', 'success');
      } catch (e) { this.toast('Export failed: ' + ((e && e.message) || e), 'warn'); }
    },
    triggerPersonImport() { var inp = this.el && this.el.querySelector('[data-cola-person-import-file]'); if (inp) inp.click(); },
    async handlePersonImport(file) {
      if (!file) return;
      try {
        var data = JSON.parse(await file.text());
        if (!data.fields) throw new Error('Invalid person JSON schema');
        await storageSet({ [KEYS.person]: data });
        this.toast('Person snapshot imported.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Import failed: ' + ((e && e.message) || e), 'warn'); }
    },

    // ---------- Branding tab (Phase 5) ----------
    brandingPanels() {
      try { if (window.Q4Branding && window.Q4Branding.PANELS && window.Q4Branding.PANELS.length) return window.Q4Branding.PANELS.slice(); } catch (_) {}
      return [
        { id: 'settings', label: 'Settings' },
        { id: 'fonts', label: 'Fonts' },
        { id: 'colors', label: 'Colors' },
        { id: 'module-specific-styling', label: 'Module specific styling' },
        { id: 'global-component-styling', label: 'Global Component styling' },
        { id: 'navigation-styling', label: 'Navigation styling' },
        { id: 'banner-styling', label: 'Banner Styling' }
      ];
    },
    selectedBranding() {
      var all = this.brandingPanels().map(function (p) { return p.id; });
      if (this.brandingSel && this.brandingSel.length) return this.brandingSel.filter(function (id) { return all.indexOf(id) >= 0; });
      return all;
    },
    async toggleBrandingPanel(id) {
      var sel = this.selectedBranding();
      var i = sel.indexOf(id);
      if (i >= 0) sel.splice(i, 1); else sel.push(id);
      this.brandingSel = sel;
      try { if (window.Q4Branding) await window.Q4Branding.setSelection(sel); else await storageSet({ [KEYS.brandingSel]: sel }); } catch (_) {}
      this.render();
    },
    async brandingSetAll(on) {
      var sel = on ? this.brandingPanels().map(function (p) { return p.id; }) : [];
      this.brandingSel = sel;
      try { if (window.Q4Branding) await window.Q4Branding.setSelection(sel); else await storageSet({ [KEYS.brandingSel]: sel }); } catch (_) {}
      this.render();
    },
    async copyBranding() {
      if (!window.Q4Cloner) return this.toast('Engine not loaded on this page.', 'warn');
      try {
        var sel = this.selectedBranding();
        var snap = await window.Q4Cloner.brandingExtract(sel.length ? sel : null);
        // F2 pattern: identification metadata (when/where), additive and dock-level
        try {
          var cur = await storageGet([KEYS.branding]);
          if (cur && cur[KEYS.branding]) {
            cur[KEYS.branding]._meta = {
              capturedAt: Date.now(),
              host: (window.location && window.location.hostname) || '',
              path: (window.location && window.location.pathname) || ''
            };
            await storageSet({ [KEYS.branding]: cur[KEYS.branding] });
          }
        } catch (_) {}
        this.toast('Branding copied: ' + (snap.totalCount || 0) + ' fields.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Branding copy failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async pasteBranding() {
      var snap = this.lanes.branding;
      if (!snap) return this.toast('No branding snapshot. Copy branding first.', 'warn');
      this.pasteOverlayOn('Pasting branding');
      try {
        var res = await window.Q4Cloner.brandingInject(snap, this.selectedBranding());
        var missed = (res.missedProps && res.missedProps.length) || 0;
        this.toast((res.appliedCount || 0) + ' branding fields pasted' + (missed ? ' (' + missed + ' skipped)' : ''), missed ? 'warn' : 'success');
        await this.recordAudit({ action: 'paste-branding', target: snap.projectId || 'Branding', summary: (res.appliedCount || 0) + ' fields' + (missed ? ' · ' + missed + ' skipped' : ''), ok: true });
        await this.refresh();
      } catch (e) { this.toast('Branding paste failed: ' + ((e && e.message) || e), 'warn'); }
      finally { this.pasteOverlayOff(); }
    },
    async clearBrandingSnapshot() { await storageSet({ [KEYS.branding]: null }); this.toast('Branding snapshot cleared.', 'success'); await this.refresh(); },
    async brandingSetDismissed(index, dismissed) {
      var snap = this.lanes.branding;
      if (!snap || !snap.lastPaste || !snap.lastPaste.missed || !snap.lastPaste.missed[index]) return;
      if (dismissed) snap.lastPaste.missed[index].dismissed = true; else delete snap.lastPaste.missed[index].dismissed;
      await storageSet({ [KEYS.branding]: snap });
      await this.refresh();
    },
    async brandingDismissAll() {
      var snap = this.lanes.branding; var rep = snap && snap.lastPaste;
      if (!rep || !rep.missed) return;
      var n = 0; rep.missed.forEach(function (m) { if (!m.dismissed) { m.dismissed = true; n++; } });
      if (n) await storageSet({ [KEYS.branding]: snap });
      this.toast(n + ' item(s) dismissed.', 'success');
      await this.refresh();
    },
    async brandingClearReport() {
      var snap = this.lanes.branding;
      if (snap && snap.lastPaste) { delete snap.lastPaste; await storageSet({ [KEYS.branding]: snap }); }
      this.toast('Report cleared.', 'success');
      await this.refresh();
    },
    async brandingLocate(panel, id) {
      try {
        var r = await window.Q4Cloner.brandingLocate(panel, id);
        this.toast((r && r.ok) ? 'Field located.' : ((r && r.reason) || 'Field not found.'), (r && r.ok) ? 'success' : 'warn');
      } catch (e) { this.toast('Locate failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async brandingCopyReport() {
      var snap = this.lanes.branding; var rep = snap && snap.lastPaste;
      if (!rep || !rep.missed) return this.toast('No report to copy.', 'warn');
      var lines = ['Cola branding paste report — ' + (rep.at || '')];
      lines.push('Applied: ' + (rep.applied || 0) + ' · Skipped: ' + rep.missed.length);
      rep.missed.forEach(function (m) { lines.push('- ' + (m.dismissed ? '[dismissed] ' : '') + (m.panel ? m.panel + ' / ' : '') + (m.label || m.id || 'field') + (m.reason ? ' — ' + m.reason : '')); });
      try { await navigator.clipboard.writeText(lines.join('\n')); this.toast('Report copied.', 'success'); }
      catch (e) { this.toast('Copy failed.', 'warn'); }
    },
    exportBrandingJson() {
      var snap = this.lanes.branding;
      if (!snap) return this.toast('No branding snapshot to export.', 'warn');
      try {
        var blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'q4-branding-' + String(snap.projectId || 'snapshot').replace(/[^a-z0-9_-]/gi, '_').toLowerCase() + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        this.toast('Branding JSON exported.', 'success');
      } catch (e) { this.toast('Export failed: ' + ((e && e.message) || e), 'warn'); }
    },
    triggerBrandingImport() { var inp = this.el && this.el.querySelector('[data-cola-branding-import-file]'); if (inp) inp.click(); },
    async handleBrandingImport(file) {
      if (!file) return;
      try {
        var data = JSON.parse(await file.text());
        if (!data.panels) throw new Error('Invalid branding JSON schema');
        await storageSet({ [KEYS.branding]: data });
        this.toast('Branding snapshot imported.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Import failed: ' + ((e && e.message) || e), 'warn'); }
    },

    // ---------- Bulk inactivate tab (Phase 6) ----------
    async bulkSetScope(scope) {
      this.bulkScope = (scope === 'all') ? 'all' : 'single';
      await storageSet({ [KEYS.bulkScope]: this.bulkScope });
      this.render();
    },
    // ---------- date filter (v0.11.2) ----------
    async bulkSetDateMode(mode) {
      var f = Object.assign({ mode: 'all', from: '', to: '' }, this.bulkDateFilter || {});
      f.mode = (mode === 'before' || mode === 'between' || mode === 'after') ? mode : 'all';
      this.bulkDateFilter = f;
      await storageSet({ [KEYS.bulkDateFilter]: f });
      this.render();
    },
    async bulkSetDatePart(part, value) {
      var f = Object.assign({ mode: 'all', from: '', to: '' }, this.bulkDateFilter || {});
      if (part === 'from') f.from = value || '';
      else if (part === 'to') f.to = value || '';
      this.bulkDateFilter = f;
      await storageSet({ [KEYS.bulkDateFilter]: f });
      // No re-render: keep the native date input focused/picking.
    },
    async bulkSetDateCol(label) {
      var headers = (this.bulkScan && this.bulkScan.headers) || [];
      var match = null;
      for (var i = 0; i < headers.length; i++) {
        if (headers[i].label === label) { match = { index: headers[i].index, label: headers[i].label }; break; }
      }
      this.bulkDateCol = match;
      await storageSet({ [KEYS.bulkDateCol]: match });
      this.render();
    },
    async bulkSetJunkFilter(on) {
      this.bulkJunkFilter = !!on;
      await storageSet({ [KEYS.bulkJunkFilter]: this.bulkJunkFilter });
      this.render();
    },
    async bulkScanStart() {
      try {
        if (!window.Q4BulkInact) throw new Error('Bulk module not loaded. Reload the page.');
        await window.Q4BulkInact.startScan(null);
        this.toast('Scanning list… the tab will paginate.', 'success');
        await this.refresh();
        try {
          var p = window.Q4BulkInact.scanStep();
          if (p && p.catch) p.catch(function (e) { try { Q4Cloner.showToast('Scan failed: ' + ((e && e.message) || e), 'warn'); } catch (_) {} });
        } catch (e) { this.toast('Scan failed: ' + ((e && e.message) || e), 'warn'); }
      } catch (e) { this.toast('Scan failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async bulkCancelScan() {
      try {
        if (window.Q4BulkInact) { await window.Q4BulkInact.cancelScan(); try { window.Q4BulkInact.hideOverlay(); } catch (_) {} }
        this.toast('Scan cancelled. Progress kept.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Cancel failed.', 'warn'); }
    },
    async bulkResume() {
      try { if (window.Q4BulkInact) await window.Q4BulkInact.resumeBulk(); this.toast('Resume requested.', 'success'); await this.refresh(); }
      catch (e) { this.toast('Resume failed.', 'warn'); }
    },
    async bulkInactivate() {
      try {
        if (!window.Q4BulkInact) throw new Error('Bulk module not loaded. Reload the page.');
        var st = await window.Q4BulkInact.startInactivate(null);
        this.toast('Inactivating ' + (st.total || 0) + ' items… the tab will navigate.', 'success');
        await this.recordAudit({ action: 'inactivate', target: 'List (' + ((this.bulkScan && this.bulkScan.scope === 'single' && this.bulkScan.scopePage != null) ? 'page ' + this.bulkScan.scopePage : 'all pages') + ')', summary: (st.total || 0) + ' items', ok: true });
        await this.refresh();
        try {
          var p = window.Q4BulkInact.resumeBulk();
          if (p && p.catch) p.catch(function (e) { try { Q4Cloner.showToast('Inactivate failed: ' + ((e && e.message) || e), 'warn'); } catch (_) {} });
        } catch (e) { this.toast('Inactivate failed: ' + ((e && e.message) || e), 'warn'); }
      } catch (e) { this.toast('Inactivate failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async bulkCancelInactivate() {
      try {
        if (window.Q4BulkInact) { await window.Q4BulkInact.cancelInactState(); try { window.Q4BulkInact.hideOverlay(); } catch (_) {} }
        this.toast('Inactivate cancelled. Already-inactivated items stay inactive.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Cancel failed.', 'warn'); }
    },

    // ---------- Audit tab (Phase 9) ----------
    auditId(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
    async recordAudit(entry) {
      try {
        var log = (this.auditLog || []).slice();
        entry.id = entry.id || this.auditId('a_');
        entry.ts = Date.now();
        log.push(entry);
        if (log.length > 200) log = log.slice(-200);
        this.auditLog = log;
        await storageSet({ [KEYS.auditLog]: log });
      } catch (_) {}
    },
    async captureRestorePoint(domain, label, snapshot) {
      if (!snapshot) return null;
      try {
        var rps = (this.restorePoints || []).slice();
        var id = this.auditId('rp_');
        rps.push({ id: id, ts: Date.now(), domain: domain, label: label || '', snapshot: snapshot });
        if (rps.length > 20) rps = rps.slice(-20);
        this.restorePoints = rps;
        await storageSet({ [KEYS.restorePoints]: rps });
        return id;
      } catch (_) { return null; }
    },
    restorePointById(id) { return (this.restorePoints || []).filter(function (r) { return r.id === id; })[0] || null; },
    lastRollbackable() {
      var log = this.auditLog || [];
      for (var i = log.length - 1; i >= 0; i--) { if (log[i].restoreId && log[i].action !== 'rollback') return log[i]; }
      return null;
    },
    async undoLast() {
      var entry = this.lastRollbackable();
      if (!entry) return this.toast('Nothing to roll back yet.', 'warn');
      var rp = this.restorePointById(entry.restoreId);
      if (!rp) return this.toast('Restore point not found.', 'warn');
      try {
        if (rp.domain === 'module') await window.Q4Cloner.injectData(rp.snapshot);
        else if (rp.domain === 'person' && window.Q4Cloner.personInject) await window.Q4Cloner.personInject(rp.snapshot);
        else return this.toast('Rollback is supported for module and person pastes.', 'warn');
        await this.recordAudit({ action: 'rollback', target: entry.target, summary: 'restored previous values', ok: true });
        this.toast('Restored previous values. Save in the CMS to persist.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Rollback failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async auditDiff(entry) {
      var rp = entry && entry.restoreId ? this.restorePointById(entry.restoreId) : null;
      if (!rp) return null;
      var cur = null;
      try {
        if (rp.domain === 'module') cur = await window.Q4Cloner.extractData();
        else if (rp.domain === 'person' && window.Q4Person) cur = await window.Q4Person.extractAll();
      } catch (_) {}
      if (!cur) return null;
      var before = rp.snapshot.properties || rp.snapshot.fields || {};
      var after = cur.properties || cur.fields || {};
      var lines = [];
      Object.keys(before).forEach(function (k) { if (!(k in after)) lines.push({ t: 'del', k: k }); });
      Object.keys(after).forEach(function (k) {
        if (!(k in before)) lines.push({ t: 'add', k: k });
        else if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) lines.push({ t: 'chg', k: k });
      });
      return lines;
    },
    async selectAudit(id) {
      this.auditSelected = id;
      this.auditDiffLines = null;
      var e = (this.auditLog || []).filter(function (x) { return x.id === id; })[0];
      if (e) this.auditDiffLines = await this.auditDiff(e);
      this.render();
    },
    async ensureAuditSelection() {
      var log = this.auditLog || [];
      if (!log.length) return;
      var id = this.auditSelected;
      var e = id ? log.filter(function (x) { return x.id === id; })[0] : null;
      if (!e) { e = this.lastRollbackable() || log[log.length - 1]; id = e.id; this.auditSelected = id; }
      if (e && e.restoreId && !this.auditDiffLines) { this.auditDiffLines = await this.auditDiff(e); }
      this.render();
    },
    async clearAudit() {
      await storageSet({ [KEYS.auditLog]: [], [KEYS.restorePoints]: [] });
      this.auditLog = []; this.restorePoints = []; this.auditSelected = null; this.auditDiffLines = null;
      this.toast('Audit log cleared.', 'success');
      await this.refresh();
    },
    exportAuditJson() {
      try {
        var blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), log: this.auditLog || [], restorePoints: (this.restorePoints || []).map(function (r) { return { id: r.id, ts: r.ts, domain: r.domain, label: r.label }; }) }, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob); var a = document.createElement('a');
        a.href = url; a.download = 'cola-audit-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      } catch (e) { this.toast('Export failed.', 'warn'); }
    },
    exportAuditCsv() {
      try {
        var rows = [['time', 'action', 'target', 'summary', 'ok', 'rollbackable']];
        (this.auditLog || []).forEach(function (e) { rows.push([new Date(e.ts).toISOString(), e.action || '', e.target || '', e.summary || '', e.ok ? 'yes' : 'no', e.restoreId ? 'yes' : 'no']); });
        var csv = rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
        var blob = new Blob([csv], { type: 'text/csv' }); var url = URL.createObjectURL(blob); var a = document.createElement('a');
        a.href = url; a.download = 'cola-audit-' + new Date().toISOString().slice(0, 10) + '.csv';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      } catch (e) { this.toast('Export failed.', 'warn'); }
    },
    auditToday() {
      var start = new Date(); start.setHours(0, 0, 0, 0);
      return (this.auditLog || []).filter(function (e) { return e.ts >= start.getTime(); });
    },

    // ---------- Library tab (data & diagnostics) ----------
    downloadText(name, text, mime) {
      try {
        var blob = new Blob([text], { type: mime || 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a'); a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      } catch (e) { this.toast('Export failed.', 'warn'); }
    },
    laneStorageKey(lane) { return { module: KEYS.module, page: KEYS.page, person: KEYS.person, branding: KEYS.branding }[lane] || null; },
    libExportOne(lane) {
      var snap = this.lanes[lane];
      if (!snap) return this.toast('Nothing to export.', 'warn');
      this.downloadText('cola-' + lane + '.json', JSON.stringify(snap, null, 2));
    },
    async libClearOne(lane) { var key = this.laneStorageKey(lane); if (!key) return; await storageSet({ [key]: null }); this.toast('Cleared.', 'success'); await this.refresh(); },
    async libClearHistory() { await storageSet({ [KEYS.history]: [] }); this.toast('History cleared.', 'success'); await this.refresh(); },
    async libClearPresets() { await storageSet({ [KEYS.presets]: [] }); this.toast('Presets cleared.', 'success'); await this.refresh(); },
    async libClearBulk() { await storageSet({ [KEYS.bulkLast]: null, [KEYS.bulkScan]: null }); this.toast('Bulk state cleared.', 'success'); await this.refresh(); },
    // F8 palette backstops (doc 14 §7): New scan discards the current scan and
    // starts over; Import JSON jumps to the vault and opens the file picker;
    // Load preset is a jump — presets are chosen in the Library.
    async bulkNewScan() {
      try { await this.bulkCancelScan(); } catch (_) {}
      this.bulkScan = null;
      await this.bulkScanStart();
    },
    openLibraryImport() {
      this.state.destination = 'library';
      this.saveState();
      this.render();
      var f = this.el && this.el.querySelector('[data-cola-library-import-file]');
      if (f) { try { f.click(); } catch (_) {} }
    },
    gotoLibraryPresets() {
      this.setDestination('library');
      this.toast('Pick a preset in the Library.', 'info');
    },
    libExportAll() {
      this.downloadText('cola-library-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({
        exportedAt: new Date().toISOString(), module: this.lanes.module, page: this.lanes.page, person: this.lanes.person,
        branding: this.lanes.branding, history: this.history || [], presets: this.presets || []
      }, null, 2));
    },
    triggerLibraryImport() { var inp = this.el && this.el.querySelector('[data-cola-library-import-file]'); if (inp) inp.click(); },
    async handleLibraryImport(file) {
      if (!file) return;
      try {
        var data = JSON.parse(await file.text());
        var payload = {};
        if (data.module) payload[KEYS.module] = data.module;
        if (data.page) payload[KEYS.page] = data.page;
        if (data.person) payload[KEYS.person] = data.person;
        if (data.branding) payload[KEYS.branding] = data.branding;
        if (Array.isArray(data.history)) payload[KEYS.history] = data.history;
        if (Array.isArray(data.presets)) payload[KEYS.presets] = data.presets;
        if (!Object.keys(payload).length) throw new Error('Unrecognized bundle');
        await storageSet(payload);
        this.toast('Imported.', 'success');
        await this.refresh();
      } catch (e) { this.toast('Import failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async libResetTheme() {
      await storageSet({ [KEYS.theme]: 'dark' });
      this.state.theme = 'dark';
      if (this.el) this.el.setAttribute('data-theme', 'dark');
      try { document.documentElement.setAttribute('data-cola-theme', 'dark'); } catch (_) {}
      this.toast('Theme reset.', 'success');
      this.render();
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
        if (document.documentElement.hasAttribute('data-cola-host')) return;
        if (!this.scrollRoot) this.scrollRoot = this.findScrollRoot();
        var root = this.scrollRoot;
        if (!root) return;
        if (root.dataset.colaDockBasePad == null) root.dataset.colaDockBasePad = String(parseFloat(getComputedStyle(root).paddingBottom) || 0);
        if (root.dataset.colaDockBasePadR == null) root.dataset.colaDockBasePadR = String(parseFloat(getComputedStyle(root).paddingRight) || 0);
        var baseB = parseFloat(root.dataset.colaDockBasePad) || 0;
        var baseR = parseFloat(root.dataset.colaDockBasePadR) || 0;
        var mode = this.state.mode;
        if (mode === 'right') {
          root.style.paddingBottom = baseB + 'px';
          root.style.paddingRight = (baseR + (this.state.collapsed ? COLLAPSED_W : (this.state.width || 400))) + 'px';
        } else if (mode === 'detached') {
          root.style.paddingBottom = baseB + 'px';
          root.style.paddingRight = baseR + 'px';
        } else {
          root.style.paddingBottom = (baseB + (this.state.collapsed ? COLLAPSED_H : this.state.height)) + 'px';
          root.style.paddingRight = baseR + 'px';
        }
      } catch (_) {}
    },

    // ---------- render ----------
    applyModeAttr() {
      if (!this.el) return;
      this.el.setAttribute('data-mode', this.state.mode || 'bottom');
      this.el.setAttribute('data-collapsed', String(this.state.collapsed));
      this.el.style.setProperty('--cola-dock-w', (this.state.width || 400) + 'px');
      this.el.style.setProperty('--cola-dock-h', this.state.height + 'px');
    },
    applyHeight(h) {
      h = Math.max(MIN_H, Math.min(MAXH(), Math.round(h)));
      this.state.height = h;
      if (this.el) this.el.style.setProperty('--cola-dock-h', h + 'px');
      this.applyReserve();
    },
    setHeight(h) { this.applyHeight(h); this.saveState(); },
    applyWidth(w) {
      w = Math.max(MIN_W, Math.min(MAX_W, Math.round(w)));
      this.state.width = w;
      if (this.el) this.el.style.setProperty('--cola-dock-w', w + 'px');
      this.applyReserve();
    },
    setWidth(w) { this.applyWidth(w); this.saveState(); },
    setCollapsed(c) {
      this.state.collapsed = !!c;
      this.applyModeAttr();
      this.applyReserve();
      this.saveState();
    },
    setMode(mode) {
      if (mode !== 'bottom' && mode !== 'right') return;
      this.state.mode = mode;
      this.state.prevMode = mode;
      this.applyModeAttr();
      this.applyReserve();
      this.saveState();
      this.render();
    },
    toggleMode() { this.setMode(this.state.mode === 'right' ? 'bottom' : 'right'); },
    detach() {
      this.state.prevMode = (this.state.mode === 'detached') ? (this.state.prevMode || 'bottom') : this.state.mode;
      this.state.mode = 'detached';
      this.applyModeAttr();
      this.applyReserve();
      this.saveState();
      this.render();
      try { if (chrome.runtime && chrome.runtime.sendMessage) chrome.runtime.sendMessage({ type: 'OPEN_DETACHED' }, function () {}); } catch (_) {}
    },
    setTab(t) { this.state.tab = t; this.saveState(); this.render(); if (t === 'audit') this.ensureAuditSelection(); },
    setDestination(d) {
      if (!NAV.some(function (n) { return n.id === d; })) return;
      this.state.destination = d;
      this.saveState();
      this.render();
      if (d === 'activity') this.ensureAuditSelection();
    },
    setNowView(v) { this.state.nowView = (v === 'fieldsheet') ? 'fieldsheet' : 'payload'; this.saveState(); this.render(); },

    async saveState() {
      await storageSet({ [KEYS.state]: { collapsed: this.state.collapsed, height: this.state.height, width: this.state.width, tab: this.state.tab, destination: this.state.destination, nowView: this.state.nowView, groups: this.state.groups, mode: this.state.mode, prevMode: this.state.prevMode } });
    },

    mount() {
      if (this.el) return;
      var d = el('div', 'cola-dock');
      d.id = 'cola-dock-root';
      d.setAttribute('data-theme', this.state.theme || 'dark');
      document.body.appendChild(d);
      this.el = d;
      this.applyModeAttr();
      this.render();
      this.applyReserve();
      this.wireEvents();
      this.ready = true;
    },

    wireEvents() {
      var d = this.el;
      // collapse toggle (both bar and strip)
      d.addEventListener('click', (e) => {
        // context menu closes on any click outside the chip / menu itself
        if (this.state.ctxMenuOpen) {
          var insideMenu = e.target.closest && (e.target.closest('.cola-ctxchip') || e.target.closest('.cola-ctxmenu'));
          if (!insideMenu) this.closeCtxMenu();
        }
        var t = e.target.closest('[data-cola-action]');
        if (!t) {
          // The whole top bar toggles the dock, except actionable controls.
          var bar = e.target.closest ? e.target.closest('.cola-dock__bar, .cola-dock__tabs') : null;
          // Whole-bar toggle: page bottom mode only. In side (right) mode the
          // wrapped tab strip leaves large empty areas, so a click there must not
          // open/close the dock (use the collapse/expand controls instead).
          if (bar && this.state.mode !== 'right' && !document.documentElement.hasAttribute('data-cola-host') && !(e.target.closest && e.target.closest('button, a, input, select, textarea'))) {
            this.setCollapsed(!this.state.collapsed);
          }
          return;
        }
        var a = t.getAttribute('data-cola-action');
        var idx = parseInt(t.getAttribute('data-cola-index'), 10);
        if (a === 'collapse') this.setCollapsed(true);
        else if (a === 'expand') this.setCollapsed(false);
        else if (a === 'dock-mode') this.toggleMode();
        else if (a === 'detach') this.detach();
        else if (a === 'tab') this.setTab(t.getAttribute('data-cola-tab'));
        else if (a === 'nav') this.setDestination(t.getAttribute('data-cola-nav'));
        else if (a === 'ctx-menu') this.toggleCtxMenu();
        else if (a === 'ctx-switch') { this.closeCtxMenu(); this.setCtxOverride(t.getAttribute('data-cola-kind')); }
        else if (a === 'ctx-auto') { this.closeCtxMenu(); this.setCtxOverride(null); }
        else if (a === 'ctx-library') { this.closeCtxMenu(); this.setDestination('library'); }
        else if (a === 'ctx-activity') { this.closeCtxMenu(); this.setDestination('activity'); }
        else if (a === 'palette') this.togglePalette();
        else if (a === 'palette-run') this.paletteRun(t.getAttribute('data-cola-cmd'));
        else if (a === 'palette-close') { if (!e.target.closest || !e.target.closest('.cola-palette__box')) this.closePalette(); }
        else if (a === 'lib-search-clear') this.clearLibrarySearch();
        else if (a === 'now-groups') this.setNowView('fieldsheet');
        else if (a === 'now-back') this.setNowView('payload');
        else if (a === 'now-discard') this.clearClipboard();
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
        else if (a === 'primary-copy') this.primaryCopy();
        else if (a === 'primary-paste') this.primaryPaste();
        else if (a === 'copy-page') this.copyPage();
        else if (a === 'copy-contents') this.copyContents();
        else if (a === 'paste-page') this.pastePage();
        else if (a === 'page-opt') this.togglePageOpt(t.getAttribute('data-cola-opt'));
        else if (a === 'bar-paste-menu') { this.barPasteMenu = !this.barPasteMenu; this.render(); }
        else if (a === 'page-opt-all') this.pageSetAllOpts(true);
        else if (a === 'page-opt-none') this.pageSetAllOpts(false);
        else if (a === 'page-gate-proceed') this.pageGateProceed();
        else if (a === 'page-gate-cancel') { this.pageGate = null; this.render(); }
        else if (a === 'page-dry-run') this.pageDryRun();
        else if (a === 'page-clear') this.clearPage();
        else if (a === 'page-locate') this.pageLocate(t.getAttribute('data-cola-id'));
        else if (a === 'page-dismiss') this.pageSetDismissed(idx, true);
        else if (a === 'page-restore') this.pageSetDismissed(idx, false);
        else if (a === 'page-dismiss-all') this.pageDismissAll();
        else if (a === 'page-toggle-dismissed') { this.pageShowDismissed = !this.pageShowDismissed; this.render(); }
        else if (a === 'page-copy-report') this.pageCopyReport();
        else if (a === 'page-clear-report') this.pageClearReport();
        else if (a === 'page-export') this.exportPageJson();
        else if (a === 'page-import') this.triggerPageImport();
        else if (a === 'person-clear') this.clearPerson();
        else if (a === 'copy-person') this.copyPerson();
        else if (a === 'paste-person') this.pastePerson();
        else if (a === 'person-zip') this.downloadPersonZip();
        else if (a === 'copy-department') this.copyDepartment();
        else if (a === 'dept-cancel') this.cancelDepartment();
        else if (a === 'dept-resume') this.resumeDepartment();
        else if (a === 'dept-zip') this.downloadDepartmentZip();
        else if (a === 'person-load') this.loadBulkPerson(t.getAttribute('data-cola-id'));
        else if (a === 'paste-department') this.pasteDepartment();
        else if (a === 'dept-paste-cancel') this.cancelDepartmentPaste();
        else if (a === 'dept-paste-resume') this.resumeDepartmentPaste();
        else if (a === 'person-export') this.exportPersonJson();
        else if (a === 'person-import') this.triggerPersonImport();
        else if (a === 'branding-panel') this.toggleBrandingPanel(t.getAttribute('data-cola-panel'));
        else if (a === 'branding-all') this.brandingSetAll(true);
        else if (a === 'branding-none') this.brandingSetAll(false);
        else if (a === 'copy-branding') this.copyBranding();
        else if (a === 'paste-branding') this.pasteBranding();
        else if (a === 'branding-clear') this.clearBrandingSnapshot();
        else if (a === 'branding-locate') this.brandingLocate(t.getAttribute('data-cola-panel'), t.getAttribute('data-cola-id'));
        else if (a === 'branding-dismiss') this.brandingSetDismissed(idx, true);
        else if (a === 'branding-restore') this.brandingSetDismissed(idx, false);
        else if (a === 'branding-dismiss-all') this.brandingDismissAll();
        else if (a === 'branding-toggle-dismissed') { this.brandingShowDismissed = !this.brandingShowDismissed; this.render(); }
        else if (a === 'branding-copy-report') this.brandingCopyReport();
        else if (a === 'branding-clear-report') this.brandingClearReport();
        else if (a === 'branding-export') this.exportBrandingJson();
        else if (a === 'branding-import') this.triggerBrandingImport();
        else if (a === 'faq-detect') this.faqDetect();
        else if (a === 'faq-pick') this.faqPick();
        else if (a === 'faq-pick-cancel') this.faqPickCancel();
        else if (a === 'faq-pick-confirm') this.faqStartPick(true);
        else if (a === 'faq-pick-confirm-cancel') { this.faqPickConfirm = null; this.render(); }
        else if (a === 'faq-pending-apply') this.faqPendingApply();
        else if (a === 'faq-pending-discard') this.faqPendingDiscard();
        else if (a === 'faq-source-restore') this.faqRestorePrevious();
        else if (a === 'faq-source-remove') { this.faqRemoveConfirm = true; this.render(); }
        else if (a === 'faq-source-remove-confirm') this.faqRemoveSource();
        else if (a === 'faq-source-remove-cancel') { this.faqRemoveConfirm = null; this.render(); }
        else if (a === 'faq-clear-mixed') this.faqClearMixed();
        else if (a === 'faq-save-capture') this.faqSaveCapture();
        else if (a === 'faq-discard-draft') this.faqDiscardDraft();
        else if (a === 'faq-clear-capture') this.faqClearCapture();
        else if (a === 'faq-group-remove') this.faqGroupRemove(t.getAttribute('data-cola-id'));
        else if (a === 'faq-group-toggle') this.faqGroupToggle(t.getAttribute('data-cola-id'));
        else if (a === 'faq-select-all') this.faqSelectAll(true);
        else if (a === 'faq-select-none') this.faqSelectAll(false);
        else if (a === 'faq-build-start') this.faqBuildStart();
        else if (a === 'faq-run-cancel') this.faqRunCancel();
        else if (a === 'faq-run-resume') this.faqRunResume();
        else if (a === 'faq-run-claim') this.faqRunClaim();
        else if (a === 'bulk-scope') this.bulkSetScope(t.getAttribute('data-cola-scope'));
        else if (a === 'bulk-date-mode') this.bulkSetDateMode(t.getAttribute('data-cola-date-mode'));
        else if (a === 'bulk-junk-toggle') this.bulkSetJunkFilter(!(this.bulkJunkFilter !== false));
        else if (a === 'bulk-scan') this.bulkScanStart();
        else if (a === 'bulk-scan-cancel') this.bulkCancelScan();
        else if (a === 'bulk-resume') this.bulkResume();
        else if (a === 'bulk-inactivate') this.bulkInactivate();
        else if (a === 'bulk-inactivate-cancel') this.bulkCancelInactivate();
        else if (a === 'audit-undo') this.undoLast();
        else if (a === 'audit-select') this.selectAudit(t.getAttribute('data-cola-id'));
        else if (a === 'audit-export-json') this.exportAuditJson();
        else if (a === 'audit-export-csv') this.exportAuditCsv();
        else if (a === 'audit-clear') this.clearAudit();
        else if (a === 'lib-export-one') this.libExportOne(t.getAttribute('data-cola-lane'));
        else if (a === 'lib-clear-one') this.libClearOne(t.getAttribute('data-cola-lane'));
        else if (a === 'lib-clear-history') this.libClearHistory();
        else if (a === 'lib-clear-presets') this.libClearPresets();
        else if (a === 'lib-clear-bulk') this.libClearBulk();
        else if (a === 'lib-export-all') this.libExportAll();
        else if (a === 'lib-import-all') this.triggerLibraryImport();
        else if (a === 'lib-reset-theme') this.libResetTheme();
        else if (a === 'run-cancel') this.cancelRun();
        else if (a === 'run-resume') this.resumeRun();
      });
      d.addEventListener('change', (e) => {
        if (!e.target || !e.target.matches) return;
        if (e.target.matches('[data-cola-import-file]')) this.handleImport(e.target.files && e.target.files[0]);
        else if (e.target.matches('[data-cola-page-import-file]')) this.handlePageImport(e.target.files && e.target.files[0]);
        else if (e.target.matches('[data-cola-person-import-file]')) this.handlePersonImport(e.target.files && e.target.files[0]);
        else if (e.target.matches('[data-cola-branding-import-file]')) this.handleBrandingImport(e.target.files && e.target.files[0]);
        else if (e.target.matches('[data-cola-library-import-file]')) this.handleLibraryImport(e.target.files && e.target.files[0]);
        else if (e.target.matches('[data-cola-faq-name]')) this.faqGroupName(e.target.getAttribute('data-cola-faq-name'), e.target.value);
        else if (e.target.matches('[data-cola-faq-bname]')) this.faqGroupRename(e.target.getAttribute('data-cola-faq-bname'), e.target.value);
        else if (e.target.matches('[data-cola-faq-map]')) this.faqSetMapping(e.target.getAttribute('data-cola-faq-map'), e.target.value);
        else if (e.target.matches('[data-cola-faq-source]')) this.faqSwitchSource(e.target.value);
        else if (e.target.matches('[data-cola-date]')) this.bulkSetDatePart(e.target.getAttribute('data-cola-date'), e.target.value);
        else if (e.target.matches('[data-cola-date-col]')) this.bulkSetDateCol(e.target.value);
      });
      // resize grip (delegated: render() rebuilds the innerHTML on every refresh,
      // so a listener bound to the grip element itself would be lost)
      d.addEventListener('mousedown', (e) => {
        var t = e.target;
        var gripY = t && t.closest ? t.closest('.cola-dock__grip') : null;
        var gripX = t && t.closest ? t.closest('.cola-dock__grip-x') : null;
        if (!gripY && !gripX) return;
        e.preventDefault();
        var self = this;
        d.classList.add('cola-dock--resizing');
        var move, up;
        if (gripX) {
          var startX = e.clientX, startW = this.state.width;
          move = function (m) { self.applyWidth(startW + (startX - m.clientX)); };
        } else {
          var startY = e.clientY, startH = this.state.height;
          move = function (m) { self.applyHeight(startH + (startY - m.clientY)); };
        }
        up = function () {
          document.removeEventListener('mousemove', move);
          document.removeEventListener('mouseup', up);
          d.classList.remove('cola-dock--resizing');
          self.saveState();
        };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
      });
      // ⌘K command palette (doc 14 §14 #3: dock-scoped — never while typing in a CMS field)
      d.addEventListener('input', (e) => {
        if (e.target && e.target.matches && e.target.matches('[data-cola-palette-input]')) this.paletteInput(e.target.value);
        else if (e.target && e.target.matches && e.target.matches('[data-cola-lib-search]')) this.libSearchInput(e.target.value);
      });
      document.addEventListener('keydown', (e) => {
        if (!this.el) return;
        var key = (e.key || '').toLowerCase();
        var mod = e.metaKey || e.ctrlKey;
        var t = e.target;
        var editable = !!(t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName || '')));
        if (mod && key === 'k') {
          if (!editable || this.el.contains(t)) { e.preventDefault(); this.togglePalette(); }
          return;
        }
        // ⌘F library search (F8): the empty-state keyhint becomes real — dock-
        // scoped like ⌘K; inside a CMS field the browser's own find still wins.
        if (mod && key === 'f') {
          if (!editable || this.el.contains(t)) { e.preventDefault(); this.openLibrarySearch(); }
          return;
        }
        if (key === 'escape' && this.state.ctxMenuOpen) { e.preventDefault(); this.closeCtxMenu(); return; }
        if (!this.state.paletteOpen) return;
        if (key === 'escape') { e.preventDefault(); this.closePalette(); }
        else if (key === 'arrowdown') { e.preventDefault(); this.paletteMove(1); }
        else if (key === 'arrowup') { e.preventDefault(); this.paletteMove(-1); }
        else if (key === 'enter') {
          var cmds = this.filteredCommands();
          var sel = cmds[Math.min(this.state.paletteIndex || 0, Math.max(0, cmds.length - 1))];
          if (sel) { e.preventDefault(); this.paletteRun(sel.id); }
        }
      });
      window.addEventListener('resize', () => { this.setHeight(this.state.height); this.render(); });
    },

    render() {
      if (!this.el) return;
      var ctx = this.ctxData;
      var run = this.run;

      // collapsed bar (screen 11): LED + wordmark + mono context line · ⌘K / paste / collapse
      var canPaste = this.canPrimaryPaste();
      var canCopy = this.canPrimaryCopy();
      var bar =
        '<div class="cola-dock__bar">' +
          '<span class="cola-led ' + (run ? 'cola-led--run' : 'cola-led--ink') + '"></span>' +
          '<span class="cola-dock__brandx"><span class="cola-wordmark">cola</span></span>' +
          '<span class="cola-bar__mono">' + esc(this.barContextLine()) + '</span>' +
          (run
            ? '<button class="cola-bar__run" data-cola-action="expand" title="Expand for run controls" aria-label="Expand for run controls">' +
                '<span class="cola-bar__track"><i style="width:' + (run.total ? Math.round(run.done / run.total * 100) : 8) + '%"></i></span>' +
                '<span class="cola-bar__runlabel">' + esc(run.done || 0) + (run.total ? '/' + run.total : '') + '</span>' +
              '</button>'
            : '') +
          '<span class="cola-grow"></span>' +
          '<button class="cola-bar__hint" data-cola-action="primary-copy" title="Copy here"' + (canCopy ? '' : ' disabled') + '>⧉ copy</button>' +
          '<button class="cola-bar__hint" data-cola-action="primary-paste" title="Paste here"' + (canPaste ? '' : ' disabled') + '>↵ paste</button>' +
          '<button class="cola-kbdbtn" data-cola-action="palette" title="Command palette (⌘K)" aria-label="Command palette">⌘K</button>' +
          '<button class="cola-bar__hint cola-bar__hint--dim" data-cola-action="collapse" title="Collapse dock">esc collapse</button>' +
        '</div>';

      // V6 masthead (screens 01–03): wordmark + LED context chip + ⌘K (+ quiet window controls)
      var mast =
        '<div class="cola-mast">' +
          '<span class="cola-mast__brand"><span class="cola-wordmark">cola</span></span>' +
          this.ctxChipHTML() +
          '<span class="cola-grow"></span>' +
          '<button class="cola-kbdbtn" data-cola-action="palette" title="Command palette (⌘K)" aria-label="Command palette">⌘K</button>' +
          '<button class="cola-iconbtn cola-iconbtn--ghost" data-cola-action="dock-mode" title="' + (this.state.mode === 'right' ? 'Dock to bottom' : 'Dock to side') + '" aria-label="Toggle dock position">' + ic(this.state.mode === 'right' ? 'splitHorizontal' : 'sidebarSimple', 'ic--sm') + '</button>' +
          '<button class="cola-iconbtn cola-iconbtn--ghost" data-cola-action="detach" title="Detach to a window" aria-label="Detach to a window">' + ic('squareOut', 'ic--sm') + '</button>' +
          '<button class="cola-iconbtn cola-iconbtn--ghost" data-cola-action="collapse" title="Collapse dock" aria-label="Collapse dock">' + ic('caretDown', 'ic--sm') + '</button>' +
        '</div>';

      // ribbon: the 3 destinations
      var ribbon =
        '<div class="cola-ribbon" role="tablist">' +
          NAV.map(function (n) {
            return '<button class="cola-navtab" role="tab" data-cola-action="nav" data-cola-nav="' + n.id + '" aria-selected="' + (n.id === this.state.destination) + '">' + esc(n.label) + '</button>';
          }, this).join('') +
        '</div>';

      var body = this.renderDestinationBody();
      if (this.state.destination === 'now') body = this.renderActionRail() + body;

      this.el.innerHTML = bar + '<div class="cola-dock__body"><div class="cola-dock__grip"></div>' + mast + ribbon + body + this.renderRunShelf() + '</div><div class="cola-dock__grip-x"></div>' + this.renderPalette();
    },

    // pinned action rail (user decision, doc 15 §3): the tab's primary actions
    // live at the TOP of the body — always visible while content scrolls — and
    // stay reachable in the collapsed bar. Context-named via primaryLabels().
    renderActionRail() {
      var pl = this.primaryLabels();
      var canPaste = this.canPrimaryPaste();
      var canCopy = this.canPrimaryCopy();
      var pasteLabel = pl.paste;
      if (this.lanes.module && (this.state.nowView === 'payload' || this.state.nowView === 'fieldsheet')) {
        var n = this.selectedCount();
        if (n > 0 && n < (this.lanes.module.propCount || n)) pasteLabel = 'Paste ' + n + ' fields';
      }
      return '<div class="cola-rail" aria-label="Primary actions">' +
        '<button class="cola-rail__btn cola-rail__btn--copy" data-cola-action="primary-copy"' + (canCopy ? '' : ' disabled') + '>' + ic('copy', 'ic--sm') + esc(pl.copy) + '</button>' +
        '<button class="cola-rail__btn cola-rail__btn--paste" data-cola-action="primary-paste"' + (canPaste ? '' : ' disabled') + '>' + esc(pasteLabel) + '</button>' +
        '<span class="cola-grow"></span>' +
      '</div>';
    },

    // mono context line for the collapsed bar (screen 11)
    barContextLine() {
      var parts = [(this.ctxData && this.ctxData.label) || 'Unknown page'];
      if (this.ctxTarget) parts.push(this.ctxTarget);
      if (this.run) parts.push(this.run.label + (this.run.total ? ' ' + this.run.done + '/' + this.run.total : ''));
      else if (this.lanes.module || this.lanes.page || this.lanes.person || this.lanes.branding) parts.push('payload ready');
      return parts.join(' · ');
    },

    // WHERE YOU ARE: the chip target is derived from the CMS page itself —
    // never from the clipboard lanes (an old branding snapshot must not leak
    // into the chip on a module page). Resolved once per refresh().
    resolveCtxTarget() {
      var kind = (this.ctxData && this.ctxData.kind) || 'unknown';
      if (document.documentElement.hasAttribute('data-cola-host')) return ''; // detached host: no CMS DOM here
      function val(sel) {
        try {
          var el = document.querySelector(sel);
          return (el && el.value && String(el.value).trim()) || '';
        } catch (_) { return ''; }
      }
      var out = '';
      try {
        if (kind === 'module') out = val('input[id*="_txtModuleTitle"]') || val('input[id$="_txtName"]');
        else if (kind === 'page') out = val('input[id$="_txtName"]') || val('input[id*="_txtPageTitle"]');
        else if (kind === 'person') {
          var f = val('input[id$="_txtFirstName"]'), l = val('input[id$="_txtLastName"]');
          out = [f, l].filter(Boolean).join(' ');
        } else if (kind === 'faqedit' || kind === 'faqnew') out = val('input[id$="_txtName"]');
      } catch (_) {}
      return String(out).slice(0, 60);
    },

    // LED context chip (screens 01–03): kind · target ⌄ — the caret is live:
    // clicking opens the context menu (F1).
    ctxChipHTML() {
      var detectedLabel = (this.ctxData && this.ctxData.label) || 'Unknown page';
      var kind = this.ctxOverride ? this.nowKindLabel(this.ctxOverride) : detectedLabel;
      var target = this.ctxTarget || '';
      var open = !!this.state.ctxMenuOpen;
      var chip = '<button class="cola-ctxchip" data-cola-action="ctx-menu" aria-haspopup="menu" aria-expanded="' + open + '" title="Switch function (auto-detect can be wrong)">' + LED_SVG +
        '<span class="cola-ctxchip__kind">' + esc(kind) + '</span>' +
        (this.ctxOverride ? '<span class="cola-ctxchip__sep">·</span><span class="cola-ctxchip__manual">manual</span>' : '') +
        (target ? '<span class="cola-ctxchip__sep">·</span><span class="cola-ctxchip__target">' + esc(target) + '</span>' : '') +
        '<svg class="cola-chipcaret" width="8" height="5" viewBox="0 0 8 5" aria-hidden="true"><path d="M0 0h8L4 5z" fill="currentColor"/></svg>' +
      '</button>';
      var menu = '';
      if (open) {
        menu = '<span class="cola-ctxmenu" role="menu">' +
          this.ctxMenuItems().map(function (it) {
            if (it.sep) return '<span class="cola-ctxmenu__sep"></span>';
            return '<button class="cola-ctxmenu__item' + (it.enabled === false ? ' is-off' : '') + (it.on ? ' is-on' : '') + '" role="menuitem" tabindex="-1"' +
              ' data-cola-action="' + it.action + '"' + (it.kind ? ' data-cola-kind="' + it.kind + '"' : '') + (it.enabled === false ? ' disabled' : '') + '>' + esc(it.label) + '</button>';
          }).join('') +
        '</span>';
      }
      return '<span class="cola-ctxwrap">' + chip + menu + '</span>';
    },

    // context menu contents: the FUNCTION SWITCHER — when auto-detection is
    // wrong the user pins the function (view) from here; the detected kind is
    // marked and the active one highlighted. No context actions here (they
    // live in the action rail and the view sidebar).
    ctxMenuItems() {
      var detected = (this.ctxData && this.ctxData.kind) || 'unknown';
      var active = this.nowKind();
      var fns = ['module', 'page', 'person', 'branding', 'listgrid', 'faqlist'];
      var me = this;
      var items = [];
      if (this.ctxOverride) items.push({ action: 'ctx-auto', label: 'Auto-detect (' + this.nowKindLabel(detected) + ')' });
      fns.forEach(function (k) {
        items.push({
          action: 'ctx-switch', kind: k,
          label: me.nowKindLabel(k) + (k === detected ? ' · detected' : ''),
          on: k === active
        });
      });
      items.push({ sep: true });
      items.push({ action: 'ctx-library', label: 'Open Library' });
      items.push({ action: 'ctx-activity', label: 'Open Activity' });
      return items;
    },
    async setCtxOverride(kind) {
      var ok = ['module', 'page', 'person', 'branding', 'listgrid', 'faqlist'];
      this.ctxOverride = ok.indexOf(kind) >= 0 ? kind : null;
      await storageSet({ [KEYS.ctxOverride]: this.ctxOverride });
      this.render();
    },
    toggleCtxMenu() { this.state.ctxMenuOpen = !this.state.ctxMenuOpen; this.render(); },
    closeCtxMenu() { if (!this.state.ctxMenuOpen) return; this.state.ctxMenuOpen = false; this.render(); },

    // persistent run shelf (P4): 3 states — running, done (last receipt), idle (hidden)
    renderRunShelf() {
      var run = this.run;
      if (run) {
        var supported = ['crawl', 'page-paste', 'bulk-scan', 'bulk-inact', 'dept-copy', 'dept-paste', 'faq'].indexOf(run.engine) >= 0;
        var pct = run.total ? Math.round(run.done / run.total * 100) : 8;
        return '<div class="cola-shelf" role="progressbar" aria-valuemin="0" aria-valuemax="' + (run.total || 0) + '" aria-valuenow="' + (run.done || 0) + '" aria-label="' + esc(run.label) + '">' +
          '<span class="cola-led cola-led--run"></span>' +
          '<span class="cola-shelf__label">' + esc(run.label) + '</span>' +
          '<span class="cola-shelf__track"><i style="width:' + pct + '%"></i></span>' +
          '<span class="cola-shelf__count">' + (run.total ? esc(run.done + ' / ' + run.total) : 'working') + '</span>' +
          (supported
            ? '<button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="run-cancel">' + ic('pause', 'ic--sm') + 'Pause</button>' +
              '<button class="cola-btn cola-btn--sm" data-cola-action="run-resume">' + ic('arrowClockwise', 'ic--sm') + 'Resume</button>'
            : '') +
          '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="nav" data-cola-nav="activity">Open activity</button>' +
        '</div>';
      }
      var receipt = this.lastReceipt();
      if (receipt) {
        return '<div class="cola-shelf cola-shelf--done">' +
          '<span class="cola-led cola-led--ink"></span>' +
          '<span class="cola-shelf__label">' + esc(receipt.label) + '</span>' +
          '<span class="cola-shelf__count">' + esc(receipt.detail) + '</span>' +
          '<span class="cola-grow"></span>' +
          '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="nav" data-cola-nav="activity">Open activity</button>' +
        '</div>';
      }
      return '';
    },
    lastReceipt() {
      if (this.bulkLast) return { label: 'Bulk inactivate', detail: (this.bulkLast.inactivated || 0) + ' of ' + (this.bulkLast.total || 0) + ' inactivated' };
      var pl = this.lanes.page && this.lanes.page.lastPaste;
      if (pl) return { label: 'Page paste', detail: (pl.appliedCount || pl.applied || 0) + ' fields' };
      var bl = this.lanes.branding && this.lanes.branding.lastPaste;
      if (bl) return { label: 'Branding paste', detail: (bl.appliedCount || bl.applied || 0) + ' fields' };
      if (this.faqLast && (this.faqLast.total || this.faqLast.created)) return { label: 'FAQ build', detail: (this.faqLast.created || this.faqLast.total || 0) + ' lists' };
      return null;
    },

    // ---------- ⌘K command palette (doc 14 §7) ----------
    // Registry of everything the dock can do on this context; the palette is the
    // backstop so no capability becomes unreachable in the 8→3 reorg.
    paletteCommands() {
      var self = this;
      var k = this.ctxData.kind;
      var pl = this.primaryLabels();
      var canPaste = this.canPrimaryPaste();
      var canCopy = this.canPrimaryCopy();
      var cmds = [];
      cmds.push({ id: 'copy', label: pl.copy, kbd: '⌘C', enabled: canCopy, run: function () { self.primaryCopy(); } });
      cmds.push({ id: 'paste', label: pl.paste, kbd: '⏎', enabled: canPaste, run: function () { self.primaryPaste(); } });
      if (this.lanes.module) cmds.push({ id: 'groups', label: 'Choose field groups', run: function () { self.setNowView('fieldsheet'); } });
      if (k === 'page') {
        cmds.push({ id: 'dry-run', label: 'Dry run', run: function () { self.pageDryRun(); } });
        cmds.push({ id: 'page-crawl', label: 'Page crawl', run: function () { self.copyContents(); } });
      }
      if (k === 'listgrid') {
        cmds.push({ id: 'scan', label: 'Scan list', run: function () { self.bulkScanStart(); } });
        cmds.push({ id: 'inactivate', label: 'Inactivate', enabled: !!(this.bulkScan), run: function () { self.bulkInactivate(); } });
        cmds.push({ id: 'new-scan', label: 'New scan', run: function () { self.bulkNewScan(); } });
      }
      if (k === 'faqlist' || k === 'faqedit' || k === 'faqnew' || k === 'faqquestion') {
        cmds.push({ id: 'faq-build', label: 'Build FAQ', run: function () { self.faqBuildStart(); } });
      }
      cmds.push({ id: 'open-now', label: 'Open Now', kbd: 'G N', run: function () { self.setDestination('now'); } });
      cmds.push({ id: 'open-library', label: 'Open Library', kbd: 'G L', run: function () { self.setDestination('library'); } });
      cmds.push({ id: 'open-activity', label: 'Open Activity', kbd: 'G A', run: function () { self.setDestination('activity'); } });
      cmds.push({ id: 'export', label: 'Export JSON', run: function () { self.exportJson(); } });
      cmds.push({ id: 'import-json', label: 'Import JSON', run: function () { self.openLibraryImport(); } });
      cmds.push({ id: 'load-preset', label: 'Load preset', run: function () { self.gotoLibraryPresets(); } });
      cmds.push({ id: 'theme', label: 'Toggle theme', run: function () { self.toggleTheme(); } });
      cmds.push({ id: 'popout', label: 'Pop out', run: function () { self.detach(); } });
      cmds.push({ id: 'collapse', label: 'Collapse', kbd: 'esc', run: function () { self.setCollapsed(true); } });
      return cmds;
    },
    filteredCommands() {
      var q = String(this.state.paletteQuery || '').trim().toLowerCase();
      var cmds = this.paletteCommands();
      if (q) cmds = cmds.filter(function (c) { return c.label.toLowerCase().indexOf(q) >= 0 || c.id.indexOf(q) >= 0; });
      return cmds;
    },
    paletteListHTML() {
      var cmds = this.filteredCommands();
      var idx = Math.min(this.state.paletteIndex || 0, Math.max(0, cmds.length - 1));
      if (!cmds.length) return '<div class="cola-palette__empty">No matching command.</div>';
      return cmds.map(function (c, i) {
        var disabled = c.enabled === false;
        return '<button type="button" class="cola-cmd' + (i === idx ? ' is-sel' : '') + (disabled ? ' is-off' : '') + '"' +
          ' data-cola-action="palette-run" data-cola-cmd="' + c.id + '"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="cola-cmd__label">' + esc(c.label) + '</span>' +
          (c.kbd ? '<span class="cola-kbd">' + esc(c.kbd) + '</span>' : '') +
        '</button>';
      }).join('');
    },
    renderPalette() {
      if (!this.state.paletteOpen) return '';
      return '<div class="cola-palette" data-cola-action="palette-close">' +
        '<div class="cola-palette__box">' +
          '<div class="cola-palette__head">' +
            '<span class="cola-palette__ic">' + ic('palette', 'ic--sm') + '</span>' +
            '<input class="cola-palette__input" data-cola-palette-input autocomplete="off" spellcheck="false" placeholder="Type a command…" value="' + esc(this.state.paletteQuery) + '" />' +
            '<span class="cola-kbd">esc</span>' +
          '</div>' +
          '<div class="cola-palette__list" id="cola-palette-list">' + this.paletteListHTML() + '</div>' +
        '</div>' +
      '</div>';
    },
    openPalette() {
      this.state.paletteOpen = true;
      this.state.paletteQuery = '';
      this.state.paletteIndex = 0;
      this.render();
      var inp = this.el && this.el.querySelector('[data-cola-palette-input]');
      if (inp) { try { inp.focus(); } catch (_) {} }
    },
    closePalette() {
      if (!this.state.paletteOpen) return;
      this.state.paletteOpen = false;
      this.render();
    },
    togglePalette() { this.state.paletteOpen ? this.closePalette() : this.openPalette(); },
    paletteInput(v) {
      this.state.paletteQuery = String(v || '');
      this.state.paletteIndex = 0;
      var list = this.el && this.el.querySelector('#cola-palette-list');
      if (list) list.innerHTML = this.paletteListHTML();
    },
    paletteMove(delta) {
      var n = this.filteredCommands().length;
      if (!n) return;
      this.state.paletteIndex = (this.state.paletteIndex + delta + n) % n;
      var list = this.el && this.el.querySelector('#cola-palette-list');
      if (list) list.innerHTML = this.paletteListHTML();
    },
    paletteRun(id) {
      var cmd = this.paletteCommands().filter(function (c) { return c.id === id; })[0];
      if (!cmd || cmd.enabled === false) return;
      this.closePalette();
      try { cmd.run(); } catch (e) { this.toast('Command failed: ' + ((e && e.message) || e), 'warn'); }
    },
    toggleTheme() {
      var next = (this.state.theme === 'light') ? 'dark' : 'light';
      this.state.theme = next;
      try { this.el.setAttribute('data-theme', next); } catch (_) {}
      try { document.documentElement.setAttribute('data-cola-theme', next); } catch (_) {}
      this.saveState();
      try { storageSet({ [KEYS.theme]: next }); } catch (_) {}
      this.toast('Theme: ' + next, 'success');
    },

    // ---------- V6 destination router (doc 14 §7) ----------
    renderDestinationBody() {
      var d = this.state.destination;
      if (d === 'library') {
        return '<div class="cola-dest">' + this.renderLibraryTab() + '</div>';
      }
      if (d === 'activity') {
        return '<div class="cola-dest cola-dest--split">' + this.renderAuditTab() + this.renderAuditInspector() + '</div>';
      }
      return this.renderNow();
    },

    // Now view (screens 01/02/03): context-routed payload → field sheet → paste.
    renderNow() {
      var kind = this.nowKind();
      var body, side = '';
      if (kind === 'module') {
        if (!this.lanes.module) {
          body = '<div class="cola-now__main">' + this.renderNowEmpty() + '</div>'; // screen 01: full-width well, no sidebar
        } else if (this.state.nowView === 'fieldsheet') {
          body = this.renderNowFieldSheet();
          side = this.renderNowPreviewSide() || this.renderNowModuleSide();
        } else {
          body = this.renderNowMain();
          side = this.renderNowModuleSide();
        }
      } else if (kind === 'page') {
        // F4: dedicated V6 page view (legacy panel retired from Now)
        body = this.renderNowPage();
        side = this.renderPageSide();
      } else if (kind === 'person' || kind === 'personlist') {
        // F5: dedicated V6 people view (legacy panel retired from Now)
        body = this.renderNowPeople();
        side = this.renderPeopleSide();
      } else if (kind === 'listgrid') {
        // F6: dedicated V6 bulk view (legacy panel retired from Now)
        body = this.renderNowBulk();
        side = this.renderBulkSide();
      } else if (kind === 'faqlist') {
        // F7: dedicated V6 FAQ build view (destination)
        body = this.renderNowFaqBuild();
        side = this.renderFaqBuildSide();
      } else if (kind === 'faq' || kind === 'faqedit' || kind === 'faqnew' || kind === 'faqquestion') {
        // F7: dedicated V6 FAQ views (origin capture / run states)
        body = kind === 'faq' ? this.renderNowFaqCapture() : this.renderNowFaqRun();
        side = kind === 'faq' ? this.renderFaqSide() : this.renderFaqRunSide();
      } else if (kind === 'branding') {
        // F3: dedicated V6 branding view (legacy panel retired from Now)
        body = this.renderNowBranding();
        side = this.renderBrandingSide();
      } else {
        // non-module contexts keep their existing panel until P2 lands.
        body = '<div class="cola-now__main">' + this.renderPanelFor(kind) + '</div>';
        side = this.renderNowContextSide(kind);
      }
      return '<div class="cola-now">' + body + (side ? '<aside class="cola-now__side">' + side + '</aside>' : '') + '</div>';
    },

    nowKind() {
      // manual override wins: the user can pin the function when auto-detection
      // is wrong (context chip menu). Null → trust the CMS-detected kind.
      if (this.ctxOverride) return this.ctxOverride;
      var k = (this.ctxData && this.ctxData.kind) || 'unknown';
      return k === 'unknown' ? this.inferNowKind() : k;
    },

    // On origin/unknown pages the CMS kind is absent, so pick the view by what is
    // actually loaded — a module payload wins, then other lanes, then an FAQ snapshot.
    inferNowKind() {
      if (this.lanes && this.lanes.module) return 'module';
      if (this.lanes && this.lanes.page) return 'page';
      if (this.lanes && this.lanes.person) return 'person';
      if (this.lanes && this.lanes.branding) return 'branding';
      if (this.faqSnapshot || this.faqDraft) return 'faq';
      return 'module';
    },

    // context → the legacy panel renderer (custom views land per-context in P2)
    renderPanelFor(kind) {
      if (kind === 'page') return this.renderPageTab();
      if (kind === 'person' || kind === 'personlist') return this.renderPeopleTab();
      if (kind === 'faq' || kind === 'faqlist' || kind === 'faqedit' || kind === 'faqnew' || kind === 'faqquestion') return this.renderFaqTab();
      if (kind === 'branding') return this.renderBrandingTab();
      if (kind === 'listgrid') return this.renderBulkTab();
      return this.renderModulesTab();
    },

    renderContextPanel() { return this.renderPanelFor((this.ctxData && this.ctxData.kind) || 'unknown'); },

    // screen 01 · Now — Empty: sunken well + quiet grid + centered mark.
    // F1: the copy CTA lives here (context-named) — copy must never depend on
    // knowing about the ⌘K palette.
    renderNowEmpty() {
      var pl = this.primaryLabels();
      return '<div class="cola-now__main">' +
        '<div class="cola-emptyzone">' +
          '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">NOW // NO PAYLOAD</span></div>' +
          '<div class="cola-now__mid">' +
            '<span class="cola-mark"><span class="cola-mark__w">cola</span><span class="cola-mark__cursor"></span></span>' +
            '<h2 class="cola-now__empty-title">Nothing copied yet.</h2>' +
            '<p class="cola-now__empty-sub">Copy a module from any page — Cola holds one payload at a time.</p>' +
            '<button class="cola-btn--go cola-btn--go-inline" data-cola-action="primary-copy"' + (this.canPrimaryCopy() ? '' : ' disabled') + '>' + esc(pl.copy) + ' here</button>' +
            '<p class="cola-keyhints">⌘F&nbsp;&nbsp;search the library&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;↵&nbsp;&nbsp;paste here</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    },

    // screen 02 · Now — Payload ready
    renderNowMain() {
      var snap = this.lanes.module;
      if (!snap) return '';
      var summary = this.laneSummary('module', snap);
      var groups = this.moduleGroups(snap) || [];
      var sel = this.selectedGroups();
      var selCount = 0, total = snap.propCount || 0;
      groups.forEach(function (g) { if (sel.indexOf(g.id) >= 0) selCount += g.count; });
      if (!total) total = selCount;
      var skipped = Math.max(0, total - selCount);
      var chips = groups.map(function (g) {
        var on = sel.indexOf(g.id) >= 0;
        return '<button class="cola-chip' + (on ? ' on' : '') + '" data-cola-action="group" data-cola-group="' + g.id + '">' +
          '<span class="cola-chip__t">' + esc(g.label) + '</span><span class="cola-chip__n">' + g.count + '</span></button>';
      }).join('');
      // F2: unambiguous identification — definition · region · editor · when · where
      var m = snap._meta || {};
      var def = (snap.topLevel && snap.topLevel.definition && snap.topLevel.definition.text) || '';
      var region = (snap.topLevel && snap.topLevel.region && snap.topLevel.region.text) || '';
      var metaParts = ['module'];
      if (def) metaParts.push(def);
      if (region) metaParts.push('region: ' + region);
      if (snap.contentEditor && snap.contentEditor.type) metaParts.push(snap.contentEditor.type);
      metaParts.push('captured ' + this.relTime(m.capturedAt || snap.copiedAt || snap.capturedAt));
      if (m.host) metaParts.push(m.host + (m.path || ''));
      var meta = esc(metaParts.join(' · '));
      var steps =
        '<div class="cola-steps">' +
          '<div class="cola-step"><span class="cola-stepbox cola-stepbox--done">' + ic('check', 'ic--sm') + '</span>' +
            '<span class="cola-steptext"><span class="cola-step__t">Copy</span><span class="cola-step__s">Payload captured</span></span></div>' +
          '<div class="cola-step"><span class="cola-stepbox cola-stepbox--now"><i></i></span>' +
            '<span class="cola-steptext"><span class="cola-step__t">Review</span><span class="cola-step__s">' + selCount + ' of ' + total + ' fields</span></span></div>' +
          '<div class="cola-step"><span class="cola-stepbox cola-stepbox--up">3</span>' +
            '<span class="cola-steptext"><span class="cola-step__t">Apply</span><span class="cola-step__s">Restore point ready</span></span></div>' +
        '</div>';
      return '<div class="cola-now__main">' +
        '<div class="cola-card">' +
          '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">PAYLOAD // ' + total + ' FIELDS</span></div>' +
          '<div class="cola-now__titlerow">' +
            '<h2 class="cola-now__title">' + esc(summary.title) + '</h2>' +
            '<span class="cola-badge">' + LED_SVG + 'Ready</span>' +
          '</div>' +
          '<div class="cola-now__meta">' + meta + '</div>' +
          '<div class="cola-rule"></div>' +
          '<div class="cola-fieldlbl">Field groups</div>' +
          '<div class="cola-chips">' + chips + '</div>' +
          '<div class="cola-selrow">' +
            '<span class="cola-selrow__count">' + selCount + ' of ' + total + ' fields selected</span>' +
            '<span class="cola-selrow__spacer"></span>' +
            '<span class="cola-selrow__skip">' + skipped + ' skipped</span>' +
          '</div>' +
          '<div class="cola-rule"></div>' +
          steps +
        '</div>' +
      '</div>';
    },

    // screen 03 · Now — Field sheet
    renderNowFieldSheet() {
      var snap = this.lanes.module;
      var summary = this.laneSummary('module', snap);
      var groups = this.moduleGroups(snap) || [];
      var sel = this.selectedGroups();
      var selCount = 0, total = snap.propCount || 0;
      groups.forEach(function (g) { if (sel.indexOf(g.id) >= 0) selCount += g.count; });
      if (!total) total = selCount;
      var rows = groups.map(function (g) {
        var on = sel.indexOf(g.id) >= 0;
        return '<button class="cola-grouprow' + (on ? ' on' : '') + '" data-cola-action="group" data-cola-group="' + g.id + '">' +
          '<span class="cola-checkbox' + (on ? ' on' : '') + '">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-grouprow__t">' + esc(g.label) + '</span>' +
          '<span class="cola-grouprow__spacer"></span>' +
          '<span class="cola-grouprow__n">' + g.count + (g.count === 1 ? ' field' : ' fields') + '</span>' +
        '</button>';
      }).join('');
      return '<div class="cola-now__main">' +
        '<div class="cola-card">' +
          '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">CHOOSE FIELD GROUPS</span></div>' +
          '<h2 class="cola-now__title">' + esc(summary.title) + ' · field groups</h2>' +
          '<p class="cola-now__lede">Uncheck a group to leave those fields behind.</p>' +
          '<div class="cola-grouprows">' + rows + '</div>' +
          '<div class="cola-gap4"></div>' +
          '<div class="cola-rule"></div>' +
          '<div class="cola-sheetfoot">' +
            '<span class="cola-selrow__count">' + selCount + ' of ' + total + ' fields</span>' +
            '<span class="cola-selrow__spacer"></span>' +
            '<span class="cola-selrow__skip">restore point ready · reversible</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    },

    // screen 03 · the PREVIEW side card (well + GO paste + back)
    renderNowPreviewSide() {
      var snap = this.lanes.module;
      var preview = this.nowPreviewLines(snap, this.moduleGroups(snap) || [], this.selectedGroups());
      if (!preview) return '';
      return '<div class="cola-card">' +
        '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">PREVIEW // ' + this.selectedCount() + ' FIELDS</span></div>' +
        '<div class="cola-previewwell">' + preview + '</div>' +
        '<button class="cola-btn--go" data-cola-action="paste-module">Paste ' + this.selectedCount() + ' fields<span class="cola-go-kbd">↵</span></button>' +
        '<button class="cola-btn--ghostbtn" data-cola-action="now-back">Back to payload</button>' +
      '</div>';
    },

    // best-effort mono preview of what will land (top-level + a few props)
    nowPreviewLines(snap, groups, sel) {
      var lines = [];
      try {
        var tl = snap.topLevel || {};
        if (tl.title) lines.push(['~', 'title', tl.title]);
        if (tl.definition && tl.definition.text) lines.push(['~', 'definition', tl.definition.text]);
        if (tl.region && tl.region.text) lines.push(['~', 'region', tl.region.text]);
        var props = snap.properties || {};
        Object.keys(props).slice(0, 6).forEach(function (k) {
          var v = props[k];
          if (v == null) return;
          lines.push(['+', k, String(v).slice(0, 40)]);
        });
      } catch (_) {}
      if (!lines.length) return '';
      return lines.map(function (l) {
        return '<div class="cola-diffline cola-diffline--' + (l[0] === '+' ? 'add' : 'chg') + '">' +
          '<span class="cola-diffline__s">' + esc(l[0]) + ' ' + esc(l[1]) + '</span>' +
          '<span class="cola-diffline__v">' + esc('"' + l[2] + '"') + '</span></div>';
      }).join('');
    },

    // Now sidebar: module payload actions, or a context card for other kinds
    renderNowSide(kind) {
      if (kind && kind !== 'module') return this.renderNowContextSide(kind);
      return this.renderNowModuleSide();
    },

    renderNowModuleSide() {
      var snap = this.lanes.module;
      var canPaste = this.canPrimaryPaste();
      var inSheet = this.state.nowView === 'fieldsheet' && !!snap;
      // the sidebar is the FULL action roll (primary GO + summary + context);
      // the pinned rail at the top is the always-visible shortcut
      return '<div class="cola-card">' +
          '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">ACTIONS</span></div>' +
          '<button class="cola-btn--go" data-cola-action="' + (inSheet ? 'paste-module' : 'primary-paste') + '"' + (canPaste ? '' : ' disabled') + '>' +
            (inSheet ? 'Paste ' + this.selectedCount() + ' fields' : 'Paste here') + '<span class="cola-go-kbd">↵</span></button>' +
          (snap
            ? (inSheet
                ? '<button class="cola-btn--sec" data-cola-action="now-back">Back to payload</button>'
                : '<button class="cola-btn--sec" data-cola-action="now-groups">Choose field groups</button>' +
                  '<button class="cola-btn--ghostbtn" data-cola-action="primary-copy">Copy again</button>' +
                  '<button class="cola-btn--ghostbtn" data-cola-action="now-discard">Discard</button>')
            : '') +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowPasteHint()) + '</div>' +
          (snap ? '<div class="cola-now__rp">restore point · reversible</div>' : '') +
        '</div>';
    },

    nowKindLabel(kind) {
      var map = {
        module: 'Module editor', page: 'Page editor', person: 'Person editor', personlist: 'Person list',
        branding: 'Global Branding', listgrid: 'List grid', faq: 'FAQ origin',
        faqlist: 'FAQ list', faqedit: 'FAQ editor', faqnew: 'New FAQ list', faqquestion: 'FAQ question'
      };
      return map[kind] || 'Page';
    },

    renderNowContextSide(kind) {
      var lanes = [
        { k: 'module', name: 'Module', snap: this.lanes.module },
        { k: 'page', name: 'Page', snap: this.lanes.page },
        { k: 'person', name: 'Person', snap: this.lanes.person },
        { k: 'branding', name: 'Branding', snap: this.lanes.branding }
      ];
      var rows = lanes.map(function (l) {
        var s = this.laneSummary(l.k, l.snap);
        return '<div class="cola-kv"><span class="cola-kv__k">' + esc(l.name) + '</span><span class="cola-kv__v">' +
          (s ? esc(s.sub) : 'Empty') + '</span></div>';
      }, this).join('');
      return '<div class="cola-card">' +
          '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">TARGET</span></div>' +
          '<h2 class="cola-now__title" style="font-size:15px">' + esc(this.nowKindLabel(kind)) + '</h2>' +
          '<div class="cola-now__meta">' + esc((this.ctxData && this.ctxData.label) || kind) + '</div>' +
          '<div class="cola-rule"></div>' +
          rows +
          '<div class="cola-rule"></div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowContextHint(kind)) + '</div>' +
        '</div>';
    },

    nowContextHint(kind) {
      if (kind === 'listgrid') return 'Scan the list, pick a date range, then inactivate.';
      if (kind === 'faq') return 'Capture the FAQ here; the build runs on the destination Faq List page.';
      if (kind === 'faqlist') return 'Build runs on the destination Faq List page.';
      if (kind === 'branding') return 'Copy branding here, then paste it onto the destination project.';
      if (kind === 'page') return 'Copy the page here; paste runs on the destination page.';
      return 'Copy on the source, then paste on the destination — Cola holds one payload at a time.';
    },

    relTime(ts) {
      if (!ts) return 'just now';
      var t = (typeof ts === 'number') ? ts : Date.parse(ts);
      if (!t || isNaN(t)) return 'just now';
      var s = Math.max(0, (Date.now() - t) / 1000);
      if (s < 60) return 'just now';
      if (s < 3600) return Math.round(s / 60) + 'm ago';
      if (s < 86400) return Math.round(s / 3600) + 'h ago';
      return Math.round(s / 86400) + 'd ago';
    },

    selectedCount() {
      var snap = this.lanes.module; if (!snap) return 0;
      var groups = this.moduleGroups(snap) || [];
      var sel = this.selectedGroups();
      var n = 0; groups.forEach(function (g) { if (sel.indexOf(g.id) >= 0) n += g.count; });
      return n;
    },

    nowPasteHint() {
      var kind = (this.ctxData && this.ctxData.kind) || 'unknown';
      if (kind === 'module') return 'Paste replaces this module in place. A restore point is created first.';
      return 'Paste targets the page you are on: ' + ((this.ctxData && this.ctxData.label) || 'this page') + '.';
    },

    renderColA() {
      var lanes = [
        { k: 'module', icon: 'squaresFour', name: 'Module', snap: this.lanes.module },
        { k: 'page', icon: 'fileText', name: 'Page', snap: this.lanes.page },
        { k: 'person', icon: 'usersThree', name: 'Person', snap: this.lanes.person },
        { k: 'branding', icon: 'palette', name: 'Branding', snap: this.lanes.branding }
      ];
      var isModule = this.ctxData.kind === 'module';
      var pl = this.primaryLabels();
      var copyLabel = pl.copy;
      var pasteLabel = pl.paste;
      var canPaste = this.ctxData.kind === 'listgrid'
        ? !!(this.bulkScan || this.bulkState)
        : !!(this.lanes.module || this.lanes.page || this.lanes.person || this.lanes.branding);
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
          '<button class="cola-split__half" data-cola-action="primary-copy">' + esc(copyLabel) + '</button>' +
          '<button class="cola-split__half cola-split__half--primary" data-cola-action="primary-paste"' + (canPaste ? '' : ' disabled') + '>' + esc(pasteLabel) + '</button>' +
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

    renderPageTab() {
      var snap = this.lanes.page;
      var sel = this.pageSel || { props: true, modules: true };
      var meta = (snap && snap.modules && snap.modules.meta) || [];
      var active = meta.filter(function (m) { return !m.inactive; }).length;
      var inactive = meta.length - active;
      var rep = snap && snap.lastPaste;

      var summary = snap
        ? '<div class="cola-card">' +
            '<div class="cola-kv"><span class="cola-kv__k">Route</span><span class="cola-kv__v">' + esc(snap.url || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Project</span><span class="cola-kv__v">' + esc(snap.projectId || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Properties</span><span class="cola-kv__v">' + ((snap.properties && snap.properties.count) || 0) + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Modules</span><span class="cola-kv__v">' + active + ' active · ' + inactive + ' inactive</span></div>' +
          '</div>'
        : '<div class="cola-banner cola-banner--info">' + ic('warning', 'ic--sm') + '<span>No page snapshot. Open a page editor and click Copy page.</span></div>';

      var selChecks =
        '<button class="cola-check ' + (sel.props ? 'on' : '') + '" data-cola-action="page-opt" data-cola-opt="props"><span class="cola-check__box">' + ic('check', 'ic--sm') + '</span><span class="cola-check__t"><span class="cola-check__n">Properties</span><span class="cola-check__s">page fields</span></span></button>' +
        '<button class="cola-check ' + (sel.modules ? 'on' : '') + '" data-cola-action="page-opt" data-cola-opt="modules"><span class="cola-check__box">' + ic('check', 'ic--sm') + '</span><span class="cola-check__t"><span class="cola-check__n">Modules</span><span class="cola-check__s">inactivate + provision</span></span></button>';

      var modRows = meta.length
        ? meta.map(function (m) {
            return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(m.name) + '</span><br><span class="cola-row__s">' + esc(m.region || '') + '</span></span>' +
              (m.inactive ? '<span class="cola-pill cola-pill--empty">inactive</span>' : '<span class="cola-pill cola-pill--ready">active</span>') + '</div>';
          }).join('')
        : '<div class="cola-muted">No modules listed.</div>';

      var gate = this.pageGate
        ? '<div class="cola-banner cola-banner--warn" style="display:block;flex-direction:column">' +
            '<div style="font-weight:600;margin-bottom:4px">Confirm modules paste</div>' +
            '<div>This will ' + (this.pageGate.selection.props ? 'paste ' + this.pageGate.propsCount + ' properties, ' : '') +
            'inactivate the existing modules on this page and provision ' + this.pageGate.modsCount + ' modules (2-step each, returning via the Section tab).</div>' +
            '<div style="display:flex;gap:6px;margin-top:8px"><button class="cola-btn cola-btn--primary cola-btn--sm" data-cola-action="page-gate-proceed">Proceed</button>' +
            '<button class="cola-btn cola-btn--sm" data-cola-action="page-gate-cancel">Cancel</button></div>' +
          '</div>'
        : '';

      var dry = this.pageDry
        ? '<div class="cola-banner cola-banner--info">' + ic('magnifier', 'ic--sm') + '<span>Dry run (preview, nothing changed): paste ' + this.pageDry.props + ' props · inactivate ' + (this.pageDry.inactivate == null ? '?' : this.pageDry.inactivate) + ' · provision ' + this.pageDry.provision + ' modules.</span></div>'
        : '';

      return '<section class="cola-col" aria-label="Page">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('fileText', 'ic--sm') + 'Page</span><span class="cola-muted">' + (snap ? active + ' active' : 'empty') + '</span></div>' +
        '<div class="cola-col__scroll">' +
          '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Snapshot</span>' + (snap ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="page-clear">Clear</button>' : '') + '</div>' +
          summary +
          '<div class="cola-col__head"><span class="cola-col__lbl">Paste includes</span><span class="cola-col__toggles"><button class="cola-minibtn" data-cola-action="page-opt-all">All</button><button class="cola-minibtn" data-cola-action="page-opt-none">None</button></span></div>' +
          '<div class="cola-checks">' + selChecks + '</div>' +
          '<div class="cola-inputrow">' +
            '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="copy-page">' + ic('copy', 'ic--sm') + 'Copy page</button>' +
            '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="copy-contents">' + ic('arrowClockwise', 'ic--sm') + 'Copy contents</button>' +
          '</div>' +
          '<div class="cola-inputrow">' +
            '<button class="cola-btn cola-btn--primary" style="flex:1;justify-content:center" data-cola-action="paste-page">' + ic('clipboard', 'ic--sm') + 'Paste page</button>' +
            '<button class="cola-btn" data-cola-action="page-dry-run">' + ic('magnifier', 'ic--sm') + 'Dry run</button>' +
          '</div>' +
          gate + dry +
          '<div class="cola-col__head"><span class="cola-col__lbl">Modules</span><span class="cola-muted">' + active + ' active · ' + inactive + ' inactive</span></div>' +
          '<div>' + modRows + '</div>' +
          this.renderPageReport(rep) +
          '<div class="cola-io">' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="page-export">' + ic('download', 'ic--sm') + 'Export JSON</button>' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="page-import">Import JSON</button>' +
            '<input type="file" accept=".json" data-cola-page-import-file style="display:none" />' +
          '</div>' +
        '</div>' +
      '</section>';
    },

    renderPageReport(rep) {
      var head = '<div class="cola-col__head" style="padding-top:2px"><span class="cola-col__lbl">Paste report</span><span class="cola-muted">' + (rep ? ((rep.applied || 0) + ' applied') : '') + '</span></div>';
      if (!rep) return head + '<div class="cola-muted">No page paste yet.</div>';
      var real = (rep.missed || []).filter(function (m) { return m.panel !== 'modules'; });
      var active = real.filter(function (m) { return !m.dismissed; });
      var dismissed = real.length - active.length;
      var modsNote = (rep.missed || []).some(function (m) { return m.panel === 'modules'; }) ? ' · modules via gate' : '';
      if (!real.length) return head + '<div class="cola-banner cola-banner--ok">' + ic('checkCircle', 'ic--sm') + '<span>' + (rep.applied || 0) + ' applied, 0 skipped' + esc(modsNote) + '.</span></div>';
      var rows = real.map(function (m) {
        if (m.dismissed && !this.pageShowDismissed) return '';
        var idx = rep.missed.indexOf(m);
        var want = (m.wanted != null && m.wanted !== '') ? 'copied: "' + String(m.wanted).slice(0, 60) + '"' : '';
        var acts = (m.id ? '<button class="cola-btn cola-btn--sm" data-cola-action="page-locate" data-cola-id="' + esc(m.id) + '">Locate</button>' : '') +
          (m.dismissed
            ? '<button class="cola-btn cola-btn--sm" data-cola-action="page-restore" data-cola-index="' + idx + '">Restore</button>'
            : '<button class="cola-iconbtn" data-cola-action="page-dismiss" data-cola-index="' + idx + '" aria-label="Dismiss">' + ic('x', 'ic--sm') + '</button>');
        return '<div class="cola-row' + (m.dismissed ? ' cola-row--dim' : '') + '"><span class="cola-grow"><span class="cola-row__t">' + esc(m.label || m.id || 'field') + (m.dismissed ? ' (dismissed)' : '') + '</span><br>' +
          '<span class="cola-row__s">' + esc([want, m.reason].filter(Boolean).join(' · ')) + '</span></span><span class="cola-row__acts">' + acts + '</span></div>';
      }, this).join('');
      var tools = '<div class="cola-io" style="margin:6px 0">' +
        (active.length ? '<button class="cola-minibtn" data-cola-action="page-dismiss-all">Dismiss all</button>' : '') +
        (dismissed ? '<button class="cola-minibtn" data-cola-action="page-toggle-dismissed">' + (this.pageShowDismissed ? 'Hide dismissed' : 'Show dismissed') + '</button>' : '') +
        '<button class="cola-minibtn" data-cola-action="page-copy-report">Copy report</button>' +
        '<button class="cola-minibtn" data-cola-action="page-clear-report">Clear</button>' +
      '</div>';
      var note = active.length ? (active.length + ' to review' + (dismissed ? ' · ' + dismissed + ' dismissed' : '')) : 'All skipped items dismissed.';
      return head + '<div class="cola-muted" style="margin:4px 0">' + note + '</div>' + tools + '<div>' + rows + '</div>';
    },

    // ---------- Now: page view (F4) ----------
    renderNowPage() {
      var snap = this.lanes.page;
      var sel = this.pageSel || { props: true, modules: true };
      var meta = (snap && snap.modules && snap.modules.meta) || [];
      var active = meta.filter(function (m) { return !m.inactive; }).length;
      var inactive = meta.length - active;
      var rep = snap && snap.lastPaste;
      var me = this;
      var meta_ = (snap && snap._meta) || {};
      var propsCount = (snap && snap.properties && snap.properties.count) || 0;

      if (!snap) return this.renderNowEmpty('page');

      var eyebrow = '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">PAGE // ' +
        propsCount + ' PROPS' + (meta.length ? ' · ' + meta.length + ' MODULES' : '') + '</span></div>';
      var title = '<div class="cola-now__title">' + esc(snap.label || snap.title || 'Page') + '</div>' +
        '<div class="cola-now__meta">page · captured ' + esc(this.relTime(meta_.capturedAt)) +
        (meta_.host ? ' · ' + esc(meta_.host) + (meta_.path ? '/' + esc(meta_.path).replace(/^\/+/, '') : '') : '') + '</div>';

      var summary = '<div class="cola-now__card">' +
        '<div class="cola-now__card-h">SNAPSHOT</div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Route</span><span class="cola-kv__v">' + esc(snap.url || '—') + '</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Project</span><span class="cola-kv__v">' + esc(snap.projectId || '—') + '</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Properties</span><span class="cola-kv__v">' + propsCount + '</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Modules</span><span class="cola-kv__v">' + active + ' active · ' + inactive + ' inactive</span></div>' +
      '</div>';

      var toggles = '<div class="cola-seg">' +
        '<button class="cola-seg__btn" data-cola-action="page-opt-all">All</button>' +
        '<button class="cola-seg__btn" data-cola-action="page-opt-none">None</button></div>';
      var checks = '<div class="cola-grouprows">' +
        '<button class="cola-grouprow' + (sel.props ? ' on' : '') + '" data-cola-action="page-opt" data-cola-opt="props">' +
          '<span class="cola-checkbox">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-grouprow__t">Properties</span>' +
          '<span class="cola-grouprow__spacer"></span>' +
          '<span class="cola-grouprow__n">' + propsCount + (propsCount === 1 ? ' field' : ' fields') + '</span></button>' +
        '<button class="cola-grouprow' + (sel.modules ? ' on' : '') + '" data-cola-action="page-opt" data-cola-opt="modules">' +
          '<span class="cola-checkbox">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-grouprow__t">Modules</span>' +
          '<span class="cola-grouprow__spacer"></span>' +
          '<span class="cola-grouprow__n">' + meta.length + ' listed</span></button>' +
      '</div>';

      var modRows = meta.length ? '<div class="cola-grouprows">' + meta.map(function (m) {
        return '<div class="cola-grouprow"><span class="cola-grouprow__t">' + esc(m.name) + '</span>' +
          '<span class="cola-grouprow__spacer"></span>' +
          '<span class="cola-grouprow__n">' + esc(m.region || '') + (m.inactive ? ' · inactive' : ' · active') + '</span></div>';
      }).join('') + '</div>' : '<div class="cola-muted">No modules listed.</div>';

      var gate = this.pageGate ? '<div class="cola-now__card"><div class="cola-now__card-h">PASTE GATE</div>' +
        '<div class="cola-callout"><span class="cola-callout__bar"></span>' +
        (this.pageGate.selection.props ? 'Paste ' + this.pageGate.propsCount + ' properties, ' : '') +
        'inactivate the existing modules and provision ' + this.pageGate.modsCount + ' modules (2-step each, returning via the Section tab).' +
        '</div><div style="display:flex;gap:8px;margin-top:10px">' +
        '<button class="cola-btn--sec" data-cola-action="page-gate-proceed">Proceed with run</button>' +
        '<button class="cola-btn--ghostbtn" data-cola-action="page-gate-cancel">Cancel</button></div></div>' : '';

      var dry = this.pageDry ? '<div class="cola-now__card"><div class="cola-now__card-h">DRY RUN // PREVIEW</div>' +
        '<div class="cola-callout"><span class="cola-callout__bar"></span>Nothing changed — paste ' + this.pageDry.props +
        ' props · inactivate ' + (this.pageDry.inactivate == null ? '?' : this.pageDry.inactivate) + ' · provision ' + this.pageDry.provision + ' modules.</div></div>' : '';

      var report = '';
      if (rep) {
        var real = (rep.missed || []).filter(function (m) { return m.panel !== 'modules'; });
        var activeM = real.filter(function (m) { return !m.dismissed; });
        var dismissedM = real.length - activeM.length;
        var head_ = '<div class="cola-now__card-h">PASTE REPORT // ' + (rep.applied || 0) + ' APPLIED · ' + activeM.length + ' SKIPPED</div>';
        if (!real.length) {
          report = '<div class="cola-now__card">' + head_ + '<div class="cola-ok">' + ic('checkCircle', 'ic--sm') + '<span>All fields applied, 0 skipped.</span></div></div>';
        } else {
          var rows_ = real.map(function (m) {
            if (m.dismissed && !me.pageShowDismissed) return '';
            var idx = rep.missed.indexOf(m);
            var want = (m.wanted != null && m.wanted !== '') ? 'copied: "' + String(m.wanted).slice(0, 60) + '"' : '';
            var acts = (m.id ? '<button class="cola-btn--sm" data-cola-action="page-locate" data-cola-id="' + esc(m.id) + '">Locate</button>' : '') +
              (m.dismissed
                ? '<button class="cola-btn--sm" data-cola-action="page-restore" data-cola-index="' + idx + '">Restore</button>'
                : '<button class="cola-iconbtn" data-cola-action="page-dismiss" data-cola-index="' + idx + '" aria-label="Dismiss">' + ic('x', 'ic--sm') + '</button>');
            return '<div class="cola-row' + (m.dismissed ? ' cola-row--dim' : '') + '"><span class="cola-grow"><span class="cola-row__t">' + esc(m.label || m.id || 'field') + (m.dismissed ? ' (dismissed)' : '') + '</span>' +
              '<span class="cola-row__s">' + esc([want, m.reason].filter(Boolean).join(' · ')) + '</span></span><span class="cola-row__acts">' + acts + '</span></div>';
          }).join('');
          var tools = '<div class="cola-io" style="margin:6px 0">' +
            (activeM.length ? '<button class="cola-minibtn" data-cola-action="page-dismiss-all">Dismiss all</button>' : '') +
            (dismissedM ? '<button class="cola-minibtn" data-cola-action="page-toggle-dismissed">' + (me.pageShowDismissed ? 'Hide dismissed' : 'Show dismissed') + '</button>' : '') +
            '<button class="cola-minibtn" data-cola-action="page-copy-report">Copy report</button>' +
            '<button class="cola-minibtn" data-cola-action="page-clear-report">Clear</button>' +
          '</div>';
          report = '<div class="cola-now__card">' + head_ +
            '<div class="cola-muted" style="margin-bottom:4px">' + (activeM.length ? activeM.length + ' to review' + (dismissedM ? ' · ' + dismissedM + ' dismissed' : '') : 'All skipped items dismissed.') + '</div>' +
            tools + rows_ + '</div>';
        }
      }

      return '<div class="cola-now__main">' + eyebrow + title + summary +
        '<div class="cola-now__row"><div class="cola-now__card-h">PASTE INCLUDES</div>' + toggles + '</div>' + checks +
        '<div class="cola-now__row"><div class="cola-now__card-h">MODULES // ' + meta.length + '</div></div>' + modRows +
        gate + dry + report +
      '</div>';
    },

    renderPageSide() {
      var snap = this.lanes.page;
      var sel = this.pageSel || { props: true, modules: true };
      // the sidebar is the roll of ACTIONS — never things to be copied
      // (snapshot, selection, modules and report live in the main column)
      var go = '<button class="cola-btn--go" data-cola-action="paste-page"' + (sel.props ? '' : ' disabled') + '>' +
        'Paste page' + (sel.props ? ' ' + ((snap && snap.properties && snap.properties.count) || 0) + ' fields' : '') +
        '<span class="cola-go-kbd">↵</span></button>';
      return '<div class="cola-card">' +
          '<div class="cola-now__card-h">ACTIONS</div>' +
          go +
          '<button class="cola-btn--sec" data-cola-action="copy-page" ' + (snap ? 'disabled' : '') + '>Copy page here</button>' +
          '<button class="cola-btn--sec" data-cola-action="copy-contents">Copy contents</button>' +
          '<button class="cola-btn--ghostbtn" data-cola-action="page-dry-run">Dry run</button>' +
          '<button class="cola-btn--ghostbtn" data-cola-action="page-export">Export JSON</button>' +
          '<button class="cola-btn--ghostbtn" data-cola-action="page-import">Import JSON</button>' +
          (snap ? '<button class="cola-btn--ghostbtn" data-cola-action="page-clear">Clear snapshot</button>' : '') +
          '<input type="file" accept=".json" data-cola-page-import-file style="display:none" />' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowContextHint('page')) + '</div>' +
        '</div>';
    },

    renderPeopleTab() {
      var snap = this.lanes.person;
      var bulk = this.personBulk;
      var paste = this.personPaste;
      var bulkActive = !!(bulk && bulk.queue && !bulk.finished);
      var pasteActive = !!(paste && paste.queue && !paste.finished);
      var persons = (bulk && bulk.persons)
        ? Object.keys(bulk.persons).map(function (id) { return { id: id, name: (bulk.persons[id] && bulk.persons[id].name) || id }; })
        : [];

      var card = snap
        ? '<div class="cola-card">' +
            '<div class="cola-kv"><span class="cola-kv__k">Name</span><span class="cola-kv__v">' + esc(snap.name || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Department</span><span class="cola-kv__v">' + esc((snap.department && snap.department.text) || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Fields</span><span class="cola-kv__v">' + ((snap.counts && snap.counts.fields) || 0) + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Images</span><span class="cola-kv__v">' + ((snap.counts && snap.counts.images) || 0) + '</span></div>' +
          '</div>'
        : '<div class="cola-banner cola-banner--info">' + ic('warning', 'ic--sm') + '<span>No person snapshot. Open a Person editor and click Copy person.</span></div>';

      var personRows = persons.length
        ? persons.map(function (p) {
            return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(p.name) + '</span></span>' +
              '<button class="cola-btn cola-btn--sm" data-cola-action="person-load" data-cola-id="' + esc(p.id) + '">Load</button></div>';
          }).join('')
        : '<div class="cola-muted">No persons copied yet.</div>';

      var pasteDone = (paste && paste.done) || [];
      var pasteErrors = (paste && paste.errors) ? Object.keys(paste.errors) : [];
      var pasteReport = '<div class="cola-col__head"><span class="cola-col__lbl">Paste report</span><span class="cola-muted">' + pasteDone.length + ' done' + (pasteErrors.length ? ' · ' + pasteErrors.length + ' errors' : '') + '</span></div>' +
        ((pasteDone.length || pasteErrors.length)
          ? '<div>' + pasteDone.slice(-5).map(function (d) {
              return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(d.name || d.key) + '</span><br><span class="cola-row__s">' + ((d.applied || 0)) + ' fields</span></span></div>';
            }).join('') + '</div>'
          : '<div class="cola-muted">No department paste yet.</div>');

      return '<section class="cola-col" aria-label="People">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('usersThree', 'ic--sm') + 'People</span><span class="cola-muted">' + (snap ? 'snapshot ready' : 'empty') + '</span></div>' +
        '<div class="cola-col__scroll">' +
          '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Person</span>' + (snap ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="person-clear">Clear</button>' : '') + '</div>' +
          card +
          '<div class="cola-inputrow">' +
            '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="copy-person">' + ic('copy', 'ic--sm') + 'Copy person</button>' +
            '<button class="cola-btn cola-btn--primary" style="flex:1;justify-content:center" data-cola-action="paste-person">' + ic('clipboard', 'ic--sm') + 'Paste person</button>' +
          '</div>' +
          '<button class="cola-btn cola-btn--block" data-cola-action="person-zip">' + ic('download', 'ic--sm') + 'Download images ZIP</button>' +
          '<div class="cola-col__head"><span class="cola-col__lbl">Entire department</span><span class="cola-muted">' + (persons.length || (bulk && bulk.total) || 0) + ' persons</span></div>' +
          '<div class="cola-inputrow">' +
            (bulkActive
              ? '<button class="cola-btn cola-btn--danger" style="flex:1;justify-content:center" data-cola-action="dept-cancel">' + ic('pause', 'ic--sm') + 'Cancel copy</button>' +
                '<button class="cola-btn" data-cola-action="dept-resume">Resume</button>'
              : '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="copy-department">' + ic('usersThree', 'ic--sm') + 'Copy department</button>' +
                '<button class="cola-btn" data-cola-action="dept-zip" title="Download department images ZIP">' + ic('download', 'ic--sm') + 'ZIP</button>') +
          '</div>' +
          '<div>' + personRows + '</div>' +
          '<div class="cola-col__head"><span class="cola-col__lbl">Paste department</span><span class="cola-muted">per-person</span></div>' +
          '<div class="cola-inputrow">' +
            (pasteActive
              ? '<button class="cola-btn cola-btn--danger" style="flex:1;justify-content:center" data-cola-action="dept-paste-cancel">' + ic('pause', 'ic--sm') + 'Cancel paste</button>' +
                '<button class="cola-btn" data-cola-action="dept-paste-resume">Resume</button>'
              : '<button class="cola-btn cola-btn--primary" style="flex:1;justify-content:center" data-cola-action="paste-department">' + ic('clipboard', 'ic--sm') + 'Paste department</button>') +
          '</div>' +
          pasteReport +
          '<div class="cola-io">' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="person-export">' + ic('download', 'ic--sm') + 'Export JSON</button>' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="person-import">Import JSON</button>' +
            '<input type="file" accept=".json" data-cola-person-import-file style="display:none" />' +
          '</div>' +
        '</div>' +
      '</section>';
    },

    renderBrandingTab() {
      var snap = this.lanes.branding;
      var panels = this.brandingPanels();
      var sel = this.selectedBranding();
      var rep = snap && snap.lastPaste;

      var summary = snap
        ? '<div class="cola-card">' +
            '<div class="cola-kv"><span class="cola-kv__k">Project</span><span class="cola-kv__v">' + esc(snap.projectId || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Panels</span><span class="cola-kv__v">' + Object.keys(snap.panels || {}).length + ' of ' + panels.length + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Fields</span><span class="cola-kv__v">' + (snap.totalCount || 0) + '</span></div>' +
          '</div>'
        : '<div class="cola-banner cola-banner--info">' + ic('warning', 'ic--sm') + '<span>No branding snapshot. Open Studio → Global Branding and click Copy branding.</span></div>';

      var checks = panels.map(function (p) {
        var on = sel.indexOf(p.id) >= 0;
        var count = (snap && snap.panels && snap.panels[p.id]) ? (snap.panels[p.id].count || 0) : null;
        return '<button class="cola-check ' + (on ? 'on' : '') + '" data-cola-action="branding-panel" data-cola-panel="' + p.id + '">' +
          '<span class="cola-check__box">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-check__t"><span class="cola-check__n">' + esc(p.label) + '</span>' +
          '<span class="cola-check__s">' + (count == null ? 'no snapshot' : count + (count === 1 ? ' field' : ' fields')) + '</span></span></button>';
      }).join('');

      return '<section class="cola-col" aria-label="Branding">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('palette', 'ic--sm') + 'Branding</span><span class="cola-muted">' + (snap ? sel.length + ' of ' + panels.length + ' selected' : 'empty') + '</span></div>' +
        '<div class="cola-col__scroll">' +
          '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Snapshot</span>' + (snap ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="branding-clear">Clear</button>' : '') + '</div>' +
          summary +
          '<div class="cola-col__head"><span class="cola-col__lbl">Panels</span><span class="cola-col__toggles"><button class="cola-minibtn" data-cola-action="branding-all">All</button><button class="cola-minibtn" data-cola-action="branding-none">None</button></span></div>' +
          '<div class="cola-checks">' + checks + '</div>' +
          '<div class="cola-inputrow">' +
            '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="copy-branding">' + ic('copy', 'ic--sm') + 'Copy branding</button>' +
            '<button class="cola-btn cola-btn--primary" style="flex:1;justify-content:center" data-cola-action="paste-branding">' + ic('clipboard', 'ic--sm') + 'Paste branding</button>' +
          '</div>' +
          this.renderBrandingReport(rep) +
          '<div class="cola-io">' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="branding-export">' + ic('download', 'ic--sm') + 'Export JSON</button>' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="branding-import">Import JSON</button>' +
            '<input type="file" accept=".json" data-cola-branding-import-file style="display:none" />' +
          '</div>' +
        '</div>' +
      '</section>';
    },

    renderBrandingReport(rep) {
      var head = '<div class="cola-col__head" style="padding-top:2px"><span class="cola-col__lbl">Paste report</span><span class="cola-muted">' + (rep ? ((rep.applied || 0) + ' applied') : '') + '</span></div>';
      if (!rep) return head + '<div class="cola-muted">No branding paste yet.</div>';
      var real = rep.missed || [];
      var active = real.filter(function (m) { return !m.dismissed; });
      var dismissed = real.length - active.length;
      if (!real.length) return head + '<div class="cola-banner cola-banner--ok">' + ic('checkCircle', 'ic--sm') + '<span>' + (rep.applied || 0) + ' applied, 0 skipped.</span></div>';
      var rows = real.map(function (m) {
        if (m.dismissed && !this.brandingShowDismissed) return '';
        var idx = rep.missed.indexOf(m);
        var want = (m.wanted != null && m.wanted !== '') ? 'copied: "' + String(m.wanted).slice(0, 50) + '"' : '';
        var acts = ((m.panel && m.id) ? '<button class="cola-btn cola-btn--sm" data-cola-action="branding-locate" data-cola-panel="' + esc(m.panel) + '" data-cola-id="' + esc(m.id) + '">Locate</button>' : '') +
          (m.dismissed
            ? '<button class="cola-btn cola-btn--sm" data-cola-action="branding-restore" data-cola-index="' + idx + '">Restore</button>'
            : '<button class="cola-iconbtn" data-cola-action="branding-dismiss" data-cola-index="' + idx + '" aria-label="Dismiss">' + ic('x', 'ic--sm') + '</button>');
        return '<div class="cola-row' + (m.dismissed ? ' cola-row--dim' : '') + '"><span class="cola-grow"><span class="cola-row__t">' + esc((m.panel ? m.panel + ' · ' : '') + (m.label || m.id || 'field')) + (m.dismissed ? ' (dismissed)' : '') + '</span><br>' +
          '<span class="cola-row__s">' + esc([want, m.reason].filter(Boolean).join(' · ')) + '</span></span><span class="cola-row__acts">' + acts + '</span></div>';
      }, this).join('');
      var tools = '<div class="cola-io" style="margin:6px 0">' +
        (active.length ? '<button class="cola-minibtn" data-cola-action="branding-dismiss-all">Dismiss all</button>' : '') +
        (dismissed ? '<button class="cola-minibtn" data-cola-action="branding-toggle-dismissed">' + (this.brandingShowDismissed ? 'Hide dismissed' : 'Show dismissed') + '</button>' : '') +
        '<button class="cola-minibtn" data-cola-action="branding-copy-report">Copy report</button>' +
        '<button class="cola-minibtn" data-cola-action="branding-clear-report">Clear</button>' +
      '</div>';
      var note = active.length ? (active.length + ' to review' + (dismissed ? ' · ' + dismissed + ' dismissed' : '')) : 'All skipped items dismissed.';
      return head + '<div class="cola-muted" style="margin:4px 0">' + note + '</div>' + tools + '<div>' + rows + '</div>';
    },

    // ---------- F3: Branding V6 view (Now) ----------
    // Dedicated V6 layout for the branding context: payload-style snapshot
    // card, panel selection as grouprows with an All/None segmented control,
    // and the skipped-fields review as V6 rows. All handlers are the existing
    // ones (copy-branding / paste-branding / branding-panel / branding-* report
    // actions) — only the markup changes. The legacy panel stays for detached
    // / non-Now paths until parity is confirmed.
    renderNowBranding() {
      var snap = this.lanes.branding;
      var panels = this.brandingPanels();
      var sel = this.selectedBranding();
      var rep = snap && snap.lastPaste;
      var eyebrow = '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">BRANDING // ' +
        (snap ? (snap.totalCount || 0) + ' FIELDS' : 'NO SNAPSHOT') + '</span></div>';
      var title = snap
        ? '<div class="cola-now__title">Global branding</div>' +
          '<div class="cola-now__meta">payload · ' + esc(this.relTime((snap._meta && snap._meta.capturedAt) || snap.capturedAt)) +
          ((snap._meta && snap._meta.host) ? ' · ' + esc(snap._meta.host) : '') + '</div>'
        : '<div class="cola-now__title">Global branding</div>' +
          '<div class="cola-now__meta">Open Studio → Global Branding and copy the payload.</div>';

      var summary = snap
        ? '<div class="cola-now__card">' +
            '<div class="cola-now__card-h">SNAPSHOT</div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Project</span><span class="cola-kv__v">' + esc(snap.projectId || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Panels</span><span class="cola-kv__v">' + Object.keys(snap.panels || {}).length + ' of ' + panels.length + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Fields</span><span class="cola-kv__v">' + (snap.totalCount || 0) + '</span></div>' +
          '</div>'
        : '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowPasteHint()) + '</div>';

      var toggles = '<div class="cola-seg">' +
        '<button class="cola-seg__btn" data-cola-action="branding-all">All</button>' +
        '<button class="cola-seg__btn" data-cola-action="branding-none">None</button></div>';
      var checks = '<div class="cola-grouprows">' + panels.map(function (p) {
        var on = sel.indexOf(p.id) >= 0;
        var count = (snap && snap.panels && snap.panels[p.id]) ? (snap.panels[p.id].count || 0) : null;
        return '<button class="cola-grouprow' + (on ? ' on' : '') + '" data-cola-action="branding-panel" data-cola-panel="' + p.id + '">' +
          '<span class="cola-checkbox">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-grouprow__t">' + esc(p.label) + '</span>' +
          '<span class="cola-grouprow__spacer"></span>' +
          '<span class="cola-grouprow__n">' + (count == null ? 'no snapshot' : count + (count === 1 ? ' field' : ' fields')) + '</span></button>';
      }).join('') + '</div>';

      var report = rep ? '<div class="cola-now__card"><div class="cola-now__card-h">PASTE REPORT // ' + (rep.applied || 0) + ' APPLIED' +
        ((rep.missed || []).length ? ' · ' + rep.missed.length + ' SKIPPED' : '') + '</div>' +
        this.renderBrandingReport(rep).replace(/<div class="cola-col__head"[^>]*>.*?<\/div>/, '') + '</div>' : '';

      // F3 rule: the sidebar holds the roll of ACTIONS; the main column holds
      // the things (payload summary, panel selection, paste report). No io
      // buttons here — they live in the sidebar's ACTIONS card. The pinned
      // action RAIL (below the ribbon) is the fixed primary-action surface —
      // no per-view fixed bar (a bare sibling div breaks the .cola-now grid).
      return '<div class="cola-now__main">' + eyebrow + title + summary +
        '<div class="cola-now__row"><div class="cola-now__card-h">PANELS</div>' + toggles + '</div>' + checks + report +
      '</div>';
    },

    // ---------- Now: people view (F5) ----------
    renderNowPeople() {
      var snap = this.lanes.person;
      var bulk = this.personBulk;
      var paste = this.personPaste;
      var bulkActive = !!(bulk && bulk.queue && !bulk.finished);
      var pasteActive = !!(paste && paste.queue && !paste.finished);
      var persons = (bulk && bulk.persons)
        ? Object.keys(bulk.persons).map(function (id) { return { id: id, name: (bulk.persons[id] && bulk.persons[id].name) || id }; })
        : [];
      var me = this;
      var meta_ = (snap && snap._meta) || {};
      var fieldsCount = (snap && snap.counts && snap.counts.fields) || 0;
      var imagesCount = (snap && snap.counts && snap.counts.images) || 0;

      if (!snap && !persons.length) return this.renderNowEmpty('person');

      var eyebrow = '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">PEOPLE // ' +
        (snap ? fieldsCount + ' FIELDS' + (imagesCount ? ' · ' + imagesCount + ' IMAGES' : '') : 'NO SNAPSHOT') + '</span></div>';
      var title = '<div class="cola-now__title">' + esc(snap ? (snap.name || 'Person') : 'Department') + '</div>' +
        '<div class="cola-now__meta">person · captured ' + esc(this.relTime(meta_.capturedAt)) +
        (meta_.host ? ' · ' + esc(meta_.host) + (meta_.path ? '/' + esc(meta_.path).replace(/^\/+/, '') : '') : '') + '</div>';

      var summary = snap
        ? '<div class="cola-now__card">' +
            '<div class="cola-now__card-h">SNAPSHOT</div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Name</span><span class="cola-kv__v">' + esc(snap.name || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Department</span><span class="cola-kv__v">' + esc((snap.department && snap.department.text) || '—') + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Fields</span><span class="cola-kv__v">' + fieldsCount + '</span></div>' +
            '<div class="cola-kv"><span class="cola-kv__k">Images</span><span class="cola-kv__v">' + imagesCount + '</span></div>' +
          '</div>'
        : '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowPasteHint()) + '</div>';

      // ---- department: copied persons list ----
      var personRows = persons.length ? '<div class="cola-grouprows">' + persons.map(function (p) {
        return '<button class="cola-grouprow" data-cola-action="person-load" data-cola-id="' + esc(p.id) + '">' +
          '<span class="cola-checkbox"></span>' +
          '<span class="cola-grouprow__t">' + esc(p.name) + '</span>' +
          '<span class="cola-grouprow__spacer"></span>' +
          '<span class="cola-grouprow__n">load</span></button>';
      }).join('') + '</div>' : '<div class="cola-muted">No persons copied yet.</div>';
      var bulkTotal = persons.length || (bulk && bulk.total) || 0;
      var deptCard = '<div class="cola-now__row"><div class="cola-now__card-h">DEPARTMENT // ' + bulkTotal + ' PERSONS</div></div>' +
        (bulkActive
          ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Copy running — progress on the run shelf.</div>'
          : '') +
        personRows;

      // ---- paste department report ----
      var pasteDone = (paste && paste.done) || [];
      var pasteErrors = (paste && paste.errors) ? Object.keys(paste.errors) : [];
      var report = '';
      if (pasteDone.length || pasteErrors.length) {
        var rows = pasteDone.slice(-5).map(function (d) {
          return '<div class="cola-grouprow"><span class="cola-grouprow__t">' + esc(d.name || d.key) + '</span>' +
            '<span class="cola-grouprow__spacer"></span>' +
            '<span class="cola-grouprow__n">' + (d.applied || 0) + ' fields</span></div>';
        }).join('');
        report = '<div class="cola-now__card">' +
          '<div class="cola-now__card-h">PASTE REPORT // ' + pasteDone.length + ' DONE' + (pasteErrors.length ? ' · ' + pasteErrors.length + ' ERRORS' : '') + '</div>' +
          '<div class="cola-grouprows">' + rows + '</div>' +
        '</div>';
      }

      var runNote = (bulkActive || pasteActive)
        ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Department run active — Pause/Resume on the run shelf.</div>'
        : '';

      return '<div class="cola-now__main">' + eyebrow + title + summary + runNote + deptCard + report +
      '</div>';
    },

    renderPeopleSide() {
      var snap = this.lanes.person;
      var bulk = this.personBulk;
      var paste = this.personPaste;
      var bulkActive = !!(bulk && bulk.queue && !bulk.finished);
      var pasteActive = !!(paste && paste.queue && !paste.finished);
      // the sidebar is the roll of ACTIONS — never things to be copied
      var go = '<button class="cola-btn--go" data-cola-action="paste-person"' + (snap ? '' : ' disabled') + '>' +
        'Paste person' + (snap && snap.counts && snap.counts.fields ? ' ' + snap.counts.fields + ' fields' : '') +
        '<span class="cola-go-kbd">↵</span></button>';
      return '<div class="cola-card">' +
          '<div class="cola-now__card-h">ACTIONS</div>' +
          go +
          '<button class="cola-btn--sec" data-cola-action="copy-person"' + (snap ? ' disabled' : '') + '>Copy person here</button>' +
          '<button class="cola-btn--ghostbtn" data-cola-action="person-zip"' + (snap ? '' : ' disabled') + '>Download images ZIP</button>' +
          '<div style="height:8px"></div>' +
          '<div class="cola-now__card-h">DEPARTMENT</div>' +
          (bulkActive
            ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Copy running — Pause/Resume on the run shelf.</div>'
            : '<button class="cola-btn--sec" data-cola-action="copy-department">Copy department</button>' +
              '<button class="cola-btn--ghostbtn" data-cola-action="dept-zip">Department ZIP</button>') +
          (pasteActive
            ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Paste running — Pause/Resume on the run shelf.</div>'
            : '<button class="cola-btn--sec" data-cola-action="paste-department"' + (persons_count() ? '' : ' disabled') + '>Paste department</button>') +
          '<button class="cola-btn--ghostbtn" data-cola-action="person-export">Export JSON</button>' +
          '<button class="cola-btn--ghostbtn" data-cola-action="person-import">Import JSON</button>' +
          '<input type="file" accept=".json" data-cola-person-import-file style="display:none" />' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowContextHint('person')) + '</div>' +
        '</div>';

      function persons_count() {
        return bulk && bulk.persons && Object.keys(bulk.persons).length;
      }
    },

    // ---------- Now: bulk view (F6) ----------
    renderNowBulk() {
      var scan = this.bulkScan;
      var st = this.bulkState;
      var last = this.bulkLast;
      var scope = this.bulkScope || 'single';
      var totals = (scan && scan.totals) || { pending: 0, inactivated: 0 };
      var pages = (scan && scan.visited) ? scan.visited.length : 0;
      var scanDone = !!(scan && scan.done);
      var scanActive = !!(scan && !scan.done);
      var runActive = !!(st && st.phase);
      var pending = scanDone ? (totals.pending || 0) : 0;
      var errCount = st ? Object.keys(st.errors || {}).length : 0;

      // date filter (v0.11.2): pref state + the scan's detected column/headers.
      var dateF = Object.assign({ mode: 'all', from: '', to: '' }, this.bulkDateFilter || {});
      var dateMode = dateF.mode;
      var dateActive = dateMode !== 'all';
      var dateHeaders = (scan && scan.headers) || [];
      var dateColLabel = (scan && scan.dateCol && scan.dateCol.label) || null;
      var overrideLabel = (this.bulkDateCol && this.bulkDateCol.label) || '';
      var noDateInfo = (scan && scan.done && (totals.noDate || 0)) ? (', ' + totals.noDate + ' without a date') : '';
      function fmtInput(v) {
        var m2 = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m2 ? (m2[2] + '/' + m2[3] + '/' + m2[1]) : (v || '?');
      }
      var dateRangeText = !dateActive ? ''
        : dateMode === 'before' ? ('before ' + fmtInput(dateF.from))
          : dateMode === 'after' ? ('after ' + fmtInput(dateF.to))
            : (fmtInput(dateF.from) + ' – ' + fmtInput(dateF.to));
      // The scan snapshots its filter; counts only reflect it until it is re-run.
      var scanFilter = Object.assign({ mode: 'all', from: '', to: '' }, (scan && scan.dateFilter) || {});
      var dateStale = dateActive && scanDone &&
        (scanFilter.mode !== dateF.mode || scanFilter.from !== dateF.from || scanFilter.to !== dateF.to);

      // "Test" junk filter (v0.11.3, default ON).
      var junkOn = this.bulkJunkFilter !== false;
      var scanJunkOn = !(scan && scan.junkFilter === false);
      var junkStale = scanDone && (junkOn !== scanJunkOn);
      var junkCols = scan ? [scan.nameCol && scan.nameCol.label, scan.authorCol && scan.authorCol.label].filter(Boolean).join(' / ') : '';
      var junkUser = (scan && scan.currentUser) || '';

      var eyebrow = '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">BULK // ' +
        (scanDone ? pending + ' PENDING' : 'NO SCAN') +
        (dateActive && !dateStale ? ' · ' + esc(dateRangeText).toUpperCase() : '') + '</span></div>';
      var title = '<div class="cola-now__title">Bulk inactivate</div>' +
        '<div class="cola-now__meta">list grid · ' + (scanDone ? pending + ' pending' : (scope === 'single' ? 'this page' : 'all pages')) + '</div>';

      // ---- scope (panel selection lives in the main column) ----
      var scopeCard = '<div class="cola-now__card">' +
        '<div class="cola-now__card-h">Scope</div>' +
        '<div class="cola-seg">' +
          '<button class="cola-seg__btn' + (scope === 'single' ? ' on' : '') + '" data-cola-action="bulk-scope" data-cola-scope="single">This page</button>' +
          '<button class="cola-seg__btn' + (scope === 'all' ? ' on' : '') + '" data-cola-action="bulk-scope" data-cola-scope="all">All pages</button>' +
        '</div>' +
        '<div class="cola-now__meta" style="margin-top:6px">Changing scope needs a new scan.</div>' +
      '</div>';

      // ---- scan status ----
      var scanStatus = !scan
        ? '<div class="cola-muted">Open a CMS list page and click Scan.</div>'
        : (scanDone
            ? '<div class="cola-ok">' + ic('checkCircle', 'ic--sm') + '<span>Scan complete' + (scan.scope === 'single' && scan.scopePage != null ? ' (page ' + scan.scopePage + ')' : '') + ': ' + (totals.pending || 0) + ' pending' + (dateActive && !dateStale ? ' (' + esc(dateRangeText) + ')' : '') + ', ' + (totals.inactivated || 0) + ' already inactive' + esc(noDateInfo) + (scan.scope === 'single' ? '' : ', across ' + pages + ' page(s)') + '.</span></div>'
            : '<div class="cola-callout"><span class="cola-callout__bar"></span>Scanning… ' + ((totals.pending || 0) + (totals.inactivated || 0)) + ' rows seen on ' + pages + ' page(s). The tab paginates automatically.</div>');
      var scanCard = '<div class="cola-now__card"><div class="cola-now__card-h">Scan</div>' + scanStatus + '</div>';

      // ---- date filter ----
      var dateCard = '<div class="cola-now__card">' +
        '<div class="cola-now__card-h">Date filter // optional · needs a new scan</div>' +
        '<div class="cola-seg">' +
          '<button class="cola-seg__btn' + (dateMode === 'all' ? ' on' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="all">All</button>' +
          '<button class="cola-seg__btn' + (dateMode === 'before' ? ' on' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="before">Before</button>' +
          '<button class="cola-seg__btn' + (dateMode === 'between' ? ' on' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="between">Between</button>' +
          '<button class="cola-seg__btn' + (dateMode === 'after' ? ' on' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="after">After</button>' +
        '</div>' +
        (dateActive
          ? '<div class="cola-io" style="align-items:center;gap:8px;margin-top:8px">' +
              ((dateMode === 'before' || dateMode === 'between')
                ? '<label class="cola-muted" style="font-size:11px">From <input class="cola-input" type="date" data-cola-date="from" value="' + esc(dateF.from || '') + '"></label>'
                : '') +
              ((dateMode === 'between' || dateMode === 'after')
                ? '<label class="cola-muted" style="font-size:11px">' + (dateMode === 'after' ? 'After' : 'To') + ' <input class="cola-input" type="date" data-cola-date="to" value="' + esc(dateF.to || '') + '"></label>'
                : '') +
            '</div>'
          : '') +
        (dateHeaders.length
          ? '<label class="cola-muted" style="font-size:11px;display:flex;gap:6px;align-items:center;margin-top:8px">Date column ' +
              '<select class="cola-input" data-cola-date-col>' +
                '<option value=""' + (overrideLabel ? '' : ' selected') + '>Auto' + (dateColLabel ? ' (' + esc(dateColLabel) + ')' : '') + '</option>' +
                dateHeaders.map(function (h) {
                  return '<option value="' + esc(h.label) + '"' + (overrideLabel && h.label === overrideLabel ? ' selected' : '') + '>' + esc(h.label) + '</option>';
                }).join('') +
              '</select></label>'
          : '') +
        (dateActive && scanDone && dateStale
          ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Date filter changed — run Scan again to apply it (counts below still reflect the last scan).</div>'
          : '') +
        (dateActive && scanDone && dateColLabel && !dateStale
          ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Only items ' + esc(dateRangeText) + ' (' + esc(dateColLabel) + ') count as pending' + esc(noDateInfo) + '.</div>'
          : '') +
      '</div>';

      // ---- "Test" junk filter ----
      var junkCard = '<div class="cola-now__card">' +
        '<div class="cola-now__card-h">Test items // needs a new scan</div>' +
        '<button class="cola-check ' + (junkOn ? 'on' : '') + '" data-cola-action="bulk-junk-toggle" role="checkbox" aria-checked="' + junkOn + '">' +
          '<span class="cola-check__box">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-check__t"><span class="cola-check__n">Skip other people\u2019s \u201CTest\u201D items</span>' +
          '<span class="cola-check__s">' + (junkCols ? esc(junkCols) + (junkUser ? ' \u00b7 you are ' + esc(junkUser) : '') : 'keeps yours, system &amp; magneto') + '</span></span>' +
        '</button>' +
        (junkStale
          ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Test filter changed — run Scan again to apply it.</div>'
          : '') +
        (junkOn && scanDone && !junkStale && (totals.junk || 0) > 0
          ? '<div class="cola-callout"><span class="cola-callout__bar"></span>' + (totals.junk || 0) + ' \u201CTest\u201D item(s) from other authors are skipped.</div>'
          : '') +
      '</div>';

      // ---- inactivate run / last-run receipt ----
      var runCard = '';
      if (runActive) {
        runCard = '<div class="cola-now__card"><div class="cola-now__card-h">Inactivating</div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + (st.phase === 'verify' ? 'Verifying inactivation' : 'Inactivating list items') + ' — ' + ((st.done || []).length) + ' of ' + (st.total || '?') + (errCount ? ' · ' + errCount + ' failed' : '') + '. Pause/Resume on the run shelf.</div></div>';
      } else if (last) {
        var errs = Object.keys(last.errors || {}).length;
        runCard = '<div class="cola-now__card"><div class="cola-now__card-h">Last run</div>' +
          '<div class="cola-ok">' + ic('checkCircle', 'ic--sm') + '<span>' + (last.inactivated || 0) + ' of ' + (last.total || 0) + ' inactivated' + (last.scope === 'single' && last.scopePage != null ? ' (page ' + last.scopePage + ')' : '') + (last.dateRange ? ' · ' + esc(last.dateRange) : '') + (errs ? ' · ' + errs + ' failed' : '') + '.</span></div></div>';
      } else if (scanDone && pending === 0) {
        runCard = '<div class="cola-now__card"><div class="cola-now__card-h">Inactivate</div><div class="cola-muted">Nothing pending — 0 items to inactivate.</div></div>';
      }

      var warn = '<div class="cola-callout"><span class="cola-callout__bar"></span>Unchecks each item\u2019s Active box and clicks Save. Reversible: items can be re-activated later.</div>';

      return '<div class="cola-now__main">' + eyebrow + title + scopeCard + scanCard + dateCard + junkCard + runCard + warn + '</div>';
    },

    renderBulkSide() {
      var scan = this.bulkScan;
      var st = this.bulkState;
      var scanDone = !!(scan && scan.done);
      var scanActive = !!(scan && !scan.done);
      var runActive = !!(st && st.phase);
      var pending = scanDone ? ((scan.totals || {}).pending || 0) : 0;
      var dateF = Object.assign({ mode: 'all', from: '', to: '' }, this.bulkDateFilter || {});
      function fmtInput(v) {
        var m2 = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m2 ? (m2[2] + '/' + m2[3] + '/' + m2[1]) : (v || '?');
      }
      var dateActive = dateF.mode !== 'all';
      var dateRangeText = !dateActive ? ''
        : dateF.mode === 'before' ? ('before ' + fmtInput(dateF.from))
          : dateF.mode === 'after' ? ('after ' + fmtInput(dateF.to))
            : (fmtInput(dateF.from) + ' – ' + fmtInput(dateF.to));
      var scanFilter = Object.assign({ mode: 'all', from: '', to: '' }, (scan && scan.dateFilter) || {});
      var dateStale = dateActive && scanDone &&
        (scanFilter.mode !== dateF.mode || scanFilter.from !== dateF.from || scanFilter.to !== dateF.to);
      // the sidebar is the roll of ACTIONS — scope, filters and receipt live in the main column
      var go = '<button class="cola-btn--go" data-cola-action="bulk-inactivate"' +
        (scanDone && pending > 0 && !runActive ? '' : ' disabled') + '>' +
        (pending > 0 ? 'Inactivate ' + pending + ' item' + (pending === 1 ? '' : 's') : 'Inactivate') +
        (scan && scan.scope === 'single' && scan.scopePage != null ? ' · page ' + scan.scopePage : '') +
        '<span class="cola-go-kbd">↵</span></button>';
      return '<div class="cola-card">' +
          '<div class="cola-now__card-h">ACTIONS</div>' +
          go +
          (scanActive
            ? '<button class="cola-btn--sec" data-cola-action="bulk-scan-cancel">Cancel scan</button>' +
              '<button class="cola-btn--ghostbtn" data-cola-action="bulk-resume">Resume</button>'
            : '<button class="cola-btn--sec" data-cola-action="bulk-scan">Scan</button>') +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>TARGET · ' + esc(this.nowKindLabel('listgrid')) + ' — ' + esc(this.nowContextHint('listgrid')) + '</div>' +
        '</div>';
    },

    // ---------- Now: FAQ views (F7) ----------
    renderFaqSourceCardV6() {
      var draft = this.faqDraft;
      var snap = this.faqSnapshot;
      var sources = (snap && snap.sources) || [];
      var runActive = !!(this.faqRun && !this.faqRun.finished && !this.faqRun.cancelled);
      if (!snap && !draft) return '';
      var display = draft
        ? {
            host: draft.sourceHost || (window.Q4Faq && window.Q4Faq.sourceHost ? window.Q4Faq.sourceHost(draft.sourceKey) : ''),
            sourceUrl: draft.sourceUrl || ''
          }
        : this.faqActiveSource();
      if (!display) return '';
      var sel = '';
      if (sources.length) {
        var options = sources.map(function (s) {
          var n = (s.groups && s.groups.length) || s.groups || 0;
          return '<option value="' + esc(s.id) + '"' + (s.active ? ' selected' : '') + '>' +
            esc(this.faqSourceLabel(s) + ' · ' + n + ' list' + (n === 1 ? '' : 's')) + '</option>';
        }, this).join('');
        sel = '<select class="cola-select" data-cola-faq-source aria-label="Active FAQ source"' + ((draft || runActive) ? ' disabled' : '') + '>' + options + '</select>';
      }
      var acts = [];
      if (!draft && !runActive && snap && snap.previousSourceId && sources.some(function (s) { return s.id === snap.previousSourceId; })) {
        acts.push('<button class="cola-btn--ghostbtn" data-cola-action="faq-source-restore">Restore previous</button>');
      }
      if (!draft && !runActive && snap) {
        acts.push('<button class="cola-btn--ghostbtn" data-cola-action="faq-source-remove">Remove source</button>');
      }
      return '<div class="cola-now__card">' +
        '<div class="cola-now__card-h">SOURCE ' + (draft ? '// DRAFT' : '// ACTIVE') + '</div>' +
        '<div class="cola-source">' +
          '<div class="cola-source__top">' + ic('question', 'ic--sm') +
            '<span class="cola-source__host">' + esc(this.faqSourceLabel(display)) + '</span>' +
            '<span class="cola-pill">' + (draft ? 'draft' : 'active') + '</span>' +
          '</div>' +
          '<div class="cola-source__url">' + esc(String(display.sourceUrl || '').slice(0, 150)) + '</div>' +
          sel +
          (acts.length ? '<div class="cola-io" style="margin-top:6px">' + acts.join('') + '</div>' : '') +
        '</div>' +
      '</div>';
    },

    renderFaqLastV6() {
      var last = this.faqLast;
      if (!last) return '';
      var when = last.at ? new Date(last.at).toLocaleString() : '';
      return '<div class="cola-now__card"><div class="cola-now__card-h">LAST BUILD</div>' +
        '<div class="cola-kv"><span class="cola-kv__k">When</span><span class="cola-kv__v">' + esc(when) + '</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Lists</span><span class="cola-kv__v">' + (last.lists || 0) + ' of ' + (last.total || 0) + '</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Questions</span><span class="cola-kv__v">' + (last.added || 0) + ' added · ' + (last.skipped || 0) + ' skipped</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Errors</span><span class="cola-kv__v">' + (last.errors || 0) + (last.warnings ? ' · ' + last.warnings + ' warning(s)' : '') + '</span></div>' +
      '</div>';
    },

    renderNowFaqCapture() {
      var draft = this.faqDraft;
      var snap = this.faqSnapshot;
      var groups = (draft && draft.groups) || (snap && snap.groups) || [];
      var stats = this.faqStats(groups);
      var isDraft = !!draft;
      var picking = !!this.faqPicking;

      var eyebrow = '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">FAQ // ' +
        (groups.length ? stats.groups + ' LIST' + (stats.groups === 1 ? '' : 'S') + ' · ' + stats.questions + ' Q' + (stats.images ? ' · ' + stats.images + ' IMG' : '') : 'NO CAPTURE') + '</span></div>';
      var title = '<div class="cola-now__title">FAQ capture</div>' +
        '<div class="cola-now__meta">' + esc((this.ctxData && this.ctxData.label) || 'faq') + ' · ' + (isDraft ? 'unsaved draft' : (snap ? esc(this.faqSourceLabel(this.faqActiveSource())) : 'nothing captured')) + '</div>';

      var body = this.renderFaqSourceCardV6();

      // ---- confirm banners (V6 callouts with their actions) ----
      if (this.faqPickConfirm) {
        body += '<div class="cola-now__card"><div class="cola-now__card-h">PICK &amp; SWITCH?</div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>This page is <b>' + esc(this.faqPickConfirm.host) + '</b>. The active capture is from <b>' + esc(this.faqPickConfirm.activeHost) + '</b>. Pick and switch sources? The current capture stays archived.</div>' +
          '<div style="display:flex;gap:8px;margin-top:10px">' +
            '<button class="cola-btn--sec" data-cola-action="faq-pick-confirm">Pick &amp; switch</button>' +
            '<button class="cola-btn--ghostbtn" data-cola-action="faq-pick-confirm-cancel">Cancel</button></div></div>';
      }
      if (this.faqPendingPick) {
        body += '<div class="cola-now__card"><div class="cola-now__card-h">SWITCH &amp; SAVE?</div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>Captured <b>' + (this.faqPendingPick.count || 0) + ' question(s)</b> from <b>' + esc((this.faqPendingPick.incoming && this.faqPendingPick.incoming.host) || 'this page') + '</b>. The active capture is from <b>' + esc((this.faqPendingPick.active && this.faqPendingPick.active.host) || 'another source') + '</b>.</div>' +
          '<div style="display:flex;gap:8px;margin-top:10px">' +
            '<button class="cola-btn--sec" data-cola-action="faq-pending-apply">Switch &amp; save</button>' +
            '<button class="cola-btn--ghostbtn" data-cola-action="faq-pending-discard">Discard</button></div></div>';
      }
      if (this.faqRemoveConfirm) {
        var removeLabel = snap ? this.faqSourceLabel(snap) : 'this source';
        body += '<div class="cola-now__card"><div class="cola-now__card-h">REMOVE SOURCE?</div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>Remove the capture from <b>' + esc(removeLabel) + '</b>? Its lists and selection will be deleted. Other sources stay available.</div>' +
          '<div style="display:flex;gap:8px;margin-top:10px">' +
            '<button class="cola-btn--sec" data-cola-action="faq-source-remove-confirm">Remove</button>' +
            '<button class="cola-btn--ghostbtn" data-cola-action="faq-source-remove-cancel">Cancel</button></div></div>';
      }
      if (isDraft && !this.faqPickConfirm && !this.faqPendingPick && !this.faqRemoveConfirm) {
        body += '<div class="cola-callout"><span class="cola-callout__bar"></span>Saving this draft will activate <b>' + esc(this.faqSourceLabel(draft)) + '</b> and keep the current capture archived. Nothing is deleted.</div>';
      }
      if (picking) {
        body += '<div class="cola-callout"><span class="cola-callout__bar"></span>Picker active on the page: click the title, then the answer. Esc cancels.</div>';
      }

      // ---- intro / empty ----
      if (!groups.length) {
        body += '<div class="cola-callout"><span class="cola-callout__bar"></span>' + (snap
          ? 'This source has no lists yet. Use <b>Detect</b> or <b>Pick manually</b> on its FAQ page.'
          : 'Open the FAQ page you want to clone, then <b>Detect</b> (Q4 Evergreen widgets) — or <b>Pick manually</b> and click the title then the answer of one item.') + '</div>';
      }

      // ---- skipped-empty note ----
      var skipped = isDraft ? (draft.skippedEmpty || 0) : ((snap && snap.stats && snap.stats.empty) || 0);
      if (skipped) {
        body += '<div class="cola-callout"><span class="cola-callout__bar"></span>' + skipped + ' question(s) without a title or answer were skipped and will not be created in the CMS.</div>';
      }

      // ---- lists (things) ----
      if (groups.length) {
        var rows = groups.map(function (g, i) {
          var qn = (g.questions || []).length;
          return '<div class="cola-grouprow">' +
            '<span class="cola-grouprow__t">' + esc(g.name || ('Group ' + (i + 1))) + '</span>' +
            '<span class="cola-grouprow__spacer"></span>' +
            '<span class="cola-grouprow__n">' + qn + (qn === 1 ? ' question' : ' questions') + '</span>' +
            (isDraft ? '<button class="cola-iconbtn" data-cola-action="faq-group-remove" data-cola-id="' + esc(g.id) + '" aria-label="Remove">' + ic('x', 'ic--sm') + '</button>' : '') +
          '</div>' +
          (isDraft ? '<input class="cola-input" style="margin-top:4px" type="text" value="' + esc(g.name) + '" data-cola-faq-name="' + esc(g.id) + '" />' : '');
        }).join('');
        body += '<div class="cola-now__card"><div class="cola-now__card-h">LISTS // ' + stats.groups + '</div><div class="cola-grouprows">' + rows + '</div></div>';
      }

      body += this.renderFaqLastV6();
      body += '<div class="cola-callout"><span class="cola-callout__bar"></span>Build runs on the destination <b>Faq List</b> page. The active source is the only one built; switch sources above to build another project.</div>';

      return '<div class="cola-now__main">' + eyebrow + title + body + '</div>';
    },

    renderFaqSide() {
      var draft = this.faqDraft;
      var picking = !!this.faqPicking;
      // the sidebar is the roll of ACTIONS — source, lists and receipts live in the main column
      var saveLabel = (draft && draft.crossSource) ? 'Save & switch source' : 'Save capture';
      var go = draft
        ? '<button class="cola-btn--go" data-cola-action="faq-save-capture">' + saveLabel + '<span class="cola-go-kbd">↵</span></button>'
        : '';
      return '<div class="cola-card">' +
          '<div class="cola-now__card-h">ACTIONS</div>' +
          go +
          (draft
            ? '<button class="cola-btn--sec" data-cola-action="faq-detect">Re-detect</button>' +
              '<button class="cola-btn--ghostbtn" data-cola-action="faq-discard-draft">Discard</button>'
            : '<button class="cola-btn--sec" data-cola-action="faq-detect">Detect page</button>' +
              (picking
                ? '<button class="cola-btn--sec" data-cola-action="faq-pick-cancel">Cancel pick</button>'
                : '<button class="cola-btn--sec" data-cola-action="faq-pick">Pick manually</button>')) +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowContextHint('faq')) + '</div>' +
        '</div>';
    },

    renderNowFaqBuild() {
      var snap = this.faqSnapshot;
      var run = this.faqRun;
      var runActive = !!(run && !run.finished && !run.cancelled);
      var blocked = snap && snap.mixed;
      var groups = (snap && snap.groups) || [];
      var eyebrow = '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">FAQ BUILD // ' +
        (blocked ? 'BLOCKED' : (!groups.length ? 'NO CAPTURE' : groups.length + ' LIST' + (groups.length === 1 ? '' : 'S'))) + '</span></div>';
      var title = '<div class="cola-now__title">FAQ build</div>' +
        '<div class="cola-now__meta">' + esc((this.ctxData && this.ctxData.label) || 'faq list') + ' · ' + (runActive ? 'run in progress' : 'ready') + '</div>';

      var body = this.renderFaqSourceCardV6();

      if (!snap || !groups.length) {
        body += '<div class="cola-callout"><span class="cola-callout__bar"></span>No FAQ capture saved. Open the source page, capture it in the FAQ tab, then come back to this list page.</div>' + this.renderFaqLastV6();
        return '<div class="cola-now__main">' + eyebrow + title + body + '</div>';
      }
      if (blocked) {
        body += '<div class="cola-now__card"><div class="cola-now__card-h">MIXED CAPTURE</div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>This legacy capture mixes origins, so it is blocked. Clear it and capture this page again.</div>' +
          '<div style="margin-top:10px"><button class="cola-btn--sec" data-cola-action="faq-clear-mixed">Clear &amp; recapture</button></div></div>' + this.renderFaqLastV6();
        return '<div class="cola-now__main">' + eyebrow + title + body + '</div>';
      }

      var sel = this.faqSelectionOrDefault() || { groupIds: [], names: {}, mapping: {}, clean: true };
      var lists = this.faqLists || [];
      var rows = groups.map(function (g) {
        var on = sel.groupIds.indexOf(g.id) >= 0;
        var name = sel.names[g.id] || g.name;
        var map = sel.mapping[g.id] || '';
        var matched = null;
        lists.forEach(function (l) { if (String(l.name).trim().toLowerCase() === String(name).trim().toLowerCase()) matched = l; });
        var options = '<option value="">Auto — ' + esc(matched ? ('append to "' + matched.name + '"') : 'create new list') + '</option>' +
          '<option value="new"' + (map === 'new' ? ' selected' : '') + '>Create new list</option>' +
          lists.map(function (l) {
            return '<option value="' + esc(l.name) + '"' + (map === l.name ? ' selected' : '') + '>Append to "' + esc(l.name) + '"</option>';
          }).join('');
        return '<div class="cola-now__card"' + (on ? '' : ' style="opacity:.55"') + '>' +
          '<button class="cola-check ' + (on ? 'on' : '') + '" data-cola-action="faq-group-toggle" data-cola-id="' + esc(g.id) + '">' +
            '<span class="cola-check__box">' + ic('check', 'ic--sm') + '</span>' +
            '<span class="cola-check__t"><span class="cola-check__n">' + esc(name) + '</span>' +
            '<span class="cola-check__s">' + (g.questions || []).length + ' q' + (matched && !map ? ' · match' : '') + '</span></span>' +
          '</button>' +
          '<input class="cola-input" style="margin-top:6px" type="text" value="' + esc(name) + '" data-cola-faq-bname="' + esc(g.id) + '" />' +
          '<select class="cola-select" style="margin-top:6px" data-cola-faq-map="' + esc(g.id) + '">' + options + '</select>' +
        '</div>';
      }).join('');
      body += rows;

      if (runActive) {
        var done = (run.done || []).length;
        var total = (run.queue || []).length;
        var item = run.queue && run.queue[run.index];
        var errCount = (run.errors || []).length;
        body += '<div class="cola-now__card"><div class="cola-now__card-h">RUNNING</div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>Cloning FAQ lists — ' + done + ' of ' + total + ' list(s)' + (item ? ' · ' + esc(item.name) : '') + (errCount ? ' · ' + errCount + ' error(s)' : '') + '. This run navigates by itself and resumes after every postback. Pause/Resume on the run shelf.</div></div>';
      } else {
        body += '<div class="cola-callout"><span class="cola-callout__bar"></span>Building from <b>' + esc(this.faqSourceLabel(this.faqActiveSource())) + '</b> only. Switch the active source above to build another project.</div>';
      }

      body += this.renderFaqLastV6();
      return '<div class="cola-now__main">' + eyebrow + title + body + '</div>';
    },

    renderFaqBuildSide() {
      var snap = this.faqSnapshot;
      var run = this.faqRun;
      var runActive = !!(run && !run.finished && !run.cancelled);
      var selected = [];
      var totalQ = 0;
      if (snap && snap.groups && !runActive && !snap.mixed) {
        var sel = this.faqSelectionOrDefault() || { groupIds: [] };
        selected = snap.groups.filter(function (g) { return sel.groupIds.indexOf(g.id) >= 0; });
        selected.forEach(function (g) { totalQ += (g.questions || []).length; });
      }
      // the sidebar is the roll of ACTIONS — build rows and receipts live in the main column
      var go = (!runActive && selected.length)
        ? '<button class="cola-btn--go" data-cola-action="faq-build-start">Build ' + selected.length + ' list' + (selected.length === 1 ? '' : 's') + ' · ' + totalQ + ' question' + (totalQ === 1 ? '' : 's') + '<span class="cola-go-kbd">↵</span></button>'
        : '<button class="cola-btn--go" disabled>Build<span class="cola-go-kbd">↵</span></button>';
      return '<div class="cola-card">' +
          '<div class="cola-now__card-h">ACTIONS</div>' +
          go +
          (runActive ? '<div class="cola-callout"><span class="cola-callout__bar"></span>Run active — Pause/Resume on the run shelf.</div>' : '') +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowContextHint('faqlist')) + '</div>' +
        '</div>';
    },

    renderNowFaqRun() {
      var run = this.faqRun;
      var active = !!(run && !run.finished && !run.cancelled);
      var done = (run && run.done || []).length;
      var total = (run && run.queue || []).length;
      var item = run && run.queue && run.queue[run.index];
      var errCount = run ? (run.errors || []).length : 0;
      var eyebrow = '<div class="cola-legend"><span class="cola-legend__tick"></span><span class="cola-legend__t">FAQ RUN // ' +
        (run ? (active ? (done + ' OF ' + total + ' LISTS') : 'FINISHED') : 'IDLE') + '</span></div>';
      var title = '<div class="cola-now__title">FAQ build</div>' +
        '<div class="cola-now__meta">' + esc((this.ctxData && this.ctxData.label) || 'faq') + '</div>';

      var body = '';
      if (run && active) {
        body = '<div class="cola-now__card"><div class="cola-now__card-h">RUNNING</div>' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>Cloning FAQ lists — ' + done + ' of ' + total + ' list(s)' + (item ? ' · ' + esc(item.name) : '') + (errCount ? ' · ' + errCount + ' error(s)' : '') + '. This run navigates by itself and resumes after every postback. Pause/Resume on the run shelf.</div></div>';
      } else if (run) {
        body = '<div class="cola-now__card"><div class="cola-now__card-h">FINISHED</div>' +
          '<div class="cola-ok">' + ic('checkCircle', 'ic--sm') + '<span>' + done + ' of ' + total + ' list(s)' + (errCount ? ' · ' + errCount + ' error(s)' : '') + '.</span></div></div>';
      } else {
        body = '<div class="cola-callout"><span class="cola-callout__bar"></span>No FAQ run on this tab. Open the Faq List page and start from the FAQ tab.</div>';
      }
      body += this.renderFaqLastV6();
      return '<div class="cola-now__main">' + eyebrow + title + body + '</div>';
    },

    renderFaqRunSide() {
      var run = this.faqRun;
      var active = !!(run && !run.finished && !run.cancelled);
      return '<div class="cola-card">' +
          '<div class="cola-now__card-h">ACTIONS</div>' +
          (active ? '<button class="cola-btn--sec" data-cola-action="faq-run-claim" title="Drive this run from this tab">Take over</button>' +
            '<div class="cola-callout"><span class="cola-callout__bar"></span>Run active — Pause/Resume on the run shelf.</div>' : '') +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>' + esc(this.nowContextHint('faqlist')) + '</div>' +
        '</div>';
    },

    renderBrandingSide() {
      var snap = this.lanes.branding;
      // the sidebar is the roll of ACTIONS — never things to be copied
      // (payload, panels and report live in the main column)
      var go = '<button class="cola-btn--go" data-cola-action="paste-branding"' + (snap ? '' : ' disabled') + '>' +
        'Paste branding<span class="cola-go-kbd">↵</span></button>';
      return '<div class="cola-card">' +
          '<div class="cola-now__card-h">ACTIONS</div>' +
          go +
          '<button class="cola-btn--sec" data-cola-action="copy-branding">Copy branding</button>' +
          '<button class="cola-btn--ghostbtn" data-cola-action="branding-export">Export JSON</button>' +
          '<button class="cola-btn--ghostbtn" data-cola-action="branding-import">Import JSON</button>' +
          (snap ? '<button class="cola-btn--ghostbtn" data-cola-action="branding-clear">Clear snapshot</button>' : '') +
          '<input type="file" accept=".json" data-cola-branding-import-file style="display:none" />' +
          '<div class="cola-callout"><span class="cola-callout__bar"></span>Paste overwrites the Global Branding of this project. A restore point is created first.</div>' +
          '<div class="cola-now__rp">restore point · reversible</div>' +
        '</div>';
    },

    // ---------- FAQ tab (v0.15.0) ----------
    faqSelectionOrDefault() {
      var snap = this.faqSnapshot;
      if (!snap || !snap.groups || !snap.groups.length) return null;
      var sel = this.faqSelection;
      if (!sel || (sel.sourceId && snap.activeSourceId && sel.sourceId !== snap.activeSourceId)) {
        sel = {
          sourceId: snap.activeSourceId || snap.sourceId || null,
          snapshotAt: snap.capturedAt,
          groupIds: [],
          names: {},
          mapping: {},
          clean: true
        };
        snap.groups.forEach(function (g) { sel.groupIds.push(g.id); sel.names[g.id] = g.name; });
      }
      sel.sourceId = snap.activeSourceId || snap.sourceId || sel.sourceId || null;
      sel.names = sel.names || {};
      sel.mapping = sel.mapping || {};
      if (sel.clean == null) sel.clean = true;
      // The API reconciles the selection on read; this is a defensive pass for
      // transports that only mirror chrome.storage.
      snap.groups.forEach(function (g) {
        var known = !!sel.names[g.id] || sel.groupIds.indexOf(g.id) >= 0;
        if (!sel.names[g.id]) sel.names[g.id] = g.name;
        if (!known) sel.groupIds.push(g.id);
      });
      return sel;
    },
    async faqSaveSelection(sel) {
      this.faqSelection = sel;
      try {
        if (window.Q4Faq && window.Q4Faq.setSelection) await window.Q4Faq.setSelection(sel);
        else await storageSet({ [KEYS.faqSelection]: sel });
      } catch (_) {
        await storageSet({ [KEYS.faqSelection]: sel });
      }
      await this.refresh();
    },
    faqStats(groups) {
      var out = { groups: (groups || []).length, questions: 0, images: 0 };
      (groups || []).forEach(function (g) {
        (g.questions || []).forEach(function (qq) {
          out.questions++;
          out.images += (((qq.htmlClean || qq.htmlRaw || '').match(/<img\b/gi)) || []).length;
        });
      });
      return out;
    },
    renderFaqLast() {
      var last = this.faqLast;
      if (!last) return '';
      var when = last.at ? new Date(last.at).toLocaleString() : '';
      return '<div class="cola-card" style="margin-top:8px">' +
        '<div class="cola-kv"><span class="cola-kv__k">Last build</span><span class="cola-kv__v">' + esc(when) + '</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Lists</span><span class="cola-kv__v">' + (last.lists || 0) + ' of ' + (last.total || 0) + '</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Questions</span><span class="cola-kv__v">' + (last.added || 0) + ' added · ' + (last.skipped || 0) + ' skipped</span></div>' +
        '<div class="cola-kv"><span class="cola-kv__k">Errors</span><span class="cola-kv__v">' + (last.errors || 0) + (last.warnings ? ' · ' + last.warnings + ' warning(s)' : '') + '</span></div>' +
      '</div>';
    },
    renderFaqTab() {
      var kind = this.ctxData.kind;
      if (kind === 'faqlist') return this.renderFaqBuild();
      if (kind === 'faqedit' || kind === 'faqnew' || kind === 'faqquestion') return this.renderFaqRun();
      return this.renderFaqCapture();
    },
    faqSourceLabel(src) {
      var host = String((src && (src.host || src.sourceHost || src.key || src.sourceKey)) || '').trim();
      if (!host) return 'Unknown source';
      if (host.indexOf('file://') === 0) {
        var parts = host.split('/');
        return 'file: ' + (parts[parts.length - 1] || host);
      }
      return host;
    },
    // the ACTIVE source of the saved snapshot: sources[] carry host/url per
    // source (engine persists an `active` flag; raw snapshots carry
    // activeSourceId) — the top-level snapshot itself may have neither.
    faqActiveSource() {
      var snap = this.faqSnapshot;
      if (!snap) return null;
      var sources = snap.sources || [];
      for (var i = 0; i < sources.length; i++) {
        if (sources[i].active || sources[i].id === snap.activeSourceId) return sources[i];
      }
      return snap;
    },
    renderFaqSourceCard() {
      var draft = this.faqDraft;
      var snap = this.faqSnapshot;
      var sources = (snap && snap.sources) || [];
      var runActive = !!(this.faqRun && !this.faqRun.finished && !this.faqRun.cancelled);
      if (!snap && !draft) return '';
      var display = draft
        ? {
            host: draft.sourceHost || (window.Q4Faq && window.Q4Faq.sourceHost ? window.Q4Faq.sourceHost(draft.sourceKey) : ''),
            sourceUrl: draft.sourceUrl || '',
            sourceTitle: draft.sourceTitle || '',
            groups: (draft.groups || []).length
          }
        : snap;
      if (!display) return '';

      var card = '<div class="cola-source">' +
        '<div class="cola-source__top">' + ic('question', 'ic--sm') +
          '<span class="cola-source__host">' + esc(this.faqSourceLabel(display)) + '</span>' +
          '<span class="cola-pill">' + (draft ? 'draft' : 'active') + '</span>' +
        '</div>' +
        '<div class="cola-source__url">' + esc(String(display.sourceUrl || '').slice(0, 150)) + '</div>';

      if (sources.length) {
        var options = sources.map(function (s) {
          var n = s.groups || 0;
          return '<option value="' + esc(s.id) + '"' + (s.active ? ' selected' : '') + '>' +
            esc(this.faqSourceLabel(s) + ' · ' + n + ' list' + (n === 1 ? '' : 's')) + '</option>';
        }, this).join('');
        card += '<select class="cola-select" data-cola-faq-source aria-label="Active FAQ source"' + ((draft || runActive) ? ' disabled' : '') + '>' + options + '</select>';
      }

      var actions = [];
      if (!draft && !runActive && snap && snap.previousSourceId) {
        var canRestore = sources.some(function (s) { return s.id === snap.previousSourceId; });
        if (canRestore) {
          actions.push('<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="faq-source-restore">' + ic('arrowClockwise', 'ic--sm') + 'Restore previous</button>');
        }
      }
      if (!draft && !runActive && snap) {
        actions.push('<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="faq-source-remove">' + ic('x', 'ic--sm') + 'Remove source</button>');
      }
      if (actions.length) card += '<div class="cola-source__acts">' + actions.join('') + '</div>';
      card += '</div>';
      return '<div class="cola-card cola-card--source">' + card + '</div>';
    },
    renderFaqCapture() {
      var draft = this.faqDraft;
      var snap = this.faqSnapshot;
      var groups = (draft && draft.groups) || (snap && snap.groups) || [];
      var stats = this.faqStats(groups);
      var isDraft = !!draft;
      var picking = !!this.faqPicking;
      var head = '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('question', 'ic--sm') + 'FAQ capture</span><span class="cola-muted">' +
        (groups.length ? (stats.groups + ' list(s) · ' + stats.questions + ' q' + (stats.images ? ' · ' + stats.images + ' img' : '')) : 'empty') + '</span></div>';

      var banners = '';
      if (this.faqPickConfirm) {
        banners += '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') +
          '<span>This page is <b>' + esc(this.faqPickConfirm.host) + '</b>. The active capture is from <b>' + esc(this.faqPickConfirm.activeHost) + '</b>. Pick and switch sources? The current capture stays archived.' +
          '<div class="cola-inputrow" style="margin-top:6px">' +
            '<button class="cola-btn cola-btn--primary cola-btn--sm" data-cola-action="faq-pick-confirm">Pick &amp; switch</button>' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="faq-pick-confirm-cancel">Cancel</button>' +
          '</div></span></div>';
      }
      if (this.faqPendingPick) {
        banners += '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') +
          '<span>Captured <b>' + (this.faqPendingPick.count || 0) + ' question(s)</b> from <b>' + esc((this.faqPendingPick.incoming && this.faqPendingPick.incoming.host) || 'this page') + '</b>. The active capture is from <b>' + esc((this.faqPendingPick.active && this.faqPendingPick.active.host) || 'another source') + '</b>.' +
          '<div class="cola-inputrow" style="margin-top:6px">' +
            '<button class="cola-btn cola-btn--primary cola-btn--sm" data-cola-action="faq-pending-apply">Switch &amp; save</button>' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="faq-pending-discard">Discard</button>' +
          '</div></span></div>';
      }
      if (this.faqRemoveConfirm) {
        var removeLabel = snap ? this.faqSourceLabel(snap) : 'this source';
        banners += '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') +
          '<span>Remove the capture from <b>' + esc(removeLabel) + '</b>? Its lists and selection will be deleted. Other sources stay available.' +
          '<div class="cola-inputrow" style="margin-top:6px">' +
            '<button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="faq-source-remove-confirm">Remove</button>' +
            '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="faq-source-remove-cancel">Cancel</button>' +
          '</div></span></div>';
      }
      if (!isDraft && snap && snap.mixed) {
        banners += '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') +
          '<span>This legacy capture mixes origins, so it cannot be built safely. Clear it and capture this page again.' +
          '<div class="cola-inputrow" style="margin-top:6px">' +
            '<button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="faq-clear-mixed">Clear &amp; recapture</button>' +
          '</div></span></div>';
      }
      if (isDraft && draft.crossSource) {
        banners += '<div class="cola-banner cola-banner--info">' + ic('warning', 'ic--sm') +
          '<span>Saving this draft will activate <b>' + esc(this.faqSourceLabel(draft)) + '</b> and keep the current capture archived. Nothing is deleted.</span></div>';
      }
      if (picking) {
        banners += '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') + '<span>Picker active on the page: click the title, then the answer. Esc cancels.</span></div>';
      }

      var intro = groups.length
        ? ''
        : (snap
            ? '<div class="cola-banner cola-banner--info">' + ic('question', 'ic--sm') + '<span>This source has no lists yet. Use <b>Detect</b> or <b>Pick manually</b> on its FAQ page.</span></div>'
            : '<div class="cola-banner cola-banner--info">' + ic('question', 'ic--sm') + '<span>Open the FAQ page you want to clone, then <b>Detect</b> (Q4 Evergreen widgets) — or <b>Pick manually</b> and click the title then the answer of one item.</span></div>');

      var skipped = isDraft ? (draft.skippedEmpty || 0) : ((snap && snap.stats && snap.stats.empty) || 0);
      var emptyNote = skipped
        ? '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') +
          '<span>' + skipped + ' question(s) without a title or answer were skipped and will not be created in the CMS.</span></div>'
        : '';

      var rows = groups.map(function (g, i) {
        var qn = (g.questions || []).length;
        return '<div class="cola-card" style="margin-bottom:6px">' +
          '<div class="cola-row" style="padding:0"><span class="cola-grow"><span class="cola-row__t">' + esc(g.name || ('Group ' + (i + 1))) + '</span><br>' +
          '<span class="cola-row__s">' + qn + ' question(s) · ' + esc(String(g.sourceHint || '').slice(0, 56)) + '</span></span>' +
          (isDraft ? '<button class="cola-iconbtn" data-cola-action="faq-group-remove" data-cola-id="' + esc(g.id) + '" aria-label="Remove">' + ic('x', 'ic--sm') + '</button>' : '') +
          '</div>' +
          (isDraft ? '<input class="cola-input" style="margin-top:4px" type="text" value="' + esc(g.name) + '" data-cola-faq-name="' + esc(g.id) + '" />' : '') +
        '</div>';
      }).join('');

      var actions;
      if (isDraft) {
        var saveLabel = draft.crossSource ? 'Save &amp; switch source' : 'Save capture';
        actions = '<button class="cola-btn cola-btn--primary cola-btn--block" data-cola-action="faq-save-capture">' + ic('check', 'ic--sm') + saveLabel + '</button>' +
          '<div class="cola-inputrow" style="margin-top:6px">' +
            '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="faq-detect">Re-detect</button>' +
            '<button class="cola-btn cola-btn--ghost" data-cola-action="faq-discard-draft">Discard</button>' +
          '</div>';
      } else {
        actions = '<div class="cola-inputrow">' +
          '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="faq-detect">' + ic('magnifier', 'ic--sm') + 'Detect page</button>' +
          (picking
            ? '<button class="cola-btn cola-btn--danger" data-cola-action="faq-pick-cancel">Cancel pick</button>'
            : '<button class="cola-btn" data-cola-action="faq-pick">Pick manually</button>') +
          '</div>';
      }

      return '<section class="cola-col" aria-label="FAQ">' + head +
        '<div class="cola-col__scroll">' + this.renderFaqSourceCard() + banners + intro + emptyNote +
          rows + actions + this.renderFaqLast() +
          '<div class="cola-banner cola-banner--warn" style="margin-top:8px">' + ic('warning', 'ic--sm') + '<span>Build runs on the destination <b>Faq List</b> page. The active source is the only one built; switch sources above to build another project.</span></div>' +
        '</div></section>';
    },
    renderFaqRunCard() {
      var run = this.faqRun;
      if (!run) return '';
      var active = !run.finished && !run.cancelled;
      var item = run.queue && run.queue[run.index];
      var done = (run.done || []).length;
      var total = (run.queue || []).length;
      var pct = total ? Math.round(done / total * 100) : 8;
      var qInfo = item && item.missing ? (' · ' + (item.questionIndex || 0) + '/' + item.missing.length + ' q') : (item ? (' · ' + (item.questions || []).length + ' q') : '');
      var errCount = (run.errors || []).length;
      return '<div class="cola-run" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + done + '">' +
        '<div class="cola-run__top">' + ic('arrowClockwise', 'ic--sm') + '<span class="cola-run__title">' + (active ? 'Cloning FAQ lists' : 'FAQ run (finished)') + '</span><span class="cola-run__phase">' + esc(run.phase || '') + '</span></div>' +
        '<div class="cola-run__bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="cola-run__step">' + done + ' of ' + total + ' list(s)' + (item ? ' · ' + esc(item.name) + qInfo : '') + (errCount ? ' · ' + errCount + ' error(s)' : '') + '</div>' +
        (active
          ? '<div class="cola-run__ctrls">' +
              '<button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="faq-run-cancel">' + ic('pause', 'ic--sm') + 'Cancel</button>' +
              '<button class="cola-btn cola-btn--sm" data-cola-action="faq-run-resume">' + ic('arrowClockwise', 'ic--sm') + 'Resume</button>' +
              '<button class="cola-btn cola-btn--sm" data-cola-action="faq-run-claim" title="Drive this run from this tab">Take over</button>' +
            '</div>'
          : '') +
      '</div>';
    },
    renderFaqRun() {
      var head = '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('question', 'ic--sm') + 'FAQ build</span><span class="cola-muted">' + esc(this.ctxData.label) + '</span></div>';
      var body = this.faqRun
        ? this.renderFaqRunCard() + '<div class="cola-muted" style="margin-top:6px">This run navigates by itself and resumes after every postback. Keep this tab open.</div>'
        : '<div class="cola-muted">No FAQ run on this tab. Open the Faq List page and start from the FAQ tab.</div>';
      return '<section class="cola-col" aria-label="FAQ build">' + head + '<div class="cola-col__scroll">' + body + '</div></section>';
    },
    renderFaqBuild() {
      var snap = this.faqSnapshot;
      var run = this.faqRun;
      var runActive = !!(run && !run.finished && !run.cancelled);
      var head = '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('question', 'ic--sm') + 'FAQ build</span><span class="cola-muted">' +
        (runActive ? ('running · ' + ((run.done || []).length) + '/' + ((run.queue || []).length)) : 'ready') + '</span></div>';
      var sourceCard = this.renderFaqSourceCard();

      if (!snap || !snap.groups || !snap.groups.length) {
        return '<section class="cola-col" aria-label="FAQ build">' + head +
          '<div class="cola-col__scroll">' +
            sourceCard +
            '<div class="cola-banner cola-banner--info">' + ic('warning', 'ic--sm') + '<span>No FAQ capture saved. Open the source page, capture it in the FAQ tab, then come back to this list page.</span></div>' +
            this.renderFaqLast() +
          '</div></section>';
      }

      if (snap.mixed) {
        return '<section class="cola-col" aria-label="FAQ build">' + head +
          '<div class="cola-col__scroll">' +
            sourceCard +
            '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') +
              '<span>This legacy capture mixes origins, so it is blocked. Clear it and capture this page again.' +
              '<div class="cola-inputrow" style="margin-top:6px">' +
                '<button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="faq-clear-mixed">Clear &amp; recapture</button>' +
              '</div></span></div>' +
            this.renderFaqLast() +
          '</div></section>';
      }

      var sel = this.faqSelectionOrDefault();
      var lists = this.faqLists || [];
      var groups = snap.groups || [];
      if (!sel) {
        sel = { groupIds: [], names: {}, mapping: {}, clean: true };
      }
      var selected = groups.filter(function (g) { return sel.groupIds.indexOf(g.id) >= 0; });
      var totalQ = 0;
      selected.forEach(function (g) { totalQ += (g.questions || []).length; });

      var rows = groups.map(function (g) {
        var on = sel.groupIds.indexOf(g.id) >= 0;
        var name = sel.names[g.id] || g.name;
        var map = sel.mapping[g.id] || '';
        var matched = null;
        lists.forEach(function (l) { if (String(l.name).trim().toLowerCase() === String(name).trim().toLowerCase()) matched = l; });
        var options = '<option value="">Auto — ' + esc(matched ? ('append to "' + matched.name + '"') : 'create new list') + '</option>' +
          '<option value="new"' + (map === 'new' ? ' selected' : '') + '>Create new list</option>' +
          lists.map(function (l) {
            return '<option value="' + esc(l.name) + '"' + (map === l.name ? ' selected' : '') + '>Append to "' + esc(l.name) + '"</option>';
          }).join('');
        return '<div class="cola-card" style="margin-bottom:6px;opacity:' + (on ? '1' : '.55') + '">' +
          '<div class="cola-row" style="padding:0">' +
            '<button class="cola-check ' + (on ? 'on' : '') + '" style="flex:none" data-cola-action="faq-group-toggle" data-cola-id="' + esc(g.id) + '">' +
              '<span class="cola-check__box">' + ic('check', 'ic--sm') + '</span>' +
              '<span class="cola-check__t"><span class="cola-check__n">' + esc(name) + '</span>' +
              '<span class="cola-check__s">' + (g.questions || []).length + ' q' + (matched && !map ? ' · match' : '') + '</span></span>' +
            '</button>' +
          '</div>' +
          '<input class="cola-input" style="margin:4px 0" type="text" value="' + esc(name) + '" data-cola-faq-bname="' + esc(g.id) + '" />' +
          '<select class="cola-select" data-cola-faq-map="' + esc(g.id) + '">' + options + '</select>' +
        '</div>';
      }).join('');

      var startBtn = runActive
        ? ''
        : '<button class="cola-btn cola-btn--primary cola-btn--block" data-cola-action="faq-build-start"' + (selected.length ? '' : ' disabled') + '>' +
            ic('clipboard', 'ic--sm') + 'Build ' + selected.length + ' list(s) · ' + totalQ + ' question(s)</button>';

      return '<section class="cola-col" aria-label="FAQ build">' + head +
        '<div class="cola-col__scroll">' +
          sourceCard +
          '<div class="cola-banner cola-banner--info" style="margin-bottom:6px">' + ic('checkCircle', 'ic--sm') +
            '<span>Building from <b>' + esc(this.faqSourceLabel(snap)) + '</b> only. Switch the active source above to build another project.</span></div>' +
          (runActive ? this.renderFaqRunCard() : '') +
          '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Lists</span>' +
            '<span class="cola-col__toggles"><button class="cola-minibtn" data-cola-action="faq-select-all">All</button><button class="cola-minibtn" data-cola-action="faq-select-none">None</button></span></div>' +
          rows + startBtn +
          '<div class="cola-banner cola-banner--info" style="margin-top:8px">' + ic('checkCircle', 'ic--sm') + '<span>Lists with the same name are appended to (questions already there are skipped). Answers keep the original HTML. Everything is saved but stays <b>In Progress</b>.</span></div>' +
          this.renderFaqLast() +
        '</div></section>';
    },
    // capture actions
    async faqDetect() {
      if (!window.Q4Faq) return this.toast('FAQ module not loaded. Reload the page.', 'warn');
      try {
        await window.Q4Faq.expandAll();
        var res = window.Q4Faq.detectOriginGroups();
        if (!res || !res.groups || !res.groups.length) {
          this.toast('No FAQ pattern detected. Use Pick manually.', 'warn');
          return;
        }
        var info = (window.Q4Faq.getPageInfo ? await window.Q4Faq.getPageInfo() : null) ||
          (window.Q4Faq.sourceInfo ? window.Q4Faq.sourceInfo(location.href) : { key: '', host: '' });
        var active = this.faqSnapshot;
        var cross = !!(active && active.sourceKey && info.key && active.sourceKey !== info.key);
        this.faqDraft = {
          mode: 'auto',
          groups: res.groups,
          sourceUrl: info.url || location.href,
          sourceTitle: info.title || document.title,
          sourceKey: info.key,
          sourceHost: info.host,
          capturedAt: new Date().toISOString(),
          skippedEmpty: res.skippedEmpty || 0,
          crossSource: cross
        };
        this.render();
        this.toast(res.groups.length + ' list(s) detected.' + (res.skippedEmpty ? ' ' + res.skippedEmpty + ' empty answer(s) skipped.' : ''), 'success');
      } catch (e) { this.toast('Detect failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async faqPick() {
      if (!window.Q4Faq) return this.toast('FAQ module not loaded.', 'warn');
      var active = this.faqSnapshot;
      var info = (window.Q4Faq.getPageInfo ? await window.Q4Faq.getPageInfo() : null) ||
        (window.Q4Faq.sourceInfo ? window.Q4Faq.sourceInfo(location.href) : { key: '', host: '' });
      if (active && active.sourceKey && info.key && active.sourceKey !== info.key) {
        this.faqPickConfirm = {
          host: info.host || info.key,
          activeHost: this.faqSourceLabel(active)
        };
        this.render();
        return;
      }
      await this.faqStartPick(false);
    },
    async faqStartPick(replaceSource) {
      if (!window.Q4Faq) return this.toast('FAQ module not loaded.', 'warn');
      try {
        await window.Q4Faq.startPicker({ replaceSource: !!replaceSource });
        this.faqPickConfirm = null;
        this.faqPicking = true;
        this.render();
        this.watchFaqPicker();
      } catch (e) { this.toast('Picker failed: ' + ((e && e.message) || e), 'warn'); }
    },
    watchFaqPicker() {
      var self = this;
      try { clearTimeout(self._faqPickTimer); } catch (_) {}
      self._faqPickTimer = setTimeout(async function () {
        var picking = false;
        try { picking = !!(window.Q4Faq && window.Q4Faq.isPicking && await window.Q4Faq.isPicking()); } catch (_) {}
        if (!picking) {
          self.faqPicking = false;
          try {
            self.faqPendingPick = (window.Q4Faq && window.Q4Faq.getPendingPick && window.Q4Faq.getPendingPick()) || null;
          } catch (_) { self.faqPendingPick = null; }
          await self.refresh();
          return;
        }
        self.watchFaqPicker();
      }, 600);
    },
    async faqPickCancel() {
      try {
        if (window.Q4Faq && window.Q4Faq.cancelPicker) await window.Q4Faq.cancelPicker();
      } catch (_) {}
      try { clearTimeout(this._faqPickTimer); } catch (_) {}
      this.faqPicking = false;
      this.faqPickConfirm = null;
      this.render();
    },
    async faqPendingApply() {
      try {
        if (window.Q4Faq && window.Q4Faq.applyPendingPick) await window.Q4Faq.applyPendingPick();
        this.faqPendingPick = null;
        await this.refresh();
        this.toast('Capture saved. The previous source stays archived.', 'success');
      } catch (e) { this.toast('Save failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async faqPendingDiscard() {
      try { if (window.Q4Faq && window.Q4Faq.discardPendingPick) await window.Q4Faq.discardPendingPick(); } catch (_) {}
      this.faqPendingPick = null;
      this.render();
    },
    faqDiscardDraft() { this.faqDraft = null; this.faqRemoveConfirm = null; this.render(); },
    faqGroupRemove(id) {
      var draft = this.faqDraft;
      if (!draft) return;
      draft.groups = (draft.groups || []).filter(function (g) { return g.id !== id; });
      this.render();
    },
    faqGroupName(id, value) {
      var draft = this.faqDraft;
      if (!draft) return;
      (draft.groups || []).forEach(function (g) { if (g.id === id) g.name = value; });
    },
    async faqSaveCapture() {
      var draft = this.faqDraft;
      if (!draft) return;
      var cap = {
        mode: draft.mode || 'auto',
        sourceUrl: draft.sourceUrl || location.href,
        sourceTitle: draft.sourceTitle || document.title,
        sourceKey: draft.sourceKey || undefined,
        capturedAt: draft.capturedAt || new Date().toISOString(),
        groups: draft.groups
      };
      try {
        if (!window.Q4Faq || !window.Q4Faq.applyCapture) {
          await storageSet({ [KEYS.faqSnapshot]: cap });
          this.faqDraft = null;
          await this.refresh();
          this.toast('Capture saved.', 'success');
          return;
        }
        var r = await window.Q4Faq.applyCapture(cap, { replaceSource: !!draft.crossSource });
        if (r && r.requiresConfirmation) {
          draft.crossSource = true;
          this.render();
          this.toast('This page belongs to another source. Click Save & switch source to confirm.', 'warn');
          return;
        }
        this.faqDraft = null;
        this.faqRemoveConfirm = null;
        await this.refresh();
        var host = (r && r.source && r.source.host) || cap.sourceKey || 'this page';
        this.toast('Capture saved for ' + host + (r && r.switched ? '. The previous source stays archived.' : '. Open the Faq List page to build.'), 'success');
      } catch (e) { this.toast('Save failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async faqClearCapture() {
      try {
        if (window.Q4Faq && window.Q4Faq.clearSnapshot) await window.Q4Faq.clearSnapshot();
        else await storageSet({ [KEYS.faqSnapshot]: null, [KEYS.faqSelection]: null });
        this.faqDraft = null;
        this.faqRemoveConfirm = null;
        await this.refresh();
        this.toast('Source removed.', 'success');
      } catch (e) { this.toast('Clear failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async faqClearMixed() {
      try {
        if (window.Q4Faq && window.Q4Faq.clearSnapshot) await window.Q4Faq.clearSnapshot();
        else await storageSet({ [KEYS.faqSnapshot]: null, [KEYS.faqSelection]: null });
        this.faqDraft = null;
        this.faqRemoveConfirm = null;
        await this.refresh();
        this.toast('Mixed capture cleared. Capture this page again.', 'success');
      } catch (e) { this.toast('Clear failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async faqSwitchSource(id) {
      if (!id || !window.Q4Faq || !window.Q4Faq.switchSource) return;
      var hadDraft = !!this.faqDraft;
      this.faqDraft = null;
      this.faqRemoveConfirm = null;
      try {
        var view = await window.Q4Faq.switchSource(id);
        await this.refresh();
        if (hadDraft) this.toast('Draft discarded.', 'warn');
        else this.toast('Active source: ' + this.faqSourceLabel(view), 'success');
      } catch (e) { this.toast('Switch failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async faqRestorePrevious() {
      var id = this.faqSnapshot && this.faqSnapshot.previousSourceId;
      if (id) await this.faqSwitchSource(id);
    },
    async faqRemoveSource() {
      var snap = this.faqSnapshot;
      if (!snap) return;
      var label = this.faqSourceLabel(snap);
      try {
        if (window.Q4Faq && window.Q4Faq.removeSource) await window.Q4Faq.removeSource(snap.activeSourceId || snap.sourceId || null);
        this.faqRemoveConfirm = null;
        await this.refresh();
        this.toast('Removed the capture from ' + label + '.', 'success');
      } catch (e) { this.toast('Remove failed: ' + ((e && e.message) || e), 'warn'); }
    },
    // build actions
    async faqGroupToggle(id) {
      var sel = this.faqSelectionOrDefault();
      if (!sel) return;
      var at = sel.groupIds.indexOf(id);
      if (at >= 0) sel.groupIds.splice(at, 1); else sel.groupIds.push(id);
      await this.faqSaveSelection(sel);
    },
    async faqSelectAll(on) {
      var snap = this.faqSnapshot;
      var sel = this.faqSelectionOrDefault();
      if (!snap || !sel) return;
      sel.groupIds = on ? snap.groups.map(function (g) { return g.id; }) : [];
      await this.faqSaveSelection(sel);
    },
    async faqGroupRename(id, value) {
      var sel = this.faqSelectionOrDefault();
      if (!sel) return;
      sel.names[id] = value;
      await this.faqSaveSelection(sel);
    },
    async faqSetMapping(id, value) {
      var sel = this.faqSelectionOrDefault();
      if (!sel) return;
      if (!value) delete sel.mapping[id];
      else sel.mapping[id] = value;
      await this.faqSaveSelection(sel);
    },
    async faqBuildStart() {
      if (!window.Q4Faq) return this.toast('FAQ module not loaded.', 'warn');
      try {
        var r = await window.Q4Faq.startBuild(null);
        this.toast('Build started: ' + ((r && r.total) || 0) + ' list(s).', 'success');
        await this.refresh();
      } catch (e) { this.toast('Build failed: ' + ((e && e.message) || e), 'warn'); }
    },
    async faqRunCancel() {
      try { if (window.Q4Faq && window.Q4Faq.cancelRun) await window.Q4Faq.cancelRun(); this.toast('Run cancelled. Progress is kept.', 'success'); }
      catch (e) { this.toast('Cancel failed: ' + ((e && e.message) || e), 'warn'); }
      await this.refresh();
    },
    async faqRunResume() {
      try {
        if (window.Q4Faq && window.Q4Faq.resumeRun) {
          var r = await window.Q4Faq.resumeRun();
          if (r && r.reason === 'not owner tab') this.toast('Another tab owns this run — use Take over.', 'warn');
          else this.toast('Resume requested.', 'success');
        }
      } catch (e) { this.toast('Resume failed: ' + ((e && e.message) || e), 'warn'); }
      await this.refresh();
    },
    async faqRunClaim() {
      try {
        if (window.Q4Faq && window.Q4Faq.claimRun) {
          await window.Q4Faq.claimRun(null);
          var r = await window.Q4Faq.resumeRun();
          this.toast((r && r.resumed) ? 'Run adopted by this tab.' : 'Adopted; resume when ready.', 'success');
        }
      } catch (e) { this.toast('Take over failed: ' + ((e && e.message) || e), 'warn'); }
      await this.refresh();
    },

    renderBulkTab() {
      var scan = this.bulkScan;
      var st = this.bulkState;
      var last = this.bulkLast;
      var scope = this.bulkScope || 'single';
      var totals = (scan && scan.totals) || { pending: 0, inactivated: 0 };
      var pages = (scan && scan.visited) ? scan.visited.length : 0;
      var scanDone = !!(scan && scan.done);
      var scanActive = !!(scan && !scan.done);
      var runActive = !!(st && st.phase);
      var pending = scanDone ? (totals.pending || 0) : 0;
      var errCount = st ? Object.keys(st.errors || {}).length : 0;

      // v0.11.2: date filter. Pref state + the scan's detected column/headers.
      var dateF = Object.assign({ mode: 'all', from: '', to: '' }, this.bulkDateFilter || {});
      var dateMode = dateF.mode;
      var dateActive = dateMode !== 'all';
      var dateHeaders = (scan && scan.headers) || [];
      var dateColLabel = (scan && scan.dateCol && scan.dateCol.label) || null;
      var overrideLabel = (this.bulkDateCol && this.bulkDateCol.label) || '';
      var noDateInfo = (scan && scan.done && (totals.noDate || 0)) ? (', ' + totals.noDate + ' without a date') : '';
      function fmtInput(v) {
        var m2 = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m2 ? (m2[2] + '/' + m2[3] + '/' + m2[1]) : (v || '?');
      }
      var dateRangeText = !dateActive ? ''
        : dateMode === 'before' ? ('before ' + fmtInput(dateF.from))
          : dateMode === 'after' ? ('after ' + fmtInput(dateF.to))
            : (fmtInput(dateF.from) + ' – ' + fmtInput(dateF.to));
      // The scan snapshots its filter; counts only reflect it until it is re-run.
      var scanFilter = Object.assign({ mode: 'all', from: '', to: '' }, (scan && scan.dateFilter) || {});
      var dateStale = dateActive && scanDone &&
        (scanFilter.mode !== dateF.mode || scanFilter.from !== dateF.from || scanFilter.to !== dateF.to);
      var dateSection =
        '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">' + ic('listChecks', 'ic--sm') + 'Date filter</span><span class="cola-muted">optional · needs a new scan</span></div>' +
        '<div class="cola-split" style="max-width:340px">' +
          '<button class="cola-split__half' + (dateMode === 'all' ? ' cola-split__half--primary' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="all">All</button>' +
          '<button class="cola-split__half' + (dateMode === 'before' ? ' cola-split__half--primary' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="before">Before</button>' +
          '<button class="cola-split__half' + (dateMode === 'between' ? ' cola-split__half--primary' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="between">Between</button>' +
          '<button class="cola-split__half' + (dateMode === 'after' ? ' cola-split__half--primary' : '') + '" data-cola-action="bulk-date-mode" data-cola-date-mode="after">After</button>' +
        '</div>' +
        (dateActive
          ? '<div class="cola-inputrow" style="align-items:center;gap:8px">' +
              ((dateMode === 'before' || dateMode === 'between')
                ? '<label class="cola-muted" style="font-size:11px">From <input class="cola-input" type="date" data-cola-date="from" value="' + esc(dateF.from || '') + '"></label>'
                : '') +
              ((dateMode === 'between' || dateMode === 'after')
                ? '<label class="cola-muted" style="font-size:11px">' + (dateMode === 'after' ? 'After' : 'To') + ' <input class="cola-input" type="date" data-cola-date="to" value="' + esc(dateF.to || '') + '"></label>'
                : '') +
            '</div>'
          : '') +
        (dateHeaders.length
          ? '<label class="cola-muted" style="font-size:11px;display:flex;gap:6px;align-items:center">Date column ' +
              '<select class="cola-input" data-cola-date-col>' +
                '<option value=""' + (overrideLabel ? '' : ' selected') + '>Auto' + (dateColLabel ? ' (' + esc(dateColLabel) + ')' : '') + '</option>' +
                dateHeaders.map(function (h) {
                  return '<option value="' + esc(h.label) + '"' + (overrideLabel && h.label === overrideLabel ? ' selected' : '') + '>' + esc(h.label) + '</option>';
                }).join('') +
              '</select></label>'
          : '') +
        (dateActive && scanDone && dateStale
          ? '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') + '<span>Date filter changed — run Scan again to apply it (counts below still reflect the last scan).</span></div>'
          : '') +
        (dateActive && scanDone && dateColLabel && !dateStale
          ? '<div class="cola-banner cola-banner--info">' + ic('magnifier', 'ic--sm') + '<span>Only items ' + esc(dateRangeText) + ' (' + esc(dateColLabel) + ') count as pending' + esc(noDateInfo) + '.</span></div>'
          : '');

      // v0.11.3: "Test" junk filter (default ON).
      var junkOn = this.bulkJunkFilter !== false;
      var scanJunkOn = !(scan && scan.junkFilter === false);
      var junkStale = scanDone && (junkOn !== scanJunkOn);
      var junkCols = scan ? [scan.nameCol && scan.nameCol.label, scan.authorCol && scan.authorCol.label].filter(Boolean).join(' / ') : '';
      var junkUser = (scan && scan.currentUser) || '';
      var junkSection =
        '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">' + ic('listChecks', 'ic--sm') + 'Test items</span><span class="cola-muted">needs a new scan</span></div>' +
        '<button class="cola-check ' + (junkOn ? 'on' : '') + '" data-cola-action="bulk-junk-toggle" role="checkbox" aria-checked="' + junkOn + '">' +
          '<span class="cola-check__box">' + ic('check', 'ic--sm') + '</span>' +
          '<span class="cola-check__t"><span class="cola-check__n">Skip other people\u2019s \u201CTest\u201D items</span>' +
          '<span class="cola-check__s">' + (junkCols ? esc(junkCols) + (junkUser ? ' \u00b7 you are ' + esc(junkUser) : '') : 'keeps yours, system &amp; magneto') + '</span></span>' +
        '</button>' +
        (junkStale
          ? '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') + '<span>Test filter changed \u2014 run Scan again to apply it.</span></div>'
          : '') +
        (junkOn && scanDone && !junkStale && (totals.junk || 0) > 0
          ? '<div class="cola-banner cola-banner--info">' + ic('magnifier', 'ic--sm') + '<span>' + totals.junk + ' \u201CTest\u201D item(s) from other authors are skipped.</span></div>'
          : '');

      var scopeSel =
        '<div class="cola-split" style="max-width:260px">' +
          '<button class="cola-split__half' + (scope === 'single' ? ' cola-split__half--primary' : '') + '" data-cola-action="bulk-scope" data-cola-scope="single">This page</button>' +
          '<button class="cola-split__half' + (scope === 'all' ? ' cola-split__half--primary' : '') + '" data-cola-action="bulk-scope" data-cola-scope="all">All pages</button>' +
        '</div>';

      var scanStatus = !scan
        ? '<div class="cola-muted">Open a CMS list page and click Scan.</div>'
        : (scanDone
            ? '<div class="cola-banner cola-banner--ok">' + ic('checkCircle', 'ic--sm') + '<span>Scan complete' + (scan.scope === 'single' && scan.scopePage != null ? ' (page ' + scan.scopePage + ')' : '') + ': ' + (totals.pending || 0) + ' pending' + (dateActive && !dateStale ? ' (' + esc(dateRangeText) + ')' : '') + ', ' + (totals.inactivated || 0) + ' already inactive' + esc(noDateInfo) + (scan.scope === 'single' ? '' : ', across ' + pages + ' page(s)') + '.</span></div>'
            : '<div class="cola-banner cola-banner--info">' + ic('arrowClockwise', 'ic--sm') + '<span>Scanning… ' + ((totals.pending || 0) + (totals.inactivated || 0)) + ' rows seen on ' + pages + ' page(s). The tab paginates automatically.</span></div>');

      var runStatus = runActive
        ? '<div class="cola-run" role="progressbar" aria-valuemin="0" aria-valuemax="' + (st.total || 0) + '" aria-valuenow="' + ((st.done || []).length) + '">' +
            '<div class="cola-run__top">' + ic('arrowClockwise', 'ic--sm') + '<span class="cola-run__title">' + (st.phase === 'verify' ? 'Verifying inactivation' : 'Inactivating list items') + '</span><span class="cola-run__phase">Running</span></div>' +
            '<div class="cola-run__bar"><i style="width:' + (st.total ? Math.round((st.done || []).length / st.total * 100) : 8) + '%"></i></div>' +
            '<div class="cola-run__step">' + (st.done || []).length + ' of ' + (st.total || '?') + (errCount ? ' · ' + errCount + ' failed' : '') + '</div>' +
            '<div class="cola-run__ctrls"><button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="bulk-inactivate-cancel">' + ic('pause', 'ic--sm') + 'Cancel</button><button class="cola-btn cola-btn--sm" data-cola-action="bulk-resume">' + ic('arrowClockwise', 'ic--sm') + 'Resume</button></div>' +
          '</div>'
        : '';

      var proceed = !runActive
        ? (pending > 0
            ? '<button class="cola-btn cola-btn--primary cola-btn--block" data-cola-action="bulk-inactivate">' + ic('listChecks', 'ic--sm') + 'Inactivate ' + pending + ' item' + (pending === 1 ? '' : 's') + (scan.scope === 'single' && scan.scopePage != null ? ' (page ' + scan.scopePage + ')' : '') + (dateActive && !dateStale ? ' (' + esc(dateRangeText) + ')' : '') + '</button>'
            : (last
                ? '<div class="cola-banner cola-banner--ok">' + ic('checkCircle', 'ic--sm') + '<span>Last run: ' + (last.inactivated || 0) + ' of ' + (last.total || 0) + ' inactivated' + (last.scope === 'single' && last.scopePage != null ? ' (page ' + last.scopePage + ')' : '') + (last.dateRange ? ' · ' + esc(last.dateRange) : '') + (Object.keys(last.errors || {}).length ? ' · ' + Object.keys(last.errors).length + ' failed' : '') + '.</span></div>'
                : '<div class="cola-muted">Scan first to see pending items.</div>'))
        : '';

      return '<section class="cola-col" aria-label="Bulk inactivate">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('listChecks', 'ic--sm') + 'Bulk inactivate</span><span class="cola-muted">' + (scanDone ? pending + ' pending' + (dateActive && !dateStale ? ' · ' + esc(dateRangeText) : '') : (scope === 'single' ? 'this page' : 'all pages')) + '</span></div>' +
        '<div class="cola-col__scroll">' +
          '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Scope</span><span class="cola-muted">changing scope needs a new scan</span></div>' +
          scopeSel +
          dateSection +
          junkSection +
          '<div class="cola-inputrow">' +
            (scanActive
              ? '<button class="cola-btn cola-btn--danger" style="flex:1;justify-content:center" data-cola-action="bulk-scan-cancel">' + ic('pause', 'ic--sm') + 'Cancel scan</button>' +
                '<button class="cola-btn" data-cola-action="bulk-resume">Resume</button>'
              : '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="bulk-scan">' + ic('magnifier', 'ic--sm') + 'Scan</button>') +
          '</div>' +
          scanStatus +
          '<div class="cola-col__head"><span class="cola-col__lbl">Inactivate</span><span class="cola-muted">reversible</span></div>' +
          runStatus +
          proceed +
          '<div class="cola-banner cola-banner--warn">' + ic('warning', 'ic--sm') + '<span>Unchecks each item\'s Active box and clicks Save. Reversible: items can be re-activated later.</span></div>' +
        '</div>' +
      '</section>';
    },

    renderAuditTab() {
      var log = (this.auditLog || []).slice().reverse();
      var today = this.auditToday();
      var rp = this.lastRollbackable();
      var session = this.auditSession || '—';

      var sessionCard =
        '<div class="cola-card">' +
          '<div class="cola-kv"><span class="cola-kv__k">Session</span><span class="cola-kv__v">' + esc(session) + '</span></div>' +
          '<div class="cola-kv"><span class="cola-kv__k">Today</span><span class="cola-kv__v">' + today.length + ' actions</span></div>' +
          '<div class="cola-kv"><span class="cola-kv__k">Restore points</span><span class="cola-kv__v">' + (this.restorePoints || []).length + '</span></div>' +
        '</div>';

      var undo = '<button class="cola-btn ' + (rp ? 'cola-btn--primary' : '') + ' cola-btn--block" data-cola-action="audit-undo"' + (rp ? '' : ' disabled') + '>' +
        ic('arrowClockwise', 'ic--sm') + (rp ? 'Undo: ' + esc(rp.target || 'last paste') : 'Nothing to undo') + '</button>';

      // F8: honest undo scope (doc 12) — restore points cover module/person pastes
      var undoNote = '<div class="cola-callout"><span class="cola-callout__bar"></span>Undo restores <b>module</b> and <b>person</b> pastes from restore points. Page and branding pastes offer locate / dismiss / restore in their report cards; bulk and FAQ runs are not undoable.</div>';

      // F8: engine-run receipts (page/branding paste, bulk, FAQ) collected in the ledger
      var receipts = [];
      if (this.bulkLast) receipts.push({ label: 'Bulk inactivate', detail: (this.bulkLast.inactivated || 0) + ' of ' + (this.bulkLast.total || 0) + ' inactivated' });
      var plr = this.lanes.page && this.lanes.page.lastPaste;
      if (plr) receipts.push({ label: 'Page paste', detail: ((plr.appliedCount || plr.applied) || 0) + ' fields' + ((plr.missed && plr.missed.length) ? ' · ' + plr.missed.length + ' skipped' : '') });
      var blr = this.lanes.branding && this.lanes.branding.lastPaste;
      if (blr) receipts.push({ label: 'Branding paste', detail: ((blr.appliedCount || blr.applied) || 0) + ' fields' + ((blr.missed && blr.missed.length) ? ' · ' + blr.missed.length + ' skipped' : '') });
      if (this.faqLast) receipts.push({ label: 'FAQ build', detail: (this.faqLast.lists || 0) + ' of ' + (this.faqLast.total || 0) + ' list(s) · ' + (this.faqLast.added || 0) + ' added' + (this.faqLast.errors ? ' · ' + this.faqLast.errors + ' error(s)' : '') });
      var receiptRows = receipts.length
        ? receipts.map(function (r) {
            return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(r.label) + '</span><br>' +
              '<span class="cola-row__s">' + esc(r.detail) + '</span></span><span class="cola-pill">receipt</span></div>';
          }).join('')
        : '<div class="cola-muted">No run receipts yet.</div>';

      var rows = log.length
        ? log.map(function (e) {
            var when = new Date(e.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return '<div class="cola-row' + (this.auditSelected === e.id ? ' cola-row--sel' : '') + '" data-cola-action="audit-select" data-cola-id="' + esc(e.id) + '">' +
              '<span class="cola-row__s" style="flex:none;width:46px">' + esc(when) + '</span>' +
              '<span class="cola-grow"><span class="cola-row__t">' + esc(e.target || e.action || 'action') + '</span><br><span class="cola-row__s">' + esc((e.action || '') + ' · ' + (e.summary || '')) + '</span></span>' +
              (e.ok === false ? '<span class="cola-pill" style="color:var(--cola-danger);border-color:color-mix(in srgb,var(--cola-danger) 35%,transparent)">fail</span>' : '') +
              (e.restoreId ? '<span class="cola-pill">undo</span>' : '') +
            '</div>';
          }, this).join('')
        : '<div class="cola-muted">No actions logged yet. Copy/paste actions appear here.</div>';

      return '<section class="cola-col" aria-label="Audit">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('shieldCheck', 'ic--sm') + 'Audit</span><span class="cola-muted">' + (this.auditLog || []).length + ' entries</span></div>' +
        '<div class="cola-col__scroll">' +
          '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Session &amp; safety</span></div>' +
          sessionCard +
          undo +
          undoNote +
          '<div class="cola-col__head"><span class="cola-col__lbl">Receipts</span></div>' +
          receiptRows +
          '<div class="cola-col__head"><span class="cola-col__lbl">Timeline</span><span class="cola-col__toggles">' +
            '<button class="cola-minibtn" data-cola-action="audit-export-json">JSON</button>' +
            '<button class="cola-minibtn" data-cola-action="audit-export-csv">CSV</button>' +
            '<button class="cola-minibtn" data-cola-action="audit-clear">Clear</button></span></div>' +
          '<div>' + rows + '</div>' +
        '</div>' +
      '</section>';
    },

    renderAuditInspector() {
      var selId = this.auditSelected;
      var sel = selId ? (this.auditLog || []).filter(function (x) { return x.id === selId; })[0] : null;
      var entry = sel || this.lastRollbackable() || (this.auditLog || []).slice(-1)[0] || null;
      var diff = this.auditDiffLines;
      var diffHtml;
      if (!entry) diffHtml = '<div class="cola-muted">Select an action to inspect.</div>';
      else if (!entry.restoreId) diffHtml = '<div class="cola-muted">No restore point for this action. Diff is available for module and person pastes.</div>';
      else if (!diff) diffHtml = '<div class="cola-muted">Diff unavailable here (open a module/person editor to compare).</div>';
      else if (!diff.length) diffHtml = '<div class="cola-banner cola-banner--ok">' + ic('checkCircle', 'ic--sm') + '<span>No field changes detected since the restore point.</span></div>';
      else diffHtml = '<div class="cola-diff">' + diff.map(function (l) {
        var sign = l.t === 'add' ? '+' : (l.t === 'del' ? '-' : '~');
        var cls = l.t === 'add' ? 'cola-diffline--add' : (l.t === 'del' ? 'cola-diffline--del' : 'cola-diffline--chg');
        return '<div class="cola-diffline ' + cls + '"><span class="cola-diffline__s">' + sign + '</span><span>' + esc(l.k) + '</span></div>';
      }).join('') + '</div>';

      var report = (this.lanes.branding && this.lanes.branding.lastPaste) || (this.lanes.page && this.lanes.page.lastPaste) || null;
      var skipped = report && report.missed ? report.missed.length : 0;
      var lastModuleRp = null;
      for (var i = (this.restorePoints || []).length - 1; i >= 0; i--) { if (this.restorePoints[i].domain === 'module') { lastModuleRp = this.restorePoints[i]; break; } }
      var runActive = !!this.run;
      var integrity =
        '<div class="cola-checklist">' +
          '<div class="cola-ci ' + (skipped ? 'warn' : 'ok') + '">' + ic(skipped ? 'warning' : 'check', 'ic--sm') + '<span>' + (skipped ? skipped + ' skipped field(s) in the last paste' : 'No skipped fields in the last paste') + '</span></div>' +
          '<div class="cola-ci ' + (runActive ? 'warn' : 'ok') + '">' + ic(runActive ? 'warning' : 'check', 'ic--sm') + '<span>' + (runActive ? 'A run is active on this tab' : 'No run active on this tab') + '</span></div>' +
          '<div class="cola-ci ok">' + ic('check', 'ic--sm') + '<span>' + (lastModuleRp ? 'Restore point captured for the last module paste' : 'No module restore point yet') + '</span></div>' +
        '</div>';

      return '<section class="cola-col" aria-label="Inspector">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('gitDiff', 'ic--sm') + 'Inspector</span><span class="cola-muted">' + (entry ? esc(entry.action || '') : '') + '</span></div>' +
        '<div class="cola-col__scroll">' +
          diffHtml +
          '<div class="cola-col__head" style="padding-top:2px"><span class="cola-col__lbl">Integrity</span></div>' +
          integrity +
        '</div>' +
      '</section>';
    },

    // ---------- ⌘F library search (F8): filters the vault's records ----------
    openLibrarySearch() {
      this.state.destination = 'library';
      this.state.libQuery = '';
      this.saveState();
      this.render();
      var inp = this.el && this.el.querySelector('[data-cola-lib-search]');
      if (inp) { try { inp.focus(); inp.select(); } catch (_) {} }
    },
    clearLibrarySearch() {
      this.state.libQuery = '';
      this.render();
      var inp = this.el && this.el.querySelector('[data-cola-lib-search]');
      if (inp) { try { inp.focus(); } catch (_) {} }
    },
    libSearchInput(v) {
      this.state.libQuery = String(v || '');
      // full render (not a partial like the palette list): the search row's
      // clear button and the results must stay in sync from one code path
      this.render();
      var inp = this.el && this.el.querySelector('[data-cola-lib-search]');
      if (inp) {
        try { inp.focus(); var n = inp.value.length; inp.setSelectionRange(n, n); } catch (_) {}
      }
    },
    libMatch(s, q) { return String(s || '').toLowerCase().indexOf(q) >= 0; },
    libResultsHTML() {
      var q = String(this.state.libQuery || '').trim().toLowerCase();
      var lanes = [
        { k: 'module', name: 'Module', snap: this.lanes.module },
        { k: 'page', name: 'Page', snap: this.lanes.page },
        { k: 'person', name: 'Person', snap: this.lanes.person },
        { k: 'branding', name: 'Branding', snap: this.lanes.branding }
      ];
      var laneHits = lanes.map(function (l) {
        var s = this.laneSummary(l.k, l.snap);
        return { l: l, s: s, hit: !q || this.libMatch(l.name, q) || this.libMatch(s && (s.title + ' ' + s.sub), q) };
      }, this).filter(function (x) { return x.hit; });
      var laneRows = laneHits.map(function (x) {
        var s = x.s;
        return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(x.l.name) + '</span><br>' +
          '<span class="cola-row__s">' + esc(s ? s.title + ' · ' + s.sub : 'empty') + '</span></span>' +
          '<span class="cola-pill ' + (s ? 'cola-pill--ready' : 'cola-pill--empty') + '">' + (s ? 'Ready' : 'Empty') + '</span>' +
          '<span class="cola-row__acts">' +
            (s ? '<button class="cola-btn cola-btn--sm" data-cola-action="lib-export-one" data-cola-lane="' + x.l.k + '">Export</button>' : '') +
            (s ? '<button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="lib-clear-one" data-cola-lane="' + x.l.k + '">Clear</button>' : '') +
          '</span></div>';
      }).join('');
      var histAll = (this.history || []).slice(0, 10);
      var hist = histAll.filter(function (item) {
        return !q || this.libMatch(item.title, q) || this.libMatch(item.copiedAt, q) || this.libMatch(item.propCount, q);
      }, this);
      var histRows = hist.map(function (item) {
        var i = histAll.indexOf(item);
        return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(item.title || 'Module') + '</span><br>' +
          '<span class="cola-row__s">' + esc((item.propCount || 0) + ' props · ' + (item.copiedAt || '')) + '</span></span>' +
          '<span class="cola-row__acts">' +
            '<button class="cola-btn cola-btn--sm" data-cola-action="history-load" data-cola-index="' + i + '">Load</button>' +
            '<button class="cola-btn cola-btn--sm" data-cola-action="history-paste" data-cola-index="' + i + '">Paste</button>' +
            '<button class="cola-iconbtn" data-cola-action="history-delete" data-cola-index="' + i + '" aria-label="Delete">' + ic('x', 'ic--sm') + '</button>' +
          '</span></div>';
      }).join('');
      var pres = (this.presets || []).filter(function (item) { return !q || this.libMatch(item.name, q); }, this);
      var presetRows = pres.map(function (item, i) {
        var idx = (this.presets || []).indexOf(item);
        return '<div class="cola-row"><span class="cola-grow"><span class="cola-row__t">' + esc(item.name) + '</span><br>' +
          '<span class="cola-row__s">' + esc((item.data && item.data.propCount) || 0) + ' props</span></span>' +
          '<span class="cola-row__acts">' +
            '<button class="cola-btn cola-btn--sm" data-cola-action="preset-load" data-cola-index="' + idx + '">Load</button>' +
            '<button class="cola-iconbtn" data-cola-action="preset-delete" data-cola-index="' + idx + '" aria-label="Delete">' + ic('x', 'ic--sm') + '</button>' +
          '</span></div>';
      }, this).join('');
      var bulkHit = !q || this.libMatch('bulk state last run inactivated list', q) || (this.bulkLast && this.libMatch(this.bulkLast.inactivated + ' ' + this.bulkLast.total, q));
      var anyHit = laneRows.length || hist.length || pres.length || bulkHit;
      if (q && !anyHit) {
        return '<div class="cola-lib__empty">No matches for “' + esc(this.state.libQuery.trim()) + '”.</div>';
      }
      var histCount = (this.history || []).length;
      var presCount = (this.presets || []).length;
      return (laneRows.length
          ? '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Snapshots</span></div>' + laneRows
          : (q ? '' : '<div class="cola-col__head" style="padding-top:0"><span class="cola-col__lbl">Snapshots</span></div>')) +
        (hist.length || !q
          ? '<div class="cola-col__head"><span class="cola-col__lbl">History</span>' + (histCount && !q ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="clear-history">Clear</button>' : '') + '</div>' +
            (histRows || (q ? '' : '<div class="cola-muted">No copies yet.</div>'))
          : '') +
        (pres.length || !q
          ? '<div class="cola-col__head"><span class="cola-col__lbl">Presets</span>' + (presCount && !q ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="lib-clear-presets">Clear</button>' : '') + '</div>' +
            (presetRows || (q ? '' : '<div class="cola-muted">No presets yet.</div>')) +
            (q ? '' : '<div class="cola-inputrow"><input class="cola-input" type="text" placeholder="Save as preset..." data-cola-preset-input /><button class="cola-btn cola-btn--sm" data-cola-action="preset-save">Save</button></div>')
          : '') +
        (bulkHit
          ? '<div class="cola-col__head"><span class="cola-col__lbl">Bulk state</span>' + ((this.bulkLast || this.bulkScan) && !q ? '<button class="cola-btn cola-btn--ghost cola-btn--sm" data-cola-action="lib-clear-bulk">Clear</button>' : '') + '</div>' +
            '<div class="cola-muted">' + (this.bulkLast ? ('Last run: ' + (this.bulkLast.inactivated || 0) + ' of ' + (this.bulkLast.total || 0) + ' inactivated.') : 'No bulk runs recorded.') + '</div>'
          : '');
    },

    renderLibraryTab() {
      var q = String(this.state.libQuery || '');
      return '<section class="cola-col" aria-label="Library">' +
        '<div class="cola-col__head"><span class="cola-col__lbl">' + ic('books', 'ic--sm') + 'Library</span><span class="cola-muted">data &amp; diagnostics</span></div>' +
        '<div class="cola-libsearch">' +
          '<input class="cola-input" type="text" placeholder="Search the vault…" value="' + esc(q) + '" data-cola-lib-search aria-label="Search the library" />' +
          (q ? '<button class="cola-iconbtn" data-cola-action="lib-search-clear" aria-label="Clear search">' + ic('x', 'ic--sm') + '</button>' : '') +
          '<span class="cola-kbd">⌘F</span>' +
        '</div>' +
        '<div class="cola-col__scroll">' +
          '<div id="cola-lib-results">' + this.libResultsHTML() + '</div>' +
          '<div class="cola-col__head"><span class="cola-col__lbl">Data</span></div>' +
          '<div class="cola-inputrow">' +
            '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="lib-export-all">' + ic('download', 'ic--sm') + 'Export all</button>' +
            '<button class="cola-btn" data-cola-action="lib-import-all">Import all</button>' +
          '</div>' +
          '<div class="cola-inputrow">' +
            '<button class="cola-btn" style="flex:1;justify-content:center" data-cola-action="lib-reset-theme">Reset theme</button>' +
          '</div>' +
          '<input type="file" accept=".json" data-cola-library-import-file style="display:none" />' +
        '</div>' +
      '</section>';
    },

    renderColB() {
      var t = this.state.tab;
      if (t === 'modules') return this.renderModulesTab();
      if (t === 'page') return this.renderPageTab();
      if (t === 'people') return this.renderPeopleTab();
      if (t === 'faq') return this.renderFaqTab();
      if (t === 'branding') return this.renderBrandingTab();
      if (t === 'bulk') return this.renderBulkTab();
      if (t === 'audit') return this.renderAuditTab();
      if (t === 'library') return this.renderLibraryTab();
      return '<section class="cola-col" aria-label="Workspace"><div class="cola-col__head"><span class="cola-col__lbl">Workspace</span></div></section>';
    },

    renderColC() {
      if (this.state.tab === 'audit') return this.renderAuditInspector();
      var run = this.run;
      var supported = !!run && ['crawl', 'page-paste', 'bulk-scan', 'bulk-inact', 'dept-copy', 'dept-paste', 'faq'].indexOf(run.engine) >= 0;
      var runHtml = run
        ? '<div class="cola-run" role="progressbar" aria-valuemin="0" aria-valuemax="' + (run.total || 0) + '" aria-valuenow="' + (run.done || 0) + '" aria-label="' + esc(run.label) + '">' +
            '<div class="cola-run__top">' + ic('arrowClockwise', 'ic--sm') + '<span class="cola-run__title">' + esc(run.label) + '</span><span class="cola-run__phase">' + esc(run.phase) + '</span></div>' +
            '<div class="cola-run__bar"><i style="width:' + (run.total ? Math.round(run.done / run.total * 100) : 8) + '%"></i></div>' +
            '<div class="cola-run__step">' + (run.total ? esc(run.done + ' of ' + run.total) : 'in progress') + '</div>' +
            '<div class="cola-run__ctrls">' +
              (supported
                ? '<button class="cola-btn cola-btn--danger cola-btn--sm" data-cola-action="run-cancel">' + ic('pause', 'ic--sm') + 'Cancel</button>' +
                  '<button class="cola-btn cola-btn--sm" data-cola-action="run-resume">' + ic('arrowClockwise', 'ic--sm') + 'Resume</button>'
                : '<button class="cola-btn cola-btn--sm" disabled title="Controlled from its own tab">' + ic('pause', 'ic--sm') + 'Cancel</button>') +
            '</div>' +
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
      // V6 destinations: clean reset (doc 14 §14 #5) — legacy values fall back to Now.
      Dock.state.destination = (st.destination === 'library' || st.destination === 'activity') ? st.destination : 'now';
      Dock.state.nowView = st.nowView === 'fieldsheet' ? 'fieldsheet' : 'payload';
      Dock.state.groups = Array.isArray(st.groups) ? st.groups : null;
      Dock.state.mode = (st.mode === 'right' || st.mode === 'detached') ? st.mode : 'bottom';
      Dock.state.prevMode = (st.prevMode === 'right') ? 'right' : 'bottom';
      Dock.state.width = Math.max(MIN_W, Math.min(MAX_W, st.width || 400));
      Dock.state.theme = (pref[KEYS.theme] === 'light') ? 'light' : 'dark';
      try { document.documentElement.setAttribute('data-cola-theme', Dock.state.theme); } catch (_) {}
      Dock.auditSession = 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      try { Dock.version = (chrome.runtime.getManifest && chrome.runtime.getManifest().version) || ''; } catch (_) {}
      document.documentElement.classList.add('cola-dock-on');
      Dock.mount();
      // Toolbar icon opens/closes the dock: the SW forwards TOGGLE_DOCK.
      try {
        chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
          if (!msg) return;
          if (msg.action === 'TOGGLE_DOCK') {
            try {
              var wasDetached = Dock.state.mode === 'detached';
              if (wasDetached) Dock.setMode(Dock.state.prevMode || 'bottom');
              Dock.setCollapsed(wasDetached ? false : !Dock.state.collapsed);
            } catch (_) {}
            // Acknowledge the message. The service worker treats an unanswered
            // sendMessage as "no dock on this tab" and would fall back to the
            // detached window even though the dock is right here.
            try { sendResponse({ ok: true }); } catch (_) {}
            return;
          }
          if (msg.action === 'SHOW_DOCK') {
            try {
              if (Dock.state.mode === 'detached') Dock.setMode(Dock.state.prevMode || 'bottom');
              if (msg.tab) Dock.setTab(msg.tab);
              Dock.setCollapsed(false);
              Dock.render();
              Dock.refresh();
            } catch (_) {}
            try { sendResponse({ ok: true }); } catch (_) {}
          }
        });
      } catch (_) {}
      await Dock.refresh();
      if (Dock.state.tab === 'audit') Dock.ensureAuditSelection();
      // live refresh on storage changes from the engine / other surfaces
      try {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area !== 'local') return;
          Object.keys(changes).forEach(function (k) {
            if (k === KEYS.crawl || k === KEYS.pagePaste || k === KEYS.bulkScan || k === KEYS.bulkState ||
                k === KEYS.personBulk || k === KEYS.personPaste || k === KEYS.module || k === KEYS.page ||
                k === KEYS.person || k === KEYS.branding || k === KEYS.history || k === KEYS.presets ||
                k === KEYS.faqSnapshot || k === KEYS.faqSelection || k === KEYS.faqRun || k === KEYS.faqLast ||
                k === KEYS.auditLog || k === KEYS.restorePoints || k === KEYS.state) {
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
          ctxTimer = setTimeout(function () { ctxTimer = null; Dock.detectContext().then(function (c) { if (c.kind !== Dock.ctxData.kind) Dock.refresh(); }); }, 400);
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
