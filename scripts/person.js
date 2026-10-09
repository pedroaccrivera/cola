/**
 * Cola - Person cloner (v0.12.0)
 * Runs in the content-script isolated world. Handles the Legacy CMS
 * Person editor (Person List -> Person Edit), whose fields live in:
 *   #_ctrl0_ctl19_divContent .form-container > dl
 * (fixtures: -sources/person-list.html, -sources/person.html).
 *
 * Storage keys (separate from module / branding / page clipboards):
 *   q4_person_snapshot - last copied person snapshot
 *
 * Snapshot shape:
 *   { version, scope:'person', url, projectId, department, extractedAt,
 *     name, fields:{ <key>: field }, images:[imageSlot], editor:{html},
 *     counts:{ fields, skipped, images } }
 * Field shapes:
 *   { k:'text'|'textarea'|'select'|'checkbox', label, value, text?, options? }
 * Image slots (Photo / Thumbnail / High Resolution / Low Resolution):
 *   { slot, control, cmsPath, absUrl, previewSrc, filename, bytes, status }
 * Image source priority per slot:
 *   1. hidden input txtImage value (canonical, used for paste)
 *   2. .titlePath > .thumbnail-path span (title attr, then text)
 *   3. img.thumbnail src (preview only, never used as paste value)
 */

(function () {
  if (typeof window !== 'undefined' && window.Q4Person) return;

  var SCOPE = 'person';
  var VERSION = '0.12.3';

  var IMAGE_SLOTS = [
    { slot: 'photo', control: 'UCPhotoPath', label: 'Photo', panel: 'panelPhoto' },
    { slot: 'thumbnail', control: 'UCThumbnailPath', label: 'Thumbnail', panel: 'panelThumbnail' },
    { slot: 'highres', control: 'UCHighResolutionPhotoPath', label: 'High Resolution', panel: 'panelHighResolution' },
    { slot: 'lowres', control: 'UCLowResolutionPhotoPath', label: 'Low Resolution', panel: 'panelLowResolution' }
  ];

  // Text/select fields collected by id suffix (the _ctrl0_ctlNN_ prefix varies).
  // NOTE: Bucket (_TxtBucket) is intentionally NEVER copied — it is a
  // per-item value and the destination keeps its own. Do not re-add it here.
  var FIELD_DEFS = [
    { key: 'department', suffix: '_ddlDepartment', k: 'select', label: 'Department' },
    { key: 'prefix', suffix: '_ddlPrefix', k: 'select', label: 'Prefix' },
    { key: 'firstName', suffix: '_txtFirstName', k: 'text', label: 'First Name' },
    { key: 'middleName', suffix: '_txtMiddleName', k: 'text', label: 'Middle Name' },
    { key: 'lastName', suffix: '_txtLastName', k: 'text', label: 'Last Name' },
    { key: 'suffix', suffix: '_txtSuffix', k: 'text', label: 'Suffix' },
    { key: 'title', suffix: '_txtTitle', k: 'text', label: 'Title' },
    { key: 'quote', suffix: '_txtQuote', k: 'text', label: 'Quote' },
    { key: 'description', suffix: '_txtDescription', k: 'textarea', label: 'Description' },
    { key: 'careerHighlight', suffix: '_txtCareerHighlight', k: 'textarea', label: 'Career Highlights' },
    { key: 'tags', suffix: '_txtTags', k: 'text', label: 'Tags' },
    { key: 'rank', suffix: '_txtRank', k: 'text', label: 'Rank' },
    { key: 'active', suffix: '_chkActive', k: 'checkbox', label: 'Active' },
    { key: 'comments', suffix: '_txtComments', k: 'textarea', label: 'Comments' }
  ];

  function norm(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ');
  }

  function projectId() {
    try {
      var hostname = window.location.hostname || '';
      var m = hostname.match(/^([^.]+)\.s4\.q4web\.com$/i);
      return m ? m[1] : (hostname ? hostname.split('.')[0] : '');
    } catch (_) { return ''; }
  }

  function isPersonEditPage() {
    try {
      if (typeof document === 'undefined') return false;
      if (document.querySelector('input[id$="_txtFirstName"]') &&
          document.querySelector('div[id*="UCPhotoPath_MainPanel"], div[id*="UCThumbnailPath_MainPanel"]')) {
        return true;
      }
      // Fallback: any person field inside the person form container.
      return !!document.querySelector('input[id$="_txtLastName"]');
    } catch (_) { return false; }
  }

  function isPersonListPage() {
    try {
      return !!document.querySelector('table[id*="UCPersons_dataGrid"], input[id*="UCPersons_txtSelectedWorkflowIds"]');
    } catch (_) { return false; }
  }

  function findFieldEl(suffix) {
    try {
      return document.querySelector('[id$="' + suffix + '"]');
    } catch (_) { return null; }
  }

  function selectOptions(select) {
    var out = [];
    try {
      for (var i = 0; i < select.options.length; i++) {
        out.push({ value: select.options[i].value, text: norm(select.options[i].text) });
      }
    } catch (_) {}
    return out;
  }

  function extractFields() {
    var fields = {};
    var skipped = [];
    FIELD_DEFS.forEach(function (def) {
      var el = findFieldEl(def.suffix);
      if (!el) {
        skipped.push({ key: def.key, label: def.label, reason: 'not found on page' });
        return;
      }
      if (def.k === 'select') {
        var idx = el.selectedIndex;
        var opt = idx >= 0 && el.options[idx] ? el.options[idx] : null;
        fields[def.key] = {
          k: 'select', label: def.label, id: el.id || null,
          value: el.value != null ? el.value : '',
          text: opt ? norm(opt.text) : '',
          options: selectOptions(el)
        };
      } else if (def.k === 'checkbox') {
        fields[def.key] = { k: 'checkbox', label: def.label, id: el.id || null, value: !!el.checked };
      } else if (def.k === 'textarea') {
        fields[def.key] = { k: 'textarea', label: def.label, id: el.id || null, value: el.value != null ? el.value : '' };
      } else {
        fields[def.key] = { k: 'text', label: def.label, id: el.id || null, value: el.value != null ? el.value : '' };
      }
    });
    return { fields: fields, skipped: skipped };
  }

  function resolveAbsUrl(cmsPath) {
    if (!cmsPath) return '';
    try {
      if (/^https?:\/\//i.test(cmsPath)) return cmsPath;
      // CMS virtual paths (files/...) are rooted at the site origin, NOT at
      // the /admin/ editor URL (resolving against the page would wrongly
      // inject /admin/ between the host and /files).
      var base = (window.location.origin || '') + '/';
      return new URL(cmsPath.replace(/^\/+/, ''), base).toString();
    } catch (_) { return ''; }
  }

  /**
   * Page-relative resolution of the same path (yields .../admin/files/...
   * from the editor URL). The server redirects some of these to the real
   * file, so it is worth trying as a fallback candidate.
   */
  function pageRelativeUrl(cmsPath) {
    if (!cmsPath) return '';
    try {
      if (/^https?:\/\//i.test(cmsPath)) return cmsPath;
      return new URL(cmsPath, window.location.href).toString();
    } catch (_) { return ''; }
  }

  /**
   * True when the bytes are an HTML page rather than an image. Catches
   * expired-session login pages served as HTTP 200 (content sniffing
   * backs up a missing or lying content-type header).
   */
  function looksLikeHtml(buf, contentType) {
    try {
      if (/text\/html/i.test(String(contentType || ''))) return true;
      var bytes = new Uint8Array(buf || []);
      var n = Math.min(bytes.length, 512);
      var head = '';
      for (var i = 0; i < n; i++) head += String.fromCharCode(bytes[i]);
      head = head.replace(/^\s+/, '');
      if (head.charAt(0) !== '<') return false;
      return /^<\s*(!doctype|html|head|body)/i.test(head);
    } catch (_) { return false; }
  }

  function shortUrl(u) {
    try {
      var s = String(u || '');
      return s.length > 110 ? s.slice(0, 110) + '…' : s;
    } catch (_) { return ''; }
  }

  function basenameOf(path) {
    try {
      var clean = String(path || '').split('?')[0].split('#')[0];
      var parts = clean.split('/');
      return parts[parts.length - 1] || 'image';
    } catch (_) { return 'image'; }
  }

  function sanitizeFileName(name) {
    return String(name || 'image').replace(/[^a-z0-9._-]+/gi, '_').slice(0, 120) || 'image';
  }

  /**
   * Collect one image slot. Priority: hidden txtImage value >
   * .titlePath > .thumbnail-path (title, then text) > img preview (display only).
   */
  function collectImageSlot(def) {
    var panel = null;
    try {
      panel = document.querySelector('div[id*="' + def.panel + '"], div[id*="' + def.control + '_MainPanel"]');
    } catch (_) { panel = null; }
    var scope = panel || document;
    var hidden = null;
    var span = null;
    var img = null;
    try {
      hidden = scope.querySelector('input[id$="' + def.control + '$txtImage"], input[id*="' + def.control + '"][id*="txtImage"]')
        || document.querySelector('input[id*="' + def.control + '"][id*="txtImage"]');
    } catch (_) {}
    try {
      span = scope.querySelector('.titlePath > .thumbnail-path')
        || document.querySelector('div[id*="' + def.control + '"] .thumbnail-path');
    } catch (_) {}
    try {
      img = scope.querySelector('img.thumbnail')
        || document.querySelector('div[id*="' + def.control + '"] img');
    } catch (_) {}

    var hiddenVal = hidden && hidden.value != null ? norm(hidden.value) : '';
    var spanTitle = span && span.getAttribute ? norm(span.getAttribute('title')) : '';
    var spanText = span ? norm(span.textContent) : '';
    var cmsPath = hiddenVal || spanTitle || spanText || '';
    var previewSrc = '';
    try {
      if (img && img.getAttribute('src')) {
        previewSrc = new URL(img.getAttribute('src'), window.location.href).toString();
      }
    } catch (_) {}

    var base = basenameOf(cmsPath) !== 'image' ? basenameOf(cmsPath) : (previewSrc ? basenameOf(previewSrc) : 'image');
    var filename = sanitizeFileName(def.slot + '-' + base);
    return {
      slot: def.slot,
      label: def.label,
      control: def.control,
      cmsPath: cmsPath,
      absUrl: resolveAbsUrl(cmsPath),
      previewSrc: previewSrc,
      filename: filename,
      displayPath: spanText || spanTitle || hiddenVal || '',
      source: hiddenVal ? 'hidden' : (spanTitle || spanText ? 'thumbnail-path' : (previewSrc ? 'preview' : 'none')),
      bytes: 0,
      status: cmsPath ? 'pending' : 'empty'
    };
  }

  function extractEditorHtml() {
    try {
      var iframe = document.querySelector('iframe[id*="RADeditor"][id*="contentIframe"], iframe[id*="RADeditor"]');
      if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        var html = iframe.contentDocument.body.innerHTML || '';
        if (norm(html)) return html;
      }
    } catch (_) {}
    try {
      var hidden = document.querySelector('textarea[id*="RADeditorContentHiddenTextarea"]');
      if (hidden && norm(hidden.value)) return hidden.value;
    } catch (_) {}
    return '';
  }

  function parseItemId(url) {
    try {
      var u = new URL(url || window.location.href, window.location.href);
      // CMS mixes ItemID/ItemId casing.
      return u.searchParams.get('ItemID') || u.searchParams.get('ItemId') ||
             u.searchParams.get('itemId') || u.searchParams.get('itemid');
    } catch (_) {
      try {
        var m = String(url || window.location.href).match(/ItemID=([0-9a-f-]+)/i);
        return m ? m[1] : null;
      } catch (_) { return null; }
    }
  }

  /** Current department from the list filter (.ListFilter.page-filter). */
  function listDepartment() {
    try {
      var sel = document.querySelector('.ListFilter.page-filter select[id$="_ddlDepartment"]')
        || document.querySelector('select[id$="_ddlDepartment"]');
      if (!sel) return { value: '', text: '' };
      var idx = sel.selectedIndex;
      var opt = idx >= 0 && sel.options[idx] ? sel.options[idx] : null;
      return { value: sel.value || '', text: opt ? norm(opt.text) : '' };
    } catch (_) { return { value: '', text: '' }; }
  }

  function extractList() {
    var rows = [];
    try {
      var table = document.querySelector('table[id*="UCPersons_dataGrid"]');
      if (!table) return { rows: rows, count: 0, department: listDepartment() };
      var links = table.querySelectorAll('a[id*="linkEdit"][href*="ItemID="], a[href*="ItemID="]');
      var seen = {};
      links.forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var itemId = parseItemId(href);
        if (!itemId) return;
        if (seen[itemId]) return;
        seen[itemId] = true;
        var name = '';
        try {
          var tr = a.closest ? a.closest('tr') : null;
          if (tr && tr.cells && tr.cells.length > 1) name = norm(tr.cells[1].textContent);
        } catch (_) {}
        if (!name) name = norm(a.textContent) || itemId.slice(0, 8);
        rows.push({ itemId: itemId, name: name, href: href });
      });
    } catch (_) {}
    return { rows: rows, count: rows.length, department: listDepartment() };
  }

  async function extractAll() {
    if (!isPersonEditPage()) throw new Error('This is not a Person editor. Open a Person in the CMS and try again.');
    var parts = extractFields();
    var images = IMAGE_SLOTS.map(collectImageSlot);
    var editorHtml = extractEditorHtml();
    var dept = parts.fields.department || null;
    var first = parts.fields.firstName ? norm(parts.fields.firstName.value) : '';
    var last = parts.fields.lastName ? norm(parts.fields.lastName.value) : '';
    var snap = {
      version: VERSION,
      scope: SCOPE,
      url: String(window.location.href || ''),
      projectId: projectId(),
      department: dept ? { value: dept.value, text: dept.text } : null,
      name: norm(first + ' ' + last) || '(Unnamed person)',
      extractedAt: new Date().toISOString(),
      fields: parts.fields,
      skipped: parts.skipped,
      images: images,
      editor: { html: editorHtml },
      counts: {
        fields: Object.keys(parts.fields).length,
        skipped: parts.skipped.length,
        images: images.filter(function (im) { return im.cmsPath; }).length
      }
    };
    return snap;
  }

  // ---------- storage ----------

  function storageGet(key) {
    return new Promise(function (resolve) {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get([key], function (res) { resolve(res ? res[key] : null); });
          return;
        }
      } catch (_) {}
      try {
        var v = localStorage.getItem(key);
        resolve(v ? JSON.parse(v) : null);
      } catch (_) { resolve(null); }
    });
  }

  function storageSet(key, value) {
    return new Promise(function (resolve) {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          var o = {};
          o[key] = value;
          chrome.storage.local.set(o, function () { resolve(true); });
          return;
        }
      } catch (_) {}
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
      resolve(true);
    });
  }

  // ---------- paste (text fields only; images need manual re-upload) ----------

  function fireChange(el) {
    if (!el) return;
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {}
    try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (_) {}
    try {
      if (el.tagName === 'SELECT' && el.classList.contains('select2-hidden-accessible')) {
        var span = document.getElementById('select2-' + el.id + '-container');
        if (span && el.selectedIndex >= 0 && el.options[el.selectedIndex]) {
          span.textContent = el.options[el.selectedIndex].text;
          span.title = el.options[el.selectedIndex].text;
        }
      }
    } catch (_) {}
    try {
      if (typeof window !== 'undefined' && window.jQuery) window.jQuery(el).trigger('change');
    } catch (_) {}
  }

  function setSelectByValueOrText(el, field) {
    var opts = el.options || [];
    var i;
    if (field.value != null && field.value !== '') {
      for (i = 0; i < opts.length; i++) {
        if (opts[i].value === field.value) { el.selectedIndex = i; fireChange(el); return true; }
      }
    }
    if (field.text) {
      for (i = 0; i < opts.length; i++) {
        if (norm(opts[i].text).toLowerCase() === norm(field.text).toLowerCase()) {
          el.selectedIndex = i; fireChange(el); return true;
        }
      }
    }
    return false;
  }

  async function injectAll(snap) {
    if (!isPersonEditPage()) throw new Error('This is not a Person editor. Open the destination Person in the CMS and try again.');
    if (!snap || snap.scope !== SCOPE || !snap.fields) throw new Error('No person snapshot. Copy a person first.');
    var applied = 0;
    var missed = [];
    Object.keys(snap.fields).forEach(function (key) {
      // Bucket is never pasted (not even from snapshots copied before the
      // exclusion): the destination keeps its own value. Skip silently.
      if (key === 'bucket') return;
      var f = snap.fields[key];
      var def = null;
      for (var i = 0; i < FIELD_DEFS.length; i++) {
        if (FIELD_DEFS[i].key === key) { def = FIELD_DEFS[i]; break; }
      }
      if (!def) return;
      var el = findFieldEl(def.suffix);
      if (!el) { missed.push({ key: key, label: f.label || key, reason: 'not found on destination page' }); return; }
      try {
        if (el.disabled || el.readOnly) { missed.push({ key: key, label: f.label || key, reason: 'read-only on destination' }); return; }
        if (f.k === 'select' && el.tagName === 'SELECT') {
          if (setSelectByValueOrText(el, f)) applied++;
          else missed.push({ key: key, label: f.label || key, wanted: f.text || f.value, reason: 'option not available' });
        } else if (f.k === 'checkbox' && el.type === 'checkbox') {
          var want = !!f.value;
          if (el.checked !== want) { el.click(); }
          if (el.checked !== want) el.checked = want;
          fireChange(el);
          applied++;
        } else if ('value' in el) {
          el.value = f.value != null ? f.value : '';
          fireChange(el);
          applied++;
        } else {
          missed.push({ key: key, label: f.label || key, reason: 'unsupported control' });
        }
      } catch (e) {
        missed.push({ key: key, label: f.label || key, reason: String((e && e.message) || e) });
      }
    });
    // Biography editor (best effort; never fails the paste).
    var editorNote = null;
    try {
      if (snap.editor && norm(snap.editor.html)) {
        var done = injectEditorHtml(snap.editor.html);
        if (!done) editorNote = 'editor not applied (RadEditor not ready)';
      }
    } catch (e) {
      editorNote = String((e && e.message) || e);
    }
    // Images always need a manual re-upload in the destination CMS.
    (snap.images || []).forEach(function (im) {
      if (im && im.cmsPath) {
        missed.push({
          key: 'image:' + im.slot, label: im.label || im.slot,
          wanted: im.cmsPath, reason: 're-upload manually from the ZIP, then re-select in the CMS'
        });
      }
    });
    var report = { at: new Date().toISOString(), projectId: snap.projectId || '', applied: applied, missed: missed, editorNote: editorNote };
    try {
      snap.lastPaste = report;
      await storageSet('q4_person_snapshot', snap);
    } catch (_) {}
    return { success: true, appliedCount: applied, missedProps: missed, editorNote: editorNote };
  }

  function injectEditorHtml(html) {
    try {
      var iframe = document.querySelector('iframe[id*="RADeditor"][id*="contentIframe"], iframe[id*="RADeditor"]');
      if (iframe && iframe.contentDocument && iframe.contentDocument.body) {
        iframe.contentDocument.body.innerHTML = html;
        try {
          var hidden = document.querySelector('textarea[id*="RADeditorContentHiddenTextarea"]');
          if (hidden) hidden.value = html;
        } catch (_) {}
        return true;
      }
      var hiddenOnly = document.querySelector('textarea[id*="RADeditorContentHiddenTextarea"]');
      if (hiddenOnly) { hiddenOnly.value = html; fireChange(hiddenOnly); return true; }
    } catch (_) {}
    return false;
  }

  // ---------- image download (uses CMS session cookies) ----------

  function bufToBase64(buf) {
    var bytes = new Uint8Array(buf);
    var chunk = 8192;
    var bin = '';
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function guessExt(name, contentType) {
    var n = String(name || '').toLowerCase();
    if (/\.(png|jpe?g|gif|webp|svg|bmp)(\?|$)/.test(n)) {
      var m = n.match(/\.(png|jpe?g|gif|webp|svg|bmp)/);
      return '.' + m[1].replace('jpeg', 'jpg');
    }
    var ct = String(contentType || '').toLowerCase();
    if (ct.indexOf('png') >= 0) return '.png';
    if (ct.indexOf('jpeg') >= 0 || ct.indexOf('jpg') >= 0) return '.jpg';
    if (ct.indexOf('gif') >= 0) return '.gif';
    if (ct.indexOf('webp') >= 0) return '.webp';
    if (ct.indexOf('svg') >= 0) return '.svg';
    return '';
  }

  async function downloadImages(snap, onProgress) {
    var images = (snap && snap.images) || [];
    var seen = {};
    var out = [];
    for (var i = 0; i < images.length; i++) {
      var im = images[i];
      var entry = {
        slot: im.slot, label: im.label, control: im.control,
        cmsPath: im.cmsPath, absUrl: im.absUrl, previewSrc: im.previewSrc,
        filename: im.filename, displayPath: im.displayPath, source: im.source,
        base64: null, contentType: '', bytes: 0, status: im.status || 'pending', error: null
      };
      if (!im.cmsPath) { entry.status = 'empty'; out.push(entry); continue; }
      if (seen[im.cmsPath]) {
        var first = null;
        for (var k = 0; k < out.length; k++) {
          if (out[k].cmsPath === im.cmsPath && out[k].base64) { first = out[k]; break; }
        }
        if (first) {
          entry.base64 = first.base64;
          entry.contentType = first.contentType;
          entry.bytes = first.bytes;
          entry.filename = first.filename;
          entry.status = 'duplicate';
          out.push(entry);
          continue;
        }
      }
      seen[im.cmsPath] = true;
      // Candidate order matters: site-root resolution first (the correct
      // final URL, e.g. https://host/files/...), then the page-relative
      // variant (.../admin/files/..., which the server may redirect to the
      // real file), then the on-page preview as a last resort.
      var urls = [];
      [im.absUrl, pageRelativeUrl(im.cmsPath), im.previewSrc].forEach(function (u) {
        if (u && urls.indexOf(u) < 0) urls.push(u);
      });
      var ok = false;
      for (var u = 0; u < urls.length; u++) {
        try {
          if (onProgress) { try { onProgress(im.slot, u); } catch (_) {} }
          // redirect:'follow' is explicit: the CMS answers some file URLs
          // with a redirect chain (e.g. adding/stripping /admin/) that must
          // be followed to the final bytes. res.url records where we landed.
          var res = await fetch(urls[u], { credentials: 'include', redirect: 'follow' });
          if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + shortUrl(urls[u]));
          var ct = '';
          try { ct = res.headers.get('content-type') || ''; } catch (_) {}
          var buf = await res.arrayBuffer();
          if (!buf || !buf.byteLength) throw new Error('Empty response from ' + shortUrl(urls[u]));
          if (looksLikeHtml(buf, ct)) throw new Error('Unexpected HTML page (login/redirect?) from ' + shortUrl(urls[u]));
          entry.base64 = bufToBase64(buf);
          entry.contentType = ct;
          entry.bytes = buf.byteLength;
          try { entry.finalUrl = (res.url && res.url !== urls[u]) ? res.url : urls[u]; }
          catch (_) { entry.finalUrl = urls[u]; }
          entry.status = 'downloaded';
          if (!/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(entry.filename)) {
            entry.filename = sanitizeFileName(entry.filename + guessExt(entry.filename, ct));
          }
          ok = true;
          break;
        } catch (e) {
          entry.error = 'Tried ' + (u + 1) + '/' + urls.length + ' URLs, last error: ' + String((e && e.message) || e);
        }
      }
      if (!ok && entry.status !== 'downloaded') entry.status = 'failed';
      out.push(entry);
    }
    return out;
  }

  // ---------- minimal stored ZIP writer (no dependency) ----------

  function crc32(bytes) {
    var table = crc32._t;
    if (!table) {
      table = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var kk = 0; kk < 8; kk++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        table[n] = c >>> 0;
      }
      crc32._t = table;
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function strToBytes(s) {
    try { return new TextEncoder().encode(s); }
    catch (_) {
      var esc = unescape(encodeURIComponent(s));
      var a = new Uint8Array(esc.length);
      for (var i = 0; i < esc.length; i++) a[i] = esc.charCodeAt(i) & 0xFF;
      return a;
    }
  }

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i) & 0xFF;
    return a;
  }

  function dosTime(date) {
    var d = date || new Date();
    var time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
    var day = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time: time, date: day };
  }

  function buildZip(files) {
    // files: [{ name, data: Uint8Array }]. Stored (no compression) so PNG/JPG stay intact.
    var enc = dosTime(new Date());
    var chunks = [];
    var central = [];
    var offset = 0;
    function w16(v) { return new Uint8Array([v & 0xFF, (v >>> 8) & 0xFF]); }
    function w32(v) { return new Uint8Array([v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]); }
    function push(arr, u8) { arr.push(u8); }
    files.forEach(function (f) {
      var nameBytes = strToBytes(f.name);
      var crc = crc32(f.data);
      var lh = [];
      push(lh, w32(0x04034b50));
      push(lh, w16(20));
      push(lh, w16(0x0800)); // UTF-8
      push(lh, w16(0)); // stored
      push(lh, w16(enc.time));
      push(lh, w16(enc.date));
      push(lh, w32(crc));
      push(lh, w32(f.data.length));
      push(lh, w32(f.data.length));
      push(lh, w16(nameBytes.length));
      push(lh, w16(0));
      var headerLen = 30 + nameBytes.length;
      central.push({ nameBytes: nameBytes, crc: crc, size: f.data.length, offset: offset });
      chunks.push.apply(chunks, lh);
      chunks.push(nameBytes);
      chunks.push(f.data);
      offset += headerLen + f.data.length;
    });
    var centralStart = offset;
    var centralSize = 0;
    central.forEach(function (c) {
      var parts = [];
      parts.push(w32(0x02014b50));
      parts.push(w16(20));
      parts.push(w16(20));
      parts.push(w16(0x0800));
      parts.push(w16(0));
      parts.push(w16(enc.time));
      parts.push(w16(enc.date));
      parts.push(w32(c.crc));
      parts.push(w32(c.size));
      parts.push(w32(c.size));
      parts.push(w16(c.nameBytes.length));
      var extraLen = 0, commentLen = 0, disk = 0, iattr = 0, eattr = 0, localOff = c.offset;
      parts.push(w16(extraLen));
      parts.push(w16(commentLen));
      parts.push(w16(disk));
      parts.push(w16(iattr));
      parts.push(w32(eattr));
      parts.push(w32(localOff));
      var rec = [];
      parts.forEach(function (p) { rec.push(p); });
      rec.push(c.nameBytes);
      var flat = concat(rec);
      chunks.push(flat);
      centralSize += flat.length;
      offset += flat.length;
    });
    var end = [];
    end.push(w32(0x06054b50));
    end.push(w16(0));
    end.push(w16(0));
    end.push(w16(central.length));
    end.push(w16(central.length));
    end.push(w32(centralSize));
    end.push(w32(centralStart));
    end.push(w16(0));
    chunks.push(concat(end));
    return concat(chunks);
  }

  function concat(arrays) {
    var total = 0;
    arrays.forEach(function (a) { total += a.length; });
    var out = new Uint8Array(total);
    var p = 0;
    arrays.forEach(function (a) { out.set(a, p); p += a.length; });
    return out;
  }

  function zipToBase64(u8) {
    var chunk = 8192;
    var bin = '';
    for (var i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function slugify(s) {
    return String(s || 'person').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'person';
  }

  /** Download entry without the base64 payload (for JSON/manifest/debugging). */
  function stripDownload(d) {
    return {
      slot: d.slot, label: d.label, cmsPath: d.cmsPath,
      file: d.base64 ? 'images/' + d.filename : null,
      bytes: d.bytes, status: d.status, error: d.error || null,
      finalUrl: d.finalUrl || null, contentType: d.contentType || ''
    };
  }

  /** Unique failure messages (max 3) for popup/manifest summaries. */
  function collectErrors(downloaded) {
    var seen = {};
    var out = [];
    downloaded.forEach(function (d) {
      if (d.status === 'failed' && d.error && !seen[d.error]) {
        seen[d.error] = true;
        if (out.length < 3) out.push((d.label || d.slot) + ': ' + d.error);
      }
    });
    return out;
  }

  function importGuide(snap, downloaded) {
    var lines = [];
    lines.push('# Person import guide');
    lines.push('');
    lines.push('Source: ' + (snap.url || ''));
    lines.push('Project: ' + (snap.projectId || '') + ' | Department: ' + ((snap.department && snap.department.text) || ''));
    lines.push('Exported: ' + (snap.extractedAt || ''));
    lines.push('');
    lines.push('## Steps');
    lines.push('1. In the destination CMS, open the Person List and create a new Person (or open the target).');
    lines.push('2. Upload every file in images/ through the CMS file manager, keeping the same folder if possible.');
    lines.push('3. In the extension popup (People tab), click Paste to fill the text fields.');
    lines.push('4. Re-select each image (Photo / Thumbnail / High / Low Resolution) in the CMS.');
    lines.push('5. Review, then click Save in the CMS manually. Paste never auto-saves.');
    lines.push('');
    lines.push('## Expected image paths');
    (snap.images || []).forEach(function (im) {
      lines.push('- ' + im.label + ' (' + im.slot + '): ' + (im.cmsPath || '(empty)'));
    });
    lines.push('');
    lines.push('## Download status at export time');
    (downloaded || []).forEach(function (d) {
      lines.push('- ' + d.label + ': ' + d.status + (d.bytes ? ' (' + d.bytes + ' bytes)' : '') + (d.error ? ' — ' + d.error : ''));
    });
    return lines.join('\n');
  }

  async function exportZip(snap) {
    var source = snap || await storageGet('q4_person_snapshot');
    if (!source || source.scope !== SCOPE) throw new Error('No person snapshot. Copy a person first.');
    var downloaded = await downloadImages(source);
    var files = [];
    var personJson = JSON.parse(JSON.stringify(source));
    delete personJson.lastPaste;
    var bySlot = {};
    downloaded.forEach(function (d) {
      if (d.base64 && !bySlot[d.cmsPath]) bySlot[d.cmsPath] = 'images/' + d.filename;
    });
    personJson.imageFiles = bySlot;
    personJson.imageDownloads = downloaded.map(stripDownload);
    personJson.exportedAt = new Date().toISOString();
    files.push({ name: 'person-' + slugify(source.name) + '/person.json', data: strToBytes(JSON.stringify(personJson, null, 2)) });
    var stamped = {};
    downloaded.forEach(function (d) {
      if (!d.base64 || stamped[d.filename]) return;
      stamped[d.filename] = true;
      files.push({ name: 'person-' + slugify(source.name) + '/images/' + d.filename, data: base64ToBytes(d.base64) });
    });
    files.push({
      name: 'person-' + slugify(source.name) + '/manifest.json',
      data: strToBytes(JSON.stringify({
        scope: SCOPE, version: VERSION, name: source.name,
        projectId: source.projectId, department: source.department,
        url: source.url, extractedAt: source.extractedAt,
        exportedAt: personJson.exportedAt,
        images: downloaded.map(function (d) {
          return { slot: d.slot, label: d.label, cmsPath: d.cmsPath, file: d.base64 ? 'images/' + d.filename : null, bytes: d.bytes, status: d.status, error: d.error, finalUrl: d.finalUrl || null };
        })
      }, null, 2))
    });
    files.push({ name: 'person-' + slugify(source.name) + '/IMPORT.md', data: strToBytes(importGuide(source, downloaded)) });
    var zipBytes = buildZip(files);
    var failed = downloaded.filter(function (d) { return d.status === 'failed'; }).length;
    return {
      filename: 'person-' + slugify(source.name) + '.zip',
      base64: zipToBase64(zipBytes),
      size: zipBytes.length,
      downloaded: downloaded.filter(function (d) { return d.status === 'downloaded'; }).length,
      failed: failed,
      errors: collectErrors(downloaded),
      empty: downloaded.filter(function (d) { return d.status === 'empty'; }).length
    };
  }

  // ---------- department bulk copy (v0.13.0) ----------
  // Sequential same-tab crawl: Person List (current .ListFilter.page-filter
  // department) -> each person's edit page -> back to the list. Snapshots are
  // text-only (image bytes are fetched at ZIP export time) so storage stays
  // small. The person grid has no pager (single page per department).

  var BULK_KEY = 'q4_person_bulk';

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

  function getBulkState() { return storageGet(BULK_KEY); }

  function cancelBulk() { tabReleaseRun(BULK_KEY); return storageSet(BULK_KEY, null).then(function () { try { hideBulkOverlay(); } catch (_) {} }); }

  function claimBulk(owner) {
    return getBulkState().then(function (state) {
      if (!state || !state.queue) throw new Error('No active department copy to claim.');
      tabAdoptRun(BULK_KEY, state, owner);
      return storageSet(BULK_KEY, state).then(function () { return state; });
    });
  }

  async function startBulk(owner) {
    if (!isPersonListPage()) throw new Error('This is not a Person List page. Open a Person List in the CMS and try again.');
    var listed = extractList();
    if (!listed.rows.length) throw new Error('No persons found in this department list.');
    var state = {
      origin: '', department: listed.department, queue: listed.rows,
      done: [], errors: {}, persons: {},
      total: listed.rows.length, startedAt: new Date().toISOString(), finished: false
    };
    try { state.origin = String(window.location.href || ''); } catch (_) {}
    tabBindRun(BULK_KEY, state, owner);
    await storageSet(BULK_KEY, state);
    return state;
  }

  function showBulkOverlay(title, sub) {
    try {
      var el = document.getElementById('q4-person-bulk-overlay');
      if (!el) {
        el = document.createElement('div');
        el.id = 'q4-person-bulk-overlay';
        el.setAttribute('style', 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
          'background:#211E26;color:#fff;font:13px/1.5 -apple-system,Segoe UI,sans-serif;' +
          'padding:10px 16px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.4);max-width:90vw;');
        document.body.appendChild(el);
      }
      el.textContent = title + (sub ? ' — ' + sub : '');
    } catch (_) {}
  }

  function hideBulkOverlay() {
    try {
      var el = document.getElementById('q4-person-bulk-overlay');
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (_) {}
  }

  function bulkGo(url, delayMs) {
    if (!url) return false;
    setTimeout(function () {
      try { window.location.href = url; } catch (_) {}
    }, delayMs == null ? 400 : delayMs);
    return true;
  }

  function bulkToast(msg, type) {
    try {
      if (typeof window !== 'undefined' && window.Q4Cloner && window.Q4Cloner.showToast) {
        window.Q4Cloner.showToast(msg, type || 'success');
        return;
      }
    } catch (_) {}
    try { console.log('[cola:person-bulk] ' + msg); } catch (_) {}
  }

  var bulkRunning = false;

  /**
   * Called on every page load from the content script. Extracts the current
   * person when its ItemID is queued, then navigates on. Returns a status
   * object; navigates away when the run must continue elsewhere.
   */
  async function resumeBulk() {
    if (bulkRunning) return { resumed: false, reason: 'already running' };
    var state = await getBulkState();
    if (!state || !state.queue) return { resumed: false };
    if (state.finished) return { resumed: false, reason: 'finished' };
    // v0.12.4 tab binding: only the owner tab continues the department copy.
    if (!tabOwnsRun(BULK_KEY, state)) return { resumed: false, reason: 'not owner tab' };
    if (!state.queue.length) {
      // Queue drained: finalize back on the list page.
      if (isPersonListPage()) {
        state.finished = true;
        state.finishedAt = new Date().toISOString();
        tabReleaseRun(BULK_KEY);
        await storageSet(BULK_KEY, state);
        try { hideBulkOverlay(); } catch (_) {}
        var okCount = (state.done || []).length;
        var errCount = Object.keys(state.errors || {}).length;
        bulkToast('Department copied! ' + okCount + ' persons' + (errCount ? ' (' + errCount + ' failed)' : '') + '.', errCount ? 'warn' : 'success');
        return { resumed: true, finished: true, done: okCount, errors: errCount };
      }
      return { resumed: false, reason: 'queue empty, not on list page' };
    }
    bulkRunning = true;
    try {
      if (isPersonEditPage()) {
        var itemId = parseItemId(window.location.href);
        var idx = -1;
        for (var i = 0; i < state.queue.length; i++) {
          if (state.queue[i].itemId === itemId) { idx = i; break; }
        }
        if (idx < 0) {
          bulkRunning = false;
          return { resumed: false, reason: 'person not in queue' };
        }
        var item = state.queue[idx];
        var pos = (state.total || state.queue.length) - state.queue.length + 1;
        try { showBulkOverlay('Copying department. Please wait…', 'Person ' + pos + ' of ' + (state.total || '?') + ' — ' + (item.name || itemId)); } catch (_) {}
        try {
          var snap = await extractAll();
          state.persons[itemId] = snap;
          state.done.push(itemId);
        } catch (e) {
          state.errors[itemId] = String((e && e.message) || e);
        }
        state.queue.splice(idx, 1);
        await storageSet(BULK_KEY, state);
        bulkRunning = false;
        bulkGo(state.queue.length ? state.queue[0].href : (state.origin || window.location.href));
        return { resumed: true, finished: false, navigated: true };
      }
      if (isPersonListPage()) {
        try { showBulkOverlay('Copying department. Please wait…', 'Starting — ' + state.queue.length + ' persons. Do not close this tab.'); } catch (_) {}
        bulkRunning = false;
        bulkGo(state.queue[0].href);
        return { resumed: true, finished: false, navigated: true };
      }
      bulkRunning = false;
      return { resumed: false, reason: 'unknown page' };
    } catch (e) {
      bulkRunning = false;
      throw e;
    }
  }

  function bulkImportGuide(state, stats) {
    var lines = [];
    lines.push('# Department import guide');
    lines.push('');
    lines.push('Department: ' + ((state.department && state.department.text) || '(unknown)'));
    lines.push('Source list: ' + (state.origin || ''));
    lines.push('Started: ' + (state.startedAt || '') + ' | Exported: ' + new Date().toISOString());
    lines.push('Persons: ' + (stats.persons || 0) + ' | Images downloaded: ' + (stats.downloaded || 0) +
      (stats.failed ? ' | Failed: ' + stats.failed : '') + (stats.empty ? ' | Empty slots: ' + stats.empty : ''));
    lines.push('');
    lines.push('## Steps');
    lines.push('1. In the destination CMS, open the matching Person List department (create it if missing).');
    lines.push('2. For each folder below, create a new Person (or open the matching one).');
    lines.push('3. Upload that person\'s images/ files through the CMS file manager.');
    lines.push('4. In the extension popup (People tab), import the person.json via Import JSON, open the');
    lines.push('   destination Person, and click Paste to fill the text fields.');
    lines.push('5. Re-select each image (Photo / Thumbnail / High / Low Resolution) in the CMS.');
    lines.push('6. Review, then click Save in the CMS manually. Paste never auto-saves.');
    lines.push('');
    lines.push('## Persons');
    (state.done || []).forEach(function (id, n) {
      var snap = (state.persons || {})[id];
      lines.push((n + 1) + '. ' + ((snap && snap.name) || id) + ' — ' + ('person-' + String(n + 1).padStart(2, '0') + '-' + slugify((snap && snap.name) || id) + '/'));
    });
    var errs = Object.keys(state.errors || {});
    if (errs.length) {
      lines.push('');
      lines.push('## Failed during copy (not included)');
      errs.forEach(function (id) { lines.push('- ' + id + ': ' + state.errors[id]); });
    }
    return lines.join('\n');
  }

  async function exportBulkZip(onProgress) {
    var state = await getBulkState();
    if (!state || !state.persons) throw new Error('No department copy found. Start a department copy first.');
    var ids = state.done || Object.keys(state.persons);
    if (!ids.length) throw new Error('Department copy is empty. Nothing to export.');
    var root = 'department-' + slugify((state.department && state.department.text) || 'persons');
    var files = [];
    var downloaded = 0, failed = 0, empty = 0;
    var usedNames = {};
    var bulkErrors = [];
    var seenErr = {};
    for (var n = 0; n < ids.length; n++) {
      var id = ids[n];
      var snap = state.persons[id];
      if (!snap) continue;
      var folder = root + '/person-' + String(n + 1).padStart(2, '0') + '-' + slugify(snap.name);
      if (onProgress) { try { onProgress(snap.name, n, ids.length); } catch (_) {} }
      var shots = [];
      try { shots = await downloadImages(snap); }
      catch (e) {
        shots = (snap.images || []).map(function (im) {
          return { slot: im.slot, label: im.label, cmsPath: im.cmsPath, filename: im.filename, base64: null, bytes: 0, status: 'failed', error: String((e && e.message) || e) };
        });
      }
      try { showBulkOverlay('Building department ZIP…', 'Person ' + (n + 1) + ' of ' + ids.length + ' — ' + (snap.name || '')); } catch (_) {}
      var personJson = JSON.parse(JSON.stringify(snap));
      delete personJson.lastPaste;
      var bySlot = {};
      var allShots = [];
      shots.forEach(function (d) {
        if (d.base64 && !bySlot[d.cmsPath]) bySlot[d.cmsPath] = 'images/' + d.filename;
        if (d.status === 'downloaded') downloaded++;
        else if (d.status === 'failed') failed++;
        else if (d.status === 'empty') empty++;
        if (d.status === 'failed' && d.error && !seenErr[d.error] && bulkErrors.length < 3) {
          seenErr[d.error] = true;
          bulkErrors.push((snap.name || 'person') + ' / ' + (d.label || d.slot) + ': ' + d.error);
        }
        allShots.push(stripDownload(d));
      });
      personJson.imageFiles = bySlot;
      personJson.imageDownloads = allShots;
      personJson.exportedAt = new Date().toISOString();
      files.push({ name: folder + '/person.json', data: strToBytes(JSON.stringify(personJson, null, 2)) });
      var stamped = {};
      shots.forEach(function (d) {
        if (!d.base64 || stamped[d.filename]) return;
        stamped[d.filename] = true;
        var key = folder + '/images/' + d.filename;
        if (usedNames[key]) return;
        usedNames[key] = true;
        files.push({ name: key, data: base64ToBytes(d.base64) });
      });
    }
    var stats = { persons: ids.length, downloaded: downloaded, failed: failed, empty: empty };
    files.push({ name: root + '/manifest.json', data: strToBytes(JSON.stringify({
      scope: 'person-bulk', version: VERSION,
      department: state.department, projectId: projectId(),
      origin: state.origin, startedAt: state.startedAt,
      exportedAt: new Date().toISOString(), stats: stats,
      persons: ids.map(function (id) {
        var s = state.persons[id];
        return { itemId: id, name: s ? s.name : id, images: s && s.counts ? s.counts.images : 0 };
      })
    }, null, 2)) });
    files.push({ name: root + '/IMPORT.md', data: strToBytes(bulkImportGuide(state, stats)) });
    try { hideBulkOverlay(); } catch (_) {}
    var zipBytes = buildZip(files);
    return {
      filename: root + '.zip', base64: zipToBase64(zipBytes), size: zipBytes.length,
      persons: ids.length, downloaded: downloaded, failed: failed, empty: empty, errors: bulkErrors
    };
  }

  // ---------- department bulk paste (assisted walkthrough) ----------
  // Same-tab flow: destination List -> AddNew (new Person page) -> inject
  // text fields -> the user uploads images from the ZIP and Saves manually
  // -> Continue. The extension never auto-saves; images always need the
  // manual re-upload, so full-auto paste would only produce half-done rows.
  // State: q4_person_paste { origin, department, queue:[{key,name,snap}],
  //   done:[{key,newItemId,name,applied,missed}], errors, total,
  //   startedAt, finished, expectingNew }.

  var PASTE_KEY = 'q4_person_paste';

  function getBulkPasteState() { return storageGet(PASTE_KEY); }

  function cancelBulkPaste() {
    tabReleaseRun(PASTE_KEY);
    return storageSet(PASTE_KEY, null).then(function () { try { hidePasteOverlay(); } catch (_) {} });
  }

  function claimBulkPaste(owner) {
    return getBulkPasteState().then(function (state) {
      if (!state || !state.queue) throw new Error('No active department paste to claim.');
      tabAdoptRun(PASTE_KEY, state, owner);
      return storageSet(PASTE_KEY, state).then(function () { return state; });
    });
  }

  async function startBulkPaste(owner) {
    if (!isPersonListPage()) throw new Error('This is not a Person List page. Open the destination Person List in the CMS and try again.');
    var bulk = await getBulkState();
    if (!bulk || !bulk.persons) throw new Error('No department copy found. Copy a department first.');
    var ids = (bulk.done && bulk.done.length ? bulk.done : Object.keys(bulk.persons))
      .filter(function (id) { return bulk.persons[id]; });
    if (!ids.length) throw new Error('Department copy is empty. Nothing to paste.');
    var state = {
      origin: '', department: bulk.department || { value: '', text: '' },
      queue: ids.map(function (id) { return { key: id, name: bulk.persons[id].name || id, snap: bulk.persons[id] }; }),
      done: [], errors: {},
      total: ids.length, startedAt: new Date().toISOString(), finished: false, expectingNew: false
    };
    try { state.origin = String(window.location.href || ''); } catch (_) {}
    tabBindRun(PASTE_KEY, state, owner);
    await storageSet(PASTE_KEY, state);
    return state;
  }

  function clickAddNew() {
    try {
      var btn = document.querySelector('input[id$="btnAddNew_submitButton"]')
        || document.querySelector('input[name$="btnAddNew$submitButton"]');
      if (!btn) return { ok: false, reason: 'AddNew button not found on this list page' };
      if (btn.disabled) return { ok: false, reason: 'AddNew button is disabled' };
      btn.click();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: String((e && e.message) || e) };
    }
  }

  function showPasteOverlay(title, bodyHtml, buttons) {
    try {
      hidePasteOverlay();
      var el = document.createElement('div');
      el.id = 'q4-person-paste-overlay';
      el.setAttribute('style', 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
        'background:#211E26;color:#fff;font:13px/1.5 -apple-system,Segoe UI,sans-serif;' +
        'padding:12px 16px;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.4);max-width:92vw;');
      var html = '<div style="font-weight:600;margin-bottom:4px;">' + title + '</div>';
      if (bodyHtml) html += '<div style="opacity:.9;">' + bodyHtml + '</div>';
      html += '<div style="display:flex;gap:8px;margin-top:10px;">';
      (buttons || []).forEach(function (b, i) {
        html += '<button data-paste-btn="' + i + '" style="flex:1;cursor:pointer;border:0;border-radius:6px;padding:7px 10px;font-weight:600;' +
          (b.primary ? 'background:#CFBCFF;color:#211E26;' : 'background:transparent;color:#fff;border:1px solid #666;') + '">' + b.label + '</button>';
      });
      html += '</div>';
      el.innerHTML = html;
      // NOTE: labels/paths below come from the CMS snapshot; escape them.
      document.body.appendChild(el);
      (buttons || []).forEach(function (b, i) {
        var btn = el.querySelector('[data-paste-btn="' + i + '"]');
        if (btn && b.onClick) btn.addEventListener('click', b.onClick);
      });
      return el;
    } catch (_) { return null; }
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function hidePasteOverlay() {
    try {
      var el = document.getElementById('q4-person-paste-overlay');
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (_) {}
  }

  function pasteToast(msg, type) {
    try {
      if (typeof window !== 'undefined' && window.Q4Cloner && window.Q4Cloner.showToast) {
        window.Q4Cloner.showToast(msg, type || 'success');
        return;
      }
    } catch (_) {}
    try { console.log('[cola:person-bulk-paste] ' + msg); } catch (_) {}
  }

  async function continueBulkPaste() {
    var state = await getBulkPasteState();
    if (!state || state.finished) { try { hidePasteOverlay(); } catch (_) {} return; }
    var dest = state.origin || window.location.href;
    try { hidePasteOverlay(); } catch (_) {}
    bulkGo(dest);
  }

  var pasteRunning = false;

  /** Images of a snapshot that still need a manual upload ({slot,label,cmsPath}). */
  function pendingImagesOf(snap) {
    var out = [];
    try {
      (snap.images || []).forEach(function (im) {
        if (im && im.cmsPath) out.push({ slot: im.slot, label: im.label || im.slot, cmsPath: im.cmsPath });
      });
    } catch (_) {}
    return out;
  }

  /**
   * Called on every page load from the content script (Cloner is Q4Cloner,
   * used for the MAIN-world Save click). Creates persons via AddNew on the
   * list page, fills text fields on the fresh edit page and saves
   * automatically. Images can never be pasted, so the run ends with an
   * explicit image-upload alert. Only touches edit pages opened by this run
   * (expectingNew guard) — it never injects into pages the user opened.
   */
  async function resumeBulkPaste(Cloner) {
    if (pasteRunning) return { resumed: false, reason: 'already running' };
    var state = await getBulkPasteState();
    if (!state || !state.queue || state.finished) return { resumed: false };
    // v0.12.4 tab binding: only the owner tab continues the department paste.
    if (!tabOwnsRun(PASTE_KEY, state)) return { resumed: false, reason: 'not owner tab' };
    if (!state.queue.length) {
      if (isPersonListPage()) {
        state.finished = true;
        state.finishedAt = new Date().toISOString();
        tabReleaseRun(PASTE_KEY);
        await storageSet(PASTE_KEY, state);
        try { hidePasteOverlay(); } catch (_) {}
        var okCount = (state.done || []).length;
        var errCount = Object.keys(state.errors || {}).length;
        var pendCount = 0;
        (state.done || []).forEach(function (r) { pendCount += (r.images || []).length; });
        state.pendingImageCount = pendCount;
        await storageSet(PASTE_KEY, state);
        if (pendCount > 0) {
          pasteToast('Department pasted! ' + okCount + ' saved — ' + pendCount + ' images still need upload.', 'warn');
          try { showPasteDoneOverlay(state, okCount, errCount, pendCount); } catch (_) {}
        } else {
          pasteToast('Department pasted! ' + okCount + ' persons created' + (errCount ? ' (' + errCount + ' failed)' : '') + '.', errCount ? 'warn' : 'success');
        }
        return { resumed: true, finished: true, done: okCount, errors: errCount, pendingImages: pendCount };
      }
      // Queue drained but stuck on an edit page (the last auto-save
      // reloaded in place): head back to the list to finalize.
      try { showBulkOverlay('Pasting department. Please wait…', 'Last person saved — returning to the list.'); } catch (_) {}
      bulkGo(state.origin || window.location.href);
      return { resumed: true, finished: false, navigated: true };
    }
    pasteRunning = true;
    try {
      var item = state.queue[0];
      var pos = (state.total || state.queue.length) - state.queue.length + 1;
      if (isPersonListPage()) {
        try { showBulkOverlay('Pasting department. Please wait…', 'Creating person ' + pos + ' of ' + (state.total || '?') + ' — ' + (item.name || '')); } catch (_) {}
        state.expectingNew = true;
        await storageSet(PASTE_KEY, state);
        var c = clickAddNew();
        if (!c.ok) {
          state.expectingNew = false;
          await storageSet(PASTE_KEY, state);
          pasteRunning = false;
          try {
            showPasteOverlay('Could not create the next person', escHtml(c.reason || 'unknown error'),
              [{ label: 'Retry', primary: true, onClick: function () { resumeBulkPaste(); } },
               { label: 'Cancel run', primary: false, onClick: function () { cancelBulkPaste(); pasteToast('Department paste cancelled. Progress so far is kept.'); } }]);
          } catch (_) {}
          return { resumed: true, waiting: true, error: c.reason };
        }
        pasteRunning = false;
        return { resumed: true, waiting: true };
      }
      if (isPersonEditPage()) {
        var itemId = parseItemId(window.location.href);
        if (!itemId) { pasteRunning = false; return { resumed: false, reason: 'no item id' }; }
        var already = null;
        for (var d = 0; d < (state.done || []).length; d++) {
          if (state.done[d].newItemId === itemId) { already = state.done[d]; break; }
        }
        if (already) {
          // Save postback reloaded the filled page: move back to the list
          // for the next person (no user click needed).
          pasteRunning = false;
          try { showBulkOverlay('Pasting department. Please wait…', 'Saved — moving to the next person. Do not close this tab.'); } catch (_) {}
          bulkGo(state.origin || window.location.href);
          return { resumed: true, finished: false, navigated: true };
        }
        if (!state.expectingNew) {
          pasteRunning = false;
          return { resumed: false, reason: 'not a run-created page' };
        }
        try { showBulkOverlay('Pasting department. Please wait…', 'Filling ' + (item.name || itemId) + ' (' + pos + ' of ' + (state.total || '?') + ')'); } catch (_) {}
        var rec = { key: item.key, newItemId: itemId, name: item.name, applied: 0, missed: 0, images: [] };
        try {
          var res = await injectAll(item.snap);
          rec.applied = res.appliedCount || 0;
          rec.missed = (res.missedProps || []).length;
          rec.images = pendingImagesOf(item.snap);
        } catch (e) {
          state.errors[item.key] = String((e && e.message) || e);
        }
        state.queue.shift();
        if (!state.errors[item.key]) state.done.push(rec);
        state.expectingNew = false;
        await storageSet(PASTE_KEY, state);
        pasteRunning = false;
        if (state.errors[item.key]) {
          try {
            showPasteOverlay('Could not fill ' + (item.name || itemId), escHtml(state.errors[item.key]),
              [{ label: 'Continue with next', primary: true, onClick: function () { continueBulkPaste(); } },
               { label: 'Cancel run', primary: false, onClick: function () { cancelBulkPaste(); pasteToast('Department paste cancelled. Progress so far is kept.'); } }]);
          } catch (_) {}
          return { resumed: true, waiting: true };
        }
        // Auto-save (bulk mode): the Save anchor is a javascript: href, so
        // the click must run in the page's MAIN world via the bridge.
        var saved = { ok: false, reason: 'Save bridge unavailable' };
        try {
          if (Cloner && typeof Cloner.mainWorldSave === 'function') saved = await Cloner.mainWorldSave();
          else if (typeof window !== 'undefined' && window.Q4Cloner && typeof window.Q4Cloner.mainWorldSave === 'function') {
            saved = await window.Q4Cloner.mainWorldSave();
          }
        } catch (e) {
          saved = { ok: false, reason: String((e && e.message) || e) };
        }
        if (saved) {
          try { showBulkOverlay('Pasting department. Please wait…', 'Saving ' + (item.name || itemId) + ' (' + pos + ' of ' + (state.total || '?') + ')'); } catch (_) {}
          try { watchSavePostback(itemId, rec); } catch (_) {}
          return { resumed: true, waiting: true };
        }
        // Save click failed: fall back to manual save + Continue.
        try { showPasteReviewOverlay(rec); } catch (_) {}
        return { resumed: true, waiting: true };
      }
      pasteRunning = false;
      return { resumed: false, reason: 'unknown page' };
    } catch (e) {
      pasteRunning = false;
      throw e;
    }
  }

  /**
   * Watchdog after the auto-save click: if the page has not started a
   * postback reload within a few seconds (validation blocked the save),
   * fall back to manual save + Continue instead of stalling the run.
   */
  function watchSavePostback(itemId, rec) {
    var hrefAtClick = '';
    try { hrefAtClick = String(window.location.href || ''); } catch (_) {}
    setTimeout(function () {
      try {
        var now = '';
        try { now = String(window.location.href || ''); } catch (_) {}
        if (now !== hrefAtClick) return; // postback navigated/reloaded: boot resume takes over
        getBulkPasteState().then(function (state) {
          if (!state || state.finished) return;
          var stillPending = (state.queue || []).length > 0;
          if (!stillPending) return;
          showPasteReviewOverlay(rec);
        });
      } catch (_) {}
    }, 12000);
  }

  /**
   * Fallback overlay when the auto-save click failed: the user saves
   * manually in the CMS, uploads the images, then continues the run.
   */
  function showPasteReviewOverlay(rec) {
    try {
      var imgList = '';
      (rec.images || []).forEach(function (im) {
        imgList += '<div style="font-family:monospace;font-size:11px;opacity:.85;">' +
          escHtml(im.label) + ': ' + escHtml(im.cmsPath) + '</div>';
      });
      var body = escHtml(rec.applied) + ' fields filled' +
        (rec.missed ? ' (' + escHtml(rec.missed) + ' need review — see the People tab)' : '') + '.<br>' +
        'Automatic save failed on this person: click Save in the CMS yourself' +
        (imgList ? ', upload these images from the department ZIP and re-select them:<br>' + imgList : '.') +
        '<br>Then continue the run.';
      showPasteOverlay('Save manually, then continue',
        body,
        [{ label: 'Continue with next', primary: true, onClick: function () { continueBulkPaste(); } },
         { label: 'Cancel run', primary: false, onClick: function () { cancelBulkPaste(); pasteToast('Department paste cancelled. Progress so far is kept.'); } }]);
    } catch (_) {}
  }

  /**
   * End-of-run alert: persons are created and saved, but their images
   * still need a manual upload from the ZIP. Shown on the list page plus
   * a warning toast; the full per-person list lives in the popup.
   */
  function showPasteDoneOverlay(state, okCount, errCount, pendCount) {
    try {
      var body = escHtml(okCount) + ' persons created and saved' +
        (errCount ? ' (' + escHtml(errCount) + ' failed — see the People tab)' : '') + '.<br><br>' +
        '<span style="font-weight:600;">Action needed: ' + escHtml(pendCount) + ' images still need to be uploaded.</span><br>' +
        'Open each person, upload its files from the department ZIP, re-select Photo / Thumbnail / High / Low Resolution, and save again.';
      showPasteOverlay('Department pasted — images pending upload',
        body,
        [{ label: 'Got it', primary: true, onClick: function () { try { hidePasteOverlay(); } catch (_) {} } }]);
    } catch (_) {}
  }

  if (typeof window !== 'undefined') {
    window.Q4Person = {
      VERSION: VERSION,
      SCOPE: SCOPE,
      IMAGE_SLOTS: IMAGE_SLOTS,
      isPersonEditPage: isPersonEditPage,
      isPersonListPage: isPersonListPage,
      extractAll: extractAll,
      extractList: extractList,
      injectAll: injectAll,
      downloadImages: downloadImages,
      exportZip: exportZip,
      getSnapshot: function () { return storageGet('q4_person_snapshot'); },
      setSnapshot: function (s) { return storageSet('q4_person_snapshot', s); },
      listDepartment: listDepartment,
      listPersons: function () { return extractList(); },
      getBulkState: getBulkState,
      startBulk: startBulk,
      cancelBulk: cancelBulk,
      claimBulk: claimBulk,
      resumeBulk: resumeBulk,
      exportBulkZip: exportBulkZip,
      getBulkPasteState: getBulkPasteState,
      startBulkPaste: startBulkPaste,
      cancelBulkPaste: cancelBulkPaste,
      claimBulkPaste: claimBulkPaste,
      resumeBulkPaste: resumeBulkPaste,
      continueBulkPaste: continueBulkPaste,
      pendingImagesOf: pendingImagesOf
    };
  }
})();
