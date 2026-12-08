import { BOX_W, type Layout } from "./planText";

const STATUS_LABEL = { now: "Now", next: "Next", later: "Later", done: "Done", risk: "Risk" } as const;

/** Draws a laid-out plan with the same drawing styles as the Architecture diagrams. */
export function PlanDiagram({
  layout,
  selected,
  onPick,
}: {
  layout: Layout;
  selected: string | null;
  onPick: (key: string) => void;
}) {
  const { width, height, nodes, edges } = layout;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={`Plan diagram: ${nodes.map((n) => n.name).join(", ")}`}
    >
      <defs>
        <marker id="plan-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" className="ah" />
        </marker>
      </defs>

      {edges.map((e, i) => {
        const [[x1, y1], [x2, y2]] = [e.points[0], e.points[e.points.length - 1]];
        const d = e.curved
          ? `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`
          : `M${e.points.map((p) => p.join(" ")).join(" L")}`;
        return (
          <g key={i}>
            <path d={d} className="e" markerEnd="url(#plan-ah)" />
            {e.label && (
              <g>
                <rect
                  x={e.labelAt[0] - e.label.length * 3.2 - 6}
                  y={e.labelAt[1] - 12}
                  width={e.label.length * 6.4 + 12}
                  height={18}
                  rx={4}
                  className="lb"
                />
                <text x={e.labelAt[0]} y={e.labelAt[1]} className="el" textAnchor="middle">
                  {e.label}
                </text>
              </g>
            )}
          </g>
        );
      })}

      {nodes.map((n) => {
        let y = n.y + 16 + 18 + (n.title.length - 1) * 18;
        return (
          <g
            key={n.key}
            className={`plan-box${selected === n.key ? " on" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={`${n.num}. ${n.name}: edit its lines`}
            onClick={() => onPick(n.key)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                onPick(n.key);
              }
            }}
          >
            <rect x={n.x} y={n.y} width={BOX_W} height={n.h} rx={10} className={`sv${n.status === "done" ? "" : " svend"}`} />
            <circle cx={n.x + 26} cy={n.y + 28} r={12} className="nb" />
            <text x={n.x + 26} y={n.y + 32} className="nbt" textAnchor="middle">
              {n.num}
            </text>
            {n.title.map((t, i) => (
              <text key={i} x={n.x + 46} y={n.y + 33 + i * 18} className="sn">
                {t}
              </text>
            ))}
            {n.status && (
              <g>
                <rect
                  x={n.x + BOX_W - 58}
                  y={n.y + 12}
                  width={46}
                  height={17}
                  rx={8}
                  className={`pl ${n.status === "now" || n.status === "risk" ? "pl-dead" : n.status === "done" ? "pl-prod" : n.status === "later" ? "pl-legacy" : ""}`}
                />
                <text
                  x={n.x + BOX_W - 35}
                  y={n.y + 24}
                  textAnchor="middle"
                  className={`plt ${n.status === "now" || n.status === "risk" ? "plt-dead" : n.status === "done" ? "plt-prod" : n.status === "later" ? "plt-off" : ""}`}
                >
                  {STATUS_LABEL[n.status]}
                </text>
              </g>
            )}
            {n.body.map((b, i) => {
              y += b.dy;
              return (
                <text key={i} x={n.x + 18} y={y} className={b.cls}>
                  {b.text}
                </text>
              );
            })}
            {n.footer.length > 0 && (
              <g>
                <rect x={n.x + 14} y={y + 12} width={BOX_W - 28} height={1} className="sh" />
                <text x={n.x + 18} y={y + 30} className="ps">
                  Done when
                </text>
                {n.footer.map((t, i) => (
                  <text key={i} x={n.x + 18} y={y + 46 + i * 16} className="el bad">
                    {t}
                  </text>
                ))}
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
