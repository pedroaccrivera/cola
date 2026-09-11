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
          files: ["scripts/content.js", "scripts/bulk-delete.js"]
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
  await loadBulkInitials();
  await updateBulkView();
});