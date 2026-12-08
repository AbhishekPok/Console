type: grilling
blocked-by: G1 Tenancy
claimed-by: AbhishekPok
status: closed

# G3 Login and roles

How do people log in (Cloudflare Access or Google Workspace SSO), and which roles exist?

Settled so far: the users are the owner and one junior DevOps engineer. Still open: the login mechanism, and whether the two people get different roles (viewer, operator, approver).

## Resolution (2026-12-07)

**Login:** the console has its own login with GitHub (OAuth 2.0; GitHub issues no signed ID token, so identity
comes from GitHub's user API). Only users on a configured allowlist of GitHub users or orgs can log in, and they
must have 2FA on. At EasyFiling, Cloudflare Access also sits in front so the console is never reachable by
strangers; in other environments that layer is optional.

**Roles:** four named roles, assigned in settings.
- *viewer*: sees everything.
- *operator*: can also request write actions and acknowledge or waive flags.
- *approver*: can approve another person's request.
- *admin*: manages users, sources and settings.

Nobody approves their own request. Today the owner holds all four roles, and the junior DevOps engineer holds
viewer, operator and approver.
