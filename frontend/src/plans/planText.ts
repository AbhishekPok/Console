/**
 * Plan text: a small, forgiving way to write a plan that the console draws as a diagram.
 *
 *   Phase: Safety net          a box (also "Box: …", "Step: …" or "## …")
 *   - Snapshot before delete   a bullet in the box above
 *   Effort: S                  a field in the box above (Status, Owner, When, Effort, Done when, …)
 *   Status: now                now | next | later | done | risk colours the box's tag
 *   Safety net -> Clear noise  an arrow between boxes, by name; "A -> B: label" adds a label
 *   // a comment               ignored
 *
 * Without any arrows, boxes are joined in the order they are written, like a roadmap.
 */

export type Status = "now" | "next" | "later" | "done" | "risk";

export interface PlanNode {
  key: string;
  name: string;
  line: number; // 1-based line in the text, so the editor can jump to it
  bullets: string[];
  fields: [string, string][];
  status: Status | null;
  doneWhen: string;
}

export interface PlanEdge {
  from: string;
  to: string;
  label: string;
  line: number;
}

export interface ParsedPlan {
  nodes: PlanNode[];
  edges: PlanEdge[];
  /** True when the text has no arrows and the boxes are joined in order. */
  sequential: boolean;
  warnings: { line: number; text: string }[];
}

const STATUSES: Status[] = ["now", "next", "later", "done", "risk"];
const BOX = /^(?:phase|box|step|stage)\s*\d*\s*:\s*(.+)$|^#{1,3}\s+(.+)$/i;
const ARROW = /^(.+?)\s*(?:->|→)\s*(.+?)(?:\s*:\s*(.+))?$/;
const FIELD = /^([A-Za-z][A-Za-z /-]{0,23}):\s*(.+)$/;

const keyOf = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

export function parsePlan(text: string): ParsedPlan {
  const nodes: PlanNode[] = [];
  const byKey = new Map<string, PlanNode>();
  const rawEdges: PlanEdge[] = [];
  const warnings: ParsedPlan["warnings"] = [];
  let current: PlanNode | null = null;

  const addNode = (name: string, line: number): PlanNode => {
    const key = keyOf(name);
    const found = byKey.get(key);
    if (found) return found;
    const node: PlanNode = { key, name: name.trim(), line, bullets: [], fields: [], status: null, doneWhen: "" };
    nodes.push(node);
    byKey.set(key, node);
    return node;
  };

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const t = raw.trim();
    if (!t || t.startsWith("//")) return;

    const box = BOX.exec(t);
    if (box) {
      const name = (box[1] ?? box[2]).trim();
      if (byKey.has(keyOf(name)) && byKey.get(keyOf(name))!.line !== line)
        warnings.push({ line, text: `"${name}" is already a box; its lines are added to it` });
      current = addNode(name, line);
      current.line = Math.min(current.line, line);
      return;
    }

    const arrow = /(->|→)/.test(t) && !t.startsWith("-") ? ARROW.exec(t) : null;
    if (arrow) {
      rawEdges.push({ from: arrow[1].trim(), to: arrow[2].trim(), label: (arrow[3] ?? "").trim(), line });
      return;
    }

    if (/^[-*•]\s+/.test(t)) {
      if (!current) {
        warnings.push({ line, text: "a bullet before any box; start a box with 'Phase: name'" });
        return;
      }
      current.bullets.push(t.replace(/^[-*•]\s+/, ""));
      return;
    }

    const field = FIELD.exec(t);
    if (field && current) {
      const k = field[1].trim();
      const v = field[2].trim();
      if (/^status$/i.test(k)) {
        const s = v.toLowerCase() as Status;
        if (STATUSES.includes(s)) current.status = s;
        else warnings.push({ line, text: `status must be one of ${STATUSES.join(", ")}` });
      } else if (/^done when$/i.test(k)) current.doneWhen = v;
      else current.fields.push([k, v]);
      return;
    }

    if (current) current.bullets.push(t);
    else warnings.push({ line, text: "text before any box is ignored; start a box with 'Phase: name'" });
  });

  // Arrows may name boxes that were never declared: they become plain boxes.
  const edges = rawEdges.map((e) => ({
    ...e,
    from: addNode(e.from, e.line).key,
    to: addNode(e.to, e.line).key,
  }));

  const sequential = edges.length === 0;
  if (sequential)
    for (let i = 1; i < nodes.length; i++)
      edges.push({ from: nodes[i - 1].key, to: nodes[i].key, label: "", line: nodes[i].line });

  return { nodes, edges, sequential, warnings };
}

// ---------- layout ----------

export const BOX_W = 260;
const GAP_X = 64;
const GAP_Y = 40;
const PAD = 16;
const MARGIN = 24;

export interface PlacedNode extends PlanNode {
  num: number;
  x: number;
  y: number;
  h: number;
  title: string[];
  body: { text: string; cls: string; dy: number }[];
  footer: string[];
}

export interface PlacedEdge extends PlanEdge {
  points: [number, number][];
  curved: boolean;
  labelAt: [number, number];
}

export interface Layout {
  width: number;
  height: number;
  nodes: PlacedNode[];
  edges: PlacedEdge[];
}

/** Wrap text to lines of at most `max` characters, breaking at spaces where it can. */
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    if (word.length > max) {
      if (cur) out.push(cur);
      for (let i = 0; i < word.length; i += max) out.push(word.slice(i, i + max));
      cur = out.pop() ?? "";
      continue;
    }
    if (cur && (cur + " " + word).length > max) {
      out.push(cur);
      cur = word;
    } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) out.push(cur);
  return out.length ? out : [""];
}

function measure(n: PlanNode, num: number): Omit<PlacedNode, "x" | "y"> {
  const title = wrap(n.name, n.status ? 20 : 26); // leave room for the status tag
  const body: PlacedNode["body"] = [];
  for (const [k, v] of n.fields) wrap(`${k}: ${v}`, 38).forEach((t, i) => body.push({ text: t, cls: "pf", dy: i ? 15 : 18 }));
  for (const b of n.bullets)
    wrap(b, 36).forEach((t, i) => body.push({ text: i ? `   ${t}` : `•  ${t}`, cls: "rd2", dy: i ? 15 : 19 }));
  const footer = n.doneWhen ? wrap(n.doneWhen, 36) : [];
  const h =
    PAD + 22 + (title.length - 1) * 18 + body.reduce((s, b) => s + b.dy, 0) + (footer.length ? 30 + footer.length * 16 : 0) + PAD;
  return { ...n, num, title, body, footer, h: Math.max(h, 64) };
}

/**
 * Columns from the arrows: each box sits one column right of the furthest box that points at it.
 * Arrows that close a loop (found by a depth-first walk in the order boxes are written) are drawn but
 * do not move boxes, so a cycle such as "queue -> worker -> queue" still lays out.
 */
function layers(p: ParsedPlan): Map<string, number> {
  const out = new Map<string, string[]>(p.nodes.map((n) => [n.key, []]));
  for (const e of p.edges) if (e.from !== e.to) out.get(e.from)!.push(e.to);

  const state = new Map<string, 1 | 2>(); // 1 = on the current path, 2 = finished
  const order: string[] = []; // reverse post-order = a topological order of the forward arrows
  const forward = new Map<string, string[]>(p.nodes.map((n) => [n.key, []]));
  const visit = (k: string) => {
    state.set(k, 1);
    for (const to of out.get(k)!) {
      if (state.get(to) === 1) continue; // closes a loop
      forward.get(k)!.push(to);
      if (!state.has(to)) visit(to);
    }
    state.set(k, 2);
    order.push(k);
  };
  for (const n of p.nodes) if (!state.has(n.key)) visit(n.key);

  const layer = new Map(p.nodes.map((n) => [n.key, 0]));
  for (const k of order.reverse())
    for (const to of forward.get(k)!) layer.set(to, Math.max(layer.get(to)!, layer.get(k)! + 1));
  return layer;
}

/** How many boxes fit side by side in a canvas this many pixels wide (at least 1). */
export function boxesPerRow(canvasWidth: number): number {
  return Math.max(1, Math.floor((canvasWidth - 2 * MARGIN + GAP_X) / (BOX_W + GAP_X)));
}

/** perRow: sequential plans wrap after this many boxes. */
export function layoutPlan(p: ParsedPlan, perRow = 4): Layout {
  const PER_ROW = Math.max(1, perRow);
  const measured = p.nodes.map((n, i) => measure(n, i + 1));
  const placed: PlacedNode[] = [];

  if (p.sequential) {
    // A roadmap: rows of PER_ROW boxes, read left to right, top to bottom.
    let y = MARGIN;
    for (let r = 0; r * PER_ROW < measured.length; r++) {
      const row = measured.slice(r * PER_ROW, (r + 1) * PER_ROW);
      const h = Math.max(...row.map((n) => n.h));
      row.forEach((n, c) => placed.push({ ...n, x: MARGIN + c * (BOX_W + GAP_X), y, h }));
      y += h + GAP_Y + 24;
    }
  } else {
    const layer = layers(p);
    const cols = new Map<number, number>();
    for (const n of measured) {
      const c = layer.get(n.key) ?? 0;
      const y = cols.get(c) ?? MARGIN;
      placed.push({ ...n, x: MARGIN + c * (BOX_W + GAP_X + 40), y });
      cols.set(c, y + n.h + GAP_Y);
    }
  }

  const at = new Map(placed.map((n) => [n.key, n]));
  const edges: PlacedEdge[] = p.edges.map((e) => {
    const a = at.get(e.from)!;
    const b = at.get(e.to)!;
    if (b.x > a.x) {
      // Forward: right side of one box to the left side of the next.
      const p1: [number, number] = [a.x + BOX_W, a.y + 28];
      const p2: [number, number] = [b.x - 2, b.y + 28];
      return { ...e, points: [p1, p2], curved: p1[1] !== p2[1], labelAt: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2 - 8] };
    }
    if (p.sequential && b.y > a.y) {
      // Wrapping to the next row: down from the last box, left, and down into the first box of the row.
      const midY = b.y - (GAP_Y + 24) / 2;
      const pts: [number, number][] = [
        [a.x + BOX_W / 2, a.y + a.h],
        [a.x + BOX_W / 2, midY],
        [b.x + BOX_W / 2, midY],
        [b.x + BOX_W / 2, b.y - 2],
      ];
      return { ...e, points: pts, curved: false, labelAt: [(a.x + b.x + BOX_W) / 2, midY - 6] };
    }
    if (b.x === a.x) {
      // Same column: down (or up) along the left edge.
      const down = b.y > a.y;
      const p1: [number, number] = [a.x + 24, down ? a.y + a.h : a.y];
      const p2: [number, number] = [b.x + 24, down ? b.y - 2 : b.y + b.h + 2];
      return { ...e, points: [p1, p2], curved: false, labelAt: [p1[0] + 8, (p1[1] + p2[1]) / 2] };
    }
    // Backward: out of the bottom of one box, round under both, into the bottom of the other.
    const low = Math.max(a.y + a.h, b.y + b.h) + 24;
    const pts: [number, number][] = [
      [a.x + BOX_W / 2, a.y + a.h],
      [a.x + BOX_W / 2, low],
      [b.x + BOX_W / 2, low],
      [b.x + BOX_W / 2, b.y + b.h + 2],
    ];
    return { ...e, points: pts, curved: false, labelAt: [(a.x + b.x + BOX_W) / 2, low - 6] };
  });

  const width = Math.max(...placed.map((n) => n.x + BOX_W), 400) + MARGIN;
  const bottoms = [...placed.map((n) => n.y + n.h), ...edges.flatMap((e) => e.points.map((pt) => pt[1]))];
  const height = Math.max(...bottoms, 120) + MARGIN + 8;
  return { width, height, nodes: placed, edges };
}

export const EXAMPLE = `// A plan is boxes and arrows. Without arrows, boxes follow each other in order.
Phase: Safety net
Status: now
Effort: S
- Owner + env tags everywhere
- Snapshot before any delete
- Rotate old-host secrets
Done when: snapshots + new secrets live

Phase: Clear the noise
Status: next
- Delete stale DNS, takeover risk first
- Snapshot, stop, wait two weeks, delete
Done when: the map shows only live things

Phase: Codify production
Status: later
- Import live us-east-1 into Terraform
- deploy.sh, units and nginx in git
Done when: terraform plan shows no changes

Phase: Staging from the same code
Status: later
- Own AWS account, same modules, smaller sizes
Done when: the same build passes staging, then prod
`;

export const EXAMPLE_FLOW = `// With arrows, boxes are laid out in columns from left to right.
Box: Cloudflare
- proxied hostnames
Box: EasyFilingNew
Status: now
- API, app, site, docs-ai, voice
Box: RDS easyfiling-prod
Box: SQS formation worker

Cloudflare -> EasyFilingNew: HTTPS
EasyFilingNew -> RDS easyfiling-prod: reads / writes
EasyFilingNew -> SQS formation worker: publishes
SQS formation worker -> EasyFilingNew: docs-ai polls
`;
