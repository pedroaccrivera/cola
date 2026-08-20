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
          files: ["scripts/floating-toolbar.css"]
        });
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ["scripts/content.js"]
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

  // 3. Copy from Active Tab (DIAG: also triggers MAIN world probe)
  btnCopyActive.addEventListener("click", async () => {
    try {
      const tab = await getActiveTab();
      if (!tab?.id) return;

      // DIAG: probe MAIN world before extract (requires scripting permission)
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "MAIN", files: ["scripts/diag-main.js"] });
      } catch (diagErr) {
        console.warn("[Q4Cloner][DIAG] MAIN probe via scripting failed (fallback to <script> injection in content.js)", diagErr.message);
      }

      const response = await sendMessageToTab(tab.id, { action: "EXTRACT_MODULE" });
      if (response && response.success) {
        console.log("[Q4Cloner][DIAG][POPUP] EXTRACT_MODULE response", {
          contentEditor: response.data.contentEditor ? { type: response.data.contentEditor.type, rawLen: (response.data.contentEditor.raw||"").length, htmlLen: (response.data.contentEditor.html||"").length } : null,
          propCount: response.data.propCount,
          hasContent: !!response.data.contentEditor
        });
        await chrome.storage.local.set({ q4_copied_module: response.data });
        await addToHistory(response.data);
        await updateClipboardView();
        showNotification(response.data.contentEditor ? `Copied! ${response.data.contentEditor.type} ${(response.data.contentEditor.html||response.data.contentEditor.raw||"").length} chars + ${response.data.propCount} props` : `Copied! ${response.data.propCount} props (no HTML/WYSIWYG detected — see console)`);
      }
    } catch (err) {
      showNotification(err.message, "error");
      console.error("[Q4Cloner][DIAG][POPUP] Copy failed", err);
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

  // Initial render
  await updateClipboardView();
  await updateHistoryView();
  await updatePresetsView();
});