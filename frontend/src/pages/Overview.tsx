import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ago, api, type Summary } from "../api";
import { EnvCell, ErrorNote, HealthDot, KindLabel } from "../components";

const REFRESH_MS = 30_000;

export function Overview() {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () =>
      api
        .summary()
        .then((s) => {
          setData(s);
          setError("");
        })
        .catch((e: Error) => setError(e.message));
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, []);

  if (!data) return error ? <ErrorNote error={error} /> : <p className="muted">Loading…</p>;

  const stale = data.sources.filter((s) => s.stale || s.status === "error");

  return (
    <>
      <ErrorNote error={error} />
      {stale.length > 0 && (
        <div className="banner">
          Data may be out of date:
          <ul className="banner-list">
            {stale.map((s) => (
              <li key={s.source}>
                {s.source} ({s.status}, {ago(s.age_seconds)})
              </li>
            ))}
          </ul>
          <Link to="/sources">See sources</Link>
        </div>
      )}

      <h2>Environments</h2>
      <div className="cards">
        {data.environments.map((e) => (
          <Link key={e.env} className="card" to={`/inventory?env=${encodeURIComponent(e.env)}`}>
            <div className="card-title">{e.env}</div>
            <div className="big">{e.total}</div>
            <div className="counts">
              <span className="count"><HealthDot health="ok" /> {e.ok} ok</span>
              <span className="count"><HealthDot health="warn" /> {e.warn} warn</span>
              <span className="count"><HealthDot health="down" /> {e.down} down</span>
              <span className="count"><HealthDot health="unknown" /> {e.unknown} unknown</span>
            </div>
          </Link>
        ))}
        {data.environments.length === 0 && <p className="muted">Nothing collected yet.</p>}
      </div>

      <h2>Firing alerts ({data.alerts.length})</h2>
      {data.alerts.length === 0 ? (
        <p className="muted">No alerts firing.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th></th><th>Alert</th><th>Instance</th><th>Severity</th><th>Env</th></tr>
            </thead>
            <tbody>
              {data.alerts.map((a) => (
                <tr key={a.id}>
                  <td><HealthDot health={a.health} /></td>
                  <td>{a.name}</td>
                  <td>{String(a.attributes.instance ?? "")}</td>
                  <td>{String(a.attributes.severity ?? "")}</td>
                  <td>{a.env}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Needs attention ({data.problems.length})</h2>
      {data.problems.length === 0 ? (
        <p className="muted">Everything reports healthy.</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr><th></th><th>Name</th><th>Type</th><th>State</th><th>Env</th><th>Region</th></tr>
            </thead>
            <tbody>
              {data.problems.map((r) => (
                <tr key={r.id}>
                  <td><HealthDot health={r.health} /></td>
                  <td>{r.name}</td>
                  <td><KindLabel kind={r.kind} /></td>
                  <td>{r.state}</td>
                  <td><EnvCell r={r} /></td>
                  <td className="nowrap">{r.region}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
