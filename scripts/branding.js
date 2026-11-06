/**
 * Cola - Global Branding cloner (v0.6.1)
 * Runs in the content-script isolated world. Handles the Studio
 * /admin/studio/#/global-branding page, whose 7 panels each wipe and
 * replace div.nui-swapable when their .nui-tabs_item is clicked, and
 * whose sections hide behind .nui-accordion_header-row toggles.
 *
 * v0.6.1 additions:
 *  - react-select paste engine: opens the option menu via mouse events and
 *    clicks the matching .nui-select__option (works with the readonly dummy
 *    input used by nui-select--dropdown), with unique-prefix matching
 *  - post-paste verification (diffs surface in missed[])
 *  - blocking overlay ("Cloning branding assets. Please wait...") with
 *    30s auto-closing done state
 *
 * Storage keys (deliberately separate from module clipboard):
 *   q4_branding_snapshot  - last copied snapshot
 *   q4_branding_selection - array of 7 panel ids (default: all)
 *
 * Snapshot shape:
 *   { version, scope:'global-branding', url, projectId, extractedAt,
 *     panels:{ <id>:{ label, fields:{ <id>: field }, count } }, totalCount, errors }
 * Field shapes (keyed by GlobalBranding*Input / container id):
 *   { k:'text',   v:string }
 *   { k:'select', text:string|null }   // react-select (nui-select); null = empty
 *   { k:'check',  v:boolean }
 *   { k:'file',   name, fileName, preview, dataUrl, truncated, reason? }
 */
(function () {
  if (typeof window !== 'undefined' && window.Q4Branding) return;

  var PANELS = [
    { id: 'settings',                label: 'Settings' },
    { id: 'fonts',                   label: 'Fonts' },
    { id: 'colors',                  label: 'Colors' },
    { id: 'module-specific-styling', label: 'Module specific styling' },
    { id: 'global-component-styling',label: 'Global Component styling' },
    { id: 'navigation-styling',      label: 'Navigation styling' },
    { id: 'banner-styling',          label: 'Banner Styling' }
  ];

  var MAX_FILE_BYTES = 1500000; // ~1.5MB per file; keeps storage.local under quota
  var SETTLE_MS = 350;
  var MENU_TIMEOUT_MS = 1500;
  var CLICK_VERIFY_MS = 220;
  var CURRENT_PANEL = null; // panel being injected (for structured missed entries)

  function norm(s) {
    return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /**
   * Color selects render as "Name #hex" (e.g. "Border color #dddddd",
   * "Brand 1 #212529"). The color NAME is fixed across tenants while the hex
   * differs per site, so we store and match by NAME only and let the
   * destination resolve its own hex. A bare hex (or text without a trailing
   * hex) is returned unchanged.
   */
  function nameOnly(text) {
    var s = String(text == null ? '' : text).trim();
    var m = s.match(/^(.*\S)\s+#[0-9a-fA-F]{3,8}$/);
    return m ? m[1].trim() : s;
  }

  function panelLabel(pid) {
    for (var i = 0; i < PANELS.length; i++) if (PANELS[i].id === pid) return PANELS[i].label;
    return pid;
  }

  function isBrandingPage() {
    try {
      var hash = typeof window !== 'undefined' ? window.location.hash || '' : '';
      var href = typeof window !== 'undefined' ? window.location.href || '' : '';
      if (hash.toLowerCase().indexOf('global-branding') !== -1) return true;
      if (href.toLowerCase().indexOf('global-branding') !== -1) return true;
    } catch (_) {}
    return !!document.querySelector('.nui-swapable');
  }

  function projectId() {
    try {
      var hostname = window.location.hostname || '';
      var m = hostname.match(/^([^.]+)\.s4\.q4web\.com$/i);
      return m ? m[1] : (hostname ? hostname.split('.')[0] : '');
    } catch (_) { return ''; }
  }

  /** Top-level panel tabs: first .nui-tabs row whose items match panel labels. */
  function panelTabs() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.nui-tabs_item'));
    if (!items.length) return [];
    var byLabel = {};
    items.forEach(function (el) {
      var lab = el.querySelector('.nui-tabs_label');
      var t = norm(lab ? lab.textContent : el.textContent);
      PANELS.forEach(function (p) {
        if (t === norm(p.label) && !byLabel[p.id]) byLabel[p.id] = el;
      });
    });
    var ordered = PANELS.map(function (p) { return byLabel[p.id]; }).filter(Boolean);
    if (ordered.length >= 5) return ordered;
    return items.slice(0, 7);
  }

  function tabForPanel(panelId) {
    var tabs = panelTabs();
    var idx = -1;
    for (var i = 0; i < PANELS.length; i++) if (PANELS[i].id === panelId) idx = i;
    if (idx === -1) return null;
    var want = norm(PANELS[idx].label);
    for (var j = 0; j < tabs.length; j++) {
      var lab = tabs[j].querySelector('.nui-tabs_label');
      if (norm(lab ? lab.textContent : tabs[j].textContent) === want) return tabs[j];
    }
    return tabs[idx] || null;
  }

  function swapable() {
    return document.querySelector('.nui-swapable');
  }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /** Click tab, wait until .nui-swapable content swaps (MutationObserver + settle). */
  function gotoPanel(panelId, timeoutMs) {
    timeoutMs = timeoutMs || 4000;
    return new Promise(function (resolve) {
      var tab = tabForPanel(panelId);
      var root = swapable();
      if (!tab) { resolve({ ok: false, reason: 'tab not found: ' + panelId }); return; }
      if (!root) { try { tab.click(); } catch (_) {} resolve({ ok: true, noSwap: true }); return; }
      var done = false;
      var obs = null;
      var finish = function (ok, reason) {
        if (done) return; done = true;
        try { obs.disconnect(); } catch (_) {}
        setTimeout(function () { resolve({ ok: ok !== false, reason: reason }); }, SETTLE_MS);
      };
      try {
        obs = new MutationObserver(function () { finish(true); });
        obs.observe(root, { childList: true, subtree: true, attributes: true });
      } catch (_) { try { tab.click(); } catch (_) {} setTimeout(function(){resolve({ok:true});}, SETTLE_MS); return; }
      try {
        if (typeof tab.scrollIntoView === 'function') tab.scrollIntoView({ block: 'nearest' });
      } catch (_) {}
      try { tab.click(); } catch (e) { finish(false, String(e && e.message || e)); return; }
      setTimeout(function () { finish(true, 'timeout-settle'); }, timeoutMs);
    });
  }

  /** Open every .nui-accordion_header-row that is currently collapsed. */
  function openAllAccordions(timeoutMs) {
    timeoutMs = timeoutMs || 2500;
    return new Promise(function (resolve) {
      var rows = Array.prototype.slice.call(document.querySelectorAll('.nui-accordion_header-row'));
      var closed = rows.filter(function (row) {
        var t = row.querySelector('[aria-expanded]');
        if (t) return t.getAttribute('aria-expanded') === 'false';
        return true;
      });
      if (!closed.length) { resolve({ opened: 0, total: rows.length }); return; }
      var i = 0, opened = 0;
      function next() {
        if (i >= closed.length) { resolve({ opened: opened, total: rows.length }); return; }
        var row = closed[i++];
        try {
          if (typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' });
        } catch (_) {}
        try { row.click(); opened++; } catch (_) {}
        setTimeout(next, Math.min(400, Math.max(120, timeoutMs / Math.max(closed.length, 1))));
      }
      next();
    });
  }

  // ---------- react-select (nui-select) engine (v0.6.1) ----------

  function closestSelectRoot(el) {
    var el2 = el;
    while (el2 && el2 !== document.body) {
      if (el2.classList && el2.classList.contains('nui-select')) return el2;
      el2 = el2.parentElement;
    }
    return null;
  }

  function selectText(selRoot) {
    if (!selRoot) return null;
    var sv = selRoot.querySelector('.nui-select__single-value');
    if (sv && norm(sv.textContent)) return sv.textContent.trim();
    return null; // empty (placeholder shown)
  }

  function fireMouse(el, types) {
    types.forEach(function (t) {
      try {
        var ev;
        try { ev = new MouseEvent(t, { bubbles: true, cancelable: true, view: window, button: 0 }); }
        catch (_) { ev = document.createEvent('MouseEvents'); ev.initEvent(t, true, true); }
        el.dispatchEvent(ev);
      } catch (_) {}
    });
  }

  function visibleOptions() {
    var all = document.querySelectorAll('.nui-select__option');
    var out = [];
    for (var i = 0; i < all.length; i++) {
      try {
        var r = all[i].getClientRects();
        if (r && r.length) out.push(all[i]);
      } catch (_) {}
    }
    return out;
  }

  /** Open the option menu: react-select reacts to mousedown, not click. */
  function openNuiMenu(root, timeoutMs) {
    return new Promise(function (resolve) {
      var control = root.querySelector('.nui-select__control');
      if (!control) { resolve({ ok: false, reason: 'no .nui-select__control' }); return; }
      fireMouse(control, ['mousedown', 'mouseup', 'click']);
      var deadline = Date.now() + (timeoutMs || MENU_TIMEOUT_MS);
      (function poll() {
        if (visibleOptions().length) { resolve({ ok: true }); return; }
        if (Date.now() >= deadline) { resolve({ ok: false, reason: 'menu did not open' }); return; }
        setTimeout(poll, 60);
      })();
    });
  }

  function closeNuiMenu(root) {
    try {
      var input = root.querySelector('input');
      if (input) {
        try {
          input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape', code: 'Escape', keyCode: 27, which: 27 }));
        } catch (_) {}
      }
    } catch (_) {}
    try { fireMouse(document.body, ['mousedown', 'mouseup']); } catch (_) {}
  }

  /**
   * Pure matcher: exact (normalized) -> unique prefix.
   * Resolves "Normal" vs "Normal 400" without false positives.
   * Returns index or -1.
   */
  function matchOption(texts, target) {
    var t = norm(nameOnly(target));
    if (!t) return -1;
    var exact = -1, prefixHits = [];
    for (var i = 0; i < texts.length; i++) {
      var c = norm(nameOnly(texts[i]));
      if (!c) continue;
      if (exact < 0 && c === t) { exact = i; break; }
      if (c.indexOf(t) === 0) prefixHits.push(i);
    }
    if (exact >= 0) return exact;
    return prefixHits.length === 1 ? prefixHits[0] : -1;
  }

  /** Ordered candidates for click-through retries: exact first, then prefixes. */
  function candidateIndexes(texts, target) {
    var t = norm(nameOnly(target));
    if (!t) return [];
    var exact = [], prefix = [];
    for (var i = 0; i < texts.length; i++) {
      var c = norm(nameOnly(texts[i]));
      if (!c) continue;
      if (c === t) exact.push(i);
      else if (c.indexOf(t) === 0) prefix.push(i);
    }
    return exact.concat(prefix);
  }

  /** Sequential click-verify loop over candidate option texts. */
  function clickThrough(root, candTexts, target, availableTexts, resolve) {
    var k = 0;
    function next() {
      if (k >= candTexts.length) {
        closeNuiMenu(root);
        resolve({ ok: false, reason: 'option not matched after retries', available: (availableTexts || candTexts).slice(0, 5) });
        return;
      }
      var want = candTexts[k++];
      var ensureOpen = visibleOptions().length
        ? Promise.resolve(true)
        : openNuiMenu(root).then(function (r) { return !!r.ok; });
      ensureOpen.then(function (open) {
        if (!open) { resolve({ ok: false, reason: 'menu closed unexpectedly' }); return; }
        var opts = visibleOptions();
        var idx = -1;
        for (var i = 0; i < opts.length; i++) {
          if (norm(nameOnly(opts[i].textContent)) === norm(nameOnly(want))) { idx = i; break; }
        }
        if (idx < 0) { next(); return; }
        fireMouse(opts[idx], ['mousedown', 'mouseup', 'click']);
        setTimeout(function () {
          var now = selectText(root);
          if (norm(nameOnly(now)) === norm(nameOnly(target))) { resolve({ ok: true }); return; }
          next();
        }, CLICK_VERIFY_MS);
      });
    }
    next();
  }

  /**
   * Set a nui-select value by opening the menu and clicking the option.
   * wantText null = target empty: looks for a None/Default/Inherit option.
   */
  function setNuiSelect(root, wantText) {
    return new Promise(function (resolve) {
      var current = selectText(root);
      if (norm(nameOnly(current)) === norm(nameOnly(wantText))) { resolve({ ok: true, skipped: 'same' }); return; }
      // Guard: dismiss any stale open menu from a previous field first.
      var preClose = visibleOptions().length
        ? (closeNuiMenu(root), sleep(120))
        : Promise.resolve();
      preClose.then(function () {
        return openNuiMenu(root);
      }).then(function (res) {
        if (!res.ok) { resolve({ ok: false, reason: res.reason }); return; }
        var opts = visibleOptions();
        var texts = opts.map(function (o) { return (o.textContent || '').trim(); });
        var target = wantText;
        if (target == null) {
          var ci = matchOption(texts, 'None');
          if (ci < 0) ci = matchOption(texts, 'Default');
          if (ci < 0) ci = matchOption(texts, 'Inherit');
          if (ci < 0) {
            closeNuiMenu(root);
            resolve({ ok: false, reason: 'empty target and no None/Default/Inherit option' });
            return;
          }
          target = texts[ci];
        }
        var idxs = candidateIndexes(texts, target);
        if (!idxs.length) {
          // autocomplete variant: type the filter, then retry match
          var input = root.querySelector('input');
          var canType = input && !input.hasAttribute('readonly');
          if (canType) {
            try { setNativeValue(input, target); } catch (_) {}
            setTimeout(function () {
              var opts2 = visibleOptions();
              var texts2 = opts2.map(function (o) { return (o.textContent || '').trim(); });
              var cands2 = candidateIndexes(texts2, target).map(function (i) { return texts2[i]; });
              if (!cands2.length) {
                closeNuiMenu(root);
                resolve({ ok: false, reason: 'option not found', available: texts2.slice(0, 5) });
                return;
              }
              clickThrough(root, cands2, target, texts2, resolve);
            }, 250);
          } else {
            closeNuiMenu(root);
            resolve({ ok: false, reason: 'option not found', available: texts.slice(0, 5) });
          }
          return;
        }
        var candTexts = idxs.map(function (i) { return texts[i]; });
        clickThrough(root, candTexts, target, texts, resolve);
      });
    });
  }

  function injectSelectField(id, wantText) {
    var el = document.getElementById(id);
    if (!el) return Promise.resolve({ ok: false, reason: 'missing' });
    var root = (el.classList && el.classList.contains('nui-select')) ? el : closestSelectRoot(el);
    if (!root) return Promise.resolve({ ok: false, reason: 'no nui-select root' });
    return setNuiSelect(root, wantText);
  }

  // ---------- extraction ----------

  function selectTextWrap(rootEl) { return selectText(rootEl); }

  function fieldLabelFor(el) {
    try {
      var f = el.closest ? el.closest('.nui-field') : null;
      var l = f ? f.querySelector('.nui-field_label-text') : null;
      if (l && norm(l.textContent)) return l.textContent.trim().slice(0, 80);
    } catch (_) {}
    return el.id || el.name || '';
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      try {
        var fr = new FileReader();
        fr.onload = function () { resolve(fr.result); };
        fr.onerror = function () { reject(new Error('read failed')); };
        fr.readAsDataURL(blob);
      } catch (e) { reject(e); }
    });
  }

  function previewForFileInput(input) {
    try {
      var wrap = input.closest ? (input.closest('.nui-field') || input.parentElement) : null;
      var scope = wrap || document;
      var img = scope.querySelector ? scope.querySelector('img[src]') : null;
      if (img && img.src && img.src.indexOf('data:') !== 0) return img.src;
      if (img && img.src) return img.src.slice(0, 256);
    } catch (_) {}
    return null;
  }

  function extractFileField(input) {
    var files = input.files && input.files.length ? input.files[0] : null;
    var base = {
      k: 'file',
      name: input.id || input.name || null,
      fileName: files ? (files.name || null) : (input.getAttribute('data-file-name') || null),
      preview: previewForFileInput(input),
      dataUrl: null, truncated: false
    };
    if (!files) return Promise.resolve(base);
    if (files.size > MAX_FILE_BYTES) {
      base.truncated = true;
      base.reason = 'file too large (' + files.size + ' bytes > ' + MAX_FILE_BYTES + ')';
      return Promise.resolve(base);
    }
    return blobToDataUrl(files).then(function (du) {
      base.dataUrl = du;
      return base;
    }).catch(function (e) {
      base.truncated = true;
      base.reason = String((e && e.message) || e);
      return base;
    });
  }

  function collectVisibleFields() {
    var fields = {};
    // 1. Text inputs (incl. hex color textboxes)
    Array.prototype.forEach.call(document.querySelectorAll('input.nui-textbox_input'), function (el) {
      if (!el.id) return;
      fields[el.id] = { k: 'text', v: el.value == null ? '' : String(el.value) };
    });
    // 2. react-select: key by inner input id, fallback to container id (v0.6.1)
    Array.prototype.forEach.call(document.querySelectorAll('.nui-select[id]'), function (rootEl) {
      var input = rootEl.querySelector('input[id]');
      var key = (input && input.id) ? input.id : rootEl.id;
      if (!key || fields[key]) return;
      fields[key] = { k: 'select', text: nameOnly(selectText(rootEl)) };
    });
    // 3. Toggles / checkboxes
    Array.prototype.forEach.call(document.querySelectorAll('input[type="checkbox"][id]'), function (el) {
      if (fields[el.id]) return;
      fields[el.id] = { k: 'check', v: !!el.checked };
    });
    // 4. File inputs collected separately (async) by caller
    return fields;
  }

  function collectFileInputs() {
    return Array.prototype.slice.call(document.querySelectorAll('input[type="file"][id]'));
  }

  function extractCurrentPanel(panelId) {
    var label = panelLabel(panelId);
    var fields = collectVisibleFields();
    var fileInputs = collectFileInputs();
    return Promise.all(fileInputs.map(function (inp) {
      return extractFileField(inp).then(function (f) { return { id: inp.id, f: f }; });
    })).then(function (fileFields) {
      fileFields.forEach(function (e) { fields[e.id] = e.f; });
      return { label: label, fields: fields, count: Object.keys(fields).length };
    });
  }

  function extractAll(selection, onProgress) {
    selection = (selection && selection.length ? selection : PANELS.map(function (p) { return p.id; }));
    var out = {
      version: '0.6.1', scope: 'global-branding',
      url: '', projectId: projectId(), extractedAt: new Date().toISOString(),
      panels: {}
    };
    try { out.url = window.location.href; } catch (_) {}
    var chain = Promise.resolve();
    var errors = [];
    selection.forEach(function (pid, idx) {
      chain = chain.then(function () {
        if (onProgress) { try { onProgress('Panel ' + (idx + 1) + ' of ' + selection.length + ' — ' + panelLabel(pid) + '…'); } catch (_) {} }
        return gotoPanel(pid).then(function () {
          return openAllAccordions().then(function () {
            return extractCurrentPanel(pid).then(function (panel) {
              out.panels[pid] = panel;
            });
          });
        }).catch(function (e) {
          errors.push(pid + ': ' + String((e && e.message) || e));
        });
      });
    });
    return chain.then(function () {
      var total = 0;
      Object.keys(out.panels).forEach(function (k) { total += out.panels[k].count || 0; });
      out.totalCount = total;
      out.errors = errors;
      return out;
    });
  }

  // ---------- inject ----------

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

  function highlight(el) {
    if (!el || !el.classList) return;
    try {
      el.classList.add('q4-cloner-highlight');
      setTimeout(function () { try { el.classList.remove('q4-cloner-highlight'); } catch (_) {} }, 1500);
    } catch (_) {}
  }

  // ---------- missed-field marking + custom tooltip (v0.6.2) ----------

  function markMissed(el, info) {
    if (!el || !el.classList) return;
    try {
      el.classList.add('q4-cloner-missed');
      if (info) {
        el.setAttribute('data-q4-missed-wanted', info.wanted == null ? '' : String(info.wanted));
        el.setAttribute('data-q4-missed-got', info.got == null ? '' : String(info.got));
        el.setAttribute('data-q4-missed-reason', info.reason || '');
        el.setAttribute('data-q4-missed-label', info.label || el.id || '');
        el.setAttribute('data-q4-missed-panel', info.panel || CURRENT_PANEL || '');
      }
      ensureMissedTooltip();
    } catch (_) {}
  }

  function unmarkMissed(el) {
    if (!el || !el.classList) return;
    try {
      el.classList.remove('q4-cloner-missed', 'q4-cloner-missed-pulse');
      ['wanted', 'got', 'reason', 'label', 'panel'].forEach(function (k) {
        el.removeAttribute('data-q4-missed-' + k);
      });
    } catch (_) {}
  }

  /** Lookup the persisted report item for a skipped field (source of truth for tooltip). */
  function findReportItem(panelId, fieldId) {
    return getStore('q4_branding_snapshot').then(function (snap) {
      var missed = (snap && snap.lastPaste && snap.lastPaste.missed) || [];
      var item = null;
      for (var i = 0; i < missed.length; i++) {
        var m = missed[i];
        if (m.dismissed) continue;
        if (m.panel === panelId && fieldId && m.id === fieldId) { item = m; break; }
      }
      if (!item) {
        for (var j = 0; j < missed.length; j++) {
          var m2 = missed[j];
          if (m2.dismissed || m2.panel !== panelId) continue;
          var el = fieldId ? document.getElementById(fieldId) : null;
          var lab = el ? (el.getAttribute('data-q4-missed-label') || fieldLabelFor(el)) : '';
          if (lab && (m2.label || '') === lab) { item = m2; break; }
        }
      }
      return item;
    });
  }

  /** Mark the report item dismissed straight from the tooltip card. */
  function dismissReportItem(panelId, fieldId) {
    return getStore('q4_branding_snapshot').then(function (snap) {
      var rep = snap && snap.lastPaste;
      if (!rep || !rep.missed) return 0;
      var changed = 0;
      rep.missed.forEach(function (m) {
        if (m.dismissed) return;
        if (m.panel === panelId && (fieldId ? m.id === fieldId : true)) { m.dismissed = true; changed++; }
      });
      if (changed) return setStore('q4_branding_snapshot', snap).then(function () { return changed; });
      return 0;
    });
  }

  var missedTip = { el: null, hideTimer: null, pinnedEl: null, pinnedItem: null };

  function hideMissedTip() {
    if (missedTip.el) missedTip.el.style.display = 'none';
    missedTip.pinnedEl = null;
    missedTip.pinnedItem = null;
    missedTip.pinnedUntil = 0;
    try { document.removeEventListener('mousedown', missedTipOutside, true); } catch (_) {}
    try { document.removeEventListener('keydown', missedTipEscape, true); } catch (_) {}
  }

  function missedTipOutside(e) {
    if (missedTip.el && missedTip.el.contains(e.target)) return;
    hideMissedTip();
  }

  function missedTipEscape(e) {
    if (e.key === 'Escape') { try { e.stopPropagation(); } catch (_) {} hideMissedTip(); }
  }

  function ensureMissedTooltip() {
    if (missedTip.el && document.body.contains(missedTip.el)) return missedTip.el;
    var tip = document.createElement('div');
    tip.className = 'q4-cloner-missed-tip';
    if (overlayThemeDark()) tip.setAttribute('data-theme', 'dark');
    tip.setAttribute('role', 'dialog');
    tip.setAttribute('aria-live', 'polite');
    tip.style.display = 'none';
    document.body.appendChild(tip);
    missedTip.el = tip;
    installMissedTooltipDelegation();
    return tip;
  }

  var tooltipDelegated = false;
  function installMissedTooltipDelegation() {
    if (tooltipDelegated) return;
    tooltipDelegated = true;
    // Hover preview on marked fields (never while a sticky card is open)
    document.addEventListener('mouseover', function (e) {
      if (missedTip.pinnedEl) return;
      var t = e.target && e.target.closest ? e.target.closest('.q4-cloner-missed') : null;
      if (t) showMissedTipFor(t, false);
    });
    document.addEventListener('mouseout', function (e) {
      if (!missedTip.el || missedTip.pinnedEl) return;
      var t = e.target && e.target.closest ? e.target.closest('.q4-cloner-missed') : null;
      if (t) scheduleMissedTipHide();
    });
    // Card buttons: Copy / Dismiss / ✕ (capture, stopPropagation against outside-close)
    document.addEventListener('click', function (e) {
      if (!missedTip.el || !missedTip.el.contains(e.target)) return;
      var btn = e.target.closest ? e.target.closest('[data-q4-tip-action]') : null;
      if (!btn) return;
      try { e.stopPropagation(); } catch (_) {}
      var action = btn.getAttribute('data-q4-tip-action');
      if (action === 'copy') {
        try { navigator.clipboard.writeText(btn.getAttribute('data-q4-tip-copy') || ''); } catch (_) {}
        try { btn.textContent = 'Copied!'; } catch (_) {}
        setTimeout(function () { try { btn.textContent = 'Copy value'; } catch (_) {} }, 1200);
      } else if (action === 'dismiss') {
        var el = missedTip.pinnedEl;
        var item = missedTip.pinnedItem || {};
        var pid = item.panel || (el && el.getAttribute('data-q4-missed-panel')) || '';
        var fid = item.id || (el && el.id) || null;
        dismissReportItem(pid, fid).then(function (n) {
          if (el && n) unmarkMissed(el);
          hideMissedTip();
          var t = document.createElement('div');
          t.className = 'q4-cloner-toast q4-toast-success';
          t.textContent = n ? 'Item dismissed — review list updated.' : 'Item already dismissed.';
          document.body.appendChild(t);
          setTimeout(function () { if (t.parentNode) t.remove(); }, 2500);
        });
      } else if (action === 'close') {
        hideMissedTip();
      }
    }, true);
  }

  function truncated(s, n) {
    s = String(s == null ? '' : s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  /**
   * v0.6.4: tooltip content prefers the persisted report item (label + copied
   * value survive React remounts and page reloads); element data-attrs as fallback.
   */
  function renderMissedTip(el, item) {
    item = item || {};
    var label = item.label || el.getAttribute('data-q4-missed-label') || '';
    var id = el.id || item.id || '';
    var wanted = (item.wanted != null && item.wanted !== '') ? String(item.wanted)
      : (el.getAttribute('data-q4-missed-wanted') || '');
    var got = (item.got != null && item.got !== '') ? String(item.got)
      : (el.getAttribute('data-q4-missed-got') || '');
    var reason = item.reason || el.getAttribute('data-q4-missed-reason') || '';
    var panel = item.panel || el.getAttribute('data-q4-missed-panel') || '';
    var html = '<button type="button" class="q4-missed-tip-close" data-q4-tip-action="close" aria-label="Close" title="Close (Esc)">✕</button>';
    html += '<div class="q4-missed-tip-title">' + escHtml(label || id || 'Skipped field') + '</div>';
    if (id && id !== label) html += '<div class="q4-missed-tip-id">' + escHtml(truncated(id, 64)) + '</div>';
    if (wanted) {
      html += '<div class="q4-missed-tip-row"><span class="q4-missed-tip-key">Copied value</span>' +
        '<span class="q4-missed-tip-value">' + escHtml(truncated(wanted, 120)) + '</span></div>';
    }
    if (got) html += '<div class="q4-missed-tip-row"><span class="q4-missed-tip-key">Current value</span><span class="q4-missed-tip-value">' + escHtml(truncated(got, 60)) + '</span></div>';
    if (reason) html += '<div class="q4-missed-tip-row"><span class="q4-missed-tip-key">Reason</span>' + escHtml(truncated(reason, 140)) + '</div>';
    if (panel) html += '<div class="q4-missed-tip-panel">Source panel — ' + escHtml(panelLabel(panel)) + '</div>';
    html += '<div class="q4-missed-tip-actions">' +
      (wanted ? '<button type="button" class="q4-missed-tip-copy" data-q4-tip-action="copy" data-q4-tip-copy="' + escHtml(wanted) + '">Copy value</button>' : '') +
      '<button type="button" class="q4-missed-tip-dismiss" data-q4-tip-action="dismiss" title="Remove from the review list (Dispensar)">Dismiss</button>' +
      '</div>';
    return html;
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function positionMissedTip(el, tip) {
    var r = el.getBoundingClientRect();
    tip.style.visibility = 'hidden';
    tip.style.display = 'block';
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var left = Math.max(8, Math.min(r.left, window.innerWidth - tw - 8));
    var top = r.bottom + 8;
    if (top + th > window.innerHeight - 8) top = Math.max(8, r.top - th - 8); // flip above
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
    tip.style.visibility = 'visible';
  }

  /**
   * pin=true → sticky card: stays until ✕, outside click, or Escape.
   * pin=false → lightweight hover preview (hides on mouseout).
   */
  function showMissedTipFor(el, pin, item) {
    var tip = ensureMissedTooltip();
    if (missedTip.hideTimer) { clearTimeout(missedTip.hideTimer); missedTip.hideTimer = null; }
    tip.innerHTML = renderMissedTip(el, item);
    tip.setAttribute('data-theme', overlayThemeDark() ? 'dark' : 'light');
    positionMissedTip(el, tip);
    if (pin) {
      missedTip.pinnedEl = el;
      missedTip.pinnedItem = item || null;
      missedTip.pinnedUntil = Infinity;
      tip.classList.add('is-pinned');
      tip.style.display = 'block';
      el.classList.add('q4-cloner-missed-pulse');
      setTimeout(function () { try { el.classList.remove('q4-cloner-missed-pulse'); } catch (_) {} }, 1800);
      try { document.addEventListener('mousedown', missedTipOutside, true); } catch (_) {}
      try { document.addEventListener('keydown', missedTipEscape, true); } catch (_) {}
    } else {
      tip.classList.remove('is-pinned');
      tip.style.display = 'block';
    }
  }

  function scheduleMissedTipHide() {
    if (missedTip.hideTimer) clearTimeout(missedTip.hideTimer);
    missedTip.hideTimer = setTimeout(function () {
      if (missedTip.el && !missedTip.pinnedEl) missedTip.el.style.display = 'none';
    }, 150);
  }

  /**
   * v0.6.3: fast locate — navigate to the panel, open ONLY the accordions
   * that contain the target field, scroll to it instantly and open the
   * sticky card immediately (no full-accordion sweep, no timer close).
   */
  function locateField(panelId, fieldId) {
    return gotoPanel(panelId, 3000).then(function () {
      return new Promise(function (resolve) {
        var deadline = Date.now() + 3000;
        function find() { return fieldId ? document.getElementById(fieldId) : null; }
        function afterFound(el) {
          // Open only the ancestor accordions that contain this field
          Array.prototype.forEach.call(document.querySelectorAll('.nui-accordion'), function (acc) {
            var content = acc.querySelector('.nui-collapsable');
            if (content && content.contains(el)) {
              var toggle = acc.querySelector('[aria-expanded]');
              if (toggle && toggle.getAttribute('aria-expanded') === 'false') {
                var row = acc.querySelector('.nui-accordion_header-row');
                if (row) { try { row.click(); } catch (_) {} }
              }
            }
          });
          // React expands, then scroll instantly and open the sticky card.
          setTimeout(function () {
            try { el.scrollIntoView({ block: 'center' }); } catch (_) {}
            findReportItem(panelId, fieldId).then(function (item) {
              var info = {
                panel: panelId,
                id: fieldId,
                label: (item && item.label) || el.getAttribute('data-q4-missed-label') || fieldLabelFor(el) || el.id,
                wanted: (item && item.wanted) != null ? item.wanted : (el.getAttribute('data-q4-missed-wanted') || ''),
                got: (item && item.got) != null ? item.got : (el.getAttribute('data-q4-missed-got') || ''),
                reason: (item && item.reason) || el.getAttribute('data-q4-missed-reason') || ''
              };
              markMissed(el, info);
              showMissedTipFor(el, true, info);
              resolve({ ok: true });
            });
          }, 150);
        }
        (function attempt() {
          var el = find();
          if (el) { afterFound(el); return; }
          // Field not mounted: open closed accordions (forced mount) and re-check.
          openAllAccordions(600).then(function () {
            el = find();
            if (el) { afterFound(el); return; }
            if (Date.now() >= deadline) {
              resolve({ ok: false, reason: 'field not present in this destination (report only)' });
              return;
            }
            setTimeout(attempt, 120);
          });
        })();
      });
    });
  }

  function injectTextById(id, value) {
    var el = document.getElementById(id);
    if (!el) return { ok: false, reason: 'missing' };
    setNativeValue(el, value == null ? '' : String(value));
    highlight(el);
    return { ok: true };
  }

  function injectCheckById(id, want) {
    var el = document.getElementById(id);
    if (!el) return { ok: false, reason: 'missing' };
    if (!!el.checked !== !!want) {
      try { el.click(); } catch (_) { el.checked = !!want; }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    highlight(el.parentElement || el);
    return { ok: true };
  }

  function dataUrlToFile(dataUrl, name) {
    return fetch(dataUrl).then(function (r) { return r.blob(); }).then(function (blob) {
      var type = blob.type || 'application/octet-stream';
      var fname = name || ('branding-upload.' + (type.split('/')[1] || 'bin').split(';')[0]);
      try { return new File([blob], fname, { type: type }); }
      catch (_) { return { blob: blob, name: fname, type: type }; }
    });
  }

  function injectFileById(id, field) {
    var input = document.getElementById(id);
    if (!input) return Promise.resolve({ ok: false, reason: 'missing' });
    if (!field.dataUrl) {
      return Promise.resolve({ ok: false, reason: field.reason || (field.truncated ? 'source file unavailable (too large)' : 'no file in source') });
    }
    return dataUrlToFile(field.dataUrl, field.fileName).then(function (fileOr) {
      try {
        var dt = new DataTransfer();
        if (fileOr instanceof File) dt.items.add(fileOr);
        else dt.items.add(new File([fileOr.blob], fileOr.name, { type: fileOr.type }));
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        try { if (window.jQuery) window.jQuery(input).trigger('change'); } catch (_) {}
        highlight(input.parentElement || input);
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e) };
      }
    }).catch(function (e) {
      return { ok: false, reason: String((e && e.message) || e) };
    });
  }

  function injectCurrentPanel(panelData) {
    var fields = (panelData && panelData.fields) || {};
    var ids = Object.keys(fields);
    var applied = 0, missed = [], okIds = [];
    var chain = Promise.resolve();
    function labelOf(id) {
      try {
        var el = document.getElementById(id);
        if (el) return fieldLabelFor(el);
      } catch (_) {}
      return id;
    }
    /** v0.6.2: structured missed entry + in-page mark + tooltip data. */
    function recordMissed(panelId, id, kind, wanted, got, reason, extra) {
      var el = id ? document.getElementById(id) : null;
      var label = id ? labelOf(id) : (id || 'panel');
      var item = {
        panel: panelId, id: id || null, kind: kind || 'other',
        label: label, wanted: wanted == null ? null : String(wanted),
        got: got == null ? null : String(got), reason: reason || '',
        available: (extra && extra.available) || null
      };
      missed.push(item);
      if (el) markMissed(el, item);
      return item;
    }
    ids.forEach(function (id) {
      chain = chain.then(function () {
        var f = fields[id];
        if (!f || !f.k) { recordMissed(CURRENT_PANEL, id, 'other', null, null, 'unknown shape'); return null; }
        if (f.k === 'text') {
          var r = injectTextById(id, f.v);
          if (r.ok) { applied++; okIds.push(id); } else recordMissed(CURRENT_PANEL, id, 'text', f.v, null, r.reason);
        } else if (f.k === 'check') {
          var rc = injectCheckById(id, f.v);
          if (rc.ok) { applied++; okIds.push(id); } else recordMissed(CURRENT_PANEL, id, 'check', f.v, null, rc.reason);
        } else if (f.k === 'select') {
          return injectSelectField(id, f.text).then(function (rs) {
            if (rs.ok) {
              okIds.push(id);
              if (!rs.skipped) applied++;
            } else {
              var root = (function () {
                var el = document.getElementById(id);
                return el ? ((el.classList && el.classList.contains('nui-select')) ? el : closestSelectRoot(el)) : null;
              })();
              recordMissed(CURRENT_PANEL, id, 'select', f.text, root ? selectText(root) : null, rs.reason, { available: rs.available });
            }
          });
        } else if (f.k === 'file') {
          return injectFileById(id, f).then(function (rf) {
            if (rf.ok) applied++;
            else recordMissed(CURRENT_PANEL, id, 'file', f.fileName || f.name, null, rf.reason);
          });
        } else {
          recordMissed(CURRENT_PANEL, id, 'other', null, null, 'unsupported (' + f.k + ')');
        }
        return null;
      });
    });
    return chain.then(function () { return { applied: applied, missed: missed, okIds: okIds }; });
  }

  /**
   * Post-paste verification (v0.6.1): re-read every field that reported ok
   * and diff against the snapshot. Any divergence surfaces as a structured
   * missed entry (v0.6.2).
   */
  function verifyPanel(panelData, okIds, panelId, addMissed) {
    var fields = (panelData && panelData.fields) || {};
    var diffCount = 0;
    (okIds || []).forEach(function (id) {
      var f = fields[id];
      if (!f || f.k === 'file') return;
      var el = document.getElementById(id);
      if (!el) {
        addMissed({ panel: panelId, id: id, kind: f.k || 'other', label: id, wanted: f.v != null ? String(f.v) : (f.text || null), got: null, reason: 'field missing after paste' });
        diffCount++;
        return;
      }
      if (f.k === 'text') {
        var cur = el.value == null ? '' : String(el.value);
        var want = f.v == null ? '' : String(f.v);
        if (cur !== want) {
          addMissed({ panel: panelId, id: id, kind: 'text', label: fieldLabelFor(el), wanted: want, got: cur, reason: 'reverted after paste (verify)' });
          markMissed(el, { wanted: want, got: cur, reason: 'reverted after paste (verify)' });
          diffCount++;
        }
      } else if (f.k === 'check') {
        if (!!el.checked !== !!f.v) {
          addMissed({ panel: panelId, id: id, kind: 'check', label: fieldLabelFor(el), wanted: String(!!f.v), got: String(!!el.checked), reason: 'reverted after paste (verify)' });
          markMissed(el, { wanted: String(!!f.v), got: String(!!el.checked), reason: 'reverted after paste (verify)' });
          diffCount++;
        }
      } else if (f.k === 'select') {
        if (f.text == null) return; // empty target may map to None/Inherit — not verifiable
        var root = (el.classList && el.classList.contains('nui-select')) ? el : closestSelectRoot(el);
        var cur2 = root ? selectText(root) : null;
        // v0.15.7: color selects render "Name #hex"; the snapshot stores and
        // injection matches by NAME only (nameOnly), so verify must compare
        // the same way — "Body font #585555" equals wanted "Body font".
        if (norm(nameOnly(cur2)) !== norm(nameOnly(f.text))) {
          addMissed({ panel: panelId, id: id, kind: 'select', label: fieldLabelFor(el), wanted: f.text, got: cur2, reason: 'value did not stick (verify)' });
          if (root) markMissed(root, { wanted: f.text, got: cur2, reason: 'value did not stick (verify)' });
          diffCount++;
        }
      }
    });
    return diffCount;
  }

  function injectAll(snapshot, selection, onProgress) {
    selection = (selection && selection.length ? selection : Object.keys(snapshot.panels || {}));
    var applied = 0, missed = [], perPanel = {};
    var chain = Promise.resolve();
    selection.forEach(function (pid, idx) {
      var panelData = snapshot.panels && snapshot.panels[pid];
      if (!panelData) {
        missed.push({ panel: pid, id: null, kind: 'panel', label: panelLabel(pid), wanted: null, got: null, reason: 'panel not in snapshot' });
        return;
      }
      chain = chain.then(function () {
        if (onProgress) { try { onProgress('Panel ' + (idx + 1) + ' of ' + selection.length + ' — ' + panelLabel(pid) + '…'); } catch (_) {} }
        CURRENT_PANEL = pid;
        return gotoPanel(pid).then(function () {
          return openAllAccordions().then(function () {
            return injectCurrentPanel(panelData).then(function (r) {
              var diffCount = verifyPanel(panelData, r.okIds, pid, function (item) { missed.push(item); });
              applied += r.applied;
              perPanel[pid] = { applied: r.applied, missedCount: r.missed.length, diffs: diffCount };
              r.missed.forEach(function (m) { missed.push(m); });
            });
          });
        }).catch(function (e) {
          missed.push({ panel: pid, id: null, kind: 'panel', label: panelLabel(pid), wanted: null, got: null, reason: 'panel failed: ' + String((e && e.message) || e) });
        });
      });
    });
    return chain.then(function () { return { applied: applied, missed: missed, perPanel: perPanel }; });
  }

  // ---------- blocking overlay (v0.6.1) ----------

  var overlay = { root: null, countdownTimer: null, state: 'idle', spinAnim: null };

  function overlayThemeDark() {
    try {
      if (document.documentElement && document.documentElement.getAttribute('data-cola-theme') === 'dark') return true;
    } catch (_) {}
    var fab = document.querySelector('.q4-cloner-fab-wrapper');
    if (fab && (fab.getAttribute('data-theme') === 'dark' || fab.classList.contains('dark'))) return true;
    if (document.documentElement && document.documentElement.classList.contains('dark')) return true;
    return false;
  }

  function ensureOverlay() {
    if (overlay.root && document.body.contains(overlay.root)) return overlay.root;
    var root = document.createElement('div');
    root.className = 'q4-cloner-overlay';
    if (overlayThemeDark()) root.setAttribute('data-theme', 'dark');
    root.innerHTML =
      '<div class="q4-cloner-overlay-card" role="dialog" aria-modal="true" aria-live="polite">' +
        '<div class="q4-cloner-overlay-spinner" aria-hidden="true"></div>' +
        '<div class="q4-cloner-overlay-icon" aria-hidden="true"></div>' +
        '<div class="q4-cloner-overlay-title"></div>' +
        '<div class="q4-cloner-overlay-sub"></div>' +
        '<div class="q4-cloner-overlay-actions"></div>' +
      '</div>';
    document.body.appendChild(root);
    overlay.root = root;
    // Drive the spinner via WAAPI: survives page CSS resets that kill
    // CSS animations (e.g. reduced-motion globals in the CMS stylesheet).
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

  function clearOverlayTimers() {
    if (overlay.countdownTimer) { clearInterval(overlay.countdownTimer); overlay.countdownTimer = null; }
  }

  function hideOverlay() {
    clearOverlayTimers();
    try { if (overlay.spinAnim) { overlay.spinAnim.cancel(); overlay.spinAnim = null; } } catch (_) {}
    if (overlay.root && overlay.root.parentNode) overlay.root.parentNode.removeChild(overlay.root);
    overlay.root = null;
    overlay.state = 'idle';
    try { document.removeEventListener('keydown', overlayKeyHandler, true); } catch (_) {}
  }

  function overlayKeyHandler(e) {
    if (!overlay.root) return;
    if (e.key === 'Escape' && (overlay.state === 'done' || overlay.state === 'error')) {
      try { e.stopPropagation(); } catch (_) {}
      hideOverlay();
    }
  }

  function showOverlay(mode) {
    clearOverlayTimers();
    var root = ensureOverlay();
    overlay.state = 'busy';
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.remove('is-done', 'is-error');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = '';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '';
    root.querySelector('.q4-cloner-overlay-title').textContent =
      mode === 'paste' ? 'Pasting branding assets. Please wait…' : 'Cloning branding assets. Please wait…';
    root.querySelector('.q4-cloner-overlay-sub').textContent =
      mode === 'paste' ? 'Preparing destination panels…' : 'Preparing panels…';
    root.querySelector('.q4-cloner-overlay-actions').innerHTML = '';
    try { document.addEventListener('keydown', overlayKeyHandler, true); } catch (_) {}
  }

  function setOverlayProgress(msg) {
    if (!overlay.root) return;
    try { overlay.root.querySelector('.q4-cloner-overlay-sub').textContent = msg; } catch (_) {}
  }

  /** Done state: ✓ + summary + Close button with 30s countdown auto-close. */
  function completeOverlay(opts) {
    opts = opts || {};
    clearOverlayTimers();
    var root = ensureOverlay();
    overlay.state = 'done';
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
    actions.appendChild(btn);
    var remaining = 30;
    var label = function () { btn.textContent = 'Close (' + remaining + 's)'; };
    label();
    btn.addEventListener('click', hideOverlay);
    overlay.countdownTimer = setInterval(function () {
      remaining--;
      if (remaining <= 0) { hideOverlay(); return; }
      label();
    }, 1000);
  }

  /** Error state: reason + manual Close only (no auto-close). */
  function failOverlay(message) {
    clearOverlayTimers();
    var root = ensureOverlay();
    overlay.state = 'error';
    var card = root.querySelector('.q4-cloner-overlay-card');
    card.classList.add('is-error');
    card.classList.remove('is-done');
    root.querySelector('.q4-cloner-overlay-spinner').style.display = 'none';
    root.querySelector('.q4-cloner-overlay-icon').textContent = '✕';
    root.querySelector('.q4-cloner-overlay-title').textContent = 'Branding operation failed';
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

  // ---------- storage (chrome.storage with localStorage fallback) ----------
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

  function defaultSelection() { return PANELS.map(function (p) { return p.id; }); }

  function getSelection() {
    return getStore('q4_branding_selection').then(function (sel) {
      if (Array.isArray(sel) && sel.length) {
        var valid = sel.filter(function (id) { return PANELS.some(function (p) { return p.id === id; }); });
        if (valid.length) return valid;
      }
      return defaultSelection();
    });
  }

  if (typeof window !== 'undefined') {
    window.Q4Branding = {
      PANELS: PANELS,
      isBrandingPage: isBrandingPage,
      getSelection: getSelection,
      setSelection: function (sel) { return setStore('q4_branding_selection', sel); },
      defaultSelection: defaultSelection,
      gotoPanel: gotoPanel,
      openAllAccordions: openAllAccordions,
      extractAll: extractAll,
      injectAll: injectAll,
      getSnapshot: function () { return getStore('q4_branding_snapshot'); },
      setSnapshot: function (snap) { return setStore('q4_branding_snapshot', snap); },
      matchOption: matchOption,
      showOverlay: showOverlay,
      setOverlayProgress: setOverlayProgress,
      completeOverlay: completeOverlay,
      failOverlay: failOverlay,
      hideOverlay: hideOverlay,
      locateField: locateField,
      markMissed: markMissed,
      unmarkMissed: unmarkMissed,
      getLastPaste: function () {
        return getStore('q4_branding_snapshot').then(function (snap) {
          return (snap && snap.lastPaste) || null;
        });
      },
      setLastPaste: function (report) {
        return getStore('q4_branding_snapshot').then(function (snap) {
          if (!snap) return null;
          snap.lastPaste = report;
          return setStore('q4_branding_snapshot', snap).then(function () { return snap; });
        });
      },
      clearLastPaste: function () {
        return getStore('q4_branding_snapshot').then(function (snap) {
          if (snap && snap.lastPaste) {
            delete snap.lastPaste;
            return setStore('q4_branding_snapshot', snap);
          }
          return null;
        });
      }
    };
  }

  // Export for node-based fixture tests (no DOM needed for shape checks).
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      PANELS: PANELS,
      MAX_FILE_BYTES: MAX_FILE_BYTES,
      matchOption: matchOption,
      candidateIndexes: candidateIndexes
    };
  }
})();