# Responsive Layout Design

**Date:** 2026-08-13  
**Scope:** `Frontend/shared-lib` Layout shell (Layout, Header, Sidebar)  
**Status:** Approved approach A — Layout-owned drawer + hybrid CSS

## Goal

Make the shared application shell responsive so the whole product experience works on mobile/tablet without a visual redesign. Reusable width/spacing classes live in a dedicated CSS file; components use those classes plus Tailwind for one-offs.

## Decisions (locked)

| Topic | Choice |
|-------|--------|
| Mobile sidebar | Drawer: hidden below `lg`, hamburger opens overlay |
| CSS strategy | Hybrid: `responsive.css` tokens + Tailwind tweaks |
| Header on small screens | Compact: hamburger, scrolling product chips, icon-only search, avatar without username text |
| Drawer breakpoint | `lg` = 1024px |
| State ownership | Layout owns `isMobileNavOpen` |

## Architecture

```
Layout
  ├── isMobileNavOpen state
  ├── backdrop (mobile, when open)
  ├── Sidebar (drawer props)
  ├── content column
  │     ├── Header (menu button + compact props)
  │     └── main (.rp-main-pad)
  └── Bot (unchanged)
```

- Close drawer when `currentPath` changes, on backdrop click, and after sidebar navigate.
- Desktop (≥ lg): existing collapse behavior (`w-64` / `w-16`) unchanged.
- Mobile (< lg): sidebar is fixed off-canvas; open slides it in with full labels (not icon-only).

## File plan

| File | Change |
|------|--------|
| `src/styles/responsive.css` | **New** — shared responsive layout classes |
| `src/index.css` | Import `responsive.css` once |
| `Layout.jsx` | Drawer state, backdrop, pass props, use pad class |
| `Header.jsx` | Menu button, compact search/user, replace fixed `vw` widths with responsive classes |
| `Sidebar.jsx` | Desktop vs drawer modes via props/classes |

## `responsive.css` classes

| Class | Purpose |
|-------|---------|
| `.rp-container` | Full-height flex shell |
| `.rp-main-pad` | Content padding: tight on mobile → larger on `lg` |
| `.rp-header-pad` | Header horizontal padding scale |
| `.rp-sidebar` | Base sidebar width token (`16rem` expanded) |
| `.rp-sidebar-collapsed` | Collapsed desktop width (`4rem`) |
| `.rp-drawer` | Off-canvas fixed sidebar (< lg) |
| `.rp-drawer-open` | Translate into view |
| `.rp-backdrop` | Dim overlay behind drawer |
| `.rp-hide-below-lg` / `.rp-show-below-lg` | Visibility helpers |
| `.rp-header-category` | Category select width (replaces `17vw`) |
| `.rp-header-products` | Product pills scroll container (replaces `40vw`) |
| `.rp-search-full` / `.rp-search-icon` | Full search vs icon-only |

Breakpoint media query: `@media (min-width: 1024px)` for desktop rules; mobile-first base styles for drawer/compact header.

## Header compact behavior (< lg)

- Left: hamburger → `onMenuClick`
- Category `FormSelect` uses `.rp-header-category` (narrower fixed rem, not `vw`)
- Product pills: horizontal scroll, no wrap overflow
- Search: icon-only button (still opens CommandPalette)
- Theme / bell / wiki / license: keep
- User block: avatar + status dot only; hide username/status text

## Sidebar drawer behavior (< lg)

- `position: fixed; inset-y-0 left-0; z-index` above main content
- Default: translated off-screen (`-100%` / `-translate-x-full`)
- Open: `.rp-drawer-open` + backdrop
- Always show labels in drawer mode (ignore collapse for mobile)
- Nav click calls `onCloseMobileNav` then `onNavigate`

## Out of scope

- Per-page / table / form responsiveness inside product MFEs
- CommandPalette / LicensePanel redesign
- New design system or visual rebrand

## Success criteria

1. At < 1024px width, sidebar does not steal layout width; content is full width.
2. Hamburger opens/closes drawer; backdrop and route change close it.
3. Header does not overflow horizontally on ~375px viewport.
4. At ≥ 1024px, desktop sidebar collapse and header layout behave as today.
5. Responsive classes are importable once and reusable outside layout components.
