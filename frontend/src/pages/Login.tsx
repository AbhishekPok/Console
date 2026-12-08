import { useEffect, useState } from "react";
import { api } from "../api";
import { ErrorNote } from "../components";

export function Login({ onLoggedIn, error }: { onLoggedIn: () => void; error: string }) {
  const [cfg, setCfg] = useState<{ github: boolean; dev_login: boolean } | null>(null);
  const [devError, setDevError] = useState("");

  useEffect(() => {
    api.authConfig().then(setCfg).catch(() => setCfg({ github: false, dev_login: false }));
  }, []);

  const devLogin = async () => {
    try {
      await api.devLogin();
      onLoggedIn();
    } catch (e) {
      setDevError(e instanceof Error ? e.message : "login failed");
    }
  };

  return (
    <div className="login">
      <h1>Console</h1>
      <p className="muted">Infrastructure inventory, health and alerts. Read-only.</p>
      <ErrorNote error={error || devError} />
      {cfg?.github && (
        <a className="button primary" href="/auth/login">
          Sign in with GitHub
        </a>
      )}
      {cfg?.dev_login && (
        <button className="button" onClick={devLogin}>
          Development login
        </button>
      )}
      {cfg && !cfg.github && !cfg.dev_login && (
        <p className="error">No login method is configured. Set the GitHub OAuth settings.</p>
      )}
    </div>
  );
}
