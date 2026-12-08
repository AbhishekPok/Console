import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ago, api, sinceIso, type ActionDef, type ActionRequest, type Catalogue, type Resource } from "../api";
import { ErrorNote, HealthDot, KindLabel } from "../components";
import { RequestDialog } from "../RequestDialog";
import { Icon } from "../icons";
import { ARCH } from "../architecture/spots";
import type { FigKey, Spot, SpotLink } from "../architecture/types";
import mapSvg from "../architecture/figures/map.svg?raw";
import lanesSvg from "../architecture/figures/lanes.svg?raw";
import roadmapSvg from "../architecture/figures/roadmap.svg?raw";
import noiseSvg from "../architecture/figures/noise.svg?raw";
import stagingSvg from "../architecture/figures/staging.svg?raw";
import regionsSvg from "../architecture/figures/regions.svg?raw";
import practicesSvg from "../architecture/figures/practices.svg?raw";

// The diagrams are our own files, copied from the infrastructure map page by
// scripts/extract_architecture.py; they hold no user input.
const SVG: Record<FigKey, string> = {
  map: mapSvg,
  lanes: lanesSvg,
  roadmap: roadmapSvg,
  noise: noiseSvg,
  staging: stagingSvg,
  regions: regionsSvg,
  practices: practicesSvg,
};
const FIGS = Object.keys(ARCH.figs) as FigKey[];

const viewBox = (svg: string) => /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 1600 600";

/** Resources the console collects that belong to this part of the diagram. */
function liveMatches(spot: Spot, all: Resource[]): Resource[] {
  if (!spot.live.length) return [];
  const keys = spot.live.map((k) => k.toLowerCase());
  return all.filter((r) =>
    keys.some((k) => r.name.toLowerCase().includes(k) || r.external_id.toLowerCase().includes(k)),
  );
}

export function Architecture({ canRequest }: { canRequest: boolean }) {
  const [params, setParams] = useSearchParams();
  const fig = (FIGS.includes(params.get("fig") as FigKey) ? params.get("fig") : "map") as FigKey;
  const spotId = params.get("spot");
  const spots = useMemo(
    // Bigger boxes first, so the smaller parts drawn inside them stay clickable on top.
    () => ARCH.spots.filter((s) => s.fig === fig).sort((a, b) => b.w * b.h - a.w * a.h),
    [fig],
  );
  const selected = spots.find((s) => s.id === spotId) ?? null;

  const [resources, setResources] = useState<Resource[]>([]);
  const [error, setError] = useState("");
  const [cat, setCat] = useState<Catalogue | null>(null);
  const [pending, setPending] = useState<ActionRequest[]>([]);
  const [asking, setAsking] = useState<{ resource: Resource; action: ActionDef } | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement | null>(null);

  const loadPending = useCallback(() => {
    api.actionRequests("pending").then(setPending).catch(() => setPending([]));
  }, []);

  useEffect(() => {
    api
      .resources({})
      .then((r) => {
        setResources(r);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
    api.catalogue().then(setCat).catch(() => setCat(null));
    loadPending();
  }, [loadPending]);

  const go = (next: { fig?: FigKey; spot?: string | null }) => {
    const p = new URLSearchParams(params);
    if (next.fig) p.set("fig", next.fig);
    if (next.spot) p.set("spot", next.spot);
    else p.delete("spot");
    setParams(p);
  };

  const pick = (s: Spot) => {
    go({ spot: s.id === spotId ? null : s.id });
    // On narrow screens the panel sits under the diagram; bring it into view.
    requestAnimationFrame(() => {
      if (panel.current && panel.current.getBoundingClientRect().top > window.innerHeight)
        panel.current.scrollIntoView({
          block: "start",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
    });
  };

  const live = selected ? liveMatches(selected, resources) : [];

  return (
    <>
      <h2>Architecture</h2>
      <p className="muted arch-lede">
        Every diagram from the infrastructure map. Click any box, hostname or numbered flow to see its detail,
        jump to where it is managed, and see and control its live resource here.
      </p>
      <div className="tabs" role="group" aria-label="Diagrams">
        {FIGS.map((f) => (
          <button
            key={f}
            aria-pressed={f === fig}
            className={`tab${f === fig ? " on" : ""}`}
            onClick={() => go({ fig: f, spot: null })}
          >
            {ARCH.figs[f]}
          </button>
        ))}
      </div>
      <ErrorNote error={error} />

      <div className="arch">
        <div className="arch-scroll">
          <figure className="arch-figure">
            <div className="arch-svg" dangerouslySetInnerHTML={{ __html: SVG[fig] }} />
            <svg className="arch-hits" viewBox={viewBox(SVG[fig])} aria-label={`${ARCH.figs[fig]}: clickable parts`}>
              {spots.map((s) => (
                <rect
                  key={s.id}
                  x={s.x}
                  y={s.y}
                  width={s.w}
                  height={s.h}
                  rx={s.kind === "flow" ? 12 : 8}
                  className={`hit hit-${s.kind}${s.id === spotId ? " on" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={s.title}
                  aria-pressed={s.id === spotId}
                  onClick={() => pick(s)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      pick(s);
                    }
                  }}
                >
                  <title>{s.title}</title>
                </rect>
              ))}
            </svg>
          </figure>
        </div>

        <aside className="arch-panel" ref={panel} aria-label="Part details">
          <p className="sr-only" role="status">
            {selected ? `Showing ${selected.title}` : ""}
          </p>
          {selected ? (
            <SpotDetail
              spot={selected}
              live={live}
              collected={resources.length > 0}
              catalogue={cat}
              pending={pending}
              canRequest={canRequest}
              onClose={() => go({ spot: null })}
              onJump={(f) => go({ fig: f, spot: null })}
              onAsk={(resource, action) => {
                trigger.current = document.activeElement as HTMLElement | null;
                setAsking({ resource, action });
              }}
            />
          ) : (
            <PartsIndex spots={spots} onPick={pick} />
          )}
        </aside>
      </div>
      <p className="muted small">Source: {ARCH.asOf}</p>

      {asking && cat && (
        <RequestDialog
          resource={asking.resource}
          action={asking.action}
          mode={cat.mode}
          onClose={() => {
            setAsking(null);
            trigger.current?.focus();
          }}
          onSent={loadPending}
        />
      )}
    </>
  );
}

function PartsIndex({ spots, onPick }: { spots: Spot[]; onPick: (s: Spot) => void }) {
  const [q, setQ] = useState("");
  const shown = spots
    .filter((s) => !q || `${s.title} ${s.lines.join(" ")}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return (
    <>
      <h3>Parts on this diagram</h3>
      <p className="muted small-top">Pick one here or click it on the diagram.</p>
      <input
        className="arch-search"
        type="search"
        placeholder="Find a part"
        aria-label="Find a part"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="parts">
        {shown.map((s) => (
          <li key={s.id}>
            <button onClick={() => onPick(s)}>
              <span>{s.title}</span>
              {s.live.length > 0 && <span className="live-mark">live</span>}
            </button>
          </li>
        ))}
        {!shown.length && <li className="muted">No part matches.</li>}
      </ul>
    </>
  );
}

function SpotDetail({
  spot,
  live,
  collected,
  catalogue,
  pending,
  canRequest,
  onClose,
  onJump,
  onAsk,
}: {
  spot: Spot;
  live: Resource[];
  collected: boolean;
  catalogue: Catalogue | null;
  pending: ActionRequest[];
  canRequest: boolean;
  onClose: () => void;
  onJump: (f: FigKey) => void;
  onAsk: (r: Resource, a: ActionDef) => void;
}) {
  const navigate = useNavigate();
  const actionsFor = (r: Resource) =>
    catalogue && catalogue.mode !== "off" && r.present ? catalogue.actions.filter((a) => a.kinds.includes(r.kind)) : [];

  return (
    <>
      <div className="arch-panel-head">
        <h3>{spot.title}</h3>
        <button className="button small" onClick={onClose}>
          Close
        </button>
      </div>
      {spot.lines.length > 0 && (
        <ul className="spot-lines">
          {spot.lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}

      {spot.facts.length > 0 && (
        <dl className="facts">
          {spot.facts.map(([k, v], i) => (
            <div key={i}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <h4>Live in the console</h4>
      {live.length > 0 ? (
        <ul className="live-list">
          {live.map((r) => (
            <li key={r.id}>
              <div className="live-row">
                <HealthDot health={r.health} />
                <strong>{r.name}</strong>
                <KindLabel kind={r.kind} />
              </div>
              <ul className="live-meta muted">
                <li>{r.state}</li>
                <li>{r.region}</li>
                <li>Seen {ago(sinceIso(r.last_seen))}</li>
              </ul>
              <div className="live-buttons">
                <Link className="button small" to={`/inventory?q=${encodeURIComponent(r.name)}`}>
                  Open in Inventory
                </Link>
                {actionsFor(r).map((a) => {
                  const w = pending.find((p) => p.resource_id === r.id && p.action === a.key);
                  if (w)
                    return (
                      <button key={a.key} className="button small" onClick={() => navigate("/actions")}>
                        {a.label} waiting (#{w.id})
                      </button>
                    );
                  return (
                    <button
                      key={a.key}
                      className="button small danger"
                      disabled={!canRequest}
                      title={canRequest ? "Needs a second person's approval" : "Operators only"}
                      onClick={() => onAsk(r, a)}
                    >
                      {a.label}…
                    </button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small-top">
          {spot.live.length === 0
            ? "The console does not collect this part. Manage it from the links below."
            : collected
              ? `No collected resource matches ${spot.live[0]}. Check that its source is enabled.`
              : "Resources are not loaded yet."}{" "}
          {spot.live.length > 0 && <Link to="/sources">Sources</Link>}
        </p>
      )}

      {spot.links.length > 0 && (
        <>
          <h4>Manage it</h4>
          <ul className="spot-links">
            {spot.links.map((l: SpotLink) => (
              <li key={l.href + l.label}>
                {l.internal ? (
                  <button className="linklike" onClick={() => onJump(l.href.slice(1) as FigKey)}>
                    {l.label}
                  </button>
                ) : (
                  <a className="ext-link" href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label}
                    <Icon name="external" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
