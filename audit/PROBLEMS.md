# Prottush OS repository audit

Audited snapshot: Git tree `a7df50026cfba6cab02598f14073fa8c33214fb9` on `main`.
Scope: complete repository tree; source review of App.jsx, apps.js, main.jsx, preferences.js, styles.css, package.json, Vite/Playwright/CI configuration, HTML, README and tests. Binary portrait was not decoded as source. This is a static review; build, unit tests, browser tests, dependency audit and deployed-site checks were not run because a local checkout and package installation were unavailable.

## P0 — release-blocking

### P0-01: App.jsx contains invalid JavaScript/JSX
- Evidence: `src/App.jsx:433` contains `<i>{5 + +}</i>`.
- Impact: the application cannot compile; the current source contradicts the existing browser tests and README.
- Fix: restore a valid notification-count expression and run `npm run build` immediately.
- Verify: production build and browser smoke suite pass.

### P0-02: React hooks are called at module scope
- Evidence: `src/App.jsx:38–52`, `160–162`; `useState` and `useMemo` occur outside a React component/custom hook.
- Impact: invalid hook call at import time; state is not owned by App.
- Fix: move all hooks into App or dedicated custom hooks; use lazy initialization for persisted state.
- Verify: StrictMode mount, remount and browser console are clean.

### P0-03: Window state uses incompatible data shapes
- Evidence: `readSavedWindows` returns an object (lines 8–32); `windows` is initialized with that object (line 39), while handlers use array methods at lines 60–149. `resetLayout` switches back to an object at line 156.
- Impact: close, minimize, maximize, move, resize, snap and open paths throw or corrupt state.
- Fix: choose one canonical normalized representation, e.g. `Record<AppId, WindowState>`; use immutable object updates consistently.
- Verify: open, close, focus, minimize, restore, maximize, snap, resize, reload and reset.

### P0-04: Application content is missing
- Evidence: `AppContent` returns null (lines 174–177); the rendered window body at lines 259–274 is placeholder content.
- Impact: About, Climate Chronicles, Settings, Terminal, Help and Secret Space are registered but their documented functionality is absent in this snapshot.
- Fix: recover intended app implementations from verified history or implement explicit components; do not silently replace them with placeholders.
- Verify: every registered app has an actual renderer and a smoke test.

## P1 — high-priority correctness and UX

### P1-01: Undefined identifiers and inconsistent active-window identity
- Evidence: `WindowFrame` references `id` without receiving it (line 200); taskbar renders `<Icon>` without defining Icon (line 410); `notifications` is referenced at line 427 but is not defined; `activeId` is assigned string IDs but compared as `activeId?.id` in several places.
- Fix: pass explicit props, define icon from registry, remove/implement notification state, use one active ID type.
- Verify: no runtime ReferenceErrors; focus/minimize state and ARIA match.

### P1-02: Search state is duplicated and inconsistent
- Evidence: `search` controls input while `query` controls filtering and labels (lines 45–49, 165–172, 286–309); `setDisplayedApps(filteredApps)` is invoked during render/module evaluation.
- Impact: typing does not drive the intended filter; state updates can cause render loops.
- Fix: one query state, derived filtered results, no setter during render.
- Verify: search title/subtitle/category, empty results, arrow navigation, Enter and Escape.

### P1-03: Desktop shortcuts and window chrome are not functional/accessible
- Evidence: desktop icons are divs without click or keyboard handlers (lines 225–236); nested titlebars are duplicated (WindowFrame and lines 259–267); titlebar is itself a button that closes the window; drag/resize/snap callbacks are not wired to pointer behavior.
- Fix: use semantic buttons, single window chrome, explicit pointer/keyboard handlers and focus management.
- Verify: mouse, touch, keyboard, screen reader and no nested interactive controls.

### P1-04: Theme and personalization are disconnected
- Evidence: theme/wallpaper/accent state exists at lines 159–162, but no effect applies or persists it; preferences module is not imported into App; CSS desktop background is hardcoded light.
- Fix: connect validated preferences to CSS variables/data attributes and storage, with system preference fallback.
- Verify: dark/light, all wallpaper/accent options, reload and import/export.

### P1-05: Window layout persistence is incomplete and unsafe on narrow viewports
- Evidence: `readSavedWindows` reads localStorage but no matching write path appears in App; geometry clamps use minimum widths/heights that can exceed available space (lines 16–22).
- Fix: versioned storage read/write, validation, viewport-aware geometry, resize handling and migration/reset path.
- Verify: 320–1440px, zoom, orientation changes and malformed storage.

### P1-06: Clock, notifications and system flyouts are incomplete
- Evidence: time is computed directly in JSX (lines 440–441) without a timer; quick settings, notifications and calendar state is toggled but no flyout content is rendered.
- Fix: implement or remove incomplete controls; clock effect with cleanup; mutually exclusive flyout state and Escape/outside dismissal.
- Verify: time updates, keyboard dismissal, focus return, no dead controls.

### P1-07: Global error boundary is too coarse
- Evidence: `src/main.jsx:6–31` wraps the entire desktop in one boundary.
- Impact: one broken app replaces the entire shell, contrary to the window recovery message.
- Fix: keep a shell boundary and add per-app/window boundaries; provide retry/close actions.
- Verify: intentionally throw in one app and ensure taskbar/other windows survive.

### P1-08: Secret Space claims a private cloud vault without visible implementation
- Evidence: `src/apps.js:14` advertises a private cloud file vault; current AppContent is empty.
- Risk: misleading security/privacy claims. Do not invent a backend or treat client-side obfuscation as security.
- Fix: remove/label unavailable feature or implement only after a separate threat model, authentication, encryption, authorization, storage and privacy review.
- Verify: documentation accurately states data flow and no secrets are committed.

## P2 — maintainability, performance and delivery

### P2-01: CSS is difficult to maintain and has token/contrast drift
- Evidence: `src/styles.css` is ~48 KB, densely compressed into long lines; extensive hardcoded light colors, repeated responsive overrides and `!important` window geometry.
- Fix: format and split by tokens/shell/windows/apps/responsive; centralize theme variables; remove obsolete rules after selector audit.
- Verify: visual regression in light/dark and 320/375/768/1280/1440px; contrast and focus checks.

### P2-02: External font dependency and potentially mismatched theme metadata
- Evidence: CSS line 1 imports Google Fonts; `index.html:6–7` hardcodes a light theme color while README claims local theme personalization.
- Fix: prefer system Segoe UI stack or self-host licensed fonts; update theme-color dynamically and verify CSP/privacy implications.
- Verify: offline rendering and dark-mode browser chrome.

### P2-03: Dependency installation and browser tooling are not reproducible
- Evidence: no lockfile in tree; `package.json` has empty devDependencies and no `@playwright/test`; CI installs it separately with `--no-save`.
- Fix: commit lockfile, declare Playwright in devDependencies, use `npm ci`, pin supported Node version, cache dependencies.
- Verify: clean checkout can run all documented commands.

### P2-04: No lint/type/static quality gate
- Evidence: package scripts contain no lint/typecheck; CI runs tests/build only.
- Fix: add ESLint with React Hooks/accessibility rules and optionally TypeScript/checkJs incrementally; fail CI on violations.
- Verify: undefined identifiers, invalid hooks and accessibility issues are caught before merge.

### P2-05: Tests are out of sync with implementation and incomplete
- Evidence: e2e tests expect Settings/Terminal/Help content absent from App; tests cover only Chromium desktop and limited viewport assertions.
- Fix: restore passing baseline, add regression tests for every P0/P1, malformed storage, keyboard focus, app isolation, responsive overflow and external links.
- Verify: unit + Chromium + Firefox/WebKit where feasible; axe checks and manual keyboard/mobile checks.

### P2-06: Production bundle verification is documented but not automated
- Evidence: `vite.config.js` manual chunks were added, but no CI bundle-size budget or artifact report exists.
- Fix: measure gzip/brotli and entry/chunk sizes in CI, enforce an agreed budget and verify lazy loading.
- Verify: record before/after numbers; no chunk-size warning or unexplained regression.

### P2-07: Asset handling inflates source and lacks optimization
- Evidence: `src/assets/profile-photo.jpg.b64` is 313,748 bytes and imported as raw text.
- Fix: use an actual optimized image asset (WebP/AVIF/JPEG), responsive dimensions, lazy decoding and descriptive alt text.
- Verify: image quality, layout stability and bundle/network size.

### P2-08: Documentation is stale/internally inconsistent
- Evidence: README describes features and app behavior not present in the audited App.jsx; suggested milestones still list features supposedly completed; project map omits preferences.js and asset/test details.
- Fix: document only verified behavior, current architecture, privacy boundaries, setup, tests and deployment.
- Verify: a clean contributor can follow README successfully.

## Suggested execution order

1. P0-01 through P0-04: restore a compiling, coherent desktop shell and real app renderers.
2. P1-01 through P1-07: window lifecycle, search, controls, personalization, persistence and recovery.
3. P2-03/P2-04: reproducible dependencies and lint gates.
4. P2-01/P2-02/P2-07: CSS, theme and asset optimization.
5. P2-05/P2-06/P2-08: regression suite, bundle budgets and documentation.
6. P1-08: only after an explicit security/privacy decision.

## Verification matrix

- `npm ci`, `npm test`, `npm run build`, `npm run test:e2e`.
- Browser console: zero uncaught exceptions, invalid-hook warnings or failed local assets.
- Apps: About, Climate Chronicles, File Explorer, Project browser, CV & records, Contact, Terminal, Settings, Help & tips, Secret Space (or explicit disabled state).
- Window lifecycle: open, focus, minimize, restore, close, maximize, drag, resize, snap, show desktop, reload, reset.
- Accessibility: keyboard-only operation, visible focus, semantic names, Escape dismissal, focus return, reduced motion, contrast.
- Viewports: 320×568, 375×812, 768×1024, 1280×800, 1440×900; 200% zoom.
- Privacy: no private records/secrets in source, logs, exports or network requests; external links and vault claims reviewed.
- Deployment: Vercel preview and production smoke check, network failures, chunk sizes and caching.

## Evidence limitations

No source fixes were made. No claim that a build/test/deployment passed is made. Findings are based on the audited Git tree and static source inspection; runtime-only behavior and dependency vulnerabilities remain unverified.
