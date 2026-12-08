import { useCallback, useEffect, useState } from "react";
import { ago, api, sinceIso, type CollectorInfo } from "../api";
import { ErrorNote, HealthDot } from "../components";

export function Sources({ canRun }: { canRun: boolean }) {
  const [rows, setRows] = useState<CollectorInfo[]>([]);
  const [error, setError] = useState("");
  const [running, setRunning] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .collectors()
      .then((r) => {
        setRows(r);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  const run = async (name: string) => {
    setRunning(name);
    try {
      await api.runCollector(name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "run failed");
    } finally {
      setRunning(null);
      load();
    }
  };

  const health = (s: string) => (s === "ok" ? "ok" : s === "error" ? "down" : "unknown");

  return (
    <>
      <h2>Sources</h2>
      <p className="muted">Each source is read on a schedule with read-only credentials.</p>
      <ErrorNote error={error} />
      <table>
        <thead>
          <tr>
            <th></th><th>Source</th><th>Every</th><th>Last run</th><th>Resources</th><th>Error</th><th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.source}>
              <td><HealthDot health={health(r.status)} /></td>
              <td>{r.source}</td>
              <td>{r.interval_seconds}s</td>
              <td>{r.status === "never" ? "never" : `${r.status}, ${ago(sinceIso(r.finished_at))}`}</td>
              <td>{r.resource_count}</td>
              <td className="error-cell">{r.error}</td>
              <td>
                {canRun && (
                  <button className="button small" disabled={running !== null} onClick={() => run(r.source)}>
                    {running === r.source ? "Running…" : "Refresh now"}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
