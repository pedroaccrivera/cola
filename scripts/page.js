/**
 * Cola - Page cloner (v0.7.0)
 * Runs in the content-script isolated world. Handles the Legacy CMS
 * page editor (edit-page), whose properties live in:
 *   .Body > .BodyInner > .AdminContent > .AdminContentDiv1 .edit-page > .left-half > dl
 * (fixture: -sources/page/edit-page.html, 24 dt labels).
 *
 * v0.7.0 scope: detection + READ-ONLY extraction of page properties.
 * Paste (inject), overlay, skipped report and modules crawl land in
 * 0.7.1+ on the same feat/page-clone line.
 *
 * Storage keys (deliberately separate from module + branding clipboards):
 *   q4_page_snapshot  - last copied snapshot
 *   q4_page_selection - { props:true, modules:true } (both checked by default)
 *
 * Snapshot shape (0.7.0):
 *   { version, scope:'page', url, projectId, extractedAt,
 *     properties:{ label, fields:{ <key>: field }, skipped:[...], count },
 *     modules:{ meta:[], data:{} }, counts:{ props, skipped, modules } }
 * Field shapes (keyed by control id, fallback to name):
 *   { k:'text',     label, value }
 *   { k:'select',   label, value, text, select2, options }
 *   { k:'textarea', label, value }
 *   { k:'radio',    label, name, value, options:[{value,checked}] }
 *   { k:'document', label, value }
 * Skipped entries: { key, label, reason } (readonly | hidden | empty | button-only)
 */
(function () {
  if (typeof window !== 'undefined' && window.Q4Page) return;

  var SCOPE = 'page';
  var VERSION = '0.7.1';

  /** Canonical chain first, then pragmatic fallbacks (file:// fixture). */
  var DL_SELECTORS = [
    '.Body > .BodyInner > .AdminContent > .AdminContentDiv1 .edit-page > .left-half > dl',
    '.AdminContentDiv1 .edit-page > .left-half > dl',
    'div[id*="_divEdit"].edit-page .left-half > dl',
    '.edit-page > .left-half > dl',
    '.left-half > dl'
  ];

  function norm(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  }

  function findPropsDL() {
    if (typeof document === 'undefined') return null;
    for (var i = 0; i < DL_SELECTORS.length; i++) {
      try {
        var el = document.querySelector(DL_SELECTORS[i]);
        if (el) return el;
      } catch (_) {}
    }
    return null;
  }

  function isPageEditPage() {
    return !!findPropsDL();
  }

  function projectId() {
    try {
      var hostname = window.location.hostname || '';
      var m = hostname.match(/^([^.]+)\.s4\.q4web\.com$/i);
      return m ? m[1] : (hostname ? hostname.split('.')[0] : '');
    } catch (_) { return ''; }
  }

  function controlKey(el) {
    if (!el) return null;
    return el.id || el.name || null;
  }

  function isEffectivelyHidden(el) {
    // Hidden dt/dd pairs use inline style="display: none" (Theme, Section Order).
    try {
      var n = el;
      while (n && n !== document.body) {
        if (n.getAttribute && typeof n.getAttribute === 'function') {
          var st = n.getAttribute('style') || '';
          if (/display\s*:\s*none/i.test(st)) return true;
        }
        if (n.tagName === 'DL' || n.tagName === 'BODY') break;
        n = n.parentElement;
      }
    } catch (_) {}
    return false;
  }

  function isReadOnly(el) {
    try {
      if (el.readOnly) return true;
      if (el.getAttribute && (el.hasAttribute('readonly') || el.getAttribute('readonly') !== null)) return true;
      if (el.disabled) return true;
    } catch (_) {}
    return false;
  }

  /** Best-effort visible text of a Select2-enhanced <select>. */
  function select2Text(select) {
    try {
      var id = select.id || '';
      if (id) {
        var rendered = document.getElementById('select2-' + id + '-container');
        if (rendered && norm(rendered.textContent)) return norm(rendered.textContent);
      }
      var wrap = select.parentElement;
      var hops = 0;
      while (wrap && hops < 4) {
        var r = wrap.querySelector ? wrap.querySelector('.select2-selection__rendered') : null;
        if (r && norm(r.textContent)) return norm(r.textContent);
        wrap = wrap.parentElement;
        hops++;
      }
    } catch (_) {}
    return null;
  }

  function selectedOptionText(select) {
    try {
      if (select.selectedIndex >= 0 && select.options[select.selectedIndex]) {
        return norm(select.options[select.selectedIndex].text);
      }
    } catch (_) {}
    return '';
  }

  function optionSample(select, n) {
    var out = [];
    try {
      for (var i = 0; i < select.options.length && out.length < (n || 20); i++) {
        var t = norm(select.options[i].text);
        if (t) out.push(t);
      }
    } catch (_) {}
    return out;
  }

  /**
   * Extract one dt/dd pair. A dd may hold several controls (e.g. PageType
   * radios, document picker + thumbnail button); each control is keyed
   * separately under the shared dt label.
   */
  function extractPair(dt, dd, fields, skipped) {
    var label = '';
    try { label = norm(dt.textContent).slice(0, 120); } catch (_) {}
    if (!label) return;
    if (isEffectivelyHidden(dt) || isEffectivelyHidden(dd)) {
      skipped.push({ key: null, label: label, reason: 'hidden' });
      return;
    }

    var controls = [];
    try {
      controls = Array.prototype.slice.call(
        dd.querySelectorAll('input, select, textarea')
      ).filter(function (el) {
        var t = (el.getAttribute && el.getAttribute('type')) || el.type || '';
        t = String(t).toLowerCase();
        if (t === 'submit' || t === 'button' || t === 'image') return false;
        if (t === 'hidden') return false;
        return true;
      });
    } catch (_) { controls = []; }

    if (!controls.length) {
      skipped.push({ key: null, label: label, reason: 'empty' });
      return;
    }

    // Radio groups share one name: emit a single field per group.
    var seenRadio = {};
    controls.forEach(function (el) {
      try {
        var tag = (el.tagName || '').toLowerCase();
        var type = String(el.getAttribute ? (el.getAttribute('type') || el.type || '') : (el.type || '')).toLowerCase();
        var key = controlKey(el);

        if (type === 'radio') {
          var gname = el.name || key || label;
          if (seenRadio[gname]) return;
          seenRadio[gname] = true;
          var group = Array.prototype.slice.call(
            dd.querySelectorAll('input[type="radio"][name="' + String(gname).replace(/"/g, '') + '"]')
          );
          if (!group.length) group = [el];
          var checked = null;
          var opts = group.map(function (r) {
            var v = r.value != null ? String(r.value) : '';
            var c = !!r.checked;
            if (c) checked = v;
            return { value: v, checked: c };
          });
          fields[gname] = { k: 'radio', label: label, name: gname, value: checked, options: opts };
          return;
        }

        if (tag === 'select') {
          if (!key) { skipped.push({ key: null, label: label, reason: 'select without id/name' }); return; }
          var s2 = false;
          try { s2 = !!(el.classList && el.classList.contains('select2-hidden-accessible')); } catch (_) {}
          var text = selectedOptionText(el);
          var rendered = s2 ? select2Text(el) : null;
          fields[key] = {
            k: 'select', label: label, value: el.value != null ? String(el.value) : '',
            text: rendered || text, select2: s2, options: optionSample(el, 20)
          };
          return;
        }

        if (tag === 'textarea') {
          if (!key) { skipped.push({ key: null, label: label, reason: 'textarea without id/name' }); return; }
          if (isReadOnly(el)) { skipped.push({ key: key, label: label, reason: 'readonly' }); return; }
          fields[key] = { k: 'textarea', label: label, value: el.value != null ? String(el.value) : '' };
          return;
        }

        // input (text / number / checkbox-as-input / document picker)
        if (type === 'checkbox') {
          if (!key) return;
          fields[key] = { k: 'check', label: label, checked: !!el.checked };
          return;
        }
        if (!key) { skipped.push({ key: null, label: label, reason: 'input without id/name' }); return; }
        if (isReadOnly(el)) { skipped.push({ key: key, label: label, reason: 'readonly' }); return; }
        var isDoc = /txtDocument/i.test(key) || /thumbnail/i.test(label);
        fields[key] = {
          k: isDoc ? 'document' : 'text',
          label: label, value: el.value != null ? String(el.value) : ''
        };
      } catch (_) {}
    });
  }

  function extractProperties() {
    var dl = findPropsDL();
    if (!dl) return { label: 'Page properties', fields: {}, skipped: [], count: 0, error: 'properties dl not found' };
    var fields = {};
    var skipped = [];
    var dts = [];
    try { dts = Array.prototype.slice.call(dl.querySelectorAll(':scope > dt')); } catch (_) {}
    if (!dts.length) {
      try { dts = Array.prototype.slice.call(dl.querySelectorAll('dt')); } catch (_) {}
    }
    dts.forEach(function (dt) {
      var dd = null;
      try {
        var n = dt.nextElementSibling;
        while (n && n.tagName !== 'DD') {
          if (n.tagName === 'DT') break;
          n = n.nextElementSibling;
        }
        if (n && n.tagName === 'DD') dd = n;
      } catch (_) {}
      if (!dd) { skipped.push({ key: null, label: norm(dt.textContent).slice(0, 120), reason: 'no dd' }); return; }
      extractPair(dt, dd, fields, skipped);
    });
    return { label: 'Page properties', fields: fields, skipped: skipped, count: Object.keys(fields).length };
  }

  function extractAll() {
    var props = extractProperties();
    var snap = {
      version: VERSION, scope: SCOPE, url: '', projectId: projectId(),
      extractedAt: new Date().toISOString(),
      properties: props,
      modules: { meta: [], data: {} },
      counts: { props: props.count || 0, skipped: (props.skipped || []).length, modules: 0 }
    };
    try { snap.url = window.location.href; } catch (_) {}
    return snap;
  }

  // ---------- inject (v0.7.1) ----------

  function findControl(key) {
    if (!key) return null;
    try {
      var el = document.getElementById(key);
      if (el) return el;
      var byName = document.getElementsByName(key);
      if (byName && byName.length) return byName[0];
    } catch (_) {}
    return null;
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
    // Keep Select2's visible label in sync (same trick as Q4Cloner.triggerChange).
    try {
      if (el.tagName === 'SELECT' && el.classList.contains('select2-hidden-accessible')) {
        var span = document.getElementById('select2-' + el.id + '-container');
        if (span && el.selectedIndex >= 0) {
          var opt = el.options[el.selectedIndex];
          span.textContent = opt.text;
          span.title = opt.text;
        }
      }
    } catch (_) {}
  }

  function highlight(el) {
    if (!el || !el.classList) return;
    try {
      el.classList.add('q4-cloner-highlight');
      setTimeout(function () { try { el.classList.remove('q4-cloner-highlight'); } catch (_) {} }, 1500);
    } catch (_) {}
  }

  function readControl(key, kind) {
    var el = findControl(key);
    if (!el) return { present: false };
    try {
      if (kind === 'radio') {
        var group = document.getElementsByName(key);
        var checked = null;
        for (var i = 0; i < group.length; i++) if (group[i].checked) checked = group[i].value;
        return { present: true, value: checked };
      }
      if (el.tagName === 'SELECT') {
        var t = selectedOptionText(el);
        var r = null;
        try { if (el.classList.contains('select2-hidden-accessible')) r = select2Text(el); } catch (_) {}
        return { present: true, value: el.value, text: r || t };
      }
      if (el.type === 'checkbox') return { present: true, value: !!el.checked };
      return { present: true, value: el.value };
    } catch (_) { return { present: true, value: null }; }
  }

  /**
   * Inject page properties. Matching: id/name first, no label fallback
   * (keys ARE the ids, unlike module grid-lists). Returns
   * { applied, missed:[{panel:'properties',id,kind,label,wanted,got,reason}] }.
   */
  function injectProperties(snapshot) {
    var fields = (snapshot && snapshot.properties && snapshot.properties.fields) || {};
    var keys = Object.keys(fields);
    var applied = 0, missed = [], okKeys = [];
    function recordMissed(id, kind, label, wanted, got, reason) {
      missed.push({ panel: 'properties', id: id || null, kind: kind || 'other', label: label || id || 'field', wanted: wanted == null ? null : String(wanted), got: got == null ? null : String(got), reason: reason || '' });
    }
    keys.forEach(function (key) {
      var f = fields[key];
      if (!f || !f.k) { recordMissed(key, 'other', key, null, null, 'unknown shape'); return; }
      var label = f.label || key;
      if (f.k === 'text' || f.k === 'document' || f.k === 'textarea') {
        var el = findControl(key);
        if (!el) { recordMissed(key, f.k, label, f.value, null, 'control not in destination'); return; }
        if (isReadOnly(el)) { recordMissed(key, f.k, label, f.value, readControl(key).value, 'readonly in destination'); return; }
        setNativeValue(el, f.value == null ? '' : String(f.value));
        highlight(el);
        applied++;
        okKeys.push(key);
      } else if (f.k === 'select') {
        var sel = findControl(key);
        if (!sel || sel.tagName !== 'SELECT') { recordMissed(key, 'select', label, f.text || f.value, null, 'control not in destination'); return; }
        if (sel.disabled) { recordMissed(key, 'select', label, f.text || f.value, selectedOptionText(sel), 'disabled in destination'); return; }
        var prev = sel.value;
        var matched = null;
        try {
          matched = Array.prototype.slice.call(sel.options).filter(function (o) { return o.value === f.value; })[0] || null;
          if (!matched && f.text) {
            matched = Array.prototype.slice.call(sel.options).filter(function (o) { return norm(o.text) === norm(f.text); })[0] || null;
          }
        } catch (_) {}
        if (matched) sel.value = matched.value;
        else if (f.value !== undefined) sel.value = f.value;
        if (sel.selectedIndex === -1 || (matched && sel.value !== matched.value)) {
          try { sel.value = prev; } catch (_) {}
          recordMissed(key, 'select', label, f.text || f.value, selectedOptionText(sel), 'option not available in destination');
        } else {
          setNativeValue(sel, sel.value);
          highlight(sel);
          applied++;
          okKeys.push(key);
        }
      } else if (f.k === 'radio') {
        var group = document.getElementsByName(f.name || key);
        if (!group || !group.length) { recordMissed(key, 'radio', label, f.value, null, 'control not in destination'); return; }
        var target = null;
        for (var i = 0; i < group.length; i++) {
          if (String(group[i].value) === String(f.value)) { target = group[i]; break; }
        }
        if (!target) { recordMissed(key, 'radio', label, f.value, readControl(f.name || key, 'radio').value, 'option not available in destination'); return; }
        if (!target.checked) {
          try { target.click(); } catch (_) { target.checked = true; }
          target.dispatchEvent(new Event('change', { bubbles: true }));
        }
        highlight(target.parentElement || target);
        applied++;
        okKeys.push(key);
      } else if (f.k === 'check') {
        var chk = findControl(key);
        if (!chk) { recordMissed(key, 'check', label, String(!!f.checked), null, 'control not in destination'); return; }
        chk.checked = !!f.checked;
        chk.dispatchEvent(new Event('change', { bubbles: true }));
        highlight(chk.parentElement || chk);
        applied++;
        okKeys.push(key);
      } else {
        recordMissed(key, f.k, label, null, null, 'unsupported (' + f.k + ')');
      }
    });
    // Post-paste verification: re-read everything that reported ok.
    okKeys.forEach(function (key) {
      var f = fields[key];
      var cur = readControl(key, f.k);
      if (!cur.present) {
        recordMissed(key, f.k, f.label || key, f.value != null ? f.value : f.text, null, 'missing after paste (verify)');
        return;
      }
      if (f.k === 'select') {
        if (f.text && norm(cur.text) !== norm(f.text)) {
          recordMissed(key, 'select', f.label || key, f.text, cur.text, 'value did not stick (verify)');
        }
      } else if (f.k === 'radio') {
        if (String(cur.value) !== String(f.value)) {
          recordMissed(key, 'radio', f.label || key, f.value, cur.value, 'value did not stick (verify)');
        }
      } else if (f.k === 'check') {
        if (!!cur.value !== !!f.checked) {
          recordMissed(key, 'check', f.label || key, String(!!f.checked), String(!!cur.value), 'value did not stick (verify)');
        }
      } else if (String(cur.value) !== String(f.value == null ? '' : f.value)) {
        recordMissed(key, f.k, f.label || key, f.value, cur.value, 'reverted after paste (verify)');
      }
    });
    return { applied: applied, missed: missed };
  }

  /**
   * Combined inject honoring the {props, modules} selection (both true by
   * default). Modules crawl lands in 0.7.4+; until then a modules:true
   * selection yields an informational skip, never a silent no-op.
   */
  function injectAll(snapshot, selection) {
    var sel = selection || { props: true, modules: true };
    var out = { applied: 0, missed: [], modulesPending: false };
    if (sel.props !== false) {
      var r = injectProperties(snapshot);
      out.applied += r.applied;
      r.missed.forEach(function (m) { out.missed.push(m); });
    }
    if (sel.modules !== false) {
      out.modulesPending = true;
      out.missed.push({ panel: 'modules', id: null, kind: 'panel', label: 'Modules', wanted: null, got: null, reason: 'modules paste lands in 0.7.5 — copy shells manually for now' });
    }
    return out;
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

  function defaultSelection() { return { props: true, modules: true }; }

  function getSelection() {
    return getStore('q4_page_selection').then(function (sel) {
      if (sel && typeof sel === 'object') {
        return {
          props: sel.props !== false,
          modules: sel.modules !== false
        };
      }
      return defaultSelection();
    });
  }

  if (typeof window !== 'undefined') {
    window.Q4Page = {
      VERSION: VERSION,
      DL_SELECTORS: DL_SELECTORS,
      isPageEditPage: isPageEditPage,
      findPropsDL: findPropsDL,
      extractProperties: extractProperties,
      extractAll: extractAll,
      injectProperties: injectProperties,
      injectAll: injectAll,
      getSelection: getSelection,
      setSelection: function (sel) { return setStore('q4_page_selection', sel); },
      defaultSelection: defaultSelection,
      getSnapshot: function () { return getStore('q4_page_snapshot'); },
      setSnapshot: function (snap) { return setStore('q4_page_snapshot', snap); }
    };
  }

  // Export pure helpers for node-based fixture tests.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { VERSION: VERSION, SCOPE: SCOPE, DL_SELECTORS: DL_SELECTORS, norm: norm };
  }
})();
