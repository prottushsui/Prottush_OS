import { useEffect, useMemo, useState } from 'react';
import { apps, projectLinks } from './apps.js';
import profilePhotoBase64 from './assets/profile-photo.jpg.b64?raw';
import { Search, Power, Minus, Square, X, ChevronRight, Sun, Moon, Folder, FileText, Globe, Mail, Monitor, Terminal as TerminalIcon, ShieldCheck, Upload, Download, Trash2, LockKeyhole, RefreshCw, LogOut, HardDrive, AlertTriangle, Plus, Settings2, Check, Bell as BellIcon, BookOpen } from 'lucide-react';

const LAYOUT_STORAGE_KEY = 'prottush-os-layout-v1';

function readSavedWindows() {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(Object.entries(saved).flatMap(([id, state]) => {
      if (!apps.some(app => app.id === id) || !state || typeof state !== 'object') return [];
      const rawX = Number(state.position?.x);
      const rawY = Number(state.position?.y);
      const x = Number.isFinite(rawX) ? Math.max(0, Math.min(Math.max(0, window.innerWidth - 300), rawX)) : 180;
      const y = Number.isFinite(rawY) ? Math.max(0, Math.min(Math.max(0, window.innerHeight - 110), rawY)) : 72;
      const rawZ = Number(state.zIndex);
      return [[id, {
        position: { x, y },
        width: state.width != null && Number.isFinite(Number(state.width)) ? Math.max(300, Math.min(window.innerWidth - x, Number(state.width))) : null,
        height: state.height != null && Number.isFinite(Number(state.height)) ? Math.max(230, Math.min(window.innerHeight - y - 70, Number(state.height))) : null,
        maximized: Boolean(state.maximized),
        minimized: Boolean(state.minimized),
        zIndex: Number.isFinite(rawZ) ? Math.max(1, Math.min(10000, rawZ)) : 10,
        snap: state.snap === 'left' || state.snap === 'right' ? state.snap : null,
      }]];
    }));
  } catch {
    return {};
  }
}

const initialWindows = readSavedWindows();
const startPosition = { x: 180, y: 72 };

// Track focused/active window and start menu state.
const [activeId, setActiveId] = useState(null);
const [windows, setWindows] = useState(initialWindows);
const [startOpen, setStartOpen] = useState(false);
const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
const [notificationsOpen, setNotificationsOpen] = useState(false);
const [calendarOpen, setCalendarOpen] = useState(false);
const [desktopRestoreIds, setDesktopRestoreIds] = useState([]);
const [search, setSearch] = useState('');
const [highlightedApp, setHighlightedApp] = useState(0);
const [displayedApps, setDisplayedApps] = useState([]);
const [showAllApps, setShowAllApps] = useState(false);
const [query, setQuery] = useState('');

// Track snap state per window.
const [snapState, setSnapState] = useState({});

// Core window management handlers.
function focusApp(id) {
  setActiveId(id);
}

function closeApp(id) {
  setWindows(prev => prev.filter(w => w.id !== id));
  if (activeId && activeId.id === id) setActiveId(null);
}

function minimizeApp(id) {
  setWindows(prev =>
    prev.map(w => w.id === id ? { ...w, minimized: !w.minimized } : w)
  );
  if (!windows.find(w => w.id === id)?.minimized && activeId?.id !== id) {
    setActiveId(id);
  }
}

function toggleMaximize(id) {
  const w = windows.find(w => w.id === id);
  if (!w) return;
  const isMax = w.maximized;
  setWindows(prev =>
    prev.map(w =>
      w.id === id
        ? { ...w, maximized: !isMax, position: isMax ? w.savedPosition || null : { x: w.position.x, y: w.position.y }, width: isMax ? w.savedWidth || null : null, height: isMax ? w.savedHeight || null : null }
        : w
    )
  );
}

function moveWindow(id, pos) {
  setWindows(prev =>
    prev.map(w => w.id === id ? { ...w, position: { x: pos.x, y: pos.y } } : w)
  );
}

function resizeWindow(id, geometry) {
  setWindows(prev =>
    prev.map(w => w.id === id ? { ...w, width: geometry.width, height: geometry.height } : w)
  );
}

function startWindowDrag(id) {
  setActiveId(id);
}

function snapWindow(id, side) {
  setSnapState(prev => ({
    ...prev,
    [id]: side,
  }));
  const sideVal = side;
  setWindows(prev =>
    prev.map(w =>
      w.id === id
        ? {
            ...w,
            maximized: false,
            minimized: false,
            width: sideVal === 'left'
              ? Math.max(300, Math.min(window.innerWidth / 2 - 16, window.innerWidth - w.position.x))
              : sideVal === 'right'
              ? Math.max(300, Math.min(window.innerWidth / 2 - 16, w.position.x + w.width - (window.innerWidth / 2)))
              : w.width,
            height: sideVal === 'left' || sideVal === 'right'
              ? Math.max(230, window.innerHeight - 70)
              : w.height,
            position: sideVal === 'left'
              ? { x: 10, y: 10 }
              : sideVal === 'right'
              ? { x: window.innerWidth - 300 - 10, y: 10 }
              : w.position,
          }
        : w
    )
  );
}

// Open an app from the Start menu or taskbar.
function openApp(id) {
  const app = apps.find(a => a.id === id);
  if (!app) return;
  const existing = windows.find(w => w.id === id);
  if (existing) {
    if (existing.minimized) {
      minimizeApp(id);
    } else if (activeId?.id === id) {
      closeApp(id);
    } else {
      focusApp(id);
    }
    return;
  }
  setWindows(prev => [...prev, { id, position: { x: 180, y: 72 }, width: null, height: null, maximized: false, minimized: false, snap: null }]);
  setActiveId(id);
}

// Reset all window layouts.
function resetLayout() {
  if (!window.confirm('Reset all window layouts?')) return;
  setWindows({});
}

// Theme and wallpaper state.
const [theme, setTheme] = useState('dark');
const [wallpaper, setWallpaper] = useState('default');
const [accent, setAccent] = useState('blue');

// Derive displayed apps based on search/query.
const filteredApps = useMemo(() => {
  if (!query.trim()) {
    return showAllApps ? apps : apps.filter(a => a.group === 'Pinned');
  }
  const q = query.toLowerCase();
  return apps.filter(a => a.title.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q));
}, [query, showAllApps]);
setDisplayedApps(filteredApps);

// App content component placeholder.
function AppContent({ id, openApp, theme, setTheme, wallpaper, setWallpaper, accent, setAccent }) {
  return null;
}

// Window frame component.
function WindowFrame({
  key,
  app,
  state,
  active,
  onFocus,
  onClose,
  onMinimize,
  onMaximize,
  onMove,
  onResize,
  onDragStart,
  onSnap,
  children,
}) {
  return (
    <div
      className={`window ${active ? 'active' : ''} ${state.maximized ? 'maximized' : ''} ${state.minimized ? 'minimized' : ''} ${state.snap ? `snapped-${state.snap}` : ''}`}
      style={{ left: state.position.x, top: state.position.y, width: state.width, height: state.height }}
      onFocus={onFocus}
      onMouseDown={() => onDragStart?.(id)}
    >
      <div className="titlebar" role="button" tabIndex={0} onClick={onClose} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="title-icon">{app.icon?.type === 'svg' ? app.icon.props.children : null}</div>
        <span>{app.title}</span>
        <div className="window-controls">
          <button onClick={onMinimize} aria-label="Minimize">_</button>
          <button onClick={onMaximize} aria-label="Maximize">□</button>
          <button onClick={onClose} aria-label="Close">×</button>
        </div>
      </div>
      <div className="window-content">{children}</div>
    </div>
  );
}

// Render the desktop shell.
function App() {
  return (
    <main className="desktop">
      {/* Desktop shapes for background visual */}
      <div className="wallpaper-shape shape-one" aria-hidden="true" />
      <div className="wallpaper-shape shape-two" aria-hidden="true" />

      {/* Desktop icons */}
      <div className="desktop-icons">
        {['about', 'chronicles', 'explorer', 'browser', 'resume', 'contact', 'terminal', 'settings', 'help', 'vault'].map((id) => {
          const app = apps.find(a => a.id === id);
          return app ? (
            <div
              key={id}
              className={`desktop-icon ${app.id === 'explorer' ? 'icon-explorer' : app.id === 'browser' ? 'icon-browser' : app.id === 'terminal' ? 'icon-terminal' : app.id === 'contact' ? 'icon-contact' : app.id === 'resume' ? 'icon-resume' : ''}`}
            >
              <app.icon size={22} />
              <span>{app.title}</span>
            </div>
          ) : null;
        })}
      </div>

      {/* Windows */}
      {Object.values(windows).map((window) => {
        const app = apps.find(a => a.id === window.id);
        if (!app) return null;
        return (
          <WindowFrame
            key={window.id}
            app={app}
            state={window}
            active={activeId?.id === window.id}
            onFocus={() => focusApp(window.id)}
            onClose={() => closeApp(window.id)}
            onMinimize={() => minimizeApp(window.id)}
            onMaximize={() => toggleMaximize(window.id)}
            onMove={pos => moveWindow(window.id, pos)}
            onResize={geometry => resizeWindow(window.id, geometry)}
            onDragStart={() => startWindowDrag(window.id)}
            onSnap={side => snapWindow(window.id, side)}
          >
            <div className="titlebar" role="button" tabIndex={0} onClick={() => closeApp(window.id)} onKeyDown={(e) => e.key === 'Escape' && closeApp(window.id)}>
              <div className="title-icon" />
              <span>{app.title}</span>
              <div className="window-controls">
                <button onClick={() => minimizeApp(window.id)} aria-label="Minimize">_</button>
                <button onClick={() => toggleMaximize(window.id)} aria-label="Maximize">□</button>
                <button onClick={() => closeApp(window.id)} aria-label="Close">×</button>
              </div>
            </div>
            <div className="window-content">
              {/* App-specific content would go here */}
              <section className="page">
                <h1>{app.title}</h1>
                <p className="muted">App content area for {app.title}</p>
              </section>
            </div>
          </WindowFrame>
        );
      })}

      {/* Start menu */}
      {startOpen && (
        <>
          <button className="dismiss" aria-label="Dismiss Start menu" onClick={() => setStartOpen(false)} />
          <section className="start-menu" role="dialog" aria-label="Start menu">
            <label className="start-search">
              <Search size={16} />
              <input
                autoFocus
                value={search}
                aria-label="Search apps by name, description, or category"
                aria-controls="start-app-results"
                aria-keyshortcuts="ArrowDown ArrowUp Enter"
                onChange={(e) => {
                  setSearch(e.target.value);
                  setHighlightedApp(0);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setHighlightedApp(index => Math.min(index + 1, Math.max(0, displayedApps.length - 1)));
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setHighlightedApp(index => Math.max(0, index - 1));
                  } else if (event.key === 'Enter') {
                    event.preventDefault();
                    launchHighlightedApp();
                  }
                }}
                placeholder="Search apps, descriptions, categories…"
              />
            </label>
            <div className="start-heading">
              <b>{query ? 'Search results' : showAllApps ? 'All apps' : 'Pinned'}</b>
              <button className="start-view-toggle" onClick={() => {
                setShowAllApps(value => !value);
                setHighlightedApp(0);
              }}>
                {showAllApps ? 'Pinned' : 'All apps'}
                <ChevronRight size={12} />
              </button>
            </div>
            <div className="start-grid" id="start-app-results" role="listbox" aria-label={query ? 'Search results' : showAllApps ? 'All apps' : 'Pinned apps'}>
              {displayedApps.map((a, index) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    role="option"
                    aria-selected={highlightedApp === index}
                    className={highlightedApp === index ? 'app-result highlighted' : 'app-result'}
                    onMouseEnter={() => setHighlightedApp(index)}
                    onClick={() => openApp(a.id)}
                  >
                    <span className={`icon-tile icon-${a.id}`}>
                      <Icon size={22} />
                    </span>
                    <span className="app-result-copy">
                      <small>{a.title}</small>
                      <em>{a.subtitle}</em>
                    </span>
                  </button>
                );
              })}
              {displayedApps.length === 0 && <p className="start-empty">No apps match "{search}". Try a name like Settings or Explorer.</p>}
            </div>
            <p className="start-hint">
              <kbd>↑</kbd><kbd>↓</kbd> navigate <kbd>Enter</kbd> open <kbd>Esc</kbd> close
            </p>
            <footer>
              <span className="profile-mini">
                <div
                  className="profile-mark"
                  style={{
                    background: 'linear-gradient(135deg, #3b9df0, #665ad8)',
                  }}
                >
                  P
                </div>
              </span>
              <b>Prottush</b>
              <button
                aria-label="Close Start menu"
                onClick={() => setStartOpen(false)}
              >
                <Power size={16} />
              </button>
            </footer>
          </section>
        </>
      )}

      {/* Taskbar */}
      <footer className="taskbar">
        <div className="weather">
          <span>☀</span>
          <div>
            <b>Clear skies</b>
            <small>Make today count</small>
          </div>
        </div>
        <div className="taskbar-center">
          <button
            className={`task-icon ${activeId === null && !quickSettingsOpen ? 'windows-logo' : ''}`}
            aria-label="Start menu"
            aria-expanded={startOpen}
            onClick={() => setStartOpen(v => !v)}
          >
            <span>▦</span>
          </button>
          {[...new Set(Object.keys(windows))].map((id) => {
            const app = apps.find(a => a.id === id);
            if (!app) return null;
            const isActive = activeId?.id === id && !windows[id].minimized;
            const isMinimized = windows[id].minimized;
            return (
              <button
                key={id}
                className={`task-icon ${isMinimized ? 'task-minimized' : isActive ? 'task-active' : ''}`}
                data-window-state={isMinimized ? 'minimized' : activeId === id ? 'active' : 'open'}
                title={app.title}
                aria-label={
                  isMinimized
                    ? 'Restore ' + app.title
                    : activeId === id
                    ? 'Minimize ' + app.title
                    : 'Focus ' + app.title
                }
                aria-pressed={activeId === id && !windows[id].minimized}
                onClick={() => windows[id].minimized ? openApp(id) : activeId === id ? minimizeApp(id) : focusApp(id)}
              >
                <Icon size={19} />
              </button>
            );
          })}
          <button className="task-icon" title="Search" aria-label="Open app search" onClick={() => setStartOpen(true)}>
            <Search size={18} />
          </button>
        </div>
        <div className="system-tray">
          <button className="tray-button" aria-label="Open quick settings" aria-expanded={quickSettingsOpen} onClick={() => {
            setQuickSettingsOpen(value => !value);
            setNotificationsOpen(false);
            setCalendarOpen(false);
          }}>
            <Sun size={15} />
            <span>Quick</span>
          </button>
          <button className="tray-button notification-trigger" aria-label={`Open notifications, ${notifications.length + 5} new`} aria-expanded={notificationsOpen} onClick={() => {
            setNotificationsOpen(value => !value);
            setQuickSettingsOpen(false);
            setCalendarOpen(false);
          }}>
            <BellIcon size={15} />
            {5 > 9 ? null : <i>{5 + +}</i>}
          </button>
          <button className="tray-clock" aria-label="Open calendar and clock" aria-expanded={calendarOpen} onClick={() => {
            setCalendarOpen(value => !value);
            setQuickSettingsOpen(false);
            setNotificationsOpen(false);
          }}>
            <time>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>
            <time>{new Date().toLocaleDateString([], { month: 'numeric', day: 'numeric', year: 'numeric' })}</time>
          </button>
        </div>
        <button className="show-desktop" title="Show desktop" aria-label={desktopRestoreIds ? 'Restore windows' : 'Show desktop'} aria-pressed={Boolean(desktopRestoreIds)} onClick={toggleShowDesktop} />
      </footer>
    </main>
  );
}

// Helper to launch the highlighted app from Start menu.
function launchHighlightedApp() {
  const app = displayedApps[highlightedApp];
  if (!app) return;
  openApp(app.id);
  setStartOpen(false);
}

// Toggle show desktop.
function toggleShowDesktop() {
  if (desktopRestoreIds.length) {
    // Restore windows
    setWindows(prev => {
      const restored = {};
      desktopRestoreIds.forEach(id => {
        const app = apps.find(a => a.id === id);
        if (app && !prev.find(w => w.id === id)) {
          restored[id] = { id, position: { x: 180, y: 72 }, width: null, height: null, maximized: false, minimized: false, snap: null };
        }
      });
      return { ...prev, ...restored };
    });
    setDesktopRestoreIds([]);
  } else {
    // Save current positions before hiding
    const ids = Object.keys(windows).filter(id => windows[id].minimized !== true);
    setDesktopRestoreIds(ids);
    setWindows(prev => Object.fromEntries(Object.entries(prev).map(([id, w]) => [id, { ...w, minimized: true }])));
  }
}

export default App;