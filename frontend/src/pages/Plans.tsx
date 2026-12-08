import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, HttpError, type Me, type Plan, type PlanSummary } from "../api";
import { ErrorNote } from "../components";
import { PlanDiagram } from "../plans/PlanDiagram";
import { boxesPerRow, EXAMPLE, EXAMPLE_FLOW, layoutPlan, parsePlan } from "../plans/planText";

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function Plans({ me }: { me: Me }) {
  const canWrite = me.roles.includes("operator");
  const [params, setParams] = useSearchParams();
  const id = Number(params.get("id")) || null;

  const [list, setList] = useState<PlanSummary[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const editor = useRef<HTMLTextAreaElement | null>(null);

  const loadList = useCallback(() => {
    api.plans().then(setList).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(loadList, [loadList]);

  const open = useCallback((p: Plan) => {
    setPlan(p);
    setTitle(p.title);
    setBody(p.body);
    setSelected(null);
    setConfirmDelete(false);
  }, []);

  useEffect(() => {
    if (!id) {
      setPlan(null);
      return;
    }
    api
      .plan(id)
      .then((p) => {
        open(p);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, [id, open]);

  const parsed = useMemo(() => parsePlan(body), [body]);
  // A roadmap wraps to as many boxes as fit the canvas, so it reads without scrolling sideways.
  const canvas = useRef<HTMLDivElement | null>(null);
  const [perRow, setPerRow] = useState(4);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setPerRow(boxesPerRow(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [plan]);
  const layout = useMemo(() => layoutPlan(parsed, perRow), [parsed, perRow]);
  const dirty = plan ? title !== plan.title || body !== plan.body : false;

  const select = (planId: number | null) => {
    if (dirty && !window.confirm("Leave this plan without saving your changes?")) return;
    setNote("");
    setParams(planId ? { id: String(planId) } : {});
  };

  const create = async () => {
    setBusy(true);
    try {
      const p = await api.createPlan({ title: "Untitled plan", body: EXAMPLE });
      loadList();
      setParams({ id: String(p.id) });
      setNote("New plan made from the example. Change it, then save.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const p = await api.savePlan(plan.id, { title: title.trim() || "Untitled plan", body, version: plan.version });
      open(p);
      loadList();
      setNote("Saved.");
      setError("");
    } catch (e) {
      setError(
        e instanceof HttpError && e.status === 409
          ? "Someone else saved this plan while you were editing. Copy your text, reload the plan, then apply your changes."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  };

  const reload = () => plan && api.plan(plan.id).then(open).then(() => setError(""));

  const remove = async () => {
    if (!plan) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      await api.deletePlan(plan.id);
      setPlan(null);
      loadList();
      setParams({});
      setNote("Plan deleted.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  // Clicking a box in the diagram puts the cursor on the line that starts it.
  const pick = (key: string) => {
    setSelected(key);
    const n = parsed.nodes.find((x) => x.key === key);
    const ta = editor.current;
    if (!n || !ta) return;
    const lines = body.split("\n");
    const start = lines.slice(0, n.line - 1).reduce((s, l) => s + l.length + 1, 0);
    ta.focus();
    ta.setSelectionRange(start, start + (lines[n.line - 1]?.length ?? 0));
    ta.scrollTop = Math.max(0, (n.line - 3) * 20);
  };

  const canDelete = plan && (plan.created_by === me.login || me.roles.includes("admin"));

  return (
    <>
      <h2>Plans</h2>
      <p className="muted arch-lede">
        Write a plan as short lines; the console draws it as a diagram as you type. Plans are shared with everyone
        who can log in.
      </p>
      <ErrorNote error={error} />
      {note && !error && <p className="muted small-top plan-note">{note}</p>}

      <div className="plans">
        <aside className="plan-list" aria-label="Plans">
          {canWrite && (
            <button className="button primary plan-new" onClick={create} disabled={busy}>
              New plan
            </button>
          )}
          <ul>
            {list.map((p) => (
              <li key={p.id}>
                <button className={p.id === id ? "on" : ""} onClick={() => select(p.id)} aria-current={p.id === id}>
                  <span className="plan-list-title">{p.title}</span>
                  <span className="muted plan-list-meta">
                    {p.updated_by} · {when(p.updated_at)}
                  </span>
                </button>
              </li>
            ))}
            {!list.length && (
              <li className="muted small-top">No plans yet.{canWrite ? " Start one with New plan." : ""}</li>
            )}
          </ul>
        </aside>

        {plan ? (
          <section className="plan-work">
            <div className="plan-head">
              <input
                className="plan-title"
                aria-label="Plan title"
                value={title}
                maxLength={200}
                readOnly={!canWrite}
                onChange={(e) => setTitle(e.target.value)}
              />
              <div className="plan-buttons">
                {canWrite && (
                  <button className="button primary" onClick={save} disabled={busy || !dirty}>
                    {dirty ? "Save" : "Saved"}
                  </button>
                )}
                {error.startsWith("Someone else") && (
                  <button className="button" onClick={reload}>
                    Reload plan
                  </button>
                )}
                {canDelete && (
                  <button className="button danger" onClick={remove} disabled={busy}>
                    {confirmDelete ? "Confirm delete" : "Delete"}
                  </button>
                )}
              </div>
            </div>
            <p className="muted small-top">
              By {plan.created_by} · last saved by {plan.updated_by}, {when(plan.updated_at)} · version {plan.version}
              {dirty && <strong className="unsaved"> · unsaved changes</strong>}
            </p>

            <div className="plan-grid">
              <div className="plan-editor">
                <div className="plan-editor-bar">
                  <button className="linklike" onClick={() => setHelp((h) => !h)} aria-expanded={help}>
                    {help ? "Hide how to write a plan" : "How to write a plan"}
                  </button>
                  {canWrite && (
                    <span className="plan-examples">
                      Insert example:{" "}
                      <button className="linklike" onClick={() => setBody(EXAMPLE)}>
                        roadmap
                      </button>{" "}
                      ·{" "}
                      <button className="linklike" onClick={() => setBody(EXAMPLE_FLOW)}>
                        flow
                      </button>
                    </span>
                  )}
                </div>
                {help && <PlanHelp />}
                <textarea
                  ref={editor}
                  className="plan-text"
                  aria-label="Plan text"
                  spellCheck={false}
                  value={body}
                  readOnly={!canWrite}
                  maxLength={50_000}
                  onChange={(e) => setBody(e.target.value)}
                />
                {parsed.warnings.length > 0 && (
                  <ul className="plan-warnings" aria-label="Lines the diagram could not use">
                    {parsed.warnings.map((w, i) => (
                      <li key={i}>
                        Line {w.line}: {w.text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="plan-preview">
                <div className="plan-preview-bar muted">
                  {parsed.nodes.length} boxes · {parsed.edges.length} arrows
                  {parsed.sequential && parsed.nodes.length > 1 ? " · in written order" : ""}
                </div>
                <div className="arch-scroll plan-canvas" ref={canvas}>
                  {parsed.nodes.length ? (
                    <div className="arch-figure plan-figure">
                      <div className="arch-svg">
                        <PlanDiagram layout={layout} selected={selected} onPick={pick} />
                      </div>
                    </div>
                  ) : (
                    <p className="muted pad">Start a box with a line such as “Phase: Safety net”.</p>
                  )}
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="plan-work plan-empty">
            <p className="muted">Pick a plan on the left{canWrite ? ", or start a new one" : ""}.</p>
          </section>
        )}
      </div>
    </>
  );
}

function PlanHelp() {
  const rows: [string, string][] = [
    ["Phase: Safety net", "a box (also Box:, Step:, or ## name)"],
    ["- Snapshot before any delete", "a bullet in the box above"],
    ["Effort: S", "a field in the box above; any short name works"],
    ["Status: now", "tag: now, next, later, done or risk"],
    ["Done when: secrets rotated", "the exit condition, shown at the foot"],
    ["Safety net -> Clear the noise", "an arrow between boxes, by name"],
    ["API -> RDS: reads / writes", "an arrow with a label"],
    ["// note to self", "a comment, not drawn"],
  ];
  return (
    <table className="plan-help">
      <tbody>
        {rows.map(([code, what]) => (
          <tr key={code}>
            <td>
              <code>{code}</code>
            </td>
            <td className="muted">{what}</td>
          </tr>
        ))}
        <tr>
          <td colSpan={2} className="muted">
            No arrows: boxes follow each other in the order written, four to a row. With arrows: boxes are laid out
            in columns from left to right. Click a box in the diagram to jump to its line.
          </td>
        </tr>
      </tbody>
    </table>
  );
}
