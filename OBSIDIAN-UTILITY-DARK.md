---
name: Obsidian Utility
colors:
  surface: '#1d1b20'
  surface-dim: '#0e0e10'
  surface-bright: '#3a383d'
  surface-container-lowest: '#0b0a0d'
  surface-container-low: '#1d1b20'
  surface-container: '#211f26'
  surface-container-high: '#2b2930'
  surface-container-highest: '#36343b'
  on-surface: '#e6e0e9'
  on-surface-variant: '#cac4d0'
  inverse-surface: '#e6e1e7'
  inverse-on-surface: '#323034'
  outline: '#938f99'
  outline-variant: '#49454f'
  surface-tint: '#cfbcff'
  primary: '#cfbcff'
  on-primary: '#381e72'
  primary-container: '#4f378a'
  on-primary-container: '#e9ddff'
  inverse-primary: '#655590'
  secondary: '#cdc0e9'
  on-secondary: '#332d41'
  secondary-container: '#4b4163'
  on-secondary-container: '#bbafd7'
  tertiary: '#efc34a'
  on-tertiary: '#3f2e00'
  tertiary-container: '#d5c86e'
  on-tertiary-container: '#5c5300'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#e9ddff'
  primary-fixed-dim: '#cfbcff'
  on-primary-fixed: '#210f48'
  on-primary-fixed-variant: '#4d3d76'
  secondary-fixed: '#e9ddff'
  secondary-fixed-dim: '#cdc0e9'
  on-secondary-fixed: '#1f1635'
  on-secondary-fixed-variant: '#4b4163'
  tertiary-fixed: '#f2e487'
  tertiary-fixed-dim: '#d5c86e'
  on-tertiary-fixed: '#201c00'
  on-tertiary-fixed-variant: '#4f4700'
  background: '#141317'
  on-background: '#e6e1e7'
  surface-variant: '#363438'
typography:
  headline-sm:
    fontFamily: Hanken Grotesk
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  label-caps:
    fontFamily: Inter
    fontSize: 10px
    fontWeight: '700'
    lineHeight: 12px
    letterSpacing: 0.05em
  mono-data:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  container-padding: 12px
  stack-gap: 8px
  element-gap: 4px
  list-item-y: 6px
  list-item-x: 10px
---

## Brand & Style
The design system transitions into a sophisticated, high-performance dark mode environment tailored for power users who operate in low-light settings or prefer reduced eye strain. The personality is **clinical, deep, and authoritative**, moving away from the soft light-mode origins toward a "Command Center" aesthetic.

We utilize a **Modern Corporate** style with hints of **Hyper-Functional** density. The interface feels like a high-end developer tool or a professional fintech dashboard. The core purple identity is preserved but evolved into a luminous "Neon-Electronic" accent that cuts through deep charcoal and obsidian backgrounds. This maintains the extension's brand recognition while significantly increasing visual comfort for long-duration workflows.

## Colors
The color palette is inverted to a **Deep-Obsidian** foundation. Surfaces utilize tonal layering rather than shadows to define hierarchy. 

- **Primary Purple:** Shifted to a lighter, more desaturated `#cfbcff` for the dark mode "On-Surface" role to ensure AAA accessibility. It acts as a beacon against the dark containers.
- **Surface Tiers:** We use a "Leveling" approach. The `surface-container-lowest` is used for the extension backdrop, while `surface-container` and `high` are used for module cards to create a sense of extrusion.
- **Accents:** The tertiary gold is shifted toward a brighter amber to maintain its warning/highlight role without vibrating against the dark backgrounds.

## Typography
For the dark mode transition, font weights are slightly adjusted to prevent "ink bleed" on high-contrast screens. **Hanken Grotesk** provides a sharp, technical look for headlines, while **Inter** ensures maximum legibility for body text at small sizes.

The **Mono-data** level specifically uses **JetBrains Mono** to enhance the technical feel of module IDs and technical properties. All text uses `on-surface` or `on-surface-variant` (a soft gray) to ensure hierarchy and reduce eye fatigue compared to pure white text.

## Layout & Spacing
The layout remains a **Fixed-Width Popup (380px)**. The density is high, utilizing a 4px base unit to squeeze functionality into the compact viewport.

- **Grid:** A 12px safe-margin is strictly enforced at the container level.
- **Lists:** To maximize data density, vertical padding in lists is kept to a tight 6px.
- **Visual Separation:** Instead of wide gutters, we use 1px `outline-variant` borders or subtle tonal shifts in the background colors to differentiate sections.

## Elevation & Depth
In this dark mode system, we abandon traditional blurry shadows which can appear "dirty" on near-black backgrounds. Depth is achieved through **Tonal Layering**:

1.  **Base (Level 0):** `surface-container-lowest` (#0b0a0d) – The shell of the extension.
2.  **Card (Level 1):** `surface-container` (#211f26) – The module list items.
3.  **Active/Hover (Level 2):** `surface-container-highest` (#36343b) – Indicates interaction or selection.

A **Low-Contrast Outline** of 1px is used on primary interactive elements (inputs and buttons) to define their boundaries without relying on drop shadows.

## Shapes
We use a **Soft (Level 1)** shape language. The 4px (0.25rem) base radius provides a modern, precise feel that fits the "Technical Utility" persona. It is round enough to feel approachable but sharp enough to remain space-efficient within the 380px width constraint.

## Components

### Buttons
- **Primary:** Uses the lightened `primary` color (#cfbcff) with dark text (#381e72). This "Inverse-Primary" look ensures the main CTA is the brightest element in the UI.
- **Secondary/Icon Buttons:** Use a ghost style with an `outline` border. On hover, they fill with a low-opacity primary tint.

### Module Cards
- Cards use the `surface-container` background. 
- **Hover State:** The background shifts to `surface-container-high` and reveals action icons. 
- **Status Badges:** Tiny, high-saturation pills. "Duplicated" uses a bright emerald; "Error" uses the `error` token (#ffb4ab).

### Input Fields
- Dark backgrounds (`surface-container-lowest`) with a 1px `outline`.
- **Focus State:** The border color changes to `primary` (#cfbcff) and gains a subtle 2px outer glow of the same color to simulate a "lit" appearance.

### Progress Bars
- Background: `surface-container-highest`.
- Fill: A gradient from `primary` to `secondary` to give a sense of motion and technical sophistication.