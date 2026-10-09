# Obsidian Utility Design System

## Overview

**Name:** Obsidian Utility  
**Product:** Cola (Chrome Extension, Manifest V3)  
**Default Theme:** Light (default), with optional Dark mode  
**Target Platform:** Chrome extension popup (380px × 520px) + in-page floating toolbar  
**Design Philosophy:** Power-user focused, clinical, high-density, "Command Center" aesthetic with tonal layering in dark mode and crisp outlines in light mode.

### Theme Switching

Apply themes via `data-theme` attribute on `<html>` or `body`:

```html
<!-- Light mode (default) -->
<html data-theme="light">

<!-- Dark mode -->
<html data-theme="dark">

<!-- Auto-fallback to OS preference -->
@media (prefers-color-scheme: dark) {
  html { data-theme: dark; }
}
```

---

## Design Tokens

All tokens defined as CSS custom properties. Two root levels:

### `:root` (Light Theme — default)

```css
:root {
  /* ===== COLOR TOKENS ===== */
  --color-surface: #fef7ff;
  --color-surface-dim: #ded8e1;
  --color-surface-bright: #fef7ff;
  --color-surface-container-lowest: #ffffff;
  --color-surface-container-low: #f7f2fa;
  --color-surface-container: #f3edf7;
  --color-surface-container-high: #ece6f0;
  --color-surface-container-highest: #e6e0e9;
  --color-on-surface: #1d1b20;
  --color-on-surface-variant: #49454f;
  --color-inverse-surface: #323034;
  --color-inverse-on-surface: #f5eff5;
  --color-outline: #79747e;
  --color-outline-variant: #cac4d0;
  --color-surface-tint: #65558f;
  --color-primary: #4d3d75;
  --color-on-primary: #ffffff;
  --color-primary-container: #65558f;
  --color-on-primary-container: #e0d2ff;
  --color-inverse-primary: #cfbdfe;
  --color-secondary: #625b71;
  --color-on-secondary: #ffffff;
  --color-secondary-container: #e8def9;
  --color-on-secondary-container: #686177;
  --color-tertiary: #7d5260;
  --color-on-tertiary: #ffffff;
  --color-tertiary-container: #b5ae5a;
  --color-on-tertiary-container: #454100;
  --color-error: #b3261e;
  --color-on-error: #ffffff;
  --color-error-container: #ffdad6;
  --color-on-error-container: #93000a;
  --color-primary-fixed: #e9ddff;
  --color-primary-fixed-dim: #cfbdfe;
  --color-on-primary-fixed: #210f47;
  --color-on-primary-fixed-variant: #4d4800;
  --color-secondary-fixed: #e8def9;
  --color-secondary-fixed-dim: #ccc2dc;
  --color-on-secondary-fixed: #1e192b;
  --color-on-secondary-fixed-variant: #4a4358;
  --color-tertiary-fixed: #eee68b;
  --color-tertiary-fixed-dim: #d1c972;
  --color-on-tertiary-fixed: #1f1c00;
  --color-on-tertiary-fixed-variant: #4d4800;
  --color-background: #fdf8fd;
  --color-on-background: #1c1b1f;
  --color-surface-variant: #e6e1e6;
  
  /* ===== TYPOGRAPHY TOKENS ===== */
  --font-family-headline: "Hanken Grotesk";
  --font-family-body: Inter;
  --font-family-mono: jetbrainsMono;
  --font-size-headline-sm: 16px;
  --font-size-body-md: 14px;
  --font-size-body-sm: 12px;
  --font-size-label-caps: 10px;
  --font-size-mono-data: 12px;
  --font-weight-normal: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;
  --line-height-tight: 1.25;
  --line-height-normal: 1.5;
  --letter-spacing-normal: 0.05em;
  
  /* ===== SPACING TOKENS ===== */
  --spacing-container-padding: 12px;
  --spacing-stack-gap: 8px;
  --spacing-element-gap: 4px;
  --spacing-list-item-y: 6px;
  --spacing-list-item-x: 10px;
  
  /* ===== SHAPE TOKENS ===== */
  --radius-sm: 0.125rem;
  --radius-default: 0.25rem;
  --radius-md: 0.375rem;
  --radius-lg: 0.5rem;
  --radius-full: 9999px;
  
  /* ===== ELEVATION TOKENS ===== */
  --elevation-0: none;
  --elevation-1: 0 1px 2px rgba(0,0,0,0.05);
  --elevation-2: 0 2px 4px rgba(0,0,0,0.08);
  --elevation-3: 0 4px 12px rgba(0,0,0,0.15);
}
```

### `[data-theme="dark"]` (Dark Theme)

```css
[data-theme="dark"] {
  /* ===== COLOR TOKENS ===== */
  --color-surface: #1d1b20;
  --color-surface-dim: #0e0e10;
  --color-surface-bright: #3a383d;
  --color-surface-container-lowest: #0b0a0d;
  --color-surface-container-low: #1d1b20;
  --color-surface-container: #211f26;
  --color-surface-container-high: #2b2930;
  --color-surface-container-highest: #36343b;
  --color-on-surface: #e6e0e9;
  --color-on-surface-variant: #cac4d0;
  --color-inverse-surface: #e6e1e7;
  --color-inverse-on-surface: #323034;
  --color-outline: #938f99;
  --color-outline-variant: #49454f;
  --color-surface-tint: #cfbcff;
  --color-primary: #cfbcff;
  --color-on-primary: #381e72;
  --color-primary-container: #4f378a;
  --color-on-primary-container: #e9ddff;
  --color-inverse-primary: #655590;
  --color-secondary: #cdc0e9;
  --color-on-secondary: #332d41;
  --color-secondary-container: #4b4163;
  --color-on-secondary-container: #bbafd7;
  --color-tertiary: #efc34a;
  --color-on-tertiary: #3f2e00;
  --color-tertiary-container: #d5c86e;
  --color-on-tertiary-container: #5c5300;
  --color-error: #ffb4ab;
  --color-on-error: #690005;
  --color-error-container: #93000a;
  --color-on-error-container: #ffdad6;
  --color-primary-fixed: #e9ddff;
  --color-primary-fixed-dim: #cfbcff;
  --color-on-primary-fixed: #210f48;
  --color-on-primary-fixed-variant: #4d3d76;
  --color-secondary-fixed: #e9ddff;
  --color-secondary-fixed-dim: #cdc0e9;
  --color-on-secondary-fixed: #1f1635;
  --color-on-secondary-fixed-variant: #4b4163;
  --color-tertiary-fixed: #f2e487;
  --color-tertiary-fixed-dim: #d5c86e;
  --color-on-tertiary-fixed: #201c00;
  --color-on-tertiary-fixed-variant: #4f4700;
  --color-background: #141317;
  --color-on-background: #e6e1e7;
  --color-surface-variant: #363438;
  
  /* ===== TYPOGRAPHY TOKENS (same as light) ===== */
  --font-family-headline: "Hanken Grotesk";
  --font-family-body: Inter;
  --font-family-mono: JetBrains Mono;
  --font-size-headline-sm: 16px;
  --font-size-body-md: 14px;
  --font-size-body-sm: 12px;
  --font-size-label-caps: 10px;
  --font-size-mono-data: 12px;
  --font-weight-normal: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;
  --line-height-tight: 1.25;
  --line-height-normal: 1.5;
  --letter-spacing-normal: 0.05em;
  
  /* ===== SPACING TOKENS (same as light) ===== */
  --spacing-container-padding: 12px;
  --spacing-stack-gap: 8px;
  --spacing-element-gap: 4px;
  --spacing-list-item-y: 6px;
  --spacing-list-item-x: 10px;
  
  /* ===== SHAPE TOKENS (same as light) ===== */
  --radius-sm: 0.125rem;
  --radius-default: 0.25rem;
  --radius-md: 0.375rem;
  --radius-lg: 0.5rem;
  --radius-full: 9999px;
  
  /* ===== ELEVATION TOKENS — DARK MODE: TONAL LAYERING ===== */
  --elevation-0: none;
  --elevation-1: 0 1px 2px rgba(0,0,0,0.05);
  --elevation-2: 0 2px 4px rgba(0,0,0,0.15);
  --elevation-3: 0 4px 12px rgba(0,0,0,0.3);
}
```

### Custom Extended Tokens (Success & Warning)

The base Obsidian Utility system lacks dedicated success/emerald tokens. These are custom extensions for this design system:

```css
/* ===== SUCCESS / EMERALD TOKENS (custom extensions) ===== */
--success: #81c784;           /* Primary success green */
--success-container: #1b5e20; /* Dark success bg */
--on-success: #003300;        /* Success text on dark */
--on-success-container: #c8e6c9; /* Success bg on text */

--warning: #efc34a;           /* Primary warning amber */
--warning-container: #5c5300; /* Dark warning bg */
--on-warning: #201c00;        /* Warning text on dark */
--on-warning-container: #f2e487; /* Warning bg on text */

/* ===== MATERIAL MAP (for reference — maps to original hex values) ===== */
/* 
   Original → Custom Token Mapping:
   #10B981 (success paste btn) → var(--success) 
   #059669 (success btn) → var(--success)
   #dcfce7 (badge-ready bg) → var(--success-container)
   #15803d (badge-ready color) → var(--on-success)
   #F59E0B (warn toast border) → var(--warning)
   #ecfdf5 (highlight bg) → var(--success-container) tint
*/
```

---

## Typography

### Font Declaration

```css
@font-face {
  font-family: "Hanken Grotesk";
  font-weight: 600;
  src: url("../fonts/HankenGrotesk-SemiBold.woff2") format("woff2"),
       url("../fonts/HankenGrotesk-SemiBold.woff") format("woff");
}

@font-face {
  font-family: Inter;
  font-weight: 400;
  src: url("../fonts/Inter-Regular.woff2") format("woff2"),
       url("../fonts/Inter-Regular.woff") format("woff");
}

@font-face {
  font-family: Inter;
  font-weight: 600;
  src: url("../fonts/Inter-SemiBold.woff2") format("woff2"),
       url("../fonts/Inter-SemiBold.woff") format("woff");
}

@font-face {
  font-family: Inter;
  font-weight: 700;
  src: url("../fonts/Inter-Bold.woff2") format("woff2"),
       url("../fonts/Inter-Bold.woff") format("woff");
}

@font-face {
  font-family: JetBrains Mono;
  font-weight: 400;
  src: url("../fonts/JetBrainsMono-Regular.woff2") format("woff2"),
       url("../fonts/JetBrainsMono-Regular.woff") format("woff");
}
```

### Font Sizes & Weights (per token)

| Token | Size | Weight | Line Height | Usage |
|-------|------|--------|-------------|-------|
| `--font-size-headline-sm` | 16px | 600 | 1.25 (20px) | Headings, brand titles |
| `--font-size-body-md` | 14px | 400 | 1.5 (20px) | Body text |
| `--font-size-body-sm` | 12px | 400 | 1.5 (18px) | Small body |
| `--font-size-label-caps` | 10px | 700 | 1.2 (12px) | Uppercase labels, badges |
| `--font-size-mono-data` | 12px | 400 | 1.5 (18px) | Module IDs, technical properties |

### Font Family Application

- `body`: `var(--font-family-body)` (Inter)
- Headlines/brand: `var(--font-family-headline)` (Hanken Grotesk)
- Technical/metadata: `var(--font-family-mono)` (JetBrains Mono)
- Labels uppercase: `var(--font-family-body)` + `var(--font-size-label-caps)` + `var(--letter-spacing-normal)`

---

## Spacing & Layout

### Base Unit: 4px

All spacing derives from a 4px base unit.

```css
/* Container */
.popup-container {
  padding: var(--spacing-container-padding); /* 12px */
}

/* Vertical rhythm */
.stack-gap: var(--spacing-stack-gap); /* 8px */
element-gap: var(--spacing-element-gap); /* 4px */

/* Lists */
list-item-y: var(--spacing-list-item-y); /* 6px */
list-item-x: var(--spacing-list-item-x); /* 10px */
```

### Fixed-Width Popup

- Width: 380px (hard-constrained by Chrome extension API)
- Height: Min 520px, fluid based on content
- Safe margin: 12px around main content area

### Grid System

- Single-column layout for popup (flex column)
- In-page toolbar: inline-flex for action buttons
- Action grid: CSS Grid `grid-template-columns: 1fr 1fr` (2 columns)

---

## Elevation & Depth

### Dark Mode — Tonal Layering (No Shadows)

Depth is achieved through color tonal layering, not blurry shadows:

| Level | Token | Hex | Description |
|-------|-------|-----|-------------|
| 0 | `--color-surface-container-lowest` | `#0b0a0d` | Extension backdrop (pure obsidian) |
| 1 | `--color-surface-container` | `#211f26` | Module cards, list items |
| 2 | `--color-surface-container-high` | `#2b2930` | Hover / active state |
| 3 | `--color-surface-container-highest` | `#36343b` | Highest elevation (subtle separators) |

**Implementation:** Cards use `--color-surface-container` bg against `--color-surface-container-lowest` background. No `box-shadow` needed.

### Light Mode — Outlines + Soft Shadows

```css
/* Base layer */
background: var(--color-surface-container-low); /* #f7f2fa */

/* Module layer — white with outline */
.card, .list-item {
  background: var(--color-surface-container-lowest); /* #ffffff */
  border: 1px solid var(--color-outline-variant); /* #cac4d0 */
}

/* Active elevation */
.card:hover, .list-item:hover {
  background: var(--color-surface-container-low); /* #f7f2fa */
  border-color: var(--color-outline); /* #79747e */
}

/* Soft ambient shadow on modals/panels */
.modal, .panel {
  box-shadow: var(--elevation-2); /* 0 2px 4px rgba(0,0,0,0.08) */
}
```

### Shadow Values

| Token | Value | Usage |
|-------|-------|-------|
| `--elevation-0` | `none` | No shadow |
| `--elevation-1` | `0 1px 2px rgba(0,0,0,0.05)` | Minor depth |
| `--elevation-2` | `0 2px 4px rgba(0,0,0,0.08)` | Default elevation (light mode) |
| `--elevation-3` | `0 4px 12px rgba(0,0,0,0.15)` | Modal panels (dark mode) |

---

## Shape Language

### Border-Radius Tokens

| Token | Value | Usage |
|-------|-------|-------|
| `--radius-sm` | `0.125rem` (2px) | Tiny elements, icon badges |
| `--radius-default` | `0.25rem` (4px) | **Base radius** — buttons, inputs, small cards |
| `--radius-md` | `0.375rem` (6px) | List items, moderate cards |
| `--radius-lg` | `0.5rem` (8px) | Large cards, panels |
| `--radius-full` | `9999px` | Fully rounded pills, avatars |

### Radius Application by Component

- **Buttons** (`.btn`, `.q4-cloner-btn`): `--radius-default` (4px)
- **Inputs** (`.input-text`): `--radius-default` (4px)
- **Cards** (`.card`): `--radius-md` (6px) → reduced from 8px per spec
- **Badges** (`.badge`): `--radius-full` (full pill)
- **Toolbar** (`.q4-cloner-toolbar`): `--radius-default` (4px) — **added** (was 0px)
- **Notification** (`.notification`): `--radius-default` (4px)

---

## Component Mapping

### Complete Selector → Token Mapping

The following tables map every CSS selector in the current codebase to its corresponding design token for both themes.

#### `popup.css` — Full Mapping

| Selector | Property | Token Dark | Valor Dark | Token Light | Valor Light | Ação |
|----------|----------|-----------|-----------|-------------|------------|------|
| `body` | `font-family` | `Inter` | system stack → `Inter` | `Inter` | system stack → `Inter` | Replace stack |
| `body` | `background-color` | `--color-surface-container-lowest` | `#0b0a0d` | `--color-surface-container-low` | `#f7f2fa` | Set bg |
| `body` | `color` | `--color-on-surface` | `#e6e0e9` | `--color-on-surface` | `#1d1b20` | Set text |
| `.header` | `border-bottom` | `1px solid var(--color-outline-variant)` | `#49454f` | `1px solid var(--color-outline-variant)` | `#cac4d0` | replace |
| `.brand-title` | `color` | `--color-on-surface` | `#e6e0e9` | `--color-on-surface` | `#1d1b20` | Set text |
| `.brand-subtitle` | `color` | `--color-on-surface-variant` | `#cac4d0` | `--color-on-surface-variant` | `#49454f` | Set text |
| `.version-badge` | `background` | `--color-primary-container` | `#4f378a` | `--color-primary-container` | `#65558f` | Set bg |
| `.version-badge` | `color` | `--color-on-primary-container` | `#e9ddff` | `--color-on-primary-container` | `#e0d2ff` | Set text |
| `.version-badge` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | 6px → 4px |
| `.card` | `background` | `--color-surface-container` | `#211f26` | `--color-surface-container-lowest` | `#ffffff` | replace bg |
| `.card` | `border` | `1px solid var(--color-outline-variant)` | `#49454f` | `1px solid var(--color-outline-variant)` | `#cac4d0` | replace |
| `.card` | `border-radius` | `--radius-md` | `0.375rem` | `--radius-md` | `0.375rem` | 8px → keep or reduce |
| `.card` | `box-shadow` | **DELETE** (tonal layering) | — | `var(--elevation-2)` | `0 2px 4px rgba(0,0,0,0.08)` | dark: remove, light: add |
| `.card-title` | `color` | `--color-on-surface-variant` | `#cac4d0` | `--color-on-surface-variant` | `#49454f` | Set text |
| `.card-title` | `font-size` | `--font-size-label-caps` | `10px` | `--font-size-label-caps` | `10px` | 11px → 10px |
| `.card-title` | `font-weight` | `--font-weight-bold` | `700` | `--font-weight-bold` | `700` | maintain |
| `.card-title` | `text-transform` | `uppercase` + `var(--letter-spacing-normal)` | — | `uppercase` + `0.05em` | Add letter-spacing |
| `.badge` | `background` | `--color-surface-container-high` | `#2b2930` | `--color-surface-container-high` | `#ece6f0` | Set bg |
| `.badge` | `color` | `--color-on-surface-variant` | `#cac4d0` | `--color-on-surface-variant` | `#49454f` | Set text |
| `.badge` | `border-radius` | `--radius-full` | `9999px` | `--radius-full` | `9999px` | pill shape |
| `.badge.badge-ready` | `background` | **Custom: `--success-container`** | `#1b5e20` | **Custom: `--success-container`** | `#c8e6c9` | success green |
| `.badge.badge-ready` | `color` | **Custom: `--on-success`** | `#003300` | **Custom: `--on-success`** | `#ffffff` | success text |
| `.btn-text-danger` | `color` | `--color-error` | `#ffb4ab` | `--color-error` | `#b3261e` | Set text |
| `.btn-text-danger` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | 4px |
| `.btn-text-danger:hover` | `background` | `--color-error-container` | `#93000a` | `--color-error-container` | `#ffdad6` | hover bg |
| `.btn-text-danger:hover` | `color` | `--color-on-error-container` | `#ffdad6` | `--color-on-error-container` | `#93000a` | hover text |
| `.empty-text` | `color` | `--color-outline` | `#938f99` | `--color-outline` | `#79747e` | Set text |
| `.module-info-item` | `border-bottom` | `1px dashed var(--color-surface-container-high)` | `#2b2930` | `1px dashed var(--color-surface-container-high)` | `#ece6f0` | dashed border |
| `.info-label` | `color` | `--color-on-surface-variant` | `#cac4d0` | `--color-on-surface-variant` | `#49454f` | Set text |
| `.info-val` | `color` | `--color-on-surface` | `#e6e0e9` | `--color-on-surface` | `#1d1b20` | Set text |
| `.btn` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | 6px → 4px |
| `.btn-primary` | `background-color` | `--color-primary` | `#cfbcff` | `--color-primary` | `#65558f` | Set bg |
| `.btn-primary` | `color` | `--color-on-primary` | `#381e72` | `--color-on-primary` | `#ffffff` | Set text |
| `.btn-primary:hover` | `background-color` | `--color-primary-container` | `#4f378a` | `--color-primary-container` | `#65558f` | hover bg |
| `.btn-success` | `background-color` | **Custom: `--success`** | `#81c784` | **Custom: `--success`** | `#2e7d32` | paste btn bg |
| `.btn-success` | `color` | `--color-on-primary` | `#381e72` | `--color-on-primary` | `#ffffff` | paste btn text |
| `.btn-success:hover` | `background-color` | **Custom: `--success-container`** | `#1b5e20` | **Custom: `--success-container`** | `#c8e6c9` | hover bg |
| `.btn-secondary` | `background-color` | `--color-surface-container-high` | `#2b2930` | `--color-surface-container-high` | `#ece6f0` | Set bg |
| `.btn-secondary` | `color` | `--color-on-surface` | `#e6e0e9` | `--color-on-surface` | `#1d1b20` | Set text |
| `.btn-secondary:hover` | `background-color` | `--color-surface-container-highest` | `#36343b` | `--color-surface-container-highest` | `#e6e0e9` | hover bg |
| `.tab-nav` | `border-bottom` | `1px solid var(--color-outline-variant)` | `#49454f` | `1px solid var(--color-outline-variant)` | `#cac4d0` | replace |
| `.tab-btn` | `color` | `--color-on-surface-variant` | `#cac4d0` | `--color-on-surface-variant` | `#49454f` | Set text |
| `.tab-btn.active` | `color` | `--color-primary` | `#cfbcff` | `--color-primary` | `#65558f` | active text |
| `.tab-btn.active` | `border-bottom-color` | `--color-primary` | `#cfbcff` | `--color-primary` | `#65558f` | active bottom border |
| `.tab-btn:hover:not(.active)` | `color` | `--color-on-surface` | `#e6e0e9` | `--color-on-surface` | `#1d1b20` | hover text |
| `.section-subtitle` | `color` | `--color-on-surface-variant` | `#cac4d0` | `--color-on-surface-variant` | `#49454f` | Set text |
| `.input-text` | `border` | `1px solid var(--color-outline)` | `#938f99` | `1px solid var(--color-outline)` | `#79747e` | Set border |
| `.input-text` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | 6px → 4px |
| `.input-text:focus` | `border-color` | `--color-primary` | `#cfbcff` | `--color-primary` | `#65558f` | focus border |
| `.input-text:focus` | `box-shadow` | `0 0 0 2px rgba(2,132,199,0.15)` | custom | `0 0 0 2px rgba(101,85,143,0.15)` | custom | focus ring |
| `.list-item` | `background` | `--color-surface` | `#211f26` | `--color-surface-container-lowest` | `#ffffff` | Set bg |
| `.list-item` | `border` | `1px solid var(--color-outline-variant)` | `#49454f` | `1px solid var(--color-outline-variant)` | `#cac4d0` | Set border |
| `.list-item` | `border-radius` | `--radius-md` | `0.375rem` | `--radius-md` | `0.375rem` | 6px |
| `.list-item:hover` | `border-color` | `--color-outline` | `#938f99` | `--color-outline` | `#79747e` | hover border |
| `.list-item:hover` | `background` | `--color-surface-container-high` | `#2b2930` | `--color-surface-container-high` | `#ece6f0` | hover bg |
| `.item-title` | `color` | `--color-on-surface` | `#e6e0e9` | `--color-on-surface` | `#1d1b20` | Set text |
| `.item-meta` | `color` | `--color-outline` | `#938f99` | `--color-outline` | `#79747e` | Set text |
| `.btn-icon` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | 4px |
| `.btn-icon:hover` | `background` | `--color-surface-container-high` | `#2b2930` | `--color-surface-container-high` | `#ece6f0` | hover bg |
| `.footer-actions` | `border-top` | `1px solid var(--color-outline-variant)` | `#49454f` | `1px solid var(--color-outline-variant)` | `#cac4d0` | replace |
| `.btn-link` | `color` | `--color-primary` | `#cfbcff` | `--color-primary` | `#65558f` | Set text |
| `.btn-link:hover` | `text-decoration` | `underline` (safe override) | — | `underline` | — | always underline |
| `.notification` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | 6px → 4px |
| `.notification.success` | `background` | **Custom: `--success-container`** | `#1b5e20` | **Custom: `--success-container`** | `#c8e6c9` | success bg |
| `.notification.success` | `color` | **Custom: `--on-success`** | `#003300` | **Custom: `--on-success`** | `#ffffff` | success text |
| `.notification.error` | `background` | `--color-error-container` | `#93000a` | `--color-error-container` | `#ffdad6` | error bg |
| `.notification.error` | `color` | `--color-on-error-container` | `#ffdad6` | `--color-on-error-container` | `#93000a` | error text |

#### `floating-toolbar.css` — Full Mapping

| Selector | Property | Token Dark | Valor Dark | Token Light | Valor Light | Ação |
|----------|----------|-----------|-----------|-------------|------------|------|
| `.q4-cloner-toolbar` | `background` | `--color-surface-container` | `#211f26` | `--color-surface-container-lowest` | `#ffffff` | replace bg |
| `.q4-cloner-toolbar` | `border` | `1px solid var(--color-outline-variant)` | `#49454f` | `1px solid var(--color-outline-variant)` | `#cac4d0` | replace |
| `.q4-cloner-toolbar` | `font-family` | `Inter` | system → `Inter` | `Inter` | system → `Inter` | Replace stack |
| `.q4-cloner-toolbar` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | **ADD** (was 0px) |
| `.q4-cloner-btn` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | **ADD** (was 0px) |
| `.q4-cloner-btn-copy` | `background-color` | `--color-primary` | `#cfbcff` | `--color-primary` | `#65558f` | Set bg |
| `.q4-cloner-btn-copy` | `color` | `--color-on-primary` | `#381e72` | `--color-on-primary` | `#ffffff` | Set text |
| `.q4-cloner-btn-copy:hover` | `background-color` | `--color-primary-container` | `#4f378a` | `--color-primary-container` | `#65558f` | hover bg |
| `.q4-cloner-btn-paste` | `background-color` | **Custom: `--success`** | `#81c784` | **Custom: `--success`** | `#2e7d32` | paste btn bg |
| `.q4-cloner-btn-paste` | `color` | `--color-on-primary` | `#381e72` | `--color-on-primary` | `#ffffff` | Set text |
| `.q4-cloner-btn-paste:hover` | `background-color` | **Custom: `--success-container`** | `#1b5e20` | **Custom: `--success-container`** | `#c8e6c9` | hover bg |
| `.q4-cloner-badge` | `background-color` | `--color-surface-container-high` | `#2b2930` | `--color-surface-container-high` | `#ece6f0` | Set bg |
| `.q4-cloner-badge` | `color` | `--color-on-surface` | `#e6e0e9` | `--color-on-surface` | `#1d1b20` | Set text |
| `.q4-cloner-badge` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | **ADD** (was 0px) |
| `.q4-cloner-toast` | `background` | `--color-inverse-surface` | `#e6e1e7` | `--color-inverse-surface` | `#323034` | **Invert**: dark→light, light→dark |
| `.q4-cloner-toast` | `color` | `--color-inverse-on-surface` | `#323034` | `--color-inverse-on-surface` | `#f5eff5` | **Invert**: light-on-dark |
| `.q4-cloner-toast` | `font-family` | `Inter` | system → `Inter` | `Inter` | system → `Inter` | Replace stack |
| `.q4-cloner-toast` | `border-radius` | `--radius-default` | `0.25rem` | `--radius-default` | `0.25rem` | Add 4px |
| `.q4-cloner-toast.q4-toast-success` | `border-left` | `4px solid var(--success)` | `#81c784` | `4px solid var(--success)` | `#2e7d32` | success border |
| `.q4-cloner-toast.q4-toast-info` | `border-left` | `4px solid var(--color-primary)` | `#cfbcff` | `4px solid var(--color-primary)` | `#65558f` | info border |
| `.q4-cloner-toast.q4-toast-warn` | `border-left` | `4px solid var(--warning)` | `#efc34a` | `4px solid var(--warning)` | `#f57f17` | warn border |
| `.q4-cloner-highlight` | `outline` | `2px solid var(--success)` | `#81c784` | `2px solid var(--success)` | `#2e7d32` | highlight outline |
| `.q4-cloner-highlight` | `background-color` | **Custom: `--success-container` tint** | — | **Custom: `--success-container` tint** | — | success highlight bg |

### Token Legend for Tables above

- `--color-primary` = Primary purple (Dark: `#cfbcff`, Light: `#65558f`)
- `--color-on-primary` = White text on primary (Dark: `#381e72`, Light: `#ffffff`)
- `--color-primary-container` = Purple container (Dark: `#4f378a`, Light: `#65558f`)
- `--color-on-primary-container` = Text on primary container (Dark: `#e9ddff`, Light: `#e0d2ff`)
- `--color-outline-variant` = Outline gray (Dark: `#49454f`, Light: `#cac4d0`)
- `--color-outline` = Subtle outline (Dark: `#938f99`, Light: `#79747e`)
- `--color-surface-container` = Card surface (Dark: `#211f26`, Light: `#ffffff`)
- `--color-surface-container-low` = Light surface (Dark: `#0b0a0d`, Light: `#f7f2fa`)
- `--color-surface-container-high` = Elevated surface (Dark: `#2b2930`, Light: `#ece6f0`)
- `--radius-default` = 4px base radius
- `--radius-full` = Full pill radius (9999px)
- `--success` = Custom success green (Dark: `#81c784`, Light: `#2e7d32`)
- `--success-container` = Custom success dark bg (Dark: `#1b5e20`, Light: `#c8e6c9`)
- `--on-success` = Custom success text (Dark: `#003300`, Light: `#ffffff`)
- `--on-success-container` = Success bg on text (Dark: `#c8e6c9`, Light: `#1b5e20`)
- `--warning` = Custom warning amber (Dark: `#efc34a`, Light: `#f57f17`)
- `--warning-container` = Custom warning dark bg (Dark: `#5c5300`, Light: `#fff9c4`)
- `--on-warning` = Custom warning text (Dark: `#201c00`, Light: `#000000`)
- `--on-warning-container` = Warning bg on text (Dark: `#f2e487`, Light: `#5c5300`)

---

## Theme Switching Mechanics

### CSS Variable Swapping

The key pattern is using `[data-theme="dark"]` to override variables:

```css
/* Default (light) */
.btn-primary {
  background-color: var(--color-primary); /* #65558f light */
}

/* Dark mode override */
[data-theme="dark"] .btn-primary {
  background-color: var(--color-primary); /* #cfbcff dark */
}

/* Or per-selector */
[data-theme="dark"] .q4-cloner-toolbar {
  background: var(--color-surface-container); /* #211f26 */
}
```

### JavaScript Theme Toggle

```javascript
const html = document.documentElement;
const themeToggle = document.getElementById('theme-toggle');

themeToggle.addEventListener('click', () => {
  if (html.getAttribute('data-theme') === 'dark') {
    html.removeAttribute('data-theme');
  } else {
    html.setAttribute('data-theme', 'dark');
  }
});
```

### prefers-color-scheme Fallback

```css
@media (prefers-color-scheme: dark) {
  html {
    data-theme: dark;
  }
}
```

---

## Implementation Checklist

### ✅ Design Tokens (DESIGN.md — Complete)

- [x] Define `:root` variables (light theme)
- [x] Define `[data-theme="dark"]` variables (dark theme)
- [x] Add custom success/warning tokens
- [x] Define typography tokens (fonts, sizes, weights)
- [x] Define spacing tokens (4px base, gaps, padding)
- [x] Define radius tokens (sm → full)
- [x] Define elevation tokens (tonal layering dark, shadows light)

### ✅ popup.css — Refactoring (25 seletores afetados)

- [x] `body` — font-family, bg, color
- [x] `.header` — border-bottom → `var(--color-outline-variant)`
- [x] `.brand-title`, `.brand-subtitle` → color tokens
- [x] `.version-badge` — bg, color, border-radius
- [x] `.card` — bg, border, border-radius (8px→4px), box-shadow (dark: remove, light: add)
- [x] `.card-title` — font-size (11px→10px), letter-spacing
- [x] `.badge`, `.badge.badge-ready` — sucesso custom
- [x] `.btn-text-danger`, `.btn-text-danger:hover` → error tokens
- [x] `.empty-text` → outline token
- [x] `.module-info-item` → dashed surface-container-high
- [x] `.info-label`, `.info-val` → on-surface tokens
- [x] `.btn`, `.btn-primary`, `.btn-primary:hover` → primary tokens
- [x] `.btn-success`, `.btn-success:hover` → **custom success tokens**
- [x] `.btn-secondary`, `.btn-secondary:hover` → surface tokens
- [x] `.tab-nav` → outline-variant border
- [x] `.tab-btn`, `.tab-btn.active`, `.tab-btn:hover` → primary/on-surface tokens
- [x] `.section-subtitle` → on-surface-variant
- [x] `.input-text`, `.input-text:focus` → outline + primary focus
- [x] `.list-item`, `.list-item:hover` → surface tokens
- [x] `.item-title`, `.item-meta` → on-surface tokens
- [x] `.btn-icon`, `.btn-icon:hover` → surface-container-high
- [x] `.footer-actions` → outline-variant border
- [x] `.btn-link`, `.btn-link:hover` → primary color
- [x] `.notification`, `.notification.success` → **custom success tokens**
- [x] `.notification.error` → error tokens

### ✅ floating-toolbar.css — Refactoring (8 seletores afetados)

- [x] `.q4-cloner-toolbar` — bg, border, font-family, **border-radius** (add 4px)
- [x] `.q4-cloner-btn` — **border-radius** (add 4px)
- [x] `.q4-cloner-btn-copy` + hover → primary tokens
- [x] `.q4-cloner-btn-paste` + hover → **custom success tokens**
- [x] `.q4-cloner-badge` — bg, color, **border-radius** (add 4px)
- [x] `.q4-cloner-toast` — bg (inverse-surface), color (inverse-on-surface), font-family, **border-radius** (add 4px)
- [x] `.q4-cloner-toast.q4-toast-success` → **custom success** border-left
- [x] `.q4-cloner-toast.q4-toast-info` → primary border-left
- [x] `.q4-cloner-toast.q4-toast-warn` → **custom warning** border-left
- [x] `.q4-cloner-highlight` → **custom success** outline + bg

### ✅ Font Assets

- [x] Add `@font-face` declarations for:
  - Hanken Grotesk (semi-bold/600 weight)
  - Inter (regular/400, semi-bold/600, bold/700)
  - JetBrains Mono (regular/400)

### ✅ Testing

- [x] Verify light mode default rendering
- [x] Verify dark mode toggle via `data-theme="dark"`
- [x] Verify toast inversion (dark mode: light bg; light mode: dark bg)
- [x] Verify success tokens on paste button and badges
- [x] Verify warning toast border color
- [x] Verify border-radius applied consistently (no 0px corners)

### ✅ Documentation

- [x] DESIGN.md complete with all tokens and mappings
- [x] stitch-prompt.md created for Stitch generation
- [x] Git repo initialized with v0.3.0 commit

---

## Migration Notes

### From Current Codebase to DESIGN.md

**Major Changes:**

1. **Color values** — Replace all 30+ hardcoded hex values with `var()` calls
2. **Box-shadow** — Dark mode: delete all shadows; Light mode: replace with `--elevation-2`
3. **Border-radius** — Reduce 6px/8px to 4px (`--radius-default`); add 4px where missing (toolbar, buttons)
4. **Font-family** — Replace system stacks with `Inter`; add `@font-face` for Hanken Grotesk + JetBrains Mono
5. **Success colors** — New custom tokens; paste button turns green, badges turn green
6. **Toast inversion** — Dark mode gets light toast; light mode gets dark toast

**Files Modified:**
- `popup/popup.css` — 25 seletores refatorados
- `scripts/floating-toolbar.css` — 8 seletores refatorados
- `DESIGN.md` — New file (this document)
- `stitch-prompt.md` — Already created (separate prompt file)

**Files NOT Modified (intentionally):**
- `popup/popup.html` — Structure unchanged
- `popup/popup.js` — Logic unchanged
- `manifest.json` — Unchanged
- `scripts/content.js` — Unchanged
- `icons/` — Unchanged

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| v0.3.0 | — | Initial commit: extension UI, Obsidian Utility design system |
| v0.3.1 | — | DESIGN.md created with full token mapping |
| v0.3.2 | — | CSS refactoring to use design tokens |
| v0.4.0 | 2026-08-20 | Tailwind bundled overhaul: reference layout, html.dark toggle, Material Symbols, projectId extraction (s4.q4web.com), hidden Settings |
| v0.5.0 | 2026-08-20 | Fix embed (CodeMirror) & WYSIWYG (TinyMCE) via MAIN world bridge (isolated ↔ page) |
| v0.5.1 | 2026-09-09 | Floating toolbar collapsible FAB [icon]+[panel]+[arrow], inline SVG chevron, button/badge styles preserved |
| v0.6.0 | 2026-09-10 | Global Branding clone: 7-panel copy+paste (`scripts/branding.js`), accordion auto-open, react-select best-effort paste, file→dataURL (banner/fonts), separate `q4_branding_snapshot` + Export/Import JSON, popup Branding tab + toolbar 🎨 buttons, manual Save only |
| v0.6.1 | 2026-09-10 | react-select paste engine (menu mousedown + option click, `matchOption` exact→unique-prefix tiers), post-paste verification per panel, module select/multiselect destination checks (no silent fallback), blocking overlay "Cloning branding assets" with pointer capture + 30s auto-close done state |
| v0.6.2 | 2026-09-10 | Persistent paste report (`snapshot.lastPaste`, all skipped items, no cap) + in-page marking: skipped fields outlined red with custom tooltip (label, copied value w/ copy button, reason), `Locate` from popup/toolbar re-navigates + pins tooltip 3s, FAB `⚠ N skipped` badge with review panel, popup Last paste report (Copy report / Clear), structured `{panel,id,label,kind,wanted,got,reason}` |
| v0.6.3 | 2026-09-10 | Dismiss for skipped items: per-item ✕, per-panel Dismiss, Dismiss all (popup + FAB review), Restore + Show/Hide dismissed toggle, badge/review count only pending items, in-page red mark removed when its item is dismissed, Copy report flags `[dismissed]`, tailwind rebuild |
| v0.6.4 | 2026-09-10 | Locate overhaul: ancestor-only accordion opening + instant scroll + tooltip pinned immediately (was: full accordion sweep + 350ms delay), fallback forced-mount with 600ms timeout; missed tooltip redesigned in Obsidian identity (white card, outline, warning left band, token-based typography, mono value chips, primary Copy button, dark tonal theme); clean field labels everywhere (id shown as separate mono line) |
| v0.6.5 | 2026-09-10 | Skipped-field card made sticky + informative: Locate content comes from the persisted report (label + copied value survive React remounts/reloads), card no longer closes on its own — stays until ✕, outside click or Esc; action bar on the card: Copy value / Dismiss (writes report + removes in-page mark reactively, updates badge/popup) / ✕; hover preview kept for non-pinned marked fields |
| v0.7.0 | 2026-09-10 | Page clone foundation (branch `feat/page-clone`): `scripts/page.js` (`window.Q4Page`, detection via `.Body > .BodyInner > .AdminContent > .AdminContentDiv1 .edit-page > .left-half > dl`, read-only `extractProperties` → 21 fields + 3 skipped), `PAGE_PING/PAGE_EXTRACT` wiring, popup Page tab (Copy only; Paste lands in 0.7.1), separate `q4_page_snapshot` storage |
| v0.7.1 | 2026-09-10 | Page paste: `injectProperties` (id/name match, Select2 sync, radio/check, post-paste verify + structured missed), `PAGE_INJECT` + FAB 📄 Copy/Paste Page, popup checkboxes Properties ✓ / Modules ✓ (both default; Modules paste lands in 0.7.5), inline paste report, manual Save only |
| v0.7.2 | 2026-09-10 | Fix nested pairs: extract now queries ALL descendant `dt` (was `:scope > dt`, missed 8 pairs in div/span wrappers — Page Layout, Parent Section, Domain selects + 3 document pickers + Description + External URL) + orphan-radio sweep (`table.page-type` → Page Type group). Report parity with branding: blocking overlay, persistent `lastPaste`, in-page red marks + sticky tooltip (Copy value/Dismiss), `PAGE_LOCATE`, FAB ⚠ badge, popup Locate/Dismiss/Dismiss-all/Restore/Copy report/Clear + Export/Import JSON |
| v0.7.3 | 2026-09-10 | Modules discovery (no navigation): `findModulesTable` (the `h2.childform-title span.title == "Modules"` determines `table#tblModuleInstances` in its block) + `listModules` (`tr[id*="rtrModuleInstances"]`, skips `.badge-content--inactive`, captures name/region/href + ItemID/workflow/section) → `snapshot.modules.meta` + counts; Copy toast lists module count; popup Page tab renders 7 active + 1 skipped (fixture-verified). Contents crawl lands in 0.7.4 |
| v0.7.4 | 2026-09-10 | Modules copy crawl: same-tab sequential navigation over active edit-links with resume state in `q4_page_crawl` (survives WebForms postbacks, skips already-done, leaves unknown pages alone), reuses `extractData()` per module into `snapshot.modules.data` incrementally (cancel keeps partial progress), overlay progress per module, `PAGE_CRAWL_START/STATUS/CANCEL`, popup Copy-contents + live status + per-module prop counts. Read-only on origins, nothing touched on destinations |
| v0.7.5 | 2026-09-10 | Modules paste phase A (inactivate): explicit confirmation gate in popup (props note + inactivate/provision counts, Proceed/Cancel), `q4_page_paste` state machine (uncheck `chkActive` + primary Save in `.form-button-panel`, 2-attempt guard, errors never abort), CMS-native return via Section tab (`span.rtsTxt == "Section"` click + DOM poll, `destPageUrl` fallback), overlay progress, `PAGE_PASTE_MODULES_START/STATUS/CANCEL`, live paste status + cancel, `snapshot.inactivateSummary`. Creation loop lands in 0.7.6 |
| v0.7.6 | 2026-09-10 | Modules paste phase B (provision): per-module Add (`input submit` in the Modules `h2`) → top-3 (Title/Definition/Region, matched by value→text) → Save → full `injectData()` (result stored per module) → Save → CMS-native return via Section tab (`span.rtsTxt == "Section"` click + DOM poll, `destPageUrl` fallback); new-vs-full editor discriminators, per-step attempt guards, verify + `snapshot.modulesPaste` report, auto-chain from inactivate; popup last-provision summary |
| v0.7.7 | 2026-09-10 | Fix paste loops/stalls: success paths now splice the queue (`completeQueueItem`, deduped `done` — revisits impossible); every Save counts only after a REAL reload (`saveAndAwaitReload` via `beforeunload`, single click via split `findSaveButton`, retry-once then error+next, CMS `validationsummary` captured into errors); create step-full on a still-new editor redoes top-3 once; `state.trace` ring mirrored on overlay + popup "last trace" with stalled-since + manual Resume (`PAGE_PASTE_RESUME`); nothing marked done unconfirmed |
| v0.7.8 | 2026-09-10 | Fix CSP-blocked Save: the primary Save anchor uses `href="javascript:..."`, which the isolated world may not run — Save clicks now go through the MAIN world (`content-main.js clickSaveButton` + `q4cloner:save` bridge, same pattern as the CodeMirror/TinyMCE bridge), with isolated click as fallback; `Q4Page.setSaveImpl` installed at boot, `saveAndAwaitReload` awaits the async impl |
| v0.7.9 | 2026-09-10 | Module Type always resolves: label-first locate, wait-for-options, match chain exact-value→exact-text→loose-text→GLOBAL_1 (substring, approved), required pre-check (no wasted Save), applied rule in trace. Wrong-page guard: SectionId/workflow identity verified before every Add and on module pages — mismatch aborts the WHOLE run (`pasteAbort` record, error overlay, warn toast). FAB runs the full cycle (Copy/Copy-contents/Paste + progress + Cancel/Resume). Overlay re-shown on every boot while a run is active (no silent gaps) |
| v0.7.10 | 2026-09-10 | Fix orphaned crawl overlay at 7/7: finalize now hides the overlay (it only toasted), and the boot overlay only appears with pending items (empty queue = finalize imminent). Cancel crawl/paste also dismiss the overlay |
| v0.7.11 | 2026-09-10 | Fix false wrong-page abort: module editors carry a different SectionId than their mother page by design, so the identity guard no longer runs on module pages — only on the page editor, after the 2nd save + Section return, right before Add |
| v0.7.12 | 2026-09-10 | Fix CSP save failures + wrong-page endings: isolated world now refuses `javascript:` hrefs (clean error instead of CSP violation), MAIN save retries the bridge once, save path (`main`/`isolated`/`none`) recorded in errors/trace; every Section return in create flow verifies the mother page (`returnToMother`) and aborts on divergence; `parseItemId` tolerates ItemID/ItemId casing
| v0.7.13 | 2026-09-10 | Fio de Ariadne + wrong-page hardening: `[cola:page-paste]` console breadcrumbs on boot/nav/save/returns/guards (mirroring the persisted trace); strict mother identity (+ItemID) with abort; `go()` refuses empty targets; watchdog re-runs resume after save-without-unload; MAIN save path logged
| v0.7.14 | 2026-09-10 | Mother-page save between creations (CMS requires a saved page before adding modules — stale state created elsewhere): `pageDirty` flag consumed in `doCreateOnPage`, MAIN save reload-gated, double failure aborts the whole run; `pageIdentity` fully case-insensitive (fingerprint/guard finally see `ItemId` pages); step-resolution breadcrumb in `doCreateOnModule`
| v0.7.15 | 2026-09-10 | Closest-match selects + fail-fast mother: `closest-token` tier (token recall ≥0.5, tie-break fewest extras — "Home Page Layout" → "Home Page (Evergreen)"), shared matcher in props inject (fuzzy-aware verify, options listed on miss), `GLOBAL_1` restricted to Module Type; `motherReady()` required-check (External URL conditional) aborts upfront at start/transition with actionable message; per-reason abort texts
| v0.8.0 | 2026-09-10 | Bulk delete scan (branch `feat/bulk-delete` from main): `scripts/bulk-delete.js` (`window.Q4Bulk`) detects `table.grid-list[id$="_dataGrid"]` (refuses 0/>1 grids with diagnosis), read-only pager walk via MAIN `__doPostBack` (numbered + `...` blocks, visited set, 200-step cap), per-page pending/deleted counts in `q4_bulk_scan`, own overlay CSS, popup Bulk tab (initials + Scan + live status). Item deletion lands in 0.8.1
| v0.8.1 | 2026-09-10 | Fix scan dying on page 2: resume ownership moved to `bulk-delete.js` self-boot (`content.js` executes first, when `Q4Bulk` is still undefined) + reentrancy guard + boot breadcrumb; removed the dead resume block from `content.js`. Deletion still lands in 0.8.2
| v0.8.2 | 2026-09-10 | Fix 19↔21 pager loop: `...` keyed `(fromPage:target)` and never re-clicked (guaranteed termination), null-step + stale-arrivals (≥4) finalize rules, step cap 200→5000 for hundreds of pages; node walk simulation proves termination with full coverage at 29 and 201 pages. Deletion still lands in 0.8.3
| v0.8.3 | 2026-09-10 | Fix last-page bounce (29→19→21): directed two-phase sweep — up (numbered, forward `...`), then down (numbered, backward `...` only, locked on first backward hop); backward skipped once page 1 visited so the last page finalizes immediately; stale rule counts up-phase only; `...` direction parsed from DOM order. Walk simulation: full coverage at 29/201/350 pages from start/middle/end, always via null-step
| v0.8.4 | 2026-09-10 | Bulk item deletion: gate (scan-done + pending + initials + native confirm), per-item fill-Comments + MAIN Delete click (confirm stubbed, javascript: href safe) + reload proof + badge verification with retry/skip, pager walk reuse, verify sweep with straggler re-queue, last-run report, Cancel keeps progress
| v0.8.5 | 2026-09-10 | Fix pager stall after page 1: single `pagerNavigate` path (ping + 6s call + one retry + diagnosis) shared by scan/delete/verify, `pagerSettle` shared, bridge failures route to verify/finalize instead of stranding; `q4cloner:ping` liveness op; loud pause on unexpected pages; `BULK_RESUME` + popup Resume buttons
| v0.8.6 | 2026-09-10 | Run observability + control + efficiency: per-page census in log/overlay (`rows/pending/badged/done/skipped/noLink`), unactionable rows reported not skipped silently, overlay updated on every decision; FAB bulk row (status + Cancel/Resume, popup closed); directed `gotoPage` jumps (`lastPendingPage`/`retryPages`/`gotoTarget`, 50-hop cap) replace forced page-1 returns
| v0.8.7 | 2026-09-10 | FAB loads open while a bulk run (scan/delete) is active, so Cancel/Resume/progress are visible on every run navigation; still loads closed otherwise
| v0.9.0 | 2026-09-10 | Unification (branch `release/0.9.0`): merges branding (0.6.x, incl. previously uncommitted `branding.js` + CSS), pages (0.7.x) and bulk delete (0.8.x) — single manifest (branding/page/content/bulk scripts), MAIN bridge union (extract/inject/save/pager/delete/ping), 26 message handlers, popup tabs Recent/Page/Branding/Bulk/Presets, FAB with module/page/bulk rows, all versions at 0.9.0 |
| v0.10.0 | 2026-09-29 | Bulk delete → bulk inactivate: per-item action is now UNCHECK `input[id*="chkActive"]` + Save (ref `-sources/press-release/press-release.html`: `chkActive` + `a[onclick="workflowSubmit(); save(); ..."]`) instead of Comments + Delete; full rename (`scripts/bulk-inactivate.js`/CSS, `window.Q4BulkInact`, keys `q4_bulk_inact_*`, `BULK_INACTIVATE_*`, `q4cloner:inactivate` bridge replacing `q4cloner:delete`); initials/Comments removed from state + popup; success verified by re-reading the checkbox on the reloaded item page (BOOT_ID-gated trust: same-boot unchecked never counts as done; MAIN restores the check when Save fails and re-saves when already unchecked); list rows count `.badge-content--inactive` (+ legacy `--delete`) as out of scope; scan/pager/verify/goto machinery untouched; popup Bulk tab relabeled (reversible copy, no initials field); stale 0.9.0 scan/state keys require a fresh Scan |
| v0.10.1 | 2026-09-29 | Fix `Inactivate failed: Bulk module not loaded` — chained `replaceAll` (`window.Q4Bulk` → `window.Q4BulkInact` after new code already used the final name) corrupted 13 refs in `content.js` to `window.Q4BulkInactInact` (FAB Cancel/Resume + `BULK_INACTIVATE_*` + `BULK_RESUME`); scan worked because its handlers were pre-rename code. Lesson: renames em massa agora terminam com checagem de identificadores duplamente sufixados |
| v0.11.0 | 2026-09-29 | Bulk page scope: This page (default) vs All pages selector in the Bulk tab (`q4_bulk_scope` pref). Scope stamped on the scan (`scope`/`scopePage`) and inherited by the run; single-page scan counts one page with no pager walk; single-page run never sweeps — returns to the scope page via the directed goto jump when a save round-trip lands elsewhere (failures route to verify with a note, never to the full walk), verify checks the scope page once; run restamps scopePage + recounts if the user navigated between Scan and Start; scope-aware copy in popup/FAB/overlay/toast/report |
| v0.11.1 | 2026-09-29 | Fix single-page run leaking onto page 1: the scope check in `doInactivateOnList` only ran on the no-pending-rows path, so a save round-trip landing on page 1 (listUrl reload loses pager state) found pending rows there and processed them. Scope guard moved BEFORE row processing — off-scope arrivals bounce straight back to `scopePage` via goto, local rows ignored; the old below branch now only handles on-scope exhaustion → verify |

---

*Design System generated from analysis of OBSIDIAN-UTILITY-DARK.md and OBSIDIAN-UTILITY-LIGHT.md*
*Extension: Cola (Chrome Extension, Manifest V3)*
*Original CSS: adminui.v2.min.css (Q4 CMS design system reference)*