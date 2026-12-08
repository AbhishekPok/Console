import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, type ActionDef, type ActionRequest, type ActionsMode, type Resource } from "./api";
import { KindLabel } from "./components";

const EXPIRY = [
  { minutes: 15, label: "15 minutes" },
  { minutes: 60, label: "1 hour" },
  { minutes: 240, label: "4 hours" },
  { minutes: 1440, label: "24 hours" },
];

export function ModeNote({ mode, label, name }: { mode: ActionsMode; label: string; name: string }) {
  if (mode === "live")
    return (
      <p className="mode-note live">
        <strong>Live.</strong> Once another person approves, this really runs: {label.toLowerCase()} {name}.
      </p>
    );
  return (
    <p className="mode-note">
      <strong>Dry run.</strong> After approval the console only checks with AWS that it <em>could</em>{" "}
      {label.toLowerCase()} {name}. Nothing changes.
    </p>
  );
}

// Ask for an action. It does nothing until a second person approves it on the Actions page (G15).
export function RequestDialog({
  resource,
  action,
  mode,
  onClose,
  onSent,
}: {
  resource: Resource;
  action: ActionDef;
  mode: ActionsMode;
  onClose: () => void;
  onSent: (r: ActionRequest) => void;
}) {
  const [reason, setReason] = useState("");
  const [minutes, setMinutes] = useState(60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<ActionRequest | null>(null);
  const first = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api.requestAction({
        resource_id: resource.id,
        action: action.key,
        reason: reason.trim(),
        expires_minutes: minutes,
      });
      setSent(r);
      onSent(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="req-title">
        <h3 id="req-title">
          {action.label} {resource.name}
        </h3>
        <div className="dialog-target">
          <KindLabel kind={resource.kind} /> <span>{resource.env}</span>
          <span className="muted">{resource.region}</span>
          <span className="muted">{resource.external_id}</span>
        </div>

        {sent ? (
          <>
            <p>
              Request <strong>#{sent.id}</strong> is waiting. Another approver has to approve it on the{" "}
              <Link to="/actions">Actions</Link> page before anything runs.
            </p>
            <div className="dialog-buttons">
              <button className="button primary" onClick={onClose}>
                Done
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={submit}>
            <p className="muted">{action.description}</p>
            <ModeNote mode={mode} label={action.label} name={resource.name} />
            <label className="field">
              <span>Why? (the approver sees this)</span>
              <textarea
                ref={first}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                minLength={5}
                maxLength={1000}
                required
                placeholder="e.g. app-01 stopped answering health checks after the 14:00 deploy"
              />
            </label>
            <label className="field">
              <span>Request expires after</span>
              <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {EXPIRY.map((x) => (
                  <option key={x.minutes} value={x.minutes}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
            {error && <p className="error">{error}</p>}
            <div className="dialog-buttons">
              <button type="button" className="button" onClick={onClose}>
                Cancel
              </button>
              <button className="button primary" disabled={busy || reason.trim().length < 5}>
                {busy ? "Sending…" : "Ask for approval"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
