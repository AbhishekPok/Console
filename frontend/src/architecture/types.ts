export type FigKey = "map" | "lanes" | "roadmap" | "noise" | "staging" | "regions" | "practices";

export interface SpotLink {
  label: string;
  href: string;
  /** A link to another diagram on this page (#fig), not an outside site. */
  internal?: boolean;
}

/** A clickable region of a diagram, in the diagram's own SVG coordinates. */
export interface Spot {
  id: string;
  fig: string;
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  lines: string[];
  facts: string[][];
  links: SpotLink[];
  /** Names or AWS ids the console's collectors use for this part; used to show its live state. */
  live: string[];
  note: string;
}

export interface ArchData {
  figs: Record<FigKey, string>;
  spots: Spot[];
  asOf: string;
}
