# Cola (v0.11.1)

**Cola** is a lightweight Google Chrome Extension (Manifest V3) built to clone and duplicate full module configurations in the Q4 CMS (Evergreen and Legacy) across pages, sections, and client projects with a single click.

> **The name:** *cola* is a double entendre — copying/pasting, and the school/college cheat sheet. Both are shortcuts: clone the full configuration instead of rebuilding it by hand.

---

## 🚀 How to Install in Google Chrome

Follow these steps to load the extension in Developer Mode:

### Step-by-Step Installation:

1. Open **Google Chrome**.
2. Navigate to:
   `chrome://extensions`
   and press `Enter`.
3. In the top-right corner, enable the **"Developer mode"** toggle.
4. In the top-left corner, click **"Load unpacked"**.
5. Select this project folder:
   `clone-module/`
6. **"Cola"** is now active and ready to use!
7. *(Tip)*: Click the puzzle icon 🧩 on the Chrome toolbar and pin 📌 **Cola** for instant access.

---

## 🎛️ Features & Capabilities

### 1. Active Clipboard & One-Click Clear
- **Live Status Card**: Shows title, module type, region, and property count currently stored.
- **🗑️ Clear Clipboard**: Clears the active clipboard instantly with one click.

### 2. Recent Copies History (Last 10)
- Automatically saves a rolling history of the **last 10 copied modules**.
- **📋 Use**: Loads any previous module from history back into the active clipboard.
- **📥 Direct Paste**: Pastes a selected history item directly into the active tab in one action.
- **🗑️ Delete / Clear All**: Manage and clear your history list at any time.

### 3. Saved Presets & Templates
- Save frequently used configurations (e.g., *"News 3-col Grid"*, *"FAQ Accordion Default"*, *"Executive Team Cards"*) with custom names.
- Load presets into the clipboard anytime across different client projects.

### 4. Export / Import JSON
- Export module configurations as `.json` files to share with teammates.
- Import `.json` files directly into the clipboard.

### 5. Global Branding Clone
- Copy/paste the 7 Global Branding panels (Settings, Fonts, Colors, Module/Global/Navigation/Banner styling) across projects.
- Panel selection, blocking overlay, skipped-field report with in-page marks, Locate/Dismiss, Export/Import JSON. Manual Save.

### 6. Page Clone (Properties + Modules)
- Copy a page's properties (incl. Select2, document pickers, Page Type) and all its active modules (sequential crawl reusing the module cloner).
- Paste with Properties ✓ / Modules ✓ checkboxes: applies properties, inactivates existing destination modules, provisions each module 2-step (top-3 → Save → full → Save) returning via the Section tab, saving the mother page between creations. Closest-match selects, wrong-page abort, full trace. Manual page Save for props.

### 7. Bulk Inactivate List Items
- Scan a CMS list grid on the current page or across all pages (page-scope selector, this-page default; all-pages keeps the directed pager walk with guaranteed termination), then inactivate every pending item: unchecks each item's Active box and clicks Save per item, verifying the checkbox on the reloaded item page. Cancel/Resume anytime, FAB controls, last-run report. Reversible — items can be re-activated.

---

## 🧪 How to Test

### 1. Local Test Lab (`test-lab.html`)
1. Double-click or open `test-lab.html` in Google Chrome.
2. You will see two side-by-side modules:
   - **Source Module (Left)**: Configured with 130+ properties.
   - **Destination Module (Right)**: Blank / reset properties.
3. Click **"1. Copy from Source Module"**:
   - The log will confirm the capture of title, definition, grid groups, and all table properties.
4. Click **"2. Paste into Destination Module"**:
   - All fields on the right will populate instantly and show a green visual highlight.
5. Click **"3. Validate 100% Match"**:
   - The equivalence report verifies all values match accurately.

---

### 2. Testing on Live Q4 CMS (e.g. `novagold2026corp.s4.q4web.com`)

#### A. Cloning to an existing module:
1. Open the configuration editor of the module you want to clone.
2. Click the blue **"📋 Copy Module"** button on the in-page toolbar at the top (or in the extension Popup).
3. A toast notification will confirm: *"Module Name copied! (X properties)"*.
4. Navigate to the destination page/project and open the target module edit screen.
5. Click the green **"📥 Paste Module"** button.
6. Inputs, Select2 dropdowns, grid layouts, and style properties will be populated.
7. Click **Save** in the CMS.

#### B. Creating a new module from a clone (CMS 2-Step Workflow):
> **Note**: In the Q4 CMS, newly created modules only render *Module Title*, *Module Definition*, and *Region Name* initially. Detailed properties only appear after the first *Save*.
1. With the module copied to your clipboard, open the new module creation page.
2. Click **"📥 Paste Module"**: Cola fills in the *Title*, *Definition*, and *Region*.
3. Click **Save** in the CMS.
4. The CMS reloads the page rendering the full properties and style accordions.
5. Click **"📥 Paste Module"** again: all 130+ detailed properties and grid widths are populated.
6. Click **Save**.

---

## 📁 File Structure

```
clone-module/
├── manifest.json            # Manifest V3 configuration
├── popup/
│   ├── popup.html           # Popup UI (Recent, Page, Branding, Bulk, Presets tabs)
│   ├── popup.js             # Controller for clipboard, history, presets, page, branding, bulk & JSON
│   └── popup.css            # Clean popup styling
├── scripts/
│   ├── content.js           # Content script: module/page extract+inject, toolbars, message router
 │   ├── content-main.js      # MAIN-world bridge (editors, Save/inactivate clicks, postbacks)
│   ├── branding.js          # Global Branding 7-panel clone engine
│   ├── page.js              # Page properties + modules crawl/provision engine
 │   ├── bulk-inactivate.js # List scan + batch inactivate engine (+ own overlay CSS)
│   └── floating-toolbar.css # In-page toolbar and toast styles
├── icons/
│   ├── icon-16.png
│   ├── icon-48.png
│   └── icon-128.png
├── test-lab.html            # Local interactive test lab
└── README.md                # Installation and usage guide
```