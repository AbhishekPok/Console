import type { Me } from "./api";
import { Icon } from "./icons";

const ROLE_ORDER = ["admin", "approver", "operator", "viewer"];

export function initials(login: string): string {
  const parts = login.split(/[-_.\s]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : login.slice(0, 2);
  return letters.toUpperCase();
}

export function topRole(roles: string[]): string {
  return ROLE_ORDER.find((r) => roles.includes(r)) ?? "viewer";
}

// A horizontal pill in the top-right corner: avatar, login and top role, then log out.
export function AccountIsland({ me, onLogout }: { me: Me; onLogout: () => void }) {
  return (
    <div className="island" aria-label="Account">
      <span className="island-avatar" aria-hidden="true">{initials(me.login)}</span>
      <span className="island-who">
        <span className="island-login">{me.login}</span>
        <span className="island-role" title={`Roles: ${me.roles.join(", ")}`}>{topRole(me.roles)}</span>
      </span>
      <span className="island-sep" aria-hidden="true" />
      <button className="island-logout" onClick={onLogout} title="Log out">
        <Icon name="logout" />
        <span>Log out</span>
      </button>
    </div>
  );
}
