# Responsive Layout Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the shared-lib Layout/Header/Sidebar responsive with a mobile drawer, compact header, and reusable hybrid CSS classes.

**Architecture:** Layout owns `isMobileNavOpen`. Below `lg` (1024px) the Sidebar is an off-canvas drawer opened by a Header hamburger; desktop keeps the existing collapse behavior. Shared width/spacing classes live in `responsive.css` and are imported once via `index.css`.

**Tech Stack:** React, Tailwind CSS 3, plain CSS (style-loader), Jest + React Testing Library, Lucide icons.

## Global Constraints

- Breakpoint: `lg` = `1024px` (mobile-first CSS; desktop rules in `@media (min-width: 1024px)`)
- Approach: Layout-owned drawer state (Approach A)
- CSS: hybrid — `responsive.css` tokens + Tailwind one-offs
- Header compact below lg: hamburger, scrolling chips, icon-only search, avatar without username text
- Out of scope: product MFE page/table responsiveness, CommandPalette/LicensePanel redesign
- Do not invent new folders beyond `src/styles/`
- Prefer fewest files; no new dependencies

## File map

| File | Responsibility |
|------|----------------|
| `Frontend/shared-lib/src/styles/responsive.css` | Shared responsive layout classes |
| `Frontend/shared-lib/src/index.css` | Import responsive.css once |
| `Frontend/shared-lib/src/components/Common/layout/Layout.jsx` | Drawer state, backdrop, prop wiring, main pad |
| `Frontend/shared-lib/src/components/Common/layout/Sidebar.jsx` | Desktop collapse + mobile drawer modes |
| `Frontend/shared-lib/src/components/Common/layout/Header.jsx` | Menu button + compact header classes |
| `Frontend/shared-lib/src/components/Common/layout/__tests__/Layout.responsive.test.jsx` | Drawer open/close/path wiring tests |
| `Frontend/shared-lib/src/components/Common/layout/__tests__/Sidebar.responsive.test.jsx` | Drawer class / navigate-close tests |

---

### Task 1: Add `responsive.css` and import it

**Files:**
- Create: `Frontend/shared-lib/src/styles/responsive.css`
- Modify: `Frontend/shared-lib/src/index.css` (add import at top after Tailwind directives, or immediately after `@tailwind utilities;`)

**Interfaces:**
- Consumes: none
- Produces: CSS classes `.rp-container`, `.rp-main-pad`, `.rp-header-pad`, `.rp-sidebar`, `.rp-sidebar-collapsed`, `.rp-drawer`, `.rp-drawer-open`, `.rp-backdrop`, `.rp-hide-below-lg`, `.rp-show-below-lg`, `.rp-header-category`, `.rp-header-products`, `.rp-search-full`, `.rp-search-icon`, `.rp-user-meta`

- [ ] **Step 1: Create the CSS file**

```css
/* Frontend/shared-lib/src/styles/responsive.css */

/* Shell */
.rp-container {
  display: flex;
  height: 100vh;
  min-height: 100vh;
  position: relative;
}

.rp-main-pad {
  padding: 0.75rem;
}

.rp-header-pad {
  padding-left: 0.75rem;
  padding-right: 0.75rem;
  padding-top: 0.75rem;
  padding-bottom: 0.75rem;
}

/* Sidebar widths (desktop uses these with Tailwind flex layout) */
.rp-sidebar {
  width: 16rem;
}

.rp-sidebar-collapsed {
  width: 4rem;
}

/* Mobile drawer (default / < lg) */
.rp-drawer {
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 40;
  height: 100%;
  width: 16rem;
  max-width: 85vw;
  transform: translateX(-100%);
  transition: transform 0.3s ease-in-out;
}

.rp-drawer.rp-drawer-open {
  transform: translateX(0);
}

.rp-backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  background: rgba(0, 0, 0, 0.4);
}

/* Visibility helpers */
.rp-hide-below-lg {
  display: none !important;
}

.rp-show-below-lg {
  display: inline-flex !important;
}

/* Header pieces */
.rp-header-category {
  width: 9.5rem;
  flex-shrink: 0;
}

.rp-header-products {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  max-width: min(50vw, 18rem);
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.rp-search-full {
  display: none;
}

.rp-search-icon {
  display: inline-flex;
}

.rp-user-meta {
  display: none;
}

@media (min-width: 1024px) {
  .rp-main-pad {
    padding: 1.5rem;
  }

  .rp-header-pad {
    padding-left: 1.5rem;
    padding-right: 1.5rem;
    padding-top: 1rem;
    padding-bottom: 1rem;
  }

  .rp-drawer {
    position: relative;
    inset: auto;
    z-index: auto;
    max-width: none;
    transform: none !important;
    transition: width 0.3s ease-in-out;
  }

  .rp-backdrop {
    display: none !important;
  }

  .rp-hide-below-lg {
    display: inline-flex !important;
  }

  .rp-show-below-lg {
    display: none !important;
  }

  .rp-header-category {
    width: 17vw;
    max-width: 14rem;
  }

  .rp-header-products {
    max-width: 40vw;
  }

  .rp-search-full {
    display: flex;
    min-width: 200px;
  }

  .rp-search-icon {
    display: none;
  }

  .rp-user-meta {
    display: flex;
    flex-direction: column;
  }
}
```

- [ ] **Step 2: Import in `index.css`**

Immediately after the `@tailwind` block at the top of `Frontend/shared-lib/src/index.css`, add:

```css
@import "./styles/responsive.css";
```

- [ ] **Step 3: Commit**

```bash
git add Frontend/shared-lib/src/styles/responsive.css Frontend/shared-lib/src/index.css
git commit -m "feat(shared-lib): add responsive layout CSS tokens"
```

---

### Task 2: Wire Layout drawer state + backdrop

**Files:**
- Modify: `Frontend/shared-lib/src/components/Common/layout/Layout.jsx`
- Test: `Frontend/shared-lib/src/components/Common/layout/__tests__/Layout.responsive.test.jsx`

**Interfaces:**
- Consumes: CSS classes from Task 1
- Produces props for children:
  - `Header`: `onMenuClick: () => void`, `isMobileNavOpen: boolean`
  - `Sidebar`: `isMobileNavOpen: boolean`, `onCloseMobileNav: () => void`, `isMobileDrawer: true` (Sidebar decides mode via CSS + this open flag)

Mock strategy for Layout test: mock `./Sidebar`, `./Header`, `../../../context/RealmContext`, `../../../config`, and `@tb/chatBot-ui` lazy path so Layout renders without full app providers.

- [ ] **Step 1: Write failing Layout tests**

Create `Frontend/shared-lib/src/components/Common/layout/__tests__/Layout.responsive.test.jsx`:

```jsx
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

jest.mock("../../../context/RealmContext", () => ({
  RealmProvider: ({ children }) => <>{children}</>,
}));

jest.mock("../../../config", () => ({
  fetchConfig: jest.fn().mockResolvedValue({}),
  parseConfiguration: jest.fn().mockReturnValue([]),
}));

jest.mock("../Sidebar", () => (props) => (
  <div data-testid="sidebar">
    <span data-testid="sidebar-open">{String(props.isMobileNavOpen)}</span>
    <button type="button" onClick={props.onCloseMobileNav}>
      close-nav
    </button>
  </div>
));

jest.mock("../Header", () => (props) => (
  <div data-testid="header">
    <button type="button" onClick={props.onMenuClick}>
      open-menu
    </button>
  </div>
));

import Layout from "../Layout";

describe("Layout responsive drawer", () => {
  it("opens mobile nav when header menu is clicked", () => {
    render(
      <Layout currentPath="/pam" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("false");
    fireEvent.click(screen.getByText("open-menu"));
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("true");
    expect(screen.getByTestId("layout-backdrop")).toBeInTheDocument();
  });

  it("closes mobile nav on backdrop click", () => {
    render(
      <Layout currentPath="/pam" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    fireEvent.click(screen.getByText("open-menu"));
    fireEvent.click(screen.getByTestId("layout-backdrop"));
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("false");
  });

  it("closes mobile nav when currentPath changes", () => {
    const { rerender } = render(
      <Layout currentPath="/pam" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    fireEvent.click(screen.getByText("open-menu"));
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("true");
    rerender(
      <Layout currentPath="/pam/users" navigation={[]}>
        <div>child</div>
      </Layout>
    );
    expect(screen.getByTestId("sidebar-open")).toHaveTextContent("false");
  });
});
```

- [ ] **Step 2: Run test — expect FAIL**

```bash
cd Frontend/shared-lib && npm test -- --testPathPattern=Layout.responsive --watchAll=false
```

Expected: FAIL (missing props / missing backdrop test id)

- [ ] **Step 3: Update Layout.jsx**

Replace the component body logic and JSX shell with (keep existing chatbot config logic):

```jsx
import React, { useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { RealmProvider } from "../../../context/RealmContext";
import { fetchConfig, parseConfiguration } from "../../../config";

const Bot = React.lazy(() =>
  import(/* webpackIgnore: true */ "@tb/chatBot-ui").then((module) => ({
    default: module.Bot,
  }))
);

export default function Layout({
  children,
  navigation,
  onNavigate,
  currentPath,
  onLogout,
  toolName,
  userRole,
  addTeam,
  teams,
  onTeamSelect,
  onAddTeam,
  showVersionsFooter = false,
  version,
  isOverlay = false,
}) {
  const [isChatBot, setIsChatBot] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const parsedConfigData = async () => {
    try {
      const configData = await fetchConfig();
      const products = parseConfiguration(configData, []);
      const chatBotObj = Array.isArray(products)
        ? products.find(
            (item) => item.chatBot !== undefined || item.chatbot !== undefined
          )
        : undefined;
      setIsChatBot(
        chatBotObj?.chatBot === "1" || chatBotObj?.chatbot === "1"
      );
    } catch (error) {
      console.error("Error parsing config data:", error);
    }
  };

  useEffect(() => {
    parsedConfigData();
  }, []);

  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [currentPath]);

  const closeMobileNav = () => setIsMobileNavOpen(false);

  return (
    <RealmProvider>
      <div
        className="rp-container flex bg-gray-50 dark:bg-gray-900"
        id="layout-container"
      >
        {isMobileNavOpen && (
          <button
            type="button"
            data-testid="layout-backdrop"
            className="rp-backdrop"
            aria-label="Close navigation"
            onClick={closeMobileNav}
          />
        )}
        <Sidebar
          toolName={toolName || "tbPAM"}
          navigation={navigation || []}
          onNavigate={onNavigate}
          currentPath={currentPath}
          userRole={userRole}
          addTeam={addTeam}
          teams={teams}
          onTeamSelect={onTeamSelect}
          onAddTeam={onAddTeam}
          showVersionsFooter={showVersionsFooter}
          version={version}
          isMobileNavOpen={isMobileNavOpen}
          onCloseMobileNav={closeMobileNav}
        />
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <Header
            onNavigate={onNavigate}
            onLogout={onLogout}
            onMenuClick={() => setIsMobileNavOpen(true)}
            isMobileNavOpen={isMobileNavOpen}
          />
          <main id="scroll-container" className="flex-1 overflow-y-auto">
            <div
              className={`${isOverlay ? "" : "rp-main-pad"} h-min-screen bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700`}
            >
              {children}
            </div>
          </main>
        </div>
        {isChatBot && (
          <React.Suspense>
            <Bot />
          </React.Suspense>
        )}
      </div>
    </RealmProvider>
  );
}
```

- [ ] **Step 4: Run tests — expect PASS**

```bash
cd Frontend/shared-lib && npm test -- --testPathPattern=Layout.responsive --watchAll=false
```

- [ ] **Step 5: Commit**

```bash
git add Frontend/shared-lib/src/components/Common/layout/Layout.jsx \
  Frontend/shared-lib/src/components/Common/layout/__tests__/Layout.responsive.test.jsx
git commit -m "feat(shared-lib): wire layout mobile nav drawer state"
```

---

### Task 3: Sidebar mobile drawer mode

**Files:**
- Modify: `Frontend/shared-lib/src/components/Common/layout/Sidebar.jsx`
- Test: `Frontend/shared-lib/src/components/Common/layout/__tests__/Sidebar.responsive.test.jsx`

**Interfaces:**
- Consumes: `isMobileNavOpen: boolean`, `onCloseMobileNav: () => void` from Layout
- Produces: drawer classes on root; closes via `onCloseMobileNav` after navigate

Notes:
- Below lg, CSS `.rp-drawer` forces fixed off-canvas; `.rp-drawer-open` slides in.
- In drawer mode treat sidebar as expanded (show labels): `const showLabels = !isCollapsed || isMobileNavOpen` is wrong for desktop. Prefer: `const forceExpanded = false` and use CSS for mobile width always 16rem; for label visibility use `const isIconOnly = isCollapsed` only when not relying on mobile — simpler: keep collapse state but on mobile CSS always uses full `.rp-drawer` width and force `isCollapsed` false when opening mobile nav via effect, OR compute `const effectiveCollapsed = isCollapsed` and on mobile always pass `isCollapsed={false}` to items when `typeof window` matchMedia — avoid that. Spec: "Always show labels in drawer mode". Implement:

```js
const isDrawerModeLabels = true; // labels always shown in rp-drawer which is mobile-only visual; on desktop rp-drawer is relative
const showCollapsed = isCollapsed; // desktop only meaningful
```

Simplest correct approach: when rendering SidebarItem, use `isCollapsed={isCollapsed}` as today; on mobile the drawer is always full width (`rp-sidebar` / 16rem) and we force `isCollapsed` to false while the viewport is mobile via:

```js
useEffect(() => {
  const mq = window.matchMedia("(max-width: 1023px)");
  const apply = () => {
    if (mq.matches) setIsCollapsed(false);
  };
  apply();
  mq.addEventListener("change", apply);
  return () => mq.removeEventListener("change", apply);
}, []);
```

And wrap navigate:

```js
const handleNavigate = (href) => {
  onCloseMobileNav?.();
  onNavigate?.(href);
};
```

Pass `handleNavigate` into items / RealmSelector / back button instead of raw `onNavigate`.

- [ ] **Step 1: Write failing Sidebar tests**

```jsx
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";

jest.mock("../../../context/RealmContext", () => ({
  useRealm: () => ({ realm: "master", setRealm: jest.fn() }),
}));

jest.mock("../RealmSelector", () => () => <div data-testid="realm" />);

import Sidebar from "../Sidebar";

describe("Sidebar responsive drawer", () => {
  it("applies open drawer class when isMobileNavOpen", () => {
    const { container, rerender } = render(
      <Sidebar
        toolName="tbPAM"
        navigation={[]}
        currentPath="/pam"
        isMobileNavOpen={false}
        onCloseMobileNav={jest.fn()}
      />
    );
    const root = container.firstChild;
    expect(root.className).toMatch(/rp-drawer/);
    expect(root.className).not.toMatch(/rp-drawer-open/);
    rerender(
      <Sidebar
        toolName="tbPAM"
        navigation={[]}
        currentPath="/pam"
        isMobileNavOpen
        onCloseMobileNav={jest.fn()}
      />
    );
    expect(container.firstChild.className).toMatch(/rp-drawer-open/);
  });

  it("closes mobile nav then navigates", () => {
    const onNavigate = jest.fn();
    const onCloseMobileNav = jest.fn();
    render(
      <Sidebar
        toolName="tbPAM"
        navigation={[{ id: "1", name: "Home", href: "/pam" }]}
        currentPath="/other"
        onNavigate={onNavigate}
        isMobileNavOpen
        onCloseMobileNav={onCloseMobileNav}
      />
    );
    fireEvent.click(screen.getByText("Home"));
    expect(onCloseMobileNav).toHaveBeenCalled();
    expect(onNavigate).toHaveBeenCalledWith("/pam");
  });
});
```

- [ ] **Step 2: Run — expect FAIL**

```bash
cd Frontend/shared-lib && npm test -- --testPathPattern=Sidebar.responsive --watchAll=false
```

- [ ] **Step 3: Update Sidebar root + navigate wiring**

1. Add props with defaults:

```js
isMobileNavOpen = false,
onCloseMobileNav = () => {},
```

2. Change root `className` to:

```jsx
className={[
  "rp-drawer relative flex flex-col h-full bg-gray-50 dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800",
  isMobileNavOpen ? "rp-drawer-open" : "",
  isCollapsed ? "rp-sidebar-collapsed" : "rp-sidebar",
  "transition-all duration-300 ease-in-out",
].filter(Boolean).join(" ")}
```

(Remove old `w-16` / `w-64` width classes — widths come from `.rp-sidebar` / `.rp-sidebar-collapsed`.)

3. Add `handleNavigate` and pass it wherever `onNavigate` is used for routing (SidebarItem, back button, RealmSelector). Keep `onAddTeam` / team select as-is (optionally close drawer on team select — yes, call `onCloseMobileNav()` there too for consistency).

4. Add matchMedia effect to un-collapse on mobile as shown above.

- [ ] **Step 4: Run — expect PASS**

```bash
cd Frontend/shared-lib && npm test -- --testPathPattern=Sidebar.responsive --watchAll=false
```

- [ ] **Step 5: Commit**

```bash
git add Frontend/shared-lib/src/components/Common/layout/Sidebar.jsx \
  Frontend/shared-lib/src/components/Common/layout/__tests__/Sidebar.responsive.test.jsx
git commit -m "feat(shared-lib): make sidebar a mobile drawer"
```

---

### Task 4: Compact Header below lg

**Files:**
- Modify: `Frontend/shared-lib/src/components/Common/layout/Header.jsx`

**Interfaces:**
- Consumes: `onMenuClick: () => void`, `isMobileNavOpen: boolean` from Layout; CSS classes from Task 1
- Produces: hamburger button with `aria-label="Open navigation"` using Lucide `Menu`

Header is tightly coupled to `UserContext`; skip a fragile full-header RTL suite. Verify manually at ~375px and with Layout tests covering menu click.

- [ ] **Step 1: Add Menu import**

```js
import {
  // ...existing
  Menu,
} from "lucide-react";
```

- [ ] **Step 2: Extend props**

```js
export default function Header({
  onLogout,
  onNavigate,
  config,
  productName,
  onMenuClick,
  isMobileNavOpen = false,
}) {
```

- [ ] **Step 3: Update header JSX structure**

Replace the outer header inner flex container and key controls:

```jsx
<header className="bg-white dark:bg-gray-900 shadow-sm border-b border-gray-200 dark:border-gray-700">
  <div className="flex items-center gap-2 rp-header-pad min-w-0">
    <button
      type="button"
      className="rp-show-below-lg p-2 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
      onClick={onMenuClick}
      aria-label="Open navigation"
      aria-expanded={isMobileNavOpen}
    >
      <Menu className="h-5 w-5" />
    </button>

    {showProductSelection ? (
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <div className="rp-header-category">
          <FormSelect
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            options={categoryOptions}
            size="sm"
            className="font-semibold italic"
            placeholder="Select category"
          />
        </div>
        <div className="rp-header-products">
          {/* existing product map buttons unchanged */}
        </div>
      </div>
    ) : null}

    <div className="flex items-center space-x-2 ml-auto shrink-0">
      <ThemeToggle />

      {/* Full search (≥ lg) */}
      <button
        onClick={() => setIsCommandPaletteOpen(true)}
        className="rp-search-full items-center px-3 py-2 text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 hover:border-gray-300 dark:hover:border-gray-600 transition-colors group"
        title="Search pages and actions (Ctrl+K)"
      >
        <Search className="h-4 w-4 mr-2 text-gray-700 dark:text-gray-300" />
        <span className="flex-1 text-left">Search...</span>
        <div className="flex items-center space-x-1 text-xs text-gray-700 dark:text-gray-300">
          <kbd className="px-1 py-0.5 bg-white dark:bg-gray-700 rounded border border-gray-200 dark:border-gray-600 font-mono">
            <Command className="h-2.5 w-2.5" />
          </kbd>
          <span>K</span>
        </div>
      </button>

      {/* Icon search (< lg) */}
      <button
        type="button"
        onClick={() => setIsCommandPaletteOpen(true)}
        className="rp-search-icon p-2 text-gray-400 hover:text-gray-600 dark:text-gray-300 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
        title="Search (Ctrl+K)"
        aria-label="Search"
      >
        <Search className="h-5 w-5" />
      </button>

      {/* keep existing bell / wiki / license cluster */}

      <div className="flex items-center space-x-3 relative user-dropdown">
        <div className="flex items-center space-x-2">
          {/* existing avatar block unchanged */}
          <div className="rp-user-meta">
            {/* move existing username + status spans here */}
          </div>
        </div>
        {/* existing dropdown unchanged */}
      </div>
    </div>
  </div>
</header>
```

Remove old `w-[17vw]`, `max-w-[40vw]`, and `min-w-[200px]` classes in favor of the `rp-*` classes above.

- [ ] **Step 4: Manual check + Layout tests still pass**

```bash
cd Frontend/shared-lib && npm test -- --testPathPattern='Layout.responsive|Sidebar.responsive' --watchAll=false
```

Resize browser to ~375px and ≥1024px: hamburger visibility, drawer, no horizontal header overflow.

- [ ] **Step 5: Commit**

```bash
git add Frontend/shared-lib/src/components/Common/layout/Header.jsx
git commit -m "feat(shared-lib): compact responsive header with menu button"
```

---

### Task 5: Verification pass

**Files:** none new (run checks only)

- [ ] **Step 1: Run all new tests**

```bash
cd Frontend/shared-lib && npm test -- --testPathPattern='layout/__tests__' --watchAll=false
```

Expected: all PASS

- [ ] **Step 2: Spec checklist**

Confirm against `docs/superpowers/specs/2026-08-13-responsive-layout-design.md`:

1. <1024px sidebar does not take flex width (drawer fixed) — yes via `.rp-drawer`
2. Hamburger / backdrop / path close drawer — Layout + Sidebar
3. Header no overflow ~375px — compact header
4. ≥1024px desktop collapse preserved — `.rp-sidebar` / collapsed + media query resets drawer
5. Classes reusable via `index.css` import — Task 1

- [ ] **Step 3: No further commit unless fixes needed**

If fixes: commit with `fix(shared-lib): …`

---

## Plan self-review

1. **Spec coverage:** Drawer, hybrid CSS, compact header, Layout state, path/backdrop close, desktop preserve, out-of-scope respected — all mapped to Tasks 1–5.
2. **Placeholders:** None; concrete class names, props, and test code included.
3. **Type consistency:** `isMobileNavOpen`, `onCloseMobileNav`, `onMenuClick` used consistently across Layout → Header/Sidebar.
