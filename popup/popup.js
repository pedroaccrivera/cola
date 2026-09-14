/**
 * Q4 Module Cloner - Popup Controller
 */

document.addEventListener("DOMContentLoaded", async () => {
  const clipboardStatus = document.getElementById("clipboardStatus");
  const clipboardDetails = document.getElementById("clipboardDetails");
  const btnClearClipboard = document.getElementById("btnClearClipboard");
  const btnCopyActive = document.getElementById("btnCopyActive");
  const btnPasteActive = document.getElementById("btnPasteActive");
  const presetNameInput = document.getElementById("presetNameInput");
  const btnSavePreset = document.getElementById("btnSavePreset");
  const presetList = document.getElementById("presetList");
  const historyList = document.getElementById("historyList");
  const btnClearHistory = document.getElementById("btnClearHistory");
  const btnExportJson = document.getElementById("btnExportJson");
  const btnImportJsonTrigger = document.getElementById("btnImportJsonTrigger");
  const importJsonFileInput = document.getElementById("importJsonFileInput");
  const notification = document.getElementById("notification");
  const tabBtns = document.querySelectorAll(".tab-btn");
  const btnThemeToggle = document.getElementById("btnThemeToggle");

  // Theme: html.classList 'dark' (Tailwind darkMode: class), persisted as q4_theme
  async function applyTheme(theme) {
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }

  (async () => {
    const { q4_theme } = await chrome.storage.local.get("q4_theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    await applyTheme(q4_theme || (prefersDark ? "dark" : "light"));
  })();

  if (btnThemeToggle) {
    btnThemeToggle.addEventListener("click", async () => {
      const isDark = document.documentElement.classList.contains("dark");
      const next = isDark ? "light" : "dark";
      await applyTheme(next);
      await chrome.storage.local.set({ q4_theme: next });
    });
  }

  function showNotification(msg, type = "success") {
    notification.textContent = msg;
    notification.classList.remove("hidden");
    // toggle visual variant
    const isError = type === "error";
    notification.classList.toggle("bg-error-container", isError);
    notification.classList.toggle("text-on-error-container", isError);
    notification.classList.toggle("border-error", isError);
    notification.classList.toggle("bg-surface-container-high", !isError);
    notification.classList.toggle("text-primary", !isError);
    notification.classList.toggle("border-primary", !isError);
    // ensure border + text-primary vs error
    setTimeout(() => {
      notification.classList.add("hidden");
    }, 3000);
  }

  // Get active tab helper
  async function getActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  // Send message to active tab with injection fallback
  async function sendMessageToTab(tabId, message) {
    try {
      return await chrome.tabs.sendMessage(tabId, message);
    } catch (err) {
      try {
        await chrome.scripting.insertCSS({
          target: { tabId },
          files: ["scripts/floating-toolbar.css", "scripts/bulk-delete.css"]
        });
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["scripts/branding.js", "scripts/page.js", "scripts/content.js", "scripts/bulk-delete.js"]
        });
        return await chrome.tabs.sendMessage(tabId, message);
      } catch (injectErr) {
        throw new Error("Could not connect to the CMS tab. Please make sure you are on a Q4 CMS module editor page.");
      }
    }
  }

  // Save to history helper
  async function addToHistory(moduleData) {
    const { q4_copy_history = [] } = await chrome.storage.local.get("q4_copy_history");
    const title = moduleData.topLevel?.title || moduleData.topLevel?.definition?.text || "Module";
    const projectId = moduleData.projectId || moduleData.topLevel?.projectId || "";
    const contentType = moduleData.contentEditor?.type || null;
    const contentLen = moduleData.contentEditor ? (moduleData.contentEditor.html || moduleData.contentEditor.raw || "").length : 0;
    const newItem = {
      id: Date.now().toString(),
      title,
      definition: moduleData.topLevel?.definition?.text || "Unknown",
      region: moduleData.topLevel?.region?.text || "ContentPane",
      projectId,
      propCount: moduleData.propCount || Object.keys(moduleData.properties || {}).length,
      contentType,
      contentLen,
      copiedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      data: moduleData
    };

    const filtered = q4_copy_history.filter(h => h.title !== newItem.title || h.definition !== newItem.definition || h.projectId !== newItem.projectId || h.contentType !== newItem.contentType);
    const updated = [newItem, ...filtered].slice(0, 10);
    await chrome.storage.local.set({ q4_copy_history: updated });
    await updateHistoryView();
  }

  function esc(s) {
    const d = document.createElement("div");
    d.textContent = s == null ? "" : String(s);
    return d.innerHTML;
  }

  // Render clipboard summary card (reference grid)
  async function updateClipboardView() {
    const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");

    if (!q4_copied_module) {
      clipboardStatus.textContent = "Empty";
      const wrap = document.getElementById("clipboardStatusWrap");
      if (wrap) wrap.className = "text-on-surface-variant font-medium text-[12px] flex items-center gap-1 font-body-sm";
      clipboardDetails.innerHTML = `<p class="col-span-2 text-on-surface-variant text-[12px]">No module copied yet. Open an edit page in the CMS and click Copy.</p>`;
      return;
    }

    clipboardStatus.textContent = "Ready";
    const wrap = document.getElementById("clipboardStatusWrap");
    if (wrap) wrap.className = "text-primary font-medium text-[12px] flex items-center gap-1 font-body-sm";

    const projectId = q4_copied_module.projectId || q4_copied_module.topLevel?.projectId || "—";
    const title = q4_copied_module.topLevel?.title || "(Untitled)";
    const type = q4_copied_module.topLevel?.definition?.text || "Unknown";
    const region = q4_copied_module.topLevel?.region?.text || "ContentPane";
    const propCount = q4_copied_module.propCount || Object.keys(q4_copied_module.properties || {}).length;
    const ce = q4_copied_module.contentEditor;
    const ceLabel = ce ? (ce.type === 'embed' ? 'HTML' : ce.type === 'wysiwyg' ? 'WYSIWYG' : ce.type) + ` • ${(ce.html || ce.raw || '').length} chars` : null;

    clipboardDetails.innerHTML = `
      <div class="text-on-surface-variant whitespace-nowrap">Project</div>
      <div class="font-mono-data truncate text-on-surface">${esc(projectId)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Title</div>
      <div class="truncate text-on-surface">${esc(title)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Type</div>
      <div class="truncate text-on-surface">${esc(type)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Region</div>
      <div class="truncate text-on-surface">${esc(region)}</div>
      <div class="text-on-surface-variant whitespace-nowrap">Properties</div>
      <div class="truncate text-on-surface">${propCount} items</div>
      ${ceLabel ? `<div class="text-on-surface-variant whitespace-nowrap">Content</div><div class="truncate text-on-surface">${esc(ceLabel)}</div>` : ``}
    `;
  }

  // Render history list (last 10) — reference .module-list-item
  async function updateHistoryView() {
    const { q4_copy_history = [] } = await chrome.storage.local.get("q4_copy_history");
    historyList.innerHTML = "";

    if (q4_copy_history.length === 0) {
      historyList.innerHTML = `<p class="text-on-surface-variant text-[12px]">No recent copies in history.</p>`;
      return;
    }

    q4_copy_history.forEach((item, index) => {
      const el = document.createElement("div");
      el.className = "module-list-item flex items-center justify-between py-[6px] border-b border-outline-variant group cursor-pointer hover:bg-surface-container-high -mx-container-padding px-container-padding";
      const ceTag = item.contentType ? (item.contentType === 'embed' ? 'HTML' : item.contentType === 'wysiwyg' ? 'WYSIWYG' : item.contentType) : null;
      const subtitle = [item.projectId || "", ceTag || "", `${item.propCount} props`, item.copiedAt].filter(Boolean).join(" • ");
      el.innerHTML = `
        <div class="flex flex-col truncate pr-2">
          <span class="font-medium font-body-sm text-on-surface truncate">${esc(item.title)}</span>
          <span class="text-on-surface-variant font-mono-data text-[10px] mt-[1px]">${esc(item.definition)}${subtitle ? " • " + esc(subtitle) : ""}</span>
        </div>
        <div class="flex items-center gap-3 shrink-0">
          <div class="flex gap-1">
            <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-history-action="load" data-index="${index}" title="Load to active clipboard">Load</button>
            <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-history-action="paste" data-index="${index}" title="Direct paste to active tab">Paste</button>
            <button class="module-action-icon text-on-surface-variant hover:text-on-surface focus:outline-none rounded p-0.5" data-history-action="delete" data-index="${index}" title="Remove from history"><span class="material-symbols-outlined text-[14px]">close</span></button>
          </div>
        </div>
      `;
      historyList.appendChild(el);
    });

    // History action listeners
    historyList.querySelectorAll("[data-history-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.historyAction;
        const index = parseInt(btn.dataset.index, 10);
        const { q4_copy_history = [] } = await chrome.storage.local.get("q4_copy_history");
        const selected = q4_copy_history[index];
        if (!selected) return;

        if (action === "load") {
          await chrome.storage.local.set({ q4_copied_module: selected.data });
          await updateClipboardView();
          showNotification(`"${selected.title}" loaded into clipboard!`);
        } else if (action === "paste") {
          try {
            await chrome.storage.local.set({ q4_copied_module: selected.data });
            await updateClipboardView();
            const tab = await getActiveTab();
            if (!tab?.id) return;
            const res = await sendMessageToTab(tab.id, {
              action: "INJECT_MODULE",
              data: selected.data
            });
            if (res && res.success) {
              showNotification(`${res.appliedCount} fields pasted successfully!`);
            }
          } catch (err) {
            showNotification(err.message, "error");
          }
        } else if (action === "delete") {
          q4_copy_history.splice(index, 1);
          await chrome.storage.local.set({ q4_copy_history });
          await updateHistoryView();
          showNotification("Item removed from history.");
        }
      });
    });
  }

  // Render presets list — reference style
  async function updatePresetsView() {
    const { q4_presets = [] } = await chrome.storage.local.get("q4_presets");
    presetList.innerHTML = "";

    if (q4_presets.length === 0) {
      presetList.innerHTML = `<p class="text-on-surface-variant text-[12px]">No saved presets yet.</p>`;
      return;
    }

    q4_presets.forEach((preset, index) => {
      const item = document.createElement("div");
      item.className = "module-list-item flex items-center justify-between py-[6px] border-b border-outline-variant group cursor-pointer hover:bg-surface-container-high -mx-container-padding px-container-padding";
      const ceTag = preset.data.contentEditor ? (preset.data.contentEditor.type === 'embed' ? 'HTML' : preset.data.contentEditor.type === 'wysiwyg' ? 'WYSIWYG' : preset.data.contentEditor.type) : null;
      const subtitle = `${esc(preset.data.topLevel?.definition?.text || "Module")} • ${preset.data.propCount || 0} props${preset.data.projectId ? " • " + esc(preset.data.projectId) : ""}${ceTag ? " • " + esc(ceTag) : ""}`;
      item.innerHTML = `
        <div class="flex flex-col truncate pr-2">
          <span class="font-medium font-body-sm text-on-surface truncate">${esc(preset.name)}</span>
          <span class="text-on-surface-variant font-mono-data text-[10px] mt-[1px]">${subtitle}</span>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button class="text-primary text-[11px] font-medium hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded px-1 font-body-sm" data-preset-action="load" data-index="${index}" title="Load to active clipboard">Load</button>
          <button class="module-action-icon text-on-surface-variant hover:text-on-surface focus:outline-none rounded p-0.5" data-preset-action="delete" data-index="${index}" title="Delete preset"><span class="material-symbols-outlined text-[14px]">close</span></button>
        </div>
      `;
      presetList.appendChild(item);
    });

    // Preset action listeners
    presetList.querySelectorAll("[data-preset-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.presetAction;
        const index = parseInt(btn.dataset.index, 10);
        const { q4_presets = [] } = await chrome.storage.local.get("q4_presets");
        const selected = q4_presets[index];
        if (!selected) return;

        if (action === "load") {
          await chrome.storage.local.set({ q4_copied_module: selected.data });
          await updateClipboardView();
          showNotification(`Preset "${selected.name}" loaded into clipboard!`);
        } else if (action === "delete") {
          q4_presets.splice(index, 1);
          await chrome.storage.local.set({ q4_presets });
          await updatePresetsView();
          showNotification("Preset deleted.");
        }
      });
    });
  }

  // Tab switching — Tailwind active: border-primary + text-on-surface
  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => {
        b.classList.remove("active", "border-primary", "text-on-surface", "border-b-2", "-mb-[1px]");
        b.classList.add("text-on-surface-variant");
      });
      document.querySelectorAll(".tab-pane").forEach(p => {
        p.classList.remove("active");
        p.classList.add("hidden");
      });
      btn.classList.add("active", "border-primary", "text-on-surface", "border-b-2", "-mb-[1px]");
      btn.classList.remove("text-on-surface-variant");
      const targetPane = document.getElementById(btn.dataset.tab);
      if (targetPane) {
        targetPane.classList.remove("hidden");
        targetPane.classList.add("active");
      }
    });
  });

  // 1. Clear Active Clipboard
  btnClearClipboard.addEventListener("click", async () => {
    await chrome.storage.local.remove("q4_copied_module");
    await updateClipboardView();
    showNotification("Clipboard cleared.");
  });

  // 2. Clear All History
  btnClearHistory.addEventListener("click", async () => {
    await chrome.storage.local.remove("q4_copy_history");
    await updateHistoryView();
    showNotification("History cleared.");
  });

  // 3. Copy from Active Tab
  btnCopyActive.addEventListener("click", async () => {
    try {
      const tab = await getActiveTab();
      if (!tab?.id) return;

      const response = await sendMessageToTab(tab.id, { action: "EXTRACT_MODULE" });
      if (response && response.success) {
        await chrome.storage.local.set({ q4_copied_module: response.data });
        await addToHistory(response.data);
        await updateClipboardView();
        const ce = response.data.contentEditor;
        showNotification(ce ? `Copied! ${ce.type} ${(ce.html||ce.raw||"").length} chars + ${response.data.propCount} props` : `Copied! ${response.data.propCount} props`);
      }
    } catch (err) {
      showNotification(err.message, "error");
    }
  });

  // 4. Paste to Active Tab
  btnPasteActive.addEventListener("click", async () => {
    try {
      const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");
      if (!q4_copied_module) {
        showNotification("No module in clipboard to paste.", "error");
        return;
      }

      const tab = await getActiveTab();
      if (!tab?.id) return;

      const response = await sendMessageToTab(tab.id, {
        action: "INJECT_MODULE",
        data: q4_copied_module
      });

      if (response && response.success) {
        showNotification(`${response.appliedCount} fields pasted successfully!`);
      }
    } catch (err) {
      showNotification(err.message, "error");
    }
  });

  // 5. Save as Preset
  btnSavePreset.addEventListener("click", async () => {
    const name = presetNameInput.value.trim();
    if (!name) {
      showNotification("Please enter a name for the preset.", "error");
      return;
    }

    const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");
    if (!q4_copied_module) {
      showNotification("Copy a module first before saving as a preset.", "error");
      return;
    }

    const { q4_presets = [] } = await chrome.storage.local.get("q4_presets");
    q4_presets.push({
      name,
      createdAt: new Date().toISOString(),
      data: q4_copied_module
    });

    await chrome.storage.local.set({ q4_presets });
    presetNameInput.value = "";
    await updatePresetsView();
    showNotification(`Preset "${name}" saved successfully!`);
  });

  // 6. Export JSON
  btnExportJson.addEventListener("click", async () => {
    const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");
    if (!q4_copied_module) {
      showNotification("No module in clipboard to export.", "error");
      return;
    }

    const jsonStr = JSON.stringify(q4_copied_module, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement("a");
    const safeTitle = (q4_copied_module.topLevel?.title || "module").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
    a.href = url;
    a.download = `q4-module-${safeTitle}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotification("JSON file exported!");
  });

  // 7. Import JSON
  btnImportJsonTrigger.addEventListener("click", () => {
    importJsonFileInput.click();
  });

  importJsonFileInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const importedData = JSON.parse(event.target.result);
        if (!importedData.properties && !importedData.topLevel) {
          throw new Error("Invalid JSON schema.");
        }
        await chrome.storage.local.set({ q4_copied_module: importedData });
        await addToHistory(importedData);
        await updateClipboardView();
        showNotification("Module imported into clipboard!");
      } catch (err) {
        showNotification("Error reading JSON: " + err.message, "error");
      }
    };
    reader.readAsText(file);
    importJsonFileInput.value = "";
  });

  // ---- Global Branding (v0.6.0) ----
  const BRANDING_PANELS = [
    { id: "settings", label: "Settings" },
    { id: "fonts", label: "Fonts" },
    { id: "colors", label: "Colors" },
    { id: "module-specific-styling", label: "Module specific styling" },
    { id: "global-component-styling", label: "Global Component styling" },
    { id: "navigation-styling", label: "Navigation styling" },
    { id: "banner-styling", label: "Banner Styling" }
  ];
  const brandingPanelsEl = document.getElementById("brandingPanels");
  const brandingSummary = document.getElementById("brandingSummary");
  const btnBrandingAll = document.getElementById("btnBrandingAll");
  const btnBrandingCopy = document.getElementById("btnBrandingCopy");
  const btnBrandingPaste = document.getElementById("btnBrandingPaste");
  const btnBrandingExport = document.getElementById("btnBrandingExport");
  const btnBrandingImportTrigger = document.getElementById("btnBrandingImportTrigger");
  const brandingImportFile = document.getElementById("brandingImportFile");

  async function getBrandingSelection() {
    const { q4_branding_selection } = await chrome.storage.local.get("q4_branding_selection");
    if (Array.isArray(q4_branding_selection) && q4_branding_selection.length) {
      const valid = q4_branding_selection.filter(id => BRANDING_PANELS.some(p => p.id === id));
      if (valid.length) return valid;
    }
    return BRANDING_PANELS.map(p => p.id);
  }

  async function renderBrandingPanels() {
    if (!brandingPanelsEl) return;
    const sel = await getBrandingSelection();
    brandingPanelsEl.innerHTML = "";
    BRANDING_PANELS.forEach(p => {
      const row = document.createElement("label");
      row.className = "flex items-center gap-2 py-[4px] border-b border-outline-variant cursor-pointer";
      const checked = sel.includes(p.id) ? "checked" : "";
      row.innerHTML = `<input type="checkbox" data-branding-panel="${p.id}" ${checked} />` +
        `<span class="font-body-sm text-on-surface text-[12px]">${esc(p.label)}</span>`;
      brandingPanelsEl.appendChild(row);
    });
    brandingPanelsEl.querySelectorAll("[data-branding-panel]").forEach(cb => {
      cb.addEventListener("change", async () => {
        const checked = Array.from(brandingPanelsEl.querySelectorAll("[data-branding-panel]:checked")).map(el => el.dataset.brandingPanel);
        // Keep at least the changed state even if empty (extract falls back to all)
        await chrome.storage.local.set({ q4_branding_selection: checked });
      });
    });
  }

  async function updateBrandingView() {
    if (!brandingSummary) return;
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    if (!q4_branding_snapshot || !q4_branding_snapshot.panels) {
      brandingSummary.textContent = "No branding snapshot yet. Open Studio → Global Branding and click Copy.";
      return;
    }
    const parts = BRANDING_PANELS
      .filter(p => q4_branding_snapshot.panels[p.id])
      .map(p => `${p.label}: ${q4_branding_snapshot.panels[p.id].count || 0}`);
    const when = q4_branding_snapshot.extractedAt ? new Date(q4_branding_snapshot.extractedAt).toLocaleString() : "";
    const proj = q4_branding_snapshot.projectId ? ` • ${q4_branding_snapshot.projectId}` : "";
    brandingSummary.textContent = `Snapshot (${q4_branding_snapshot.totalCount || 0} fields${proj}) • ${when} — ${parts.join(" • ")}`;
  }


  // ---- Last paste report (v0.6.2, persistent) ----
  const pasteReportEl = document.getElementById("brandingPasteReport");
  const btnCopyReport = document.getElementById("btnBrandingCopyReport");
  const btnClearReport = document.getElementById("btnBrandingClearReport");

  const PANEL_LABELS = Object.fromEntries(BRANDING_PANELS.map(p => [p.id, p.label]));

  function formatMissedItem(m) {
    const want = m.wanted != null && m.wanted !== "" ? `copied: "${String(m.wanted).slice(0, 60)}"` : null;
    const avail = m.available && m.available.length ? ` (available: ${m.available.join(" | ")})` : "";
    return `${m.label || m.id || "field"}${want ? ` — ${want}` : ""}${m.reason ? ` — ${m.reason}${avail}` : avail}`;
  }

  let showDismissed = false;

  /** Flag report items as dismissed (storage-only; fires onChanged in all contexts). */
  async function setReportDismissed(predicate) {
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
    if (!rep || !rep.missed) return;
    let changed = 0;
    rep.missed.forEach(m => {
      if (!m.dismissed && predicate(m)) { m.dismissed = true; changed++; }
    });
    if (changed) await chrome.storage.local.set({ q4_branding_snapshot });
    return changed;
  }

  async function setItemDismissed(index, dismissed) {
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
    if (!rep || !rep.missed || !rep.missed[index]) return;
    if (dismissed) rep.missed[index].dismissed = true;
    else delete rep.missed[index].dismissed;
    await chrome.storage.local.set({ q4_branding_snapshot });
  }

  async function updatePasteReportView() {
    if (!pasteReportEl) return;
    const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
    const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
    if (!rep || !rep.missed) {
      pasteReportEl.textContent = "No paste report yet. Paste a branding snapshot to generate one.";
      return;
    }
    const when = rep.at ? new Date(rep.at).toLocaleString() : "";
    const total = rep.missed.length;
    const active = rep.missed.filter(m => !m.dismissed);
    const dismissedCount = total - active.length;

    if (!total) {
      pasteReportEl.innerHTML = `<span class="text-on-surface">✓ Last paste (${esc(when)}): ${rep.applied || 0} applied, 0 skipped. All selected fields were applied.</span>`;
      return;
    }

    let html = `<div class="mb-1 text-on-surface font-medium">${rep.applied || 0} applied • ${active.length} to review${dismissedCount ? ` • ${dismissedCount} dismissed` : ""} • ${esc(when)}${rep.projectId ? " • " + esc(rep.projectId) : ""}</div>`;
    html += `<div class="mb-1.5 flex gap-3 items-center flex-wrap">`;
    if (active.length) {
      html += `<button data-report-action="dismiss-all" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss every remaining skipped item">Dismiss all</button>`;
    }
    if (dismissedCount) {
      html += `<button data-report-action="toggle-dismissed" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">${showDismissed ? "Hide dismissed" : "Show dismissed"}</button>`;
    }
    html += `</div>`;

    if (!active.length) {
      html += `<div class="text-on-surface">✓ All ${total} skipped items dismissed — nothing pending review. Paste again to regenerate the report.</div>`;
      pasteReportEl.innerHTML = html;
      wireReportActions(rep);
      return;
    }

    const byPanel = {};
    rep.missed.forEach((m, i) => {
      const k = m.panel || "unknown";
      (byPanel[k] = byPanel[k] || []).push({ m, i });
    });
    Object.keys(byPanel).forEach(pid => {
      const items = byPanel[pid];
      const act = items.filter(x => !x.m.dismissed);
      if (!act.length && !showDismissed) return;
      html += `<div class="mt-1.5 flex justify-between items-center gap-2">
        <span class="font-medium text-on-surface">${esc(PANEL_LABELS[pid] || pid)} (${act.length})</span>
        ${act.length ? `<button data-report-action="dismiss-panel" data-panel="${esc(pid)}" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss all remaining items of this panel">Dismiss</button>` : ""}
      </div>`;
      items.forEach(({ m, i }) => {
        if (m.dismissed && !showDismissed) return;
        const locateBtn = m.id ? `<button data-locate-panel="${esc(pid)}" data-locate-id="${esc(m.id)}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Show this field on the page">Locate</button>` : "";
        const dismissBtn = m.dismissed
          ? `<button data-restore-index="${i}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Restore to the review list">Restore</button>`
          : `<button data-dismiss-index="${i}" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss this item">✕</button>`;
        html += `<div class="flex justify-between items-start gap-2 py-[2px] border-b border-outline-variant${m.dismissed ? ' report-item-dismissed' : ''}">
          <div class="min-w-0"><div class="truncate text-on-surface">${esc(m.label || m.id || "field")}${m.dismissed ? ' <span class="text-on-surface-variant">(dismissed)</span>' : ""}</div>
          <div class="text-on-surface-variant truncate font-mono-data text-[10px]">${esc(formatMissedItem(m))}</div></div>
          <span class="shrink-0 flex gap-1 items-start">${locateBtn}${dismissBtn}</span>
        </div>`;
      });
    });
    pasteReportEl.innerHTML = html;
    wireReportActions(rep);
  }

  function wireReportActions(rep) {
    if (!pasteReportEl) return;
    pasteReportEl.querySelectorAll("[data-locate-id]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) return;
          const res = await sendMessageToTab(tab.id, {
            action: "BRANDING_LOCATE",
            panel: btn.dataset.locatePanel,
            id: btn.dataset.locateId
          });
          if (res && !res.success) showNotification(res.error || "Field not found.", "error");
          else showNotification("Field located on the page.");
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    });
    pasteReportEl.querySelectorAll("[data-dismiss-index]").forEach(btn => {
      btn.addEventListener("click", () => setItemDismissed(parseInt(btn.dataset.dismissIndex, 10), true));
    });
    pasteReportEl.querySelectorAll("[data-restore-index]").forEach(btn => {
      btn.addEventListener("click", () => setItemDismissed(parseInt(btn.dataset.restoreIndex, 10), false));
    });
    pasteReportEl.querySelectorAll("[data-report-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const a = btn.dataset.reportAction;
        if (a === "dismiss-panel") {
          const n = await setReportDismissed(m => m.panel === btn.dataset.panel && !m.dismissed);
          showNotification(`${n} item(s) dismissed.`);
        } else if (a === "dismiss-all") {
          const n = await setReportDismissed(m => !m.dismissed);
          showNotification(`${n} item(s) dismissed.`);
        } else if (a === "toggle-dismissed") {
          showDismissed = !showDismissed;
          await updatePasteReportView();
        }
      });
    });
  }

  if (btnCopyReport) {
    btnCopyReport.addEventListener("click", async () => {
      const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
      const rep = q4_branding_snapshot && q4_branding_snapshot.lastPaste;
      if (!rep || !rep.missed) {
        showNotification("No paste report to copy.", "error");
        return;
      }
      const lines = [];
      const activeCount = rep.missed.filter(m => !m.dismissed).length;
      const dismissedCount = rep.missed.length - activeCount;
      lines.push(`Cola branding paste report — ${rep.at ? new Date(rep.at).toLocaleString() : ""}${rep.projectId ? " • project: " + rep.projectId : ""}`);
      lines.push(`Applied: ${rep.applied || 0} • Skipped: ${rep.missed.length}${dismissedCount ? ` (${dismissedCount} dismissed)` : ""}`);
      if (rep.missed.length) {
        const byPanel = {};
        rep.missed.forEach(m => { (byPanel[m.panel || "unknown"] = byPanel[m.panel || "unknown"] || []).push(m); });
        Object.keys(byPanel).forEach(pid => {
          lines.push("");
          lines.push(`## ${PANEL_LABELS[pid] || pid} (${byPanel[pid].length})`);
          byPanel[pid].forEach(m => {
            lines.push(`- ${m.dismissed ? "[dismissed] " : ""}${formatMissedItem(m)}${m.id ? ` [id: ${m.id}]` : ""}`);
          });
        });
      }
      try {
        await navigator.clipboard.writeText(lines.join("\n"));
        showNotification("Report copied to clipboard!");
      } catch (err) {
        showNotification("Could not copy: " + err.message, "error");
      }
    });
  }

  if (btnClearReport) {
    btnClearReport.addEventListener("click", async () => {
      const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
      if (q4_branding_snapshot && q4_branding_snapshot.lastPaste) {
        delete q4_branding_snapshot.lastPaste;
        await chrome.storage.local.set({ q4_branding_snapshot });
      }
      await updatePasteReportView();
      showNotification("Paste report cleared.");
    });
  }

  // Refresh report automatically when a paste finishes in any tab
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.q4_branding_snapshot) {
        updatePasteReportView();
      }
    });
  } catch (_) {}

  if (btnBrandingAll) {
    btnBrandingAll.addEventListener("click", async () => {
      const all = BRANDING_PANELS.map(p => p.id);
      await chrome.storage.local.set({ q4_branding_selection: all });
      await renderBrandingPanels();
      showNotification("All 7 branding panels selected.");
    });
  }

  if (btnBrandingCopy) {
    btnBrandingCopy.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const selection = await getBrandingSelection();
        showNotification(`Copying ${selection.length} branding panels…`);
        const res = await sendMessageToTab(tab.id, { action: "BRANDING_EXTRACT", selection });
        if (res && res.success) {
          await chrome.storage.local.set({ q4_branding_snapshot: res.data });
          await updateBrandingView();
          showNotification(`Branding copied! ${res.data.totalCount || 0} fields across ${Object.keys(res.data.panels || {}).length} panels.`);
        } else {
          showNotification("Branding copy failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnBrandingPaste) {
    btnBrandingPaste.addEventListener("click", async () => {
      try {
        const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
        if (!q4_branding_snapshot) {
          showNotification("No branding snapshot to paste. Copy first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const selection = await getBrandingSelection();
        const res = await sendMessageToTab(tab.id, { action: "BRANDING_INJECT", data: q4_branding_snapshot, selection });
        if (res && res.success) {
          showNotification(res.missedProps?.length
            ? `${res.appliedCount} pasted, ${res.missedProps.length} skipped. Review, then Save manually.`
            : `${res.appliedCount} branding fields pasted! Review, then Save manually.`);
        } else {
          showNotification("Branding paste failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }
  if (btnBrandingExport) {
    btnBrandingExport.addEventListener("click", async () => {
      const { q4_branding_snapshot } = await chrome.storage.local.get("q4_branding_snapshot");
      if (!q4_branding_snapshot) {
        showNotification("No branding snapshot to export.", "error");
        return;
      }
      const blob = new Blob([JSON.stringify(q4_branding_snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const proj = (q4_branding_snapshot.projectId || "branding").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
      a.href = url;
      a.download = `q4-branding-${proj}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotification("Branding JSON exported!");
    });
  }

  if (btnBrandingImportTrigger) {
    btnBrandingImportTrigger.addEventListener("click", () => brandingImportFile.click());
  }

  if (brandingImportFile) {
    brandingImportFile.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const snap = JSON.parse(event.target.result);
          if (!snap.panels || snap.scope !== "global-branding") throw new Error("Invalid branding JSON schema.");
          await chrome.storage.local.set({ q4_branding_snapshot: snap });
          await updateBrandingView();
          showNotification("Branding snapshot imported!");
        } catch (err) {
          showNotification("Error reading JSON: " + err.message, "error");
        }
      };
      reader.readAsText(file);
      brandingImportFile.value = "";
    });
  }

  // ---- Page (props + modules provision) ----
  const pageSummary = document.getElementById("pageSummary");
  const pagePasteReport = document.getElementById("pagePasteReport");
  const btnPageCopy = document.getElementById("btnPageCopy");
  const btnPagePaste = document.getElementById("btnPagePaste");
  const pageOptProps = document.getElementById("pageOptProps");
  const pageOptModules = document.getElementById("pageOptModules");

  async function getPageSelection() {
    const { q4_page_selection } = await chrome.storage.local.get("q4_page_selection");
    if (q4_page_selection && typeof q4_page_selection === "object") {
      return { props: q4_page_selection.props !== false, modules: q4_page_selection.modules !== false };
    }
    return { props: true, modules: true };
  }

  async function renderPageSelection() {
    if (!pageOptProps || !pageOptModules) return;
    const sel = await getPageSelection();
    pageOptProps.checked = sel.props;
    pageOptModules.checked = sel.modules;
  }

  async function updatePageView() {
    if (!pageSummary) return;
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const modsEl = document.getElementById("pageModulesList");
    if (!q4_page_snapshot || !q4_page_snapshot.properties) {
      pageSummary.textContent = "No page snapshot yet. Open a page editor in the CMS and click Copy.";
      if (modsEl) modsEl.innerHTML = `<span class="text-on-surface-variant text-[11px]">Modules will be listed here after Copy.</span>`;
      return;
    }
    const n = q4_page_snapshot.properties.count || 0;
    const skipped = (q4_page_snapshot.properties.skipped || []).length;
    const when = q4_page_snapshot.extractedAt ? new Date(q4_page_snapshot.extractedAt).toLocaleString() : "";
    const proj = q4_page_snapshot.projectId ? ` • ${q4_page_snapshot.projectId}` : "";
    const mods = (q4_page_snapshot.modules && q4_page_snapshot.modules.meta) || [];
    const modsData = (q4_page_snapshot.modules && q4_page_snapshot.modules.data) || {};
    const activeMods = mods.filter(m => !m.inactive).length;
    pageSummary.textContent = `Snapshot (${n} properties${skipped ? `, ${skipped} skipped` : ""} • ${activeMods}/${mods.length} modules • ${Object.keys(modsData).length} contents${proj}) • ${when}`;
    if (modsEl) {
      if (!mods.length) {
        modsEl.innerHTML = `<span class="text-on-surface-variant text-[11px]">No modules table on this page.</span>`;
      } else {
        modsEl.innerHTML = mods.map(m => {
          const d = (m.itemId && modsData[m.itemId]) || null;
          const state = m.inactive ? "skip" : (d ? `${d.propCount || 0} props` : (m.href ? "listed" : "no link"));
          const stateCls = m.inactive ? "text-on-surface-variant" : (d ? "text-primary" : "text-on-surface-variant");
          return `
          <div class="flex justify-between items-center gap-2 py-[3px] border-b border-outline-variant">
            <div class="min-w-0">
              <div class="truncate text-on-surface text-[12px]">${esc(m.name)}${m.inactive ? ' <span class="text-on-surface-variant">(inactive — skipped)</span>' : ""}</div>
              <div class="text-on-surface-variant font-mono-data text-[10px] truncate">${esc(m.region || "")}${m.itemId ? " • " + esc(m.itemId.slice(0, 8)) : ""}</div>
            </div>
            <span class="shrink-0 text-[10px] font-medium ${stateCls}">${esc(state)}</span>
          </div>`;
        }).join("");
      }
    }
  }

  function renderPagePasteReport(res) {
    // v0.7.1 shim: full persistent report below supersedes this.
    if (!pagePasteReport) return;
    if (!res) {
      pagePasteReport.textContent = "No page paste yet.";
      return;
    }
    updatePageReportView();
  }

  // ---- Page paste report (v0.7.2, persistent via snapshot.lastPaste) ----
  let pageShowDismissed = false;

  function pageRealMissed(rep) {
    return ((rep && rep.missed) || []).filter(m => m.panel !== "modules");
  }

  function pageModulesNote(rep) {
    return ((rep && rep.missed) || []).some(m => m.panel === "modules");
  }

  function formatPageMissed(m) {
    const want = m.wanted != null && m.wanted !== "" ? `copied: "${String(m.wanted).slice(0, 60)}"` : null;
    return `${m.label || m.id || "field"}${want ? ` — ${want}` : ""}${m.reason ? ` — ${m.reason}` : ""}`;
  }

  async function setPageItemDismissed(index, dismissed) {
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed || !rep.missed[index]) return;
    if (dismissed) rep.missed[index].dismissed = true;
    else delete rep.missed[index].dismissed;
    await chrome.storage.local.set({ q4_page_snapshot });
  }

  async function setPageDismissedAll() {
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed) return 0;
    let n = 0;
    rep.missed.forEach(m => { if (!m.dismissed && m.panel !== "modules") { m.dismissed = true; n++; } });
    if (n) await chrome.storage.local.set({ q4_page_snapshot });
    return n;
  }

  async function updatePageReportView() {
    if (!pagePasteReport) return;
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed) {
      pagePasteReport.textContent = "No page paste yet. Paste a page snapshot to generate one.";
      return;
    }
    const real = pageRealMissed(rep);
    const active = real.filter(m => !m.dismissed);
    const dismissedCount = real.length - active.length;
    const when = rep.at ? new Date(rep.at).toLocaleString() : "";
    const modsNote = pageModulesNote(rep) ? " • Modules provisioned via gate" : "";

    if (!real.length) {
      pagePasteReport.innerHTML = `<span class="text-on-surface">✓ Last paste (${esc(when)}): ${rep.applied || 0} applied, 0 skipped.${esc(modsNote)}</span>`;
      return;
    }
    let html = `<div class="mb-1 text-on-surface font-medium">${rep.applied || 0} applied • ${active.length} to review${dismissedCount ? ` • ${dismissedCount} dismissed` : ""} • ${esc(when)}${esc(modsNote)}</div>`;
    html += `<div class="mb-1.5 flex gap-3 items-center flex-wrap">`;
    if (active.length) {
      html += `<button data-page-action="dismiss-all" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss every remaining skipped item">Dismiss all</button>`;
    }
    if (dismissedCount) {
      html += `<button data-page-action="toggle-dismissed" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">${pageShowDismissed ? "Hide dismissed" : "Show dismissed"}</button>`;
    }
    html += `<button data-page-action="copy-report" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Copy report</button>`;
    html += `<button data-page-action="clear-report" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Clear</button>`;
    html += `</div>`;
    if (!active.length) {
      html += `<div class="text-on-surface">✓ All ${real.length} skipped items dismissed — nothing pending review.</div>`;
      pagePasteReport.innerHTML = html;
      wirePageReportActions();
      return;
    }
    real.forEach(m => {
      const idx = rep.missed.indexOf(m);
      if (m.dismissed && !pageShowDismissed) return;
      const locateBtn = m.id ? `<button data-page-locate="${esc(m.id)}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Show this field on the page">Locate</button>` : "";
      const dismissBtn = m.dismissed
        ? `<button data-page-restore="${idx}" class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Restore to the review list">Restore</button>`
        : `<button data-page-dismiss="${idx}" class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1" title="Dismiss this item">✕</button>`;
      html += `<div class="flex justify-between items-start gap-2 py-[2px] border-b border-outline-variant${m.dismissed ? ' report-item-dismissed' : ''}">
        <div class="min-w-0"><div class="truncate text-on-surface">${esc(m.label || m.id || "field")}${m.dismissed ? ' <span class="text-on-surface-variant">(dismissed)</span>' : ""}</div>
        <div class="text-on-surface-variant truncate font-mono-data text-[10px]">${esc(formatPageMissed(m))}</div></div>
        <span class="shrink-0 flex gap-1 items-start">${locateBtn}${dismissBtn}</span>
      </div>`;
    });
    pagePasteReport.innerHTML = html;
    wirePageReportActions();
  }

  function wirePageReportActions() {
    if (!pagePasteReport) return;
    pagePasteReport.querySelectorAll("[data-page-locate]").forEach(btn => {
      btn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) return;
          const res = await sendMessageToTab(tab.id, { action: "PAGE_LOCATE", id: btn.dataset.pageLocate });
          if (res && !res.success) showNotification(res.error || "Field not found.", "error");
          else showNotification("Field located on the page.");
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    });
    pagePasteReport.querySelectorAll("[data-page-dismiss]").forEach(btn => {
      btn.addEventListener("click", () => setPageItemDismissed(parseInt(btn.dataset.pageDismiss, 10), true));
    });
    pagePasteReport.querySelectorAll("[data-page-restore]").forEach(btn => {
      btn.addEventListener("click", () => setPageItemDismissed(parseInt(btn.dataset.pageRestore, 10), false));
    });
    pagePasteReport.querySelectorAll("[data-page-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const a = btn.dataset.pageAction;
        if (a === "dismiss-all") {
          const n = await setPageDismissedAll();
          showNotification(`${n} item(s) dismissed.`);
        } else if (a === "toggle-dismissed") {
          pageShowDismissed = !pageShowDismissed;
          await updatePageReportView();
        } else if (a === "copy-report") {
          await copyPageReport();
        } else if (a === "clear-report") {
          const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
          if (q4_page_snapshot && q4_page_snapshot.lastPaste) {
            delete q4_page_snapshot.lastPaste;
            await chrome.storage.local.set({ q4_page_snapshot });
          }
          await updatePageReportView();
          showNotification("Page paste report cleared.");
        }
      });
    });
  }

  async function copyPageReport() {
    const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
    const rep = q4_page_snapshot && q4_page_snapshot.lastPaste;
    if (!rep || !rep.missed) {
      showNotification("No page paste report to copy.", "error");
      return;
    }
    const real = pageRealMissed(rep);
    const lines = [];
    lines.push(`Cola page paste report — ${rep.at ? new Date(rep.at).toLocaleString() : ""}${rep.projectId ? " • project: " + rep.projectId : ""}`);
    lines.push(`Applied: ${rep.applied || 0} • Skipped: ${real.length}${real.length - real.filter(m => !m.dismissed).length ? ` (${real.length - real.filter(m => !m.dismissed).length} dismissed)` : ""}`);
    real.forEach(m => {
      lines.push(`- ${m.dismissed ? "[dismissed] " : ""}${formatPageMissed(m)}${m.id ? ` [id: ${m.id}]` : ""}`);
    });
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showNotification("Report copied to clipboard!");
    } catch (err) {
      showNotification("Could not copy: " + err.message, "error");
    }
  }

  // Refresh page report when a paste finishes in any tab
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.q4_page_snapshot) {
        updatePageReportView();
        updatePageView();
      }
      if (area === "local" && (changes.q4_page_crawl || changes.q4_page_snapshot)) {
        updatePageCrawlView();
      }
      if (area === "local" && changes.q4_page_paste) {
        updatePagePasteView();
      }
    });
  } catch (_) {}

  const btnPageExport = document.getElementById("btnPageExport");
  const btnPageImportTrigger = document.getElementById("btnPageImportTrigger");
  const pageImportFile = document.getElementById("pageImportFile");

  if (btnPageExport) {
    btnPageExport.addEventListener("click", async () => {
      const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
      if (!q4_page_snapshot) {
        showNotification("No page snapshot to export.", "error");
        return;
      }
      const blob = new Blob([JSON.stringify(q4_page_snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const proj = (q4_page_snapshot.projectId || "page").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
      a.href = url;
      a.download = `q4-page-${proj}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showNotification("Page JSON exported!");
    });
  }
  if (btnPageImportTrigger && pageImportFile) {
    btnPageImportTrigger.addEventListener("click", () => pageImportFile.click());
    pageImportFile.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const snap = JSON.parse(event.target.result);
          if (!snap.properties || snap.scope !== "page") throw new Error("Invalid page JSON schema.");
          await chrome.storage.local.set({ q4_page_snapshot: snap });
          await updatePageView();
          await updatePageReportView();
          showNotification("Page snapshot imported!");
        } catch (err) {
          showNotification("Error reading JSON: " + err.message, "error");
        }
      };
      reader.readAsText(file);
      pageImportFile.value = "";
    });
  }

  if (pageOptProps) {
    pageOptProps.addEventListener("change", async () => {
      const sel = await getPageSelection();
      sel.props = pageOptProps.checked;
      await chrome.storage.local.set({ q4_page_selection: sel });
    });
  }
  if (pageOptModules) {
    pageOptModules.addEventListener("change", async () => {
      const sel = await getPageSelection();
      sel.modules = pageOptModules.checked;
      await chrome.storage.local.set({ q4_page_selection: sel });
    });
  }

  if (btnPageCopy) {
    btnPageCopy.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Copying page properties…");
        const res = await sendMessageToTab(tab.id, { action: "PAGE_EXTRACT" });
        if (res && res.success) {
          await chrome.storage.local.set({ q4_page_snapshot: res.data });
          await updatePageView();
          const n = res.data.properties?.count || 0;
          showNotification(`Page copied! ${n} properties.`);
        } else {
          showNotification("Page copy failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPagePaste) {
    btnPagePaste.addEventListener("click", async () => {
      try {
        const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
        if (!q4_page_snapshot) {
          showNotification("No page snapshot to paste. Copy first.", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const selection = await getPageSelection();
        if (!selection.props && !selection.modules) {
          showNotification("Select at least Properties or Modules.", "error");
          return;
        }
        const modsDataCount = Object.keys((q4_page_snapshot.modules && q4_page_snapshot.modules.data) || {}).length;
        if (selection.modules && modsDataCount > 0) {
          // Destructive path → explicit confirmation gate (v0.7.5).
          showModulesPasteConfirm(q4_page_snapshot, selection, tab.id);
          return;
        }
        if (selection.modules && modsDataCount === 0) {
          showNotification("Modules selected but no contents copied. Run Copy contents first (or uncheck Modules).", "error");
          return;
        }
        showNotification("Pasting page…");
        const res = await sendMessageToTab(tab.id, { action: "PAGE_INJECT", data: q4_page_snapshot, selection });
        if (res && res.success) {
          renderPagePasteReport(res);
          const skipped = (res.missedProps || []).filter(m => m.panel !== "modules");
          showNotification(skipped.length
            ? `${res.appliedCount} pasted, ${skipped.length} skipped. Review, then Save manually.`
            : `${res.appliedCount} page fields pasted! Review, then Save manually.`);
        } else {
          showNotification("Page paste failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  // ---- Modules paste confirmation gate (v0.7.5, destructive) ----
  async function showModulesPasteConfirm(snapshot, selection, tabId) {
    if (!pagePasteReport) return;
    const modsDataCount = Object.keys((snapshot.modules && snapshot.modules.data) || {}).length;
    const propsNote = selection.props ? `paste ${snapshot.properties?.count || 0} properties, ` : "";
    pagePasteReport.innerHTML =
      `<div class="mb-1 text-on-surface font-medium">Confirm modules paste</div>` +
      `<div class="mb-2 text-on-surface">This will ${propsNote}inactivate the existing modules on this page and provision ${modsDataCount} modules from the snapshot (2-step per module, returning via the Section tab).</div>` +
      `<div class="flex gap-2">` +
      `<button data-modules-confirm="proceed" class="flex-1 bg-primary text-on-primary h-[32px] rounded-md font-medium text-[12px]">Proceed</button>` +
      `<button data-modules-confirm="cancel" class="flex-1 bg-surface-container-high text-on-surface h-[32px] rounded-md font-medium text-[12px] border border-outline-variant">Cancel</button>` +
      `</div>`;
    pagePasteReport.querySelector('[data-modules-confirm="cancel"]').addEventListener("click", () => updatePageReportView());
    pagePasteReport.querySelector('[data-modules-confirm="proceed"]').addEventListener("click", async () => {
      try {
        if (selection.props) {
          showNotification("Pasting properties first…");
          const r1 = await sendMessageToTab(tabId, { action: "PAGE_INJECT", data: snapshot, selection: { props: true, modules: false } });
          if (!r1 || !r1.success) {
            showNotification("Properties paste failed: " + ((r1 && r1.error) || "unknown"), "error");
            return;
          }
          renderPagePasteReport(r1);
        }
        showNotification("Starting inactivation… the tab will navigate.");
        const r2 = await sendMessageToTab(tabId, { action: "PAGE_PASTE_MODULES_START", selection });
        if (r2 && r2.success) {
          showNotification(r2.total ? `Inactivating ${r2.total} modules…` : "Nothing to inactivate.");
          window.close();
        } else {
          showNotification("Modules paste failed: " + ((r2 && r2.error) || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  // ---- Paste run status (v0.7.5) ----
  const pagePasteStatus = document.getElementById("pagePasteStatus");

  async function updatePagePasteView() {
    if (!pagePasteStatus) return;
    const { q4_page_paste, q4_page_snapshot } = await chrome.storage.local.get(["q4_page_paste", "q4_page_snapshot"]);
    if (!q4_page_paste || !q4_page_paste.phase) {
      const last = q4_page_snapshot && q4_page_snapshot.modulesPaste;
      const abort = q4_page_snapshot && q4_page_snapshot.pasteAbort;
      if (abort) {
        const exp = (abort.expected && abort.expected.section) || "?";
        const act = (abort.actual && abort.actual.section) || "?";
        pagePasteStatus.innerHTML = `<span class="text-error">⚠ Last run aborted — wrong page (expected Section ${esc(exp.slice(0, 8))}, now on ${esc(act.slice(0, 8))}). Extension error; nothing else was touched. Start a new Paste to retry.</span>`;
      } else if (last && last.created) {
        const errs = Object.keys(last.errors || {}).length;
        pagePasteStatus.innerHTML = `<span class="text-on-surface">Last provision: ${last.created.length} created${errs ? ` • ${errs} with errors` : ""}.</span>`;
      } else {
        pagePasteStatus.innerHTML = "";
      }
      return;
    }
    const done = (q4_page_paste.done || []).length;
    const errs = Object.keys(q4_page_paste.errors || {}).length;
    const total = q4_page_paste.total || 0;
    const phaseLabel = q4_page_paste.phase === "inactivate" ? "Inactivating existing modules"
      : q4_page_paste.phase === "create" ? "Creating modules" : ("Phase: " + q4_page_paste.phase);
    // v0.7.7: last trace + stalled indicator + manual Resume lever.
    const trace = q4_page_paste.trace || [];
    const lastTrace = trace.length ? trace[trace.length - 1] : null;
    let stalled = "";
    try {
      if (q4_page_paste.updatedAt && (Date.now() - new Date(q4_page_paste.updatedAt).getTime() > 60000)) {
        stalled = ` • stalled since ${new Date(q4_page_paste.updatedAt).toLocaleTimeString()}`;
      }
    } catch (_) {}
    pagePasteStatus.innerHTML =
      `<span class="text-on-surface">${esc(phaseLabel)}: ${done}/${total} done${errs ? ` • ${errs} failed` : ""}${esc(stalled)}.</span> Do not close this window; the tab navigates automatically. ` +
      `${lastTrace ? `<div class="text-on-surface-variant font-mono-data text-[10px] truncate">last: ${esc(lastTrace.msg)}</div>` : ""}` +
      `<div class="flex gap-3 mt-1"><button data-page-paste-resume class="text-primary text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Resume</button>` +
      `<button data-page-paste-cancel class="text-error text-[10px] font-medium hover:underline focus:outline-none rounded px-1">Cancel paste</button></div>`;
    const resumeBtn = pagePasteStatus.querySelector("[data-page-paste-resume]");
    if (resumeBtn) {
      resumeBtn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (!tab?.id) return;
          const res = await sendMessageToTab(tab.id, { action: "PAGE_PASTE_RESUME" });
          showNotification(res && res.success ? `Resume requested${res.detail ? ": " + res.detail : "."}` : "Resume failed: " + ((res && res.error) || "unknown"), res && res.success ? "success" : "error");
          await updatePagePasteView();
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    }
    const cancelBtn = pagePasteStatus.querySelector("[data-page-paste-cancel]");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", async () => {
        try {
          const tab = await getActiveTab();
          if (tab?.id) {
            try { await sendMessageToTab(tab.id, { action: "PAGE_PASTE_CANCEL" }); } catch (_) {}
          } else {
            await chrome.storage.local.remove("q4_page_paste");
          }
          await updatePagePasteView();
          showNotification("Paste cancelled. Progress so far is kept.");
        } catch (err) {
          showNotification(err.message, "error");
        }
      });
    }
  }

  // ---- Page modules crawl (v0.7.4) ----
  const pageCrawlStatus = document.getElementById("pageCrawlStatus");
  const btnPageCrawl = document.getElementById("btnPageCrawl");
  const btnPageCrawlCancel = document.getElementById("btnPageCrawlCancel");

  async function updatePageCrawlView() {
    if (!pageCrawlStatus) return;
    const { q4_page_crawl } = await chrome.storage.local.get("q4_page_crawl");
    const showCancel = (show) => {
      if (!btnPageCrawlCancel) return;
      btnPageCrawlCancel.classList.toggle("hidden", !show);
      btnPageCrawlCancel.classList.toggle("flex", show);
    };
    if (!q4_page_crawl || !q4_page_crawl.queue) {
      pageCrawlStatus.textContent = "No crawl running.";
      showCancel(false);
      return;
    }
    const done = (q4_page_crawl.done || []).length;
    const errs = Object.keys(q4_page_crawl.errors || {}).length;
    const total = q4_page_crawl.total || (done + q4_page_crawl.queue.length + errs);
    pageCrawlStatus.innerHTML = `<span class="text-on-surface">Crawling module contents: ${done}/${total} done${errs ? ` • ${errs} failed` : ""}.</span> Do not close this window; the tab navigates automatically.`;
    showCancel(true);
  }

  if (btnPageCrawl) {
    btnPageCrawl.addEventListener("click", async () => {
      try {
        const { q4_page_snapshot } = await chrome.storage.local.get("q4_page_snapshot");
        if (!q4_page_snapshot) {
          showNotification("Copy the page first (Copy button above).", "error");
          return;
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Starting module crawl… the tab will navigate.");
        const res = await sendMessageToTab(tab.id, { action: "PAGE_CRAWL_START" });
        if (res && res.success) {
          showNotification(`Crawling ${res.total} modules…`);
          window.close();
        } else {
          showNotification("Crawl failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  // ---- Bulk delete scan (v0.8.0, read-only) ----
  const bulkStatus = document.getElementById("bulkStatus");
  const btnBulkScan = document.getElementById("btnBulkScan");
  const btnBulkCancel = document.getElementById("btnBulkCancel");
  const bulkInitialsInput = document.getElementById("bulkInitialsInput");

  function setBulkCancelVisible(show) {
    if (!btnBulkCancel) return;
    btnBulkCancel.classList.toggle("hidden", !show);
    btnBulkCancel.classList.toggle("flex", show);
  }

  const btnBulkResume = document.getElementById("btnBulkResume");
  const btnBulkDeleteResume = document.getElementById("btnBulkDeleteResume");

  function setBulkResumeVisible(show) {
    if (!btnBulkResume) return;
    btnBulkResume.classList.toggle("hidden", !show);
    btnBulkResume.classList.toggle("flex", show);
  }

  function setBulkDeleteResumeVisible(show) {
    if (!btnBulkDeleteResume) return;
    btnBulkDeleteResume.classList.toggle("hidden", !show);
    btnBulkDeleteResume.classList.toggle("flex", show);
  }

  async function sendBulkResume() {
    try {
      const tab = await getActiveTab();
      if (!tab?.id) return;
      const res = await sendMessageToTab(tab.id, { action: "BULK_RESUME" });
      if (res && res.success) {
        showNotification(res.resumed ? `Resumed${res.detail ? ": " + res.detail : "."}` : "Nothing to resume.");
        if (res.resumed) window.close();
      } else {
        showNotification("Resume failed: " + (res?.error || "unknown"), "error");
      }
    } catch (err) {
      showNotification(err.message, "error");
    }
  }

  if (btnBulkResume) btnBulkResume.addEventListener("click", sendBulkResume);
  if (btnBulkDeleteResume) btnBulkDeleteResume.addEventListener("click", sendBulkResume);

  async function updateBulkView() {
    if (!bulkStatus) return;
    const { q4_bulk_scan } = await chrome.storage.local.get("q4_bulk_scan");
    if (!q4_bulk_scan) {
      bulkStatus.textContent = "Open a CMS list page and click Scan.";
      setBulkCancelVisible(false);
      await updateBulkDeleteView();
      return;
    }
    const t = q4_bulk_scan.totals || { pending: 0, deleted: 0 };
    const pages = (q4_bulk_scan.visited || []).length;
    if (q4_bulk_scan.done) {
      bulkStatus.innerHTML = `<span class="text-on-surface">✓ Scan complete: ${t.pending} pending, ${t.deleted} already deleted, across ${pages} page(s).</span>`;
      setBulkCancelVisible(false);
    } else {
      bulkStatus.innerHTML = `<span class="text-on-surface">Scanning… ${t.pending + t.deleted} rows seen on ${pages} page(s).</span> Do not close the tab; it paginates automatically.`;
      setBulkCancelVisible(true);
    }
    // v0.8.5: Resume offered whenever an unfinished scan exists.
    try {
      const active = q4_bulk_scan && !q4_bulk_scan.done;
      setBulkResumeVisible(!!active);
    } catch (_) {}
    await updateBulkDeleteView();
  }

  // ---- Bulk delete run (v0.8.4) ----
  const bulkDeleteStatus = document.getElementById("bulkDeleteStatus");
  const bulkProceedRow = document.getElementById("bulkProceedRow");
  const btnBulkProceed = document.getElementById("btnBulkProceed");
  const btnBulkProceedLabel = document.getElementById("btnBulkProceedLabel");
  const btnBulkDeleteCancel = document.getElementById("btnBulkDeleteCancel");

  function setBulkDeleteCancelVisible(show) {
    if (!btnBulkDeleteCancel) return;
    btnBulkDeleteCancel.classList.toggle("hidden", !show);
    btnBulkDeleteCancel.classList.toggle("flex", show);
  }

  async function updateBulkDeleteView() {
    if (!bulkProceedRow) return;
    const { q4_bulk_scan, q4_bulk_state, q4_bulk_last } = await chrome.storage.local.get(["q4_bulk_scan", "q4_bulk_state", "q4_bulk_last"]);
    const pending = (q4_bulk_scan && q4_bulk_scan.done) ? ((q4_bulk_scan.totals || {}).pending || 0) : 0;
    if (q4_bulk_state && q4_bulk_state.phase) {
      bulkProceedRow.classList.remove("hidden");
      const done = (q4_bulk_state.done || []).length;
      const errs = Object.keys(q4_bulk_state.errors || {}).length;
      const total = q4_bulk_state.total || pending;
      const phaseLabel = q4_bulk_state.phase === "verify" ? "Verifying" : "Deleting";
      if (btnBulkProceedLabel) btnBulkProceedLabel.textContent = `${phaseLabel}… ${done}/${total}`;
      if (btnBulkProceed) btnBulkProceed.disabled = true;
      if (bulkDeleteStatus) bulkDeleteStatus.innerHTML = `<span class="text-on-surface">${phaseLabel}… ${done}/${total} done${errs ? ` • ${errs} failed` : ""}.</span> Do not close the tab.`;
      setBulkDeleteCancelVisible(true);
      setBulkDeleteResumeVisible(true);
      return;
    }
    if (btnBulkProceed) btnBulkProceed.disabled = false;
    setBulkDeleteCancelVisible(false);
    setBulkDeleteResumeVisible(false);
    if (pending > 0) {
      bulkProceedRow.classList.remove("hidden");
      if (btnBulkProceedLabel) btnBulkProceedLabel.textContent = `Delete ${pending} items`;
      if (bulkDeleteStatus) bulkDeleteStatus.innerHTML = `<span class="text-error">This will delete ${pending} items (initials required above). Deleted items stay deleted — Cancel keeps progress.</span>`;
    } else {
      bulkProceedRow.classList.add("hidden");
      if (q4_bulk_last) {
        const errs = Object.keys(q4_bulk_last.errors || {}).length;
        if (bulkDeleteStatus) bulkDeleteStatus.innerHTML = `<span class="text-on-surface">✓ Last run: ${q4_bulk_last.deleted} of ${q4_bulk_last.total} deleted${errs ? ` • ${errs} failed` : ""}.</span>`;
      } else if (bulkDeleteStatus) {
        bulkDeleteStatus.innerHTML = "";
      }
    }
  }

  if (btnBulkProceed) {
    btnBulkProceed.addEventListener("click", async () => {
      try {
        const initials = (bulkInitialsInput && bulkInitialsInput.value.trim()) || "";
        if (!initials) {
          showNotification("Enter your initials first (required Comments).", "error");
          return;
        }
        await chrome.storage.local.set({ q4_bulk_initials: initials });
        const tab = await getActiveTab();
        if (!tab?.id) return;
        const ok = confirm(`Delete scanned pending items with initials "${initials}"? This cannot be undone.`);
        if (!ok) return;
        showNotification("Starting delete… the tab will navigate.");
        const res = await sendMessageToTab(tab.id, { action: "BULK_DELETE_START", initials });
        if (res && res.success) {
          showNotification(`Deleting ${res.total} items…`);
          window.close();
        } else {
          showNotification("Delete failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnPageCrawlCancel) {
    btnPageCrawlCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "PAGE_CRAWL_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_page_crawl");
        }
        await updatePageCrawlView();
        await updatePageView();
        showNotification("Crawl cancelled. Contents already copied are kept.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnBulkDeleteCancel) {
    btnBulkDeleteCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "BULK_DELETE_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_bulk_state");
        }
        await updateBulkDeleteView();
        showNotification("Delete cancelled. Deleted items stay deleted.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  async function loadBulkInitials() {
    if (!bulkInitialsInput) return;
    const { q4_bulk_initials } = await chrome.storage.local.get("q4_bulk_initials");
    if (q4_bulk_initials) bulkInitialsInput.value = q4_bulk_initials;
  }

  if (bulkInitialsInput) {
    bulkInitialsInput.addEventListener("change", async () => {
      await chrome.storage.local.set({ q4_bulk_initials: bulkInitialsInput.value.trim() });
    });
  }

  if (btnBulkScan) {
    btnBulkScan.addEventListener("click", async () => {
      try {
        if (bulkInitialsInput && bulkInitialsInput.value.trim()) {
          await chrome.storage.local.set({ q4_bulk_initials: bulkInitialsInput.value.trim() });
        }
        const tab = await getActiveTab();
        if (!tab?.id) return;
        showNotification("Scanning list… the tab will paginate.");
        const res = await sendMessageToTab(tab.id, { action: "BULK_SCAN_START" });
        if (res && res.success) {
          showNotification("Scan running…");
          window.close();
        } else {
          showNotification("Scan failed: " + (res?.error || "unknown"), "error");
        }
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  if (btnBulkCancel) {
    btnBulkCancel.addEventListener("click", async () => {
      try {
        const tab = await getActiveTab();
        if (tab?.id) {
          try { await sendMessageToTab(tab.id, { action: "BULK_SCAN_CANCEL" }); } catch (_) {}
        } else {
          await chrome.storage.local.remove("q4_bulk_scan");
        }
        await updateBulkView();
        showNotification("Scan cancelled. Progress so far is kept.");
      } catch (err) {
        showNotification(err.message, "error");
      }
    });
  }

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.q4_bulk_scan) updateBulkView();
      if (area === "local" && (changes.q4_bulk_state || changes.q4_bulk_last)) updateBulkDeleteView();
    });
  } catch (_) {}

  // Initial render
  await updateClipboardView();
  await updateHistoryView();
  await updatePresetsView();
  await renderBrandingPanels();
  await updateBrandingView();
  await updatePasteReportView();
  await renderPageSelection();
  await updatePageView();
  await updatePageReportView();
  await updatePageCrawlView();
  await updatePagePasteView();
  await loadBulkInitials();
  await updateBulkView();
});