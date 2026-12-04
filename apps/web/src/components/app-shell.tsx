import { ArrowUpRight, ChevronRight, X, Store, BookOpen, Menu, RefreshCw, Settings as SettingsIcon } from "lucide-react";
import type { ReactNode, RefObject } from "react";

import { readRoute, navigation } from "../lib/routes";
import type { Workspace } from "../lib/types";

function Brand() {
  return <a className="brand" href="#/" aria-label="Intelecom overview">
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path d="M7 20.2V13.4L14.4 6H23v8.6l-7.4 7.6H9" />
        <path d="M10 25h7.1L26 16v-6M18.5 10.5h.1" />
      </svg>
    </span>
    <span>Intelecom</span>
  </a>;
}

export function AppShell({ route, source, connectionError, workspace, refreshing, mobileOpen, setMobileOpen, main, reload, children }: {
  route: ReturnType<typeof readRoute>;
  source: "connecting" | "live" | "preview";
  connectionError: string;
  workspace?: Workspace;
  refreshing: boolean;
  mobileOpen: boolean;
  setMobileOpen: (value: boolean) => void;
  main: RefObject<HTMLElement | null>;
  reload: () => void;
  children: ReactNode;
}) {
  const preview = source === "preview";
  const isPage = (path: string) => route.section?.path === path;

  return <div className="app-shell">
    <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); main.current?.focus(); }}>Skip to content</a>
    {mobileOpen && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={`sidebar ${mobileOpen ? "open" : ""}`} id="sidebar">
      <div className="sidebar-top"><Brand /><button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X /></button></div>
      <nav className="navigation" aria-label="Main navigation">
        <div className="nav-group"><span className="nav-label">Workspace</span>
          {navigation.map(({ path, label, icon: Icon }) =>
            <a key={path} href={`#${path}`} className={isPage(path) ? "selected" : ""} aria-current={isPage(path) ? "page" : undefined}>
              <Icon /><span>{label}</span>{path === "/alerts" && !!workspace?.unreadCount && <small className="nav-count">{workspace.unreadCount}</small>}
            </a>,
          )}
        </div>
        <div className="nav-group"><span className="nav-label">Manage</span>
          <a href="#/settings" className={isPage("/settings") ? "selected" : ""} aria-current={isPage("/settings") ? "page" : undefined}><SettingsIcon /><span>Settings</span></a>
        </div>
      </nav>
      <div className="sidebar-bottom">
        <a className="docs-link" href="/api/docs" target="_blank" rel="noreferrer"><BookOpen /><span>API reference</span><ArrowUpRight /></a>
        <div className="workspace-footer">
          <span className="workspace-tile" aria-hidden="true"><Store /></span>
          <div><strong>Price workspace</strong><span><i className={source === "live" && !connectionError ? "connected" : ""} />{source === "preview" ? "Preview mode" : connectionError ? "Connection lost" : source === "live" ? "API connected" : "Connecting"}</span></div>
        </div>
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <div className="topbar-left">
          <button className="icon-button menu-button" aria-label="Open navigation" aria-expanded={mobileOpen} aria-controls="sidebar" onClick={() => setMobileOpen(!mobileOpen)}><Menu /></button>
          <div className="breadcrumb" aria-label="Current page"><span>Workspace</span><ChevronRight /><strong>{route.section?.label ?? "Page unavailable"}</strong>{route.id && <><ChevronRight /><span>Details</span></>}</div>
        </div>
        <div className="topbar-actions">
          {preview && <span className="mode-label" title="Illustrative sample prices"><i />Sample data</span>}
          {source === "live" && connectionError && <span className="mode-label disconnected"><i />Connection lost</span>}
          {source === "live" && !connectionError && <span className="mode-label"><i />Live data</span>}
          <button className="icon-button reload-button" aria-label="Reload workspace data" title="Reload workspace data" onClick={reload} disabled={refreshing}><RefreshCw /></button>
        </div>
      </header>
      <main id="main-content" ref={main} tabIndex={-1} className="main-content">
        {children}
      </main>
    </div>
  </div>;
}
