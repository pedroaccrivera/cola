---
name: Obsidian Utility Light
colors:
  surface: '#fef7ff'
  surface-dim: '#ded8e1'
  surface-bright: '#fef7ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f7f2fa'
  surface-container: '#f3edf7'
  surface-container-high: '#ece6f0'
  surface-container-highest: '#e6e0e9'
  on-surface: '#1d1b20'
  on-surface-variant: '#49454f'
  inverse-surface: '#323034'
  inverse-on-surface: '#f5eff5'
  outline: '#79747e'
  outline-variant: '#cac4d0'
  surface-tint: '#65558f'
  primary: '#4d3d75'
  on-primary: '#ffffff'
  primary-container: '#65558f'
  on-primary-container: '#e0d2ff'
  inverse-primary: '#cfbdfe'
  secondary: '#625b71'
  on-secondary: '#ffffff'
  secondary-container: '#e8def9'
  on-secondary-container: '#686177'
  tertiary: '#7d5260'
  on-tertiary: '#ffffff'
  tertiary-container: '#b5ae5a'
  on-tertiary-container: '#454100'
  error: '#b3261e'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e9ddff'
  primary-fixed-dim: '#cfbdfe'
  on-primary-fixed: '#210f47'
  on-primary-fixed-variant: '#4d3d76'
  secondary-fixed: '#e8def9'
  secondary-fixed-dim: '#ccc2dc'
  on-secondary-fixed: '#1e192b'
  on-secondary-fixed-variant: '#4a4358'
  tertiary-fixed: '#eee68b'
  tertiary-fixed-dim: '#d1c972'
  on-tertiary-fixed: '#1f1c00'
  on-tertiary-fixed-variant: '#4d4800'
  background: '#fdf8fd'
  on-background: '#1c1b1f'
  surface-variant: '#e6e1e6'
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
    fontFamily: jetbrainsMono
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

This design system reimagines a high-performance utility for a **Light Mode** environment. The brand personality is **precise, crystalline, and dependable**, shifting from the "Command Center" aesthetic to a "Professional Laboratory" feel. It is designed for power users who require maximum clarity and a clean, organized workspace during daylight hours or in well-lit office settings.

The chosen style is **Modern Corporate** with a heavy emphasis on **Minimalism** and high-density information display. By using crisp white surfaces and refined light grey tiers, the interface achieves a sense of "digital paper," where data is the hero. The signature purple remains the primary brand anchor, now appearing as a sophisticated, high-contrast jewel tone rather than a luminous neon.

## Colors

The palette is anchored in a **Crisp-Obsidian-Light** foundation. We have inverted the tonal relationship to prioritize legibility and a sense of cleanliness.

- **Primary Purple:** Recalibrated to `#65558f`. This deeper, more saturated purple provides excellent contrast against white and light grey backgrounds, ensuring all interactive elements meet WCAG AA standards.
- **Surface Tiers:** We utilize a "Subtractive Leveling" approach. The `surface-container-lowest` is pure white (#FFFFFF), used for the main application cards and modules. The `background` and `surface-container` tiers use soft, cool-toned greys to create a structured environment without visual noise.
- **Status Colors:** Errors and alerts use a high-chroma red (`#b3261e`) that stands out immediately against the neutral surroundings.

## Typography

The typography maintains its technical edge while optimizing for light-mode rendering. **Hanken Grotesk** is used for structural headings, providing a sharp, geometric clarity. **Inter** handles the bulk of the data-driven content, chosen for its exceptional legibility at small scales.

**JetBrains Mono** is reserved for technical identifiers, code snippets, and metadata, reinforcing the "Utility" nature of the product. In this light mode variation, we use slightly heavier weights for labels (`label-caps`) to ensure they don't wash out against light grey backgrounds. Text hierarchy is primarily driven by color—using `on-surface` for primary information and `on-surface-variant` for secondary metadata.

## Layout & Spacing

The layout is optimized for a **Fixed-Width (380px) popup interface**, requiring high information density without sacrificing usability.

The spacing rhythm is built on a 4px base unit. A strict 12px margin is maintained around the main container to prevent content from feeling "crowded" against the window edges. Lists and data rows utilize a compact 6px vertical padding, allowing for more items to be visible at once. Section differentiation is achieved through subtle `outline-variant` dividers rather than large gaps, preserving vertical real estate for user data.

## Elevation & Depth

In light mode, we transition from tonal layering to a mix of **Low-Contrast Outlines** and **Soft Ambient Shadows**. This approach creates a sense of physical stacks on a desk.

1.  **Base Layer:** The application background uses `surface-container-low` to provide a subtle frame.
2.  **Module Layer:** Elements like cards and primary containers use `surface-container-lowest` (pure white) and are defined by a 1px `outline-variant`.
3.  **Active Elevation:** When a user interacts with a component or a modal appears, we apply a very soft, high-diffusion shadow (8% opacity, 4px blur) to lift the element without creating a heavy "retro" look.

Interactive states (hover/active) are indicated by shifting the background color to `surface-container-high` rather than increasing the shadow depth.

## Shapes

The design system uses a **Soft (Level 1)** shape language. The 4px (0.25rem) base radius is applied to buttons, inputs, and cards. This radius strikes a balance between the clinical, efficient nature of a utility tool and the approachable feel of a modern interface. For smaller elements like status pills or badges, the `rounded-full` token is used to create distinct visual markers that contrast with the structural rectangularity of the rest of the UI.

## Components

### Buttons
- **Primary:** Filled with `primary` (#65558f) and white text. It acts as the strongest focal point.
- **Secondary:** Outlined with `outline` and uses `primary` colored text.
- **Tertiary/Ghost:** No border, `on-surface-variant` text, gaining a `surface-container-high` background on hover.

### Module Cards
- Cards feature a white background with a 1px `outline-variant`.
- To indicate "Selected" or "Active" states, the left border is thickened to 3px using the `primary` color.

### Input Fields
- Inputs use a `surface-container-lowest` background with an `outline` border.
- On focus, the border transitions to `primary` and the background becomes pure white for maximum contrast during data entry.

### Status Badges
- Small, uppercase labels using `label-caps`. 
- They use "Tonal" styling: a low-opacity background of the status color (e.g., 10% red for errors) with a high-saturation text of the same hue to ensure readability without being visually overwhelming.

### Lists & Tables
- Alternate rows utilize a `surface-container-low` background to assist the eye in scanning across high-density data.
- Hovering over a list item triggers a `surface-container-high` highlight.