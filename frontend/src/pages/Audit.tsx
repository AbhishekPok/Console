import { useEffect, useState } from "react";
import { api, type AuditRow } from "../api";
import { ErrorNote } from "../components";

export function Audit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api.audit().then(setRows).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <h2>Audit log</h2>
      <p className="muted">Every request to the console, newest first.</p>
      <ErrorNote error={error} />
      <table>
        <thead>
          <tr><th>When (UTC)</th><th>User</th><th>Action</th><th>Target</th></tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="muted">{r.at.replace("T", " ").slice(0, 19)}</td>
              <td>{r.user}</td>
              <td>{r.action}</td>
              <td>{r.target}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
