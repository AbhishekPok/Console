import { useCallback, useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { api, HttpError, type Me } from "./api";
import { Login } from "./pages/Login";
import { Overview } from "./pages/Overview";
import { Inventory } from "./pages/Inventory";
import { Sources } from "./pages/Sources";
import { Audit } from "./pages/Audit";
import { Settings } from "./pages/Settings";
import { Actions } from "./pages/Actions";
import { Architecture } from "./pages/Architecture";
import { Plans } from "./pages/Plans";
import { AccountIsland } from "./AccountIsland";
import { Icon } from "./icons";

const COLLAPSE_KEY = "console.sidebar.collapsed";

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === "1");
  const [waiting, setWaiting] = useState(0);

  const load = useCallback(() => {
    api
      .me()
      .then((m) => {
        setMe(m);
        setError("");
      })
      .catch((e: unknown) => {
        setMe(null);
        if (e instanceof HttpError && e.status === 403) setError(e.message);
      })
      .finally(() => setChecked(true));
  }, []);

  useEffect(load, [load]);

  // How many requests wait for approval, shown as a badge on the Actions link.
  useEffect(() => {
    if (!me) return;
    const poll = () =>
      api
        .actionRequests("pending")
        .then((r) => setWaiting(r.length))
        .catch(() => setWaiting(0));
    poll();
    const t = setInterval(poll, 20_000);
    return () => clearInterval(t);
  }, [me]);

  if (!checked) return <p className="muted pad">Loading…</p>;
  if (!me) return <Login onLoggedIn={load} error={error} />;

  const logout = async () => {
    await api.logout();
    setMe(null);
  };

  const toggle = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });

  type NavItem = { to: string; label: string; icon: Parameters<typeof Icon>[0]["name"]; show: boolean; badge?: number };
  const groups: { title?: string; links: NavItem[] }[] = [
    { links: [{ to: "/", label: "Overview", icon: "overview", show: true }] },
    {
      title: "Infrastructure",
      links: [
        { to: "/architecture", label: "Architecture", icon: "architecture", show: true },
        { to: "/plans", label: "Plans", icon: "plans", show: true },
        { to: "/inventory", label: "Inventory", icon: "inventory", show: true },
      ],
    },
    {
      links: [
        { to: "/sources", label: "Sources", icon: "sources", show: true },
        { to: "/actions", label: "Actions", icon: "actions", show: true, badge: waiting },
        { to: "/audit", label: "Audit", icon: "audit", show: me.roles.includes("admin") },
      ],
    },
  ];

  return (
    <div className={`shell${collapsed ? " collapsed" : ""}`}>
      <aside className="side">
        <div className="side-head">
          <span className="logo" aria-hidden="true">C</span>
          <strong className="brand label">Console</strong>
        </div>
        <button
          className="collapse-btn"
          onClick={toggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
        >
          <Icon name={collapsed ? "expand" : "collapse"} />
        </button>
        <nav className="side-nav">
          {groups.map((g, i) => (
            <div key={i} className="side-group" {...(g.title ? { role: "group", "aria-label": g.title } : {})}>
              {g.title && <span className="side-group-title label">{g.title}</span>}
              {g.links
                .filter((l) => l.show)
                .map((l) => (
                  <NavLink key={l.to} to={l.to} end={l.to === "/"} data-label={l.label} aria-label={l.label}>
                    <Icon name={l.icon} />
                    <span className="label">{l.label}</span>
                    {l.badge ? (
                      <span className="badge" aria-label={`${l.badge} waiting`}>
                        {l.badge}
                      </span>
                    ) : null}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <nav className="side-nav side-foot">
          <NavLink to="/settings" data-label="Settings" aria-label="Settings">
            <Icon name="settings" />
            <span className="label">Settings</span>
          </NavLink>
        </nav>
      </aside>
      <main>
        <header className="topbar">
          <AccountIsland me={me} onLogout={logout} />
        </header>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/architecture" element={<Architecture canRequest={me.roles.includes("operator")} />} />
          <Route path="/plans" element={<Plans me={me} />} />
          <Route path="/inventory" element={<Inventory canRequest={me.roles.includes("operator")} />} />
          <Route path="/actions" element={<Actions me={me} />} />
          <Route path="/sources" element={<Sources canRun={me.roles.includes("operator")} />} />
          <Route
            path="/audit"
            element={me.roles.includes("admin") ? <Audit /> : <Navigate to="/" replace />}
          />
          <Route
            path="/settings"
            element={<Settings me={me} collapsed={collapsed} onToggleSidebar={toggle} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
