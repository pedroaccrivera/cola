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

  // Theme: apply stored preference (default: follow OS), toggle persists choice
  async function applyTheme(theme) {
    if (theme === "dark") {
      document.body.setAttribute("data-theme", "dark");
    } else {
      document.body.removeAttribute("data-theme");
    }
    if (btnThemeToggle) {
      btnThemeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
      btnThemeToggle.title = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
    }
  }

  (async () => {
    const { q4_theme } = await chrome.storage.local.get("q4_theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    await applyTheme(q4_theme || (prefersDark ? "dark" : "light"));
  })();

  btnThemeToggle.addEventListener("click", async () => {
    const isDark = document.body.hasAttribute("data-theme");
    const next = isDark ? "light" : "dark";
    await applyTheme(next);
    await chrome.storage.local.set({ q4_theme: next });
  });

  function showNotification(msg, type = "success") {
    notification.textContent = msg;
    notification.className = `notification show ${type}`;
    setTimeout(() => {
      notification.className = "notification";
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
    const newItem = {
      id: Date.now().toString(),
      title,
      definition: moduleData.topLevel?.definition?.text || "Unknown",
      region: moduleData.topLevel?.region?.text || "ContentPane",
      propCount: moduleData.propCount || Object.keys(moduleData.properties || {}).length,
      copiedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      data: moduleData
    };

    const filtered = q4_copy_history.filter(h => h.title !== newItem.title || h.definition !== newItem.definition);
    const updated = [newItem, ...filtered].slice(0, 10);
    await chrome.storage.local.set({ q4_copy_history: updated });
    await updateHistoryView();
  }

  // Render clipboard summary card
  async function updateClipboardView() {
    const { q4_copied_module } = await chrome.storage.local.get("q4_copied_module");

    if (!q4_copied_module) {
      clipboardStatus.textContent = "Empty";
      clipboardStatus.className = "badge";
      clipboardDetails.innerHTML = `
        <p class="empty-text">No module copied yet. Open an edit page in the CMS and click <strong>Copy</strong>.</p>
      `;
      return;
    }

    clipboardStatus.textContent = "Ready";
    clipboardStatus.className = "badge badge-ready";

    const title = q4_copied_module.topLevel?.title || "(Untitled)";
    const type = q4_copied_module.topLevel?.definition?.text || "Unknown";
    const region = q4_copied_module.topLevel?.region?.text || "ContentPane";
    const propCount = q4_copied_module.propCount || Object.keys(q4_copied_module.properties || {}).length;

    clipboardDetails.innerHTML = `
      <div class="module-info-item">
        <span class="info-label">Title:</span>
        <span class="info-val">${title}</span>
      </div>
      <div class="module-info-item">
        <span class="info-label">Definition:</span>
        <span class="info-val">${type}</span>
      </div>
      <div class="module-info-item">
        <span class="info-label">Region:</span>
        <span class="info-val">${region}</span>
      </div>
      <div class="module-info-item">
        <span class="info-label">Properties:</span>
        <span class="info-val">${propCount} items</span>
      </div>
    `;
  }

  // Render history list (last 10)
  async function updateHistoryView() {
    const { q4_copy_history = [] } = await chrome.storage.local.get("q4_copy_history");
    historyList.innerHTML = "";

    if (q4_copy_history.length === 0) {
      historyList.innerHTML = `<p class="empty-text">No recent copies in history.</p>`;
      return;
    }

    q4_copy_history.forEach((item, index) => {
      const el = document.createElement("div");
      el.className = "list-item";
      el.innerHTML = `
        <div class="item-info">
          <span class="item-title">${item.title}</span>
          <span class="item-meta">${item.definition} • ${item.propCount} props • ${item.copiedAt}</span>
        </div>
        <div class="item-actions">
          <button class="btn-icon" data-history-action="load" data-index="${index}" title="Load to active clipboard">📋</button>
          <button class="btn-icon" data-history-action="paste" data-index="${index}" title="Direct paste to active tab">📥</button>
          <button class="btn-icon" data-history-action="delete" data-index="${index}" title="Remove from history">🗑️</button>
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

  // Render presets list
  async function updatePresetsView() {
    const { q4_presets = [] } = await chrome.storage.local.get("q4_presets");
    presetList.innerHTML = "";

    if (q4_presets.length === 0) {
      presetList.innerHTML = `<p class="empty-text">No saved presets yet.</p>`;
      return;
    }

    q4_presets.forEach((preset, index) => {
      const item = document.createElement("div");
      item.className = "list-item";
      item.innerHTML = `
        <div class="item-info">
          <span class="item-title">${preset.name}</span>
          <span class="item-meta">${preset.data.topLevel?.definition?.text || "Module"} • ${preset.data.propCount || 0} props</span>
        </div>
        <div class="item-actions">
          <button class="btn-icon" data-preset-action="load" data-index="${index}" title="Load to active clipboard">📋</button>
          <button class="btn-icon" data-preset-action="delete" data-index="${index}" title="Delete preset">🗑️</button>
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

  // Tab switching
  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      const targetPane = document.getElementById(btn.dataset.tab);
      if (targetPane) targetPane.classList.add("active");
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
        showNotification("Module configurations copied successfully!");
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

  // Initial render
  await updateClipboardView();
  await updateHistoryView();
  await updatePresetsView();
});