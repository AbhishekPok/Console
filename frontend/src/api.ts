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

export type ActionsMode = "off" | "dry_run" | "live";

export interface ActionDef {
  key: string;
  label: string;
  kinds: string[];
  description: string;
}

export interface Catalogue {
  mode: ActionsMode;
  actions: ActionDef[];
}

export type RequestStatus = "pending" | "running" | "rejected" | "cancelled" | "expired" | "succeeded" | "failed";

export interface ActionRequest {
  id: number;
  action: string;
  resource_id: number;
  target: { source: string; kind: string; external_id: string; name: string; region: string; env: string };
  reason: string;
  requested_by: string;
  requested_at: string;
  expires_at: string;
  status: RequestStatus;
  decided_by: string;
  decided_at: string | null;
  decision_note: string;
  mode: ActionsMode;
  result: string;
}

export interface PlanSummary {
  id: number;
  title: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

export interface Plan extends PlanSummary {
  body: string;
}

export interface AuthConfig {
  github: boolean;
  dev_login: boolean;
  dev_users: string[];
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

function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const api = {
  me: () => request<Me>("/api/me"),
  authConfig: () => request<AuthConfig>("/auth/config"),
  devLogin: (login?: string) => post<{ login: string }>("/auth/dev-login", login ? { login } : undefined),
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
  catalogue: () => request<Catalogue>("/api/actions/catalogue"),
  actionRequests: (status: "all" | "pending" | "history" = "all") =>
    request<ActionRequest[]>(`/api/actions?status=${status}`),
  requestAction: (body: { resource_id: number; action: string; reason: string; expires_minutes: number }) =>
    post<ActionRequest>("/api/actions", body),
  approve: (id: number) => post<ActionRequest>(`/api/actions/${id}/approve`),
  reject: (id: number, note: string) => post<ActionRequest>(`/api/actions/${id}/reject`, { note }),
  cancel: (id: number) => post<ActionRequest>(`/api/actions/${id}/cancel`),
  plans: () => request<PlanSummary[]>("/api/plans"),
  plan: (id: number) => request<Plan>(`/api/plans/${id}`),
  createPlan: (body: { title: string; body: string }) => post<Plan>("/api/plans", body),
  savePlan: (id: number, body: { title: string; body: string; version: number }) =>
    request<Plan>(`/api/plans/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  deletePlan: async (id: number) => {
    const res = await fetch(`/api/plans/${id}`, { method: "DELETE", credentials: "same-origin" });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        detail = (await res.json()).detail ?? detail;
      } catch {
        /* not JSON */
      }
      throw new HttpError(res.status, detail);
    }
  },
};

export function until(iso: string): string {
  const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (s <= 0) return "expired";
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min left`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min left`;
}

export function ago(seconds: number | null): string {
  if (seconds === null) return "never";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return `${Math.floor(seconds / 3600)} h ago`;
}

export function sinceIso(iso: string | null): number | null {
  return iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)) : null;
}
