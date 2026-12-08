export type Health = "ok" | "warn" | "down" | "unknown";

export interface Me {
  login: string;
  roles: string[];
}

export interface Resource {
  id: number;
  source: string;
  external_id: string;
  kind: string;
  name: string;
  region: string;
  state: string;
  health: Health;
  env: string;
  service: string;
  attributes: Record<string, unknown>;
  last_seen: string;
  present: boolean;
}

export interface EnvSummary {
  env: string;
  total: number;
  ok: number;
  warn: number;
  down: number;
  unknown: number;
}

export interface SourceState {
  source: string;
  status: string;
  age_seconds: number | null;
  stale: boolean;
  error: string;
}

export interface Summary {
  environments: EnvSummary[];
  alerts: Resource[];
  sources: SourceState[];
  problems: Resource[];
}

export interface CollectorInfo {
  source: string;
  interval_seconds: number;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  resource_count: number;
  error: string;
}

export interface AuditRow {
  at: string;
  user: string;
  action: string;
  target: string;
  detail: Record<string, unknown>;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", ...init });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = (await res.json()).detail ?? detail;
    } catch {
      /* not JSON */
    }
    throw new HttpError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  me: () => request<Me>("/api/me"),
  authConfig: () => request<{ github: boolean; dev_login: boolean }>("/auth/config"),
  devLogin: () => request<{ login: string }>("/auth/dev-login", { method: "POST" }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  summary: () => request<Summary>("/api/summary"),
  resources: (params: Record<string, string>) =>
    request<Resource[]>(`/api/resources?${new URLSearchParams(params)}`),
  collectors: () => request<CollectorInfo[]>("/api/collectors"),
  runCollector: (name: string) =>
    request<{ status: string; resource_count: number; error: string }>(
      `/api/collectors/${encodeURIComponent(name)}/run`,
      { method: "POST" },
    ),
  audit: () => request<AuditRow[]>("/api/audit"),
};

export function ago(seconds: number | null): string {
  if (seconds === null) return "never";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return `${Math.floor(seconds / 3600)} h ago`;
}

export function sinceIso(iso: string | null): number | null {
  return iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)) : null;
}
