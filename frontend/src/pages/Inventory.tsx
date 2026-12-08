import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ago, api, sinceIso, type ActionDef, type ActionRequest, type Catalogue, type Resource } from "../api";
import { EnvCell, ErrorNote, HealthDot, KindLabel } from "../components";
import { RequestDialog } from "../RequestDialog";
import { RowMenu, type MenuItem } from "../RowMenu";

const KINDS = ["", "ec2_instance", "lightsail_instance", "rds_instance", "sqs_queue", "alert"];
const HEALTH = ["", "ok", "warn", "down", "unknown"];

export function Inventory({ canRequest }: { canRequest: boolean }) {
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState<Resource[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [cat, setCat] = useState<Catalogue | null>(null);
  const [pending, setPending] = useState<ActionRequest[]>([]);
  const [asking, setAsking] = useState<{ resource: Resource; action: ActionDef } | null>(null);

  const loadPending = useCallback(() => {
    api.actionRequests("pending").then(setPending).catch(() => setPending([]));
  }, []);

  useEffect(() => {
    api.catalogue().then(setCat).catch(() => setCat(null));
    loadPending();
  }, [loadPending]);

  const actionsFor = (r: Resource) =>
    cat && cat.mode !== "off" && r.present ? cat.actions.filter((a) => a.kinds.includes(r.kind)) : [];
  const waiting = (r: Resource, a: ActionDef) =>
    pending.find((p) => p.resource_id === r.id && p.action === a.key);

  const navigate = useNavigate();
  // The row's menu button, so focus can go back to it when the request dialog closes.
  const trigger = useRef<HTMLElement | null>(null);

  const menuItems = (r: Resource): MenuItem[] => [
    {
      key: "details",
      label: open === r.id ? "Hide details" : "View details",
      onSelect: () => setOpen(open === r.id ? null : r.id),
    },
    ...actionsFor(r).map((a): MenuItem => {
      const w = waiting(r, a);
      if (w) return { key: a.key, label: `View request #${w.id}`, hint: `${a.label} waiting`, onSelect: () => navigate("/actions") };
      if (!canRequest) return { key: a.key, label: `${a.label}…`, disabled: true, hint: "operators only" };
      return {
        key: a.key,
        label: `${a.label}…`,
        hint: "needs approval",
        danger: true,
        onSelect: () => {
          trigger.current = document.activeElement as HTMLElement | null;
          setAsking({ resource: r, action: a });
        },
      };
    }),
  ];

  const closeDialog = () => {
    setAsking(null);
    trigger.current?.focus();
  };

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
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th></th><th>Name</th><th>Type</th><th>State</th><th>Env</th><th>Service</th><th>Region</th>
              <th>Source</th><th>Seen</th><th className="actions-col">Actions</th>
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
                  <td className="nowrap">{r.region}</td>
                  <td className="muted">{r.source}</td>
                  <td className="muted nowrap">{ago(sinceIso(r.last_seen))}</td>
                  <td className="actions-col" onClick={(e) => e.stopPropagation()}>
                    {actionsFor(r).some((a) => waiting(r, a)) && (
                      <Link className="pending-chip" to="/actions">
                        waiting
                      </Link>
                    )}
                    <RowMenu rowName={r.name} items={menuItems(r)} />
                  </td>
                </tr>
                {open === r.id && (
                  <tr className="detail">
                    <td></td>
                    <td colSpan={9}>
                      <div className="muted">{r.external_id}</div>
                      <pre>{JSON.stringify(r.attributes, null, 2)}</pre>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {asking && cat && (
        <RequestDialog
          resource={asking.resource}
          action={asking.action}
          mode={cat.mode}
          onClose={closeDialog}
          onSent={loadPending}
        />
      )}
    </>
  );
}
