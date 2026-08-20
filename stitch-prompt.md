# Stitch Prompt File — Cola: CMS Module Duplicator

## App Context

**Cola** is a Chrome Extension (Manifest V3) for Q4 CMS administrators. It duplicates module configurations between CMS edit pages — copy all form fields from one tab and paste them into another. The extension popup is 380px wide and 520px tall.

**Core workflow:** User opens a CMS module edit page → clicks "Copy from Tab" → all form data is captured → user switches to another CMS page → clicks "Paste to Tab" → data is injected into the destination form.

**Current UI elements (must exist in every version):**

| Element | Type | Description |
|---------|------|-------------|
| Header bar | Brand + version | App name "Cola", subtitle "CMS Module Duplicator", version badge "v0.3" |
| Clipboard card | Status card | Shows "Empty" or "Ready" badge, module metadata (title, definition, region, properties count) when loaded, and a "Clear" action |
| Action grid | 2-column button row | "Copy from Tab" (primary) and "Paste to Tab" (success) |
| Tab navigation | 2 tabs | "Recent Copies (Last 10)" and "Presets" |
| History list | Scrollable list | Up to 10 items showing module title + metadata, with load/delete actions per item |
| Preset save bar | Input + button | Text input for preset name + "Save" button |
| Preset list | Scrollable list | Named presets with load/delete actions per item |
| Footer actions | Link buttons | "Export JSON" and "Import JSON" |
| Notification | Toast banner | Success/error messages that auto-dismiss after 3 seconds |

**Target context:** Chrome extension popup rendered at 380x520px. Must feel like a utility tool — fast, predictable, zero friction.

---

## Version 1 — Q4 Traditional (Enterprise CMS Aesthetic)

### Prompt

```
Design a Chrome extension popup UI (380x520px) for a tool called "Cola - CMS Module Duplicator". The interface should look like it belongs inside the Q4 CMS admin panel — a corporate enterprise content management system.

DESIGN SYSTEM (Q4 CMS):
- Font family: "Open Sans" (weights 400, 600, 700)
- Primary color: #0f5ca3 (buttons, headings, active states)
- Accent color: #f1af0f (gold — alt buttons, highlights)
- Link color: #3498db (h2, links, add buttons)
- Body text: #2a3035
- Gray text: #545b62 (controls, labels)
- Muted text: #939ba0 (placeholders)
- Success green: #1abc9c (checkboxes, active states)
- Border color: #e0e0e0
- Panel background: #f7f7f7
- Input background: #eee (light mode)
- Border radius: 3px consistently
- Base font size: 13px
- Button padding: 9px 30px (primary), uppercase text
- Input height: 40px with 15px horizontal padding

CSS reference for buttons:
  .action {
    background: #0f5ca3; color: white; padding: 9px 30px;
    border-radius: 3px; text-transform: uppercase; font-weight: bold;
    border: none; cursor: pointer; transition: .3s;
  }
  .action--alt { background: #f1af0f; color: #2a3035; }

CSS reference for form controls:
  .control-input {
    height: 40px; padding: 0 15px; font: 13px "Open Sans";
    color: #545b62; border: 1px solid #e0e0e0; border-radius: 3px;
    background: #eee; outline: none;
  }
  .control-input:focus { background: #ccc; }

CSS reference for panels:
  .panel {
    background: #f7f7f7; padding: 20px 30px;
    margin-bottom: 1rem; border-radius: 3px;
  }

CSS reference for headings:
  h1 { font: bold 18px "Open Sans"; color: #0f5ca3; border-bottom: 1px solid #e0e0e0; }
  h2 { font: bold 15px "Open Sans"; color: #3498db; border-bottom: 1px solid #e0e0e0; }
  h3 { font: bold 14px "Open Sans"; color: #f1af0f; }

LAYOUT STRUCTURE (top to bottom):
1. HEADER BAR: Dark background (#2a3035), white text. Left: app name "Cola" in bold 15px Open Sans, subtitle "CMS Module Duplicator" in 11px. Right: version badge "v0.3" in a small rounded tag with #f1af0f background and dark text.

2. CLIPBOARD STATUS PANEL: A #f7f7f7 background panel with 20px/30px padding. Title "Active Clipboard" in 11px uppercase bold #545b62. Status badge: gray pill showing "Empty" or green pill showing "Ready". When ready, show module metadata in a dl/dd layout — label #545b62 on left at 180px width, value #2a3035 on right. Properties: Title, Definition, Region, Properties count. Bottom-right: red text button "Clear" (#ec6a4c).

3. ACTION BUTTONS ROW: Two primary buttons side by side. Left: "Copy from Tab" — #0f5ca3 background, white text, uppercase, bold, 3px border-radius. Right: "Paste to Tab" — #1abc9c background, white text, same styling. Equal width, 9px vertical padding, 15px horizontal.

4. TAB STRIP: Horizontal tabs with bottom border #e0e0e0. Active tab: #0f5ca3 text with 2px bottom border in #0f5ca3. Inactive: #545b62 text. Tab labels: "Recent Copies" and "Presets". Below tabs, a #e0e0e0 separator line.

5. LIST AREA (below tabs): Scrollable container, max-height ~160px. Each list item: white background, 1px #e0e0e0 border, 3px radius, 10px/15px padding. Item layout: left column has title (13px bold #2a3035) and meta line (11px #939ba0 showing region + definition). Right side: small icon buttons for load (blue) and delete (red).

6. PRESET SAVE BAR (inside Presets tab): A text input with .control-input styling (40px height, #eee bg, #e0e0e0 border) next to a small gold "Save" button (#f1af0f bg, dark text).

7. FOOTER: Thin top border #e0e0e0. Two link-style buttons: "Export JSON" and "Import JSON" in #3498db, 12px, no background.

8. NOTIFICATION: A small centered bar that appears on success (#1abc9c bg, white text) or error (#ec6a4c bg, white text), auto-hiding after 3 seconds.

VISUAL CHARACTER: Corporate, structured, consistent with enterprise CMS aesthetics. No playful elements. Dense but organized. Think: "this tool was built by the same team that built the CMS."
```

---

## Version 2 — Minimalist (Speed & Clarity)

### Prompt

```
Design a Chrome extension popup UI (380x520px) for a tool called "Cola - CMS Module Duplicator". The design philosophy is radical minimalism — every element earns its space. No decorative elements, no emojis, no color for color's sake. The user is a power user who wants to act fast.

TYPOGRAPHY:
- Primary font: "Inter" (or system font stack: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif)
- Use font weight as the primary hierarchy tool: 700 for titles, 600 for labels, 400 for body, 300 for muted text
- Base size: 13px, with 11px for metadata and 10px for micro labels
- Line height: 1.5 for readability

COLOR PALETTE:
- Background: #ffffff (pure white, no tints)
- Text primary: #111827 (near-black)
- Text secondary: #6b7280 (medium gray)
- Text muted: #9ca3af
- Borders: #e5e7eb (light gray, 1px)
- Focus ring: #2563eb (blue, 2px outline offset)
- Success: #059669 (muted green, used sparingly for status only)
- Danger: #dc2626 (muted red, for destructive actions)
- No gradients, no shadows, no border-radius larger than 4px

LAYOUT STRUCTURE:
1. HEADER: Single row, no background color. Left: "Cola" in 14px/700 weight, black. Below it: "CMS Module Duplicator" in 10px/400 weight, gray. Right: "v0.3" in a simple 1px gray border pill, 10px text. Separator: 1px gray bottom border.

2. CLIPBOARD CARD: No background, no border, no shadow. Just a subtle 1px top border separator. Title "Clipboard" in 11px/600 uppercase, gray, with letter-spacing 0.5px. Status: inline text — "Empty" in gray or "Ready" in green, no badge/pill, just colored text. When ready, show metadata as a compact table: label in gray left-aligned, value in black right-aligned, using a simple 2-column grid with 2px row gaps. Properties: Title, Definition, Region, Count. A "Clear" text button in red, 11px, aligned right.

3. ACTION BUTTONS: Two buttons in a single row. "Copy" on left, "Paste" on right. Each button: full-width of its column, 36px height, font 12px/600, no uppercase, no icons. Copy button: #111827 background, white text. Paste button: #059669 background, white text. 4px border-radius. Hover: darken 10%. No gap between buttons — they share a border ( Copy has right-radius 0, Paste has left-radius 0, creating a joined appearance).

4. TAB NAVIGATION: Minimal — just two text labels at the same row height. Active tab: black text with 2px bottom border in black. Inactive: gray text, no border. 4px/12px padding. Separator: 1px gray line below.

5. LIST AREA: Scrollable, max-height 150px. Each item: no border, no background. Just a 1px bottom separator in light gray. Layout: title (12px/600 black) on left, meta (10px gray) below. Right side: two small text buttons — "Load" in blue and "X" in gray (no icon, just the letter). Hover on item: very subtle #f9fafb background.

6. PRESET SAVE BAR: A single-line text input (36px height, 1px gray border, 4px radius, 12px font) next to a "Save" button (same styling as action buttons but in gray — #374151 bg, white text, 36px height). Joined appearance like the action buttons.

7. FOOTER: 1px top border, padding-top 8px. Two text links: "Export" and "Import" in blue (#2563eb), 11px, no underline. Hover: underline.

8. NOTIFICATION: A single-line text bar, centered, with success (green text on white) or error (red text on white). No background color, no border. Just colored text that fades in and out.

VISUAL CHARACTER: Anti-design. The interface should feel like a developer tool — clean, sharp, no wasted pixels. Think: "a well-documented CLI rendered as a GUI." No emojis anywhere. No decorative icons. Pure function.
```

---

## Version 3 — Neo-Brutalist (Raw & Bold)

### Prompt

```
Design a Chrome extension popup UI (380x520px) for a tool called "Cola - CMS Module Duplicator". The design should be neo-brutalist: raw, bold, unapologetic. No soft corners, no subtle shadows, no gradients. Thick borders, flat colors, oversized type, visible structure. The interface should feel handmade and intentional, not polished by committee.

TYPOGRAPHY:
- Primary font: "Space Grotesk" or "DM Sans" (bold geometric sans-serif)
- Alternatively use system monospace: "SF Mono", "Fira Code", monospace for labels
- Title: 20px, 900 weight (black), ALL CAPS
- Labels: 12px, 700 weight, UPPERCASE, letter-spacing 1px
- Body: 13px, 500 weight
- Muted: 11px, 400 weight

COLOR PALETTE:
- Background: #f0ebe3 (warm off-white, like raw paper)
- Primary action: #ff5722 (vibrant orange-red)
- Secondary action: #1a1a1a (near-black)
- Accent: #ffd600 (bright yellow)
- Success: #00c853 (neon green)
- Danger: #d50000 (bright red)
- Text: #1a1a1a
- Borders: #1a1a1a (black, 2-3px solid — always visible)
- No border-radius anywhere (or max 2px if absolutely needed)
- No box-shadow ever
- No gradients

LAYOUT STRUCTURE:
1. HEADER: Full-width background in #1a1a1a (black). Title "COLA" in 24px/900 weight, ALL CAPS, bright yellow (#ffd600) text. Below it: "CMS MODULE DUPLICATOR" in 10px/700, white, letter-spacing 2px. Right corner: "v0.3" in a yellow pill with black text, 3px black border. The header should feel like a construction sign.

2. CLIPBOARD CARD: 3px solid black border, no radius, yellow (#ffd600) background. Title "CLIPBOARD" in 11px/700 uppercase, black, letter-spacing 2px. Status: large bold text — "EMPTY" in gray or "READY" in black. When ready, show module info in a brutalist table format: 3px black border between cells, alternating white/#f0ebe3 row backgrounds. Properties stacked vertically with thick horizontal rules between them. "CLEAR" button: black text on red (#d50000) background, 3px black border, uppercase, bold.

3. ACTION BUTTONS: Two large buttons, full-width, stacked vertically (not side by side). "COPY FROM TAB" on top: #ff5722 background, white text, 3px black border, 14px/900 uppercase, 16px vertical padding. "PASTE TO TAB" below: #1a1a1a background, white text, same border and sizing. No border-radius. On hover: invert colors (black bg becomes white, white text becomes black). These buttons should dominate the interface — they are the primary actions.

4. TAB NAVIGATION: Bold, visible tabs. Active tab: #ffd600 background, black text, 3px black border, 3px bottom border that merges with content area. Inactive: white background, black text, same border. Tab text: 12px/700 uppercase, letter-spacing 1px. The tab strip itself has a 3px black bottom border.

5. LIST AREA: Scrollable, max-height 140px. Each item: 2px solid black bottom border, 8px/12px padding. Title (13px/700) on left, metadata (10px gray) below. Right side: two icon buttons in small square containers — "Load" (blue #2196f3 background, black text) and "Delete" (red #d50000 background, white text), both with 2px black borders. Hover: item gets yellow (#ffd600) left border, 4px wide.

6. PRESET SAVE BAR: Text input with 3px black border, no radius, white background, 13px font, 12px padding. Next to it: "SAVE" button — #ffd600 background, black text, 3px black border, uppercase, bold. Both elements have the same height (40px).

7. FOOTER: 3px black top border. Two text buttons: "EXPORT JSON" and "IMPORT JSON" in black, 11px/700 uppercase, letter-spacing 1px. On hover: yellow highlight background.

8. NOTIFICATION: Full-width bar at bottom, 3px top border. Success: #00c853 background, black text, bold. Error: #d50000 background, white text, bold. Both in 12px/700 uppercase. No animation — just appear/disappear.

VISUAL CHARACTER: Bold, raw, confident. Like a zine or a protest poster. The interface should feel like it was designed by someone who has strong opinions and doesn't care about "user-friendly" conventions — but paradoxically, this makes it extremely scannable and memorable. High contrast = fast recognition. Every element shouts.
```

---

## Version 4 — Disruptive / Hyper-Functional (Non-Conventional Layout)

### Prompt

```
Design a Chrome extension popup UI (380x520px) for a tool called "Cola - CMS Module Duplicator". The design should be disruptive — challenge conventional popup layouts — but remain extremely functional. Every pixel must serve a purpose. Think of it as a cockpit or a mission control panel for CMS administrators.

TYPOGRAPHY:
- Primary font: "JetBrains Mono" or "Fira Code" (monospace — because this is a power tool)
- Fallback: system monospace stack
- All text is monospaced, giving a terminal/hacker aesthetic
- Sizes: 10px for metadata, 11px for labels, 12px for body, 14px for titles
- Weight: 400 for body, 700 for emphasis, no 300 or 200

COLOR PALETTE:
- Background: #0d1117 (GitHub dark theme dark)
- Surface: #161b22 (elevated cards/panels)
- Border: #30363d (subtle dark borders)
- Primary action: #58a6ff (bright blue)
- Secondary action: #8b949e (gray)
- Success: #3fb950 (green)
- Danger: #f85149 (red)
- Warning: #d29922 (amber)
- Text primary: #c9d1d9
- Text secondary: #8b949e
- Text muted: #484f58
- Accent highlight: #1f6feb (used for active states and focus)

LAYOUT STRUCTURE — NON-CONVENTIONAL:
The layout breaks from the standard "header → card → buttons → list → footer" pattern. Instead, use a DENSE LAYOUT with a STATUS BAR and COMPACT SECTIONS.

1. TOP STATUS BAR (fixed at top): Full-width, 32px height, background #161b22, border-bottom 1px #30363d. Left side: green dot (●) or gray dot (○) indicating clipboard status, followed by "Cola v0.3" in 10px monospace. Right side: "EXPORT" and "IMPORT" as tiny text buttons (10px, gray, monospace). This bar is always visible and contains the most persistent information.

2. CLIPBOARD SECTION (compact): No card wrapper. Just a labeled section with a thin #30363d top border. Section label: "> clipboard" in 10px green (#3fb950), monospace, like a terminal prompt. Content area: when empty, show gray text "No module loaded" in 11px. When ready, show a MINI JSON-LIKE display: module title in bright blue, properties as key-value pairs with keys in gray and values in white, using monospace alignment. This should look like reading a config file. A small "x clear" button in red, top-right of this section.

3. PRIMARY ACTIONS — FLOATING CONTROL BAR (the key disruption): Instead of traditional buttons, use a FIXED BOTTOM BAR that acts like a command palette. Background: #161b22, border-top: 2px solid #1f6feb (blue accent). Two large action areas side by side:
   - LEFT HALF: "> COPY" in 14px/700 bright blue. Subtitle: "from active tab" in 10px gray.
   - RIGHT HALF: "> PASTE" in 14px/700 green (#3fb950). Subtitle: "to active tab" in 10px gray.
   Each half is a clickable area with a subtle hover highlight (#1f6feb20 for copy, #3fb95020 for paste). The ">" prefix gives a terminal/CLI feel.

4. TABS — AS COMPACT PILL ROW: Instead of a full tab strip, use two small pills below the clipboard section. Active: #1f6feb background, white text, 10px/700 uppercase. Inactive: transparent bg, gray text, 1px #30363d border. Tiny — 10px font, 4px/8px padding. Label them "HISTORY" and "PRESETS".

5. LIST AREA — COMPACT TABLE STYLE: Scrollable, max-height 180px (takes advantage of vertical space). Each item is a single row: no borders, alternating subtle background (#0d1117 / #161b22). Layout: index number (1., 2., 3.) in gray, then title (12px/700 white), then truncated metadata (10px gray, right-aligned). Right side: tiny action icons — a play triangle (▶) for load and an × for delete, both in 10px, gray with colored hover (blue for load, red for delete). The table-like density allows more items visible at once.

6. PRESET SAVE — INLINE: Inside the Presets tab, the save bar is a single line: "> " prompt character in green, then a text input that looks like a terminal input (transparent bg, bottom-only border in #30363d, 12px monospace, blinking cursor feel), followed by "[SAVE]" in blue brackets, acting as a submit button. This feels like typing a command.

7. NOTIFICATION — TOAST IN CORNER: Small 200px toast, bottom-right corner (not full-width). Dark background (#161b22), 1px colored left border (green for success, red for error), monospace text. Fades in/out with a subtle slide animation.

8. MICRO-INTERACTIONS: When a module is copied, the COPY area briefly flashes green. When pasted, the PASTE area briefly flashes green. The clipboard section has a brief pulse animation when data loads. These should be subtle — 200ms color transitions, not bouncing or scaling.

VISUAL CHARACTER: Terminal meets mission control. The interface should feel like operating a system, not using an app. The monospace font, dark theme, and "> " prompt characters create a hacker/power-user aesthetic. The dense layout maximizes information density. The floating control bar at the bottom makes the primary actions impossible to miss. This is the most information-dense and action-optimized of all four versions — zero decoration, maximum signal.
```

---

## How to Use These Prompts

1. Open [stitch.withgoogle.com](https://stitch.withgoogle.com/)
2. Select **Web** layout, **Desktop** or **Popup** size
3. Copy one prompt block at a time (between the ``` markers)
4. Paste into the Stitch prompt input
5. Click "Generate designs"
6. After the first generation, refine with follow-up prompts like:
   - "Make the clipboard card taller and show more metadata"
   - "Increase the size of the Copy and Paste buttons"
   - "Add a dark/light theme toggle"
   - "Show 5 history items instead of 3"

**Refinement tip:** Stitch rebuilds the whole screen on each prompt. Keep changes incremental — one modification per follow-up prompt.
