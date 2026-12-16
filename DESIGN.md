---
name: Kinetic HUD
description: "A calm, high-contrast dark-first strength design system built for effortless mid-workout logging and progressive disclosure."
colors:
  surface: '#0D1510'
  surface-dim: '#0D1510'
  surface-bright: '#333B35'
  surface-container-lowest: '#08100B'
  surface-container-low: '#151D18'
  surface-container: '#19211C'
  surface-container-high: '#242C26'
  surface-container-highest: '#2E3731'
  surface-variant: '#3C4A41'
  on-surface: '#DCE5DC'
  on-surface-variant: '#BACBBE'
  inverse-surface: '#DCE5DC'
  inverse-on-surface: '#2A322D'
  outline: '#859589'
  outline-variant: '#3C4A41'
  surface-tint: '#78FFBD'
  primary: '#78FFBD'
  on-primary: '#003823'
  primary-container: '#2EE59D'
  on-primary-container: '#00623F'
  inverse-primary: '#006C47'
  secondary: '#98D3B1'
  on-secondary: '#003823'
  secondary-container: '#155136'
  on-secondary-container: '#87C2A0'
  tertiary: '#FFE1BE'
  on-tertiary: '#452B00'
  tertiary-container: '#FFBE61'
  on-tertiary-container: '#764C00'
  error: '#FFB4AB'
  on-error: '#690005'
  error-container: '#93000A'
  on-error-container: '#FFDAD6'
  background: '#0D1510'
  on-background: '#DCE5DC'
typography:
  display-md:
    fontFamily: Wix Madefor Display
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 42px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: Wix Madefor Display
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: Wix Madefor Display
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 30px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: Wix Madefor Display
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: Instrument Sans
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: Instrument Sans
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: Instrument Sans
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: Instrument Sans
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: Instrument Sans
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.4px
  mono-lg:
    fontFamily: Source Code Pro
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 28px
    letterSpacing: 0px
  mono-md:
    fontFamily: Source Code Pro
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0px
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 24px
  page-margin: 16px
motion:
  state-change: 100ms ease-out
  surface-enter: 220ms cubic-bezier(0.2, 0, 0, 1)
  surface-exit: 150ms cubic-bezier(0.3, 0, 1, 1)
---

## Overview

Kinetic HUD is a calm, high-contrast dark-first strength companion built for effortless mid-workout logging and progressive disclosure. Deep charcoal-emerald surfaces (`#0D1510`) pair with vibrant mint-emerald primary actions (`#2EE59D` / `#78FFBD`) reserved strictly for the single most important action on screen.

- **Audience:** Everyday lifters and strength athletes who want clear coaching guidance without wading through biomechanics jargon or cluttered controls.
- **Design Style:** Dark-only tonal layering (`surface` → `surface-container-low` → `surface-container` → `surface-container-high`) with crisp `1px` `outline-variant` (`#3C4A41`) borders, generous touch targets (`>=44px`), and progressive disclosure.

## Colors

- **Primary Canvas & Background (`#0D1510`)**: Deep Charcoal-Emerald. Anchors the app in dark mode.
- **Surface Hierarchy**:
  - `surface-container-lowest`: `#08100B` (bottom navigation, media backdrops)
  - `surface-container-low`: `#151D18` (inputs, nested metric boxes, collapsible drawers)
  - `surface-container`: `#19211C` (primary cards & modals)
  - `surface-container-high`: `#242C26` (secondary buttons, stepper +/- buttons, inactive chips)
  - `surface-container-highest`: `#2E3731` (hover states, off-switch tracks)
- **Primary (`#78FFBD` / Container `#2EE59D`, text `#003823` / `#00623F`)**: Strictly reserved for the single most important CTA on screen (`Log Set 1`, `Start workout`, `Save check-in`) and active switches.
- **Secondary (`#98D3B1` / Container `#155136`, text `#87C2A0`)**: Selected pills, active segment tabs, and completed-set highlights without competing with primary CTAs.
- **Tertiary (`#FFE1BE` / Container `#FFBE61`)**: Subtle coaching cues, auto-swap hints, recovery warnings, and body-fat readouts.
- **Error (`#FFB4AB` / Container `#93000A`)**: Destructive actions (`Sign out`, `Remove from my gym list`, `Delete`).
- **Text & Borders**: `#DCE5DC` (`on-surface`), `#BACBBE` (`on-surface-variant`), `#859589` (`outline`), `#3C4A41` (`outline-variant`).

## Typography

1. **Wix Madefor Display**: Workout titles, exercise names, and screen headers (`display-md-mobile`, `headline-lg`, `headline-md`).
2. **Instrument Sans**: Navigation labels, buttons, form labels, and plain-language coaching cues (`title-md`, `body-md`, `body-sm`, `label-lg`, `label-sm`).
3. **Source Code Pro**: Timers, weights, reps, set counters, and volume metrics (`mono-lg`, `mono-md`) using `tabular-nums`.

## Voice & Content Strategy

- **Tone of voice:** Encouraging, plain-spoken, and clear. Never surface internal flags or unnecessary jargon by default.
- **Capitalisation:** Sentence case for headings, cues, and buttons (`Log Set 1`, `Start`, `Form & cues`).
- **Button labels:** Verb-first and outcome-specific. Keep only one primary green action visible at a time.
