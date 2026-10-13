(function () {
  'use strict';
  var K = {
    module: 'q4_copied_module', page: 'q4_page_snapshot', person: 'q4_person_snapshot',
    branding: 'q4_branding_snapshot', history: 'q4_copy_history', presets: 'q4_presets',
    bulkLast: 'q4_bulk_inact_last', bulkScan: 'q4_bulk_inact_scan', theme: 'q4_theme'
  };
  var app = document.getElementById('app');
  var importFile = document.getElementById('importFile');

  function get(keys) { return new Promise(function (res) { try { chrome.storage.local.get(keys, function (r) { res(r || {}); }); } catch (_) { res({}); } }); }
  function set(o) { return new Promise(function (res) { try { chrome.storage.local.set(o, res); } catch (_) { res(); } }); }
  function remove(keys) { return new Promise(function (res) { try { chrome.storage.local.remove(keys, res); } catch (_) { res(); } }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function moduleSummary(s) { if (!s) return null; var t = (s.topLevel && (s.topLevel.title || (s.topLevel.definition && s.topLevel.definition.text))) || 'Module'; return { t: t, s: (s.propCount || 0) + ' props' + (s.contentEditor ? ' · ' + s.contentEditor.type : '') }; }
  function pageSummary(s) { if (!s) return null; return { t: s.label || 'Page snapshot', s: ((s.properties && s.properties.count) || 0) + ' props · ' + ((s.counts && s.counts.modules) || 0) + ' modules' }; }
  function personSummary(s) { if (!s) return null; return { t: s.name || 'Person', s: ((s.counts && s.counts.fields) || 0) + ' fields · ' + ((s.counts && s.counts.images) || 0) + ' images' }; }
  function brandingSummary(s) { if (!s) return null; return { t: 'Branding snapshot', s: (s.totalCount || 0) + ' fields · ' + Object.keys(s.panels || {}).length + ' panels' }; }

  function snapshotRow(label, summary, key) {
    return '<div class="row"><span class="grow"><span class="row__t">' + esc(label) + '</span><br><span class="row__s">' + esc(summary ? summary.s : 'empty') + '</span></span>' +
      '<span class="pill ' + (summary ? 'ready' : '') + '">' + (summary ? 'Ready' : 'Empty') + '</span>' +
      '<span class="row__acts">' +
        (summary ? '<button class="btn btn--sm" data-act="export-one" data-key="' + key + '">Export</button>' : '') +
        (summary ? '<button class="btn btn--danger btn--sm" data-act="clear-one" data-key="' + key + '">Clear</button>' : '') +
      '</span></div>';
  }

  async function render() {
    var r = await get(Object.keys(K).map(function (k) { return K[k]; }));
    var m = r[K.module], pg = r[K.page], pe = r[K.person], br = r[K.branding];
    var hist = r[K.history] || [], pres = r[K.presets] || [], last = r[K.bulkLast], scan = r[K.bulkScan];

    var snapshots =
      '<div class="card wide"><h2>Snapshots</h2>' +
        snapshotRow('Module', moduleSummary(m), K.module) +
        snapshotRow('Page', pageSummary(pg), K.page) +
        snapshotRow('Person', personSummary(pe), K.person) +
        snapshotRow('Branding', brandingSummary(br), K.branding) +
      '</div>';

    var history =
      '<div class="card"><h2>History <span class="hint">(' + hist.length + ')</span></h2>' +
        (hist.length
          ? hist.slice(0, 10).map(function (h) { return '<div class="row"><span class="grow"><span class="row__t">' + esc(h.title || 'Module') + '</span><br><span class="row__s">' + esc((h.propCount || 0) + ' props · ' + (h.copiedAt || '')) + '</span></span></div>'; }).join('')
          : '<div class="hint">No copies yet.</div>') +
        (hist.length ? '<div class="actions"><button class="btn btn--danger btn--sm" data-act="clear-history">Clear history</button></div>' : '') +
      '</div>';

    var presets =
      '<div class="card"><h2>Presets <span class="hint">(' + pres.length + ')</span></h2>' +
        (pres.length
          ? pres.map(function (p) { return '<div class="row"><span class="grow"><span class="row__t">' + esc(p.name) + '</span><br><span class="row__s">' + esc((p.data && p.data.propCount) || 0) + ' props</span></span></div>'; }).join('')
          : '<div class="hint">No presets yet.</div>') +
        (pres.length ? '<div class="actions"><button class="btn btn--danger btn--sm" data-act="clear-presets">Clear presets</button></div>' : '') +
      '</div>';

    var bulk = '<div class="card"><h2>Bulk inactivate</h2>' +
      (scan ? '<div class="row"><span class="grow"><span class="row__t">Scan</span><br><span class="row__s">' + esc(((scan.totals && scan.totals.pending) || 0) + ' pending · ' + ((scan.visited && scan.visited.length) || 0) + ' pages') + '</span></span><span class="pill">' + (scan.done ? 'done' : 'running') + '</span></div>' : '') +
      (last ? '<div class="row"><span class="grow"><span class="row__t">Last run</span><br><span class="row__s">' + esc((last.inactivated || 0) + ' of ' + (last.total || 0) + ' inactivated') + '</span></span></div>' : '') +
      (!scan && !last ? '<div class="hint">No bulk runs yet.</div>' : '') +
      '<div class="actions"><button class="btn btn--danger btn--sm" data-act="clear-bulk">Clear bulk state</button></div>' +
      '</div>';

    var data = '<div class="card wide"><h2>Data &amp; diagnostics</h2>' +
      '<div class="row"><span class="grow"><span class="row__t">Export all</span><br><span class="row__s">snapshots + history + presets as one JSON</span></span><button class="btn btn--sm" data-act="export-all">Export all</button></div>' +
      '<div class="row"><span class="grow"><span class="row__t">Import all</span><br><span class="row__s">restore a Cola bundle</span></span><button class="btn btn--sm" data-act="import-all">Import all</button></div>' +
      '<div class="row"><span class="grow"><span class="row__t">Reset theme</span><br><span class="row__s">back to system preference</span></span><button class="btn btn--danger btn--sm" data-act="reset-theme">Reset theme</button></div>' +
      '<div class="row"><span class="grow"><span class="row__t">Storage used</span><br><span class="row__s" id="bytes">…</span></span></div>' +
      '</div>';

    app.innerHTML = snapshots + history + presets + bulk + data;
    wire();
    try { chrome.storage.local.getBytesInUse(null, function (b) { var el = document.getElementById('bytes'); if (el) el.textContent = Math.round((b || 0) / 1024) + ' KB'; }); } catch (_) {}
  }

  function wire() {
    app.querySelectorAll('[data-act]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var act = btn.getAttribute('data-act');
        var key = btn.getAttribute('data-key');
        if (act === 'clear-one') { await remove([key]); }
        else if (act === 'export-one') { var r = await get([key]); download('cola-' + key.replace('q4_', '').replace(/_/g, '-') + '.json', JSON.stringify(r[key], null, 2)); }
        else if (act === 'clear-history') { await remove([K.history]); }
        else if (act === 'clear-presets') { await remove([K.presets]); }
        else if (act === 'clear-bulk') { await remove([K.bulkLast, K.bulkScan]); }
        else if (act === 'export-all') {
          var rr = await get(Object.keys(K).map(function (k) { return K[k]; }));
          download('cola-library-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ exportedAt: new Date().toISOString(), module: rr[K.module], page: rr[K.page], person: rr[K.person], branding: rr[K.branding], history: rr[K.history] || [], presets: rr[K.presets] || [] }, null, 2));
        }
        else if (act === 'import-all') { importFile.click(); return; }
        else if (act === 'reset-theme') { await remove([K.theme]); document.documentElement.setAttribute('data-theme', 'dark'); }
        await render();
      });
    });
  }

  importFile.addEventListener('change', async function (e) {
    var file = e.target.files && e.target.files[0]; if (!file) return;
    try {
      var data = JSON.parse(await file.text());
      var payload = {};
      if (data.module) payload[K.module] = data.module;
      if (data.page) payload[K.page] = data.page;
      if (data.person) payload[K.person] = data.person;
      if (data.branding) payload[K.branding] = data.branding;
      if (Array.isArray(data.history)) payload[K.history] = data.history;
      if (Array.isArray(data.presets)) payload[K.presets] = data.presets;
      if (!Object.keys(payload).length) throw new Error('Unrecognized bundle');
      await set(payload);
      await render();
    } catch (err) { alert('Import failed: ' + ((err && err.message) || err)); }
    importFile.value = '';
  });

  document.getElementById('theme').addEventListener('click', async function () {
    var cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    var next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    await set({ [K.theme]: next });
  });

  (async function boot() {
    var detached = location.search.indexOf('detached=1') >= 0;
    if (detached) {
      document.title = 'Cola - detached';
      var tag = document.getElementById('detachTag'); if (tag) tag.style.display = '';
      var rb = document.getElementById('reattach');
      if (rb) {
        rb.style.display = '';
        rb.addEventListener('click', function () {
          chrome.storage.local.get(['q4_dock_state'], function (r) {
            var s = (r && r.q4_dock_state) || {};
            s.mode = s.prevMode || 'bottom';
            chrome.storage.local.set({ q4_dock_state: s }, function () { window.close(); });
          });
        });
      }
    }
    var r = await get([K.theme]);
    document.documentElement.setAttribute('data-theme', r[K.theme] === 'light' ? 'light' : 'dark');
    var ver = ''; try { ver = chrome.runtime.getManifest().version; } catch (_) {}
    document.getElementById('ver').textContent = 'v' + ver;
    try { chrome.storage.onChanged.addListener(function () { render(); }); } catch (_) {}
    await render();
  })();
})();
