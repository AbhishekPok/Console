import { Fragment, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ago, api, sinceIso, type Resource } from "../api";
import { EnvCell, ErrorNote, HealthDot, KindLabel } from "../components";

const KINDS = ["", "ec2_instance", "lightsail_instance", "rds_instance", "sqs_queue", "alert"];
const HEALTH = ["", "ok", "warn", "down", "unknown"];

export function Inventory() {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<Resource[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);

  const filters = Object.fromEntries(
    ["kind", "env", "health", "q"].map((k) => [k, params.get(k) ?? ""]).filter(([, v]) => v),
  );
  const key = JSON.stringify(filters);

  useEffect(() => {
    api
      .resources(JSON.parse(key))
      .then((r) => {
        setRows(r);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, [key]);

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next);
  };

  return (
    <>
      <h2>Inventory ({rows.length})</h2>
      <div className="filters">
        <select value={params.get("kind") ?? ""} onChange={(e) => set("kind", e.target.value)}>
          {KINDS.map((k) => (
            <option key={k} value={k}>{k || "All types"}</option>
          ))}
        </select>
        <select value={params.get("health") ?? ""} onChange={(e) => set("health", e.target.value)}>
          {HEALTH.map((h) => (
            <option key={h} value={h}>{h || "Any health"}</option>
          ))}
        </select>
        <input
          placeholder="Environment"
          value={params.get("env") ?? ""}
          onChange={(e) => set("env", e.target.value)}
        />
        <input placeholder="Search name" value={params.get("q") ?? ""} onChange={(e) => set("q", e.target.value)} />
      </div>
      <ErrorNote error={error} />
      <table>
        <thead>
          <tr>
            <th></th><th>Name</th><th>Type</th><th>State</th><th>Env</th><th>Service</th><th>Region</th>
            <th>Source</th><th>Seen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <Fragment key={r.id}>
              <tr className="clickable" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <td><HealthDot health={r.health} /></td>
                <td>{r.name}</td>
                <td><KindLabel kind={r.kind} /></td>
                <td>{r.state}</td>
                <td><EnvCell r={r} /></td>
                <td>{r.service}</td>
                <td>{r.region}</td>
                <td className="muted">{r.source}</td>
                <td className="muted">{ago(sinceIso(r.last_seen))}</td>
              </tr>
              {open === r.id && (
                <tr className="detail">
                  <td></td>
                  <td colSpan={8}>
                    <div className="muted">{r.external_id}</div>
                    <pre>{JSON.stringify(r.attributes, null, 2)}</pre>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </>
  );
}
