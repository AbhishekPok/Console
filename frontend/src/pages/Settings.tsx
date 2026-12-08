import type { Me } from "../api";
import { initials } from "../AccountIsland";

const ROLE_HELP: Record<string, string> = {
  viewer: "See inventory, health, alerts and sources.",
  operator: "Refresh sources on demand.",
  approver: "Approve other people's requests (later versions).",
  admin: "Read the audit log; manage access.",
};

export function Settings({
  me,
  collapsed,
  onToggleSidebar,
}: {
  me: Me;
  collapsed: boolean;
  onToggleSidebar: () => void;
}) {
  return (
    <>
      <h2>Settings</h2>

      <section className="panel">
        <h3>Account</h3>
        <div className="account-row">
          <span className="island-avatar large" aria-hidden="true">{initials(me.login)}</span>
          <div>
            <div className="strong">{me.login}</div>
            <div className="muted">Signed in with GitHub</div>
          </div>
        </div>
        <table className="plain">
          <tbody>
            {Object.entries(ROLE_HELP).map(([role, help]) => (
              <tr key={role}>
                <td><span className={`role${me.roles.includes(role) ? " on" : ""}`}>{role}</span></td>
                <td className={me.roles.includes(role) ? "" : "muted"}>{help}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Roles are assigned in the server configuration by an admin.</p>
      </section>

      <section className="panel">
        <h3>Appearance</h3>
        <label className="switch-row">
          <input type="checkbox" checked={collapsed} onChange={onToggleSidebar} />
          <span>Collapse the sidebar</span>
        </label>
      </section>
    </>
  );
}
