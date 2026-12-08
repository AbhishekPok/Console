import { useEffect, useState } from "react";
import { api, type AuthConfig } from "../api";
import { ErrorNote } from "../components";

export function Login({ onLoggedIn, error }: { onLoggedIn: () => void; error: string }) {
  const [cfg, setCfg] = useState<AuthConfig | null>(null);
  const [devUser, setDevUser] = useState("");
  const [devError, setDevError] = useState("");

  useEffect(() => {
    api
      .authConfig()
      .then((c) => {
        setCfg(c);
        setDevUser(c.dev_users[0] ?? "");
      })
      .catch(() => setCfg({ github: false, dev_login: false, dev_users: [] }));
  }, []);

  const devLogin = async () => {
    try {
      await api.devLogin(devUser || undefined);
      onLoggedIn();
    } catch (e) {
      setDevError(e instanceof Error ? e.message : "login failed");
    }
  };

  return (
    <div className="login">
      <h1>Console</h1>
      <p className="muted">Infrastructure inventory, health, alerts and approved actions.</p>
      <ErrorNote error={error || devError} />
      {cfg?.github && (
        <a className="button primary" href="/auth/login">
          Sign in with GitHub
        </a>
      )}
      {cfg?.dev_login && (
        <div className="dev-login">
          {cfg.dev_users.length > 1 && (
            <select value={devUser} onChange={(e) => setDevUser(e.target.value)} aria-label="Development user">
              {cfg.dev_users.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
          <button className="button" onClick={devLogin}>
            Development login
          </button>
        </div>
      )}
      {cfg && !cfg.github && !cfg.dev_login && (
        <p className="error">No login method is configured. Set the GitHub OAuth settings.</p>
      )}
    </div>
  );
}
