import { useCallback, useEffect, useState } from "react";
import { ago, api, sinceIso, until, type ActionRequest, type Catalogue, type Me } from "../api";
import { ErrorNote, KindLabel } from "../components";

const REFRESH_MS = 15_000;

function label(cat: Catalogue | null, key: string): string {
  return cat?.actions.find((a) => a.key === key)?.label ?? key;
}

function StatusChip({ status }: { status: string }) {
  return <span className={`status status-${status}`}>{status}</span>;
}

function Pending({
  req,
  me,
  cat,
  onChanged,
}: {
  req: ActionRequest;
  me: Me;
  cat: Catalogue | null;
  onChanged: () => void;
}) {
  const [step, setStep] = useState<"idle" | "approve" | "reject">("idle");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mine = req.requested_by === me.login;
  const canDecide = me.roles.includes("approver") && !mine;
  const what = `${label(cat, req.action)} ${req.target.name}`;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed");
      setBusy(false);
    }
  };

  return (
    <article className="req">
      <header className="req-head">
        <strong>{what}</strong>
        <KindLabel kind={req.target.kind} />
        <span className="muted">{req.target.env}</span>
        <span className={`mode-chip mode-${req.mode}`}>{req.mode === "live" ? "live" : "dry run"}</span>
        <span className="muted req-when">#{req.id} · {until(req.expires_at)}</span>
      </header>
      <p className="req-reason">“{req.reason}”</p>
      <p className="muted small">
        Asked by <strong>{req.requested_by}</strong> {ago(sinceIso(req.requested_at))}
      </p>
      <ErrorNote error={error} />

      <div className="req-buttons">
        {mine && (
          <>
            <span className="muted">Waiting for another approver.</span>
            <button className="button small" disabled={busy} onClick={() => act(() => api.cancel(req.id))}>
              Cancel request
            </button>
          </>
        )}
        {canDecide && step === "idle" && (
          <>
            <button className="button small primary" onClick={() => setStep("approve")}>
              Approve
            </button>
            <button className="button small" onClick={() => setStep("reject")}>
              Reject
            </button>
          </>
        )}
        {canDecide && step === "approve" && (
          <>
            <span>
              {req.mode === "live" ? "This really runs now: " : "Dry run now: "}
              <strong>{what}</strong>.
            </span>
            <button className="button small danger" disabled={busy} onClick={() => act(() => api.approve(req.id))}>
              {busy ? "Running…" : `Approve and ${label(cat, req.action).toLowerCase()}`}
            </button>
            <button className="button small" disabled={busy} onClick={() => setStep("idle")}>
              Back
            </button>
          </>
        )}
        {canDecide && step === "reject" && (
          <>
            <input
              autoFocus
              placeholder="Why not? (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
            />
            <button className="button small" disabled={busy} onClick={() => act(() => api.reject(req.id, note))}>
              Reject
            </button>
            <button className="button small" disabled={busy} onClick={() => setStep("idle")}>
              Back
            </button>
          </>
        )}
        {!mine && !canDecide && <span className="muted">Only someone with the approver role can decide.</span>}
      </div>
    </article>
  );
}

export function Actions({ me }: { me: Me }) {
  const [pending, setPending] = useState<ActionRequest[]>([]);
  const [history, setHistory] = useState<ActionRequest[]>([]);
  const [cat, setCat] = useState<Catalogue | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    Promise.all([api.actionRequests("pending"), api.actionRequests("history")])
      .then(([p, h]) => {
        setPending(p);
        setHistory(h);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    api.catalogue().then(setCat).catch(() => setCat(null));
    load();
    const t = setInterval(load, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  return (
    <>
      <h2>Actions</h2>
      <p className="muted">
        Every action waits for a second person. Nobody approves their own request. Ask for one from a row on the
        Inventory page.
        {cat && (
          <>
            {" "}
            Mode: <span className={`mode-chip mode-${cat.mode}`}>{cat.mode.replace("_", " ")}</span>
          </>
        )}
      </p>
      <ErrorNote error={error} />

      <h3 className="section-title">Waiting for approval ({pending.length})</h3>
      {pending.length === 0 ? (
        <p className="muted">Nothing is waiting.</p>
      ) : (
        <div className="reqs">
          {pending.map((r) => (
            <Pending key={r.id} req={r} me={me} cat={cat} onChanged={load} />
          ))}
        </div>
      )}

      <h3 className="section-title">History</h3>
      {history.length === 0 ? (
        <p className="muted">No decided requests yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>#</th><th>Status</th><th>Action</th><th>Asked by</th><th>Decided by</th><th>When</th><th>Result</th>
            </tr>
          </thead>
          <tbody>
            {history.map((r) => (
              <tr key={r.id}>
                <td className="muted">{r.id}</td>
                <td><StatusChip status={r.status} /></td>
                <td>
                  {label(cat, r.action)} <strong>{r.target.name}</strong>
                  <div className="muted small">“{r.reason}”</div>
                </td>
                <td>{r.requested_by}</td>
                <td>
                  {r.decided_by || <span className="muted">-</span>}
                  {r.decision_note && <div className="muted small">“{r.decision_note}”</div>}
                </td>
                <td className="muted">{ago(sinceIso(r.decided_at ?? r.expires_at))}</td>
                <td className="small">{r.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
