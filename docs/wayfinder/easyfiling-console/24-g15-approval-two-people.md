type: grilling
blocked-by: G9 Write actions, G3 Login and roles
claimed-by: AbhishekPok
status: closed

# G15 Approval with two people

Every write action needs a second person, and there are two people. When one is away, can the other act alone (a break-glass path, logged and reviewed later), or does the action wait?

## Resolution (2026-12-07)

- **Normal rule:** every write action waits for a second person's approval; there is no timed auto-approval.
- **Emergency code:** when the admin has to leave, they can generate an alphanumeric emergency code, at most once
  a day, for another person (never for themselves). It is shown once and stored only as a hash, is tied to that
  person, expires 24 hours after it is created, and the admin can revoke it early.
- **What it unlocks:** for its holder alone, without approval: restart a service, revoke a security-group rule,
  and deploy a commit that has been deployed before (a rollback). New deploys and key rotation still wait for a
  second person.
- **Admin alone:** with no one to approve, the admin acts outside the console (SSM, SSH, AWS console); CloudTrail
  records it and the Security and Changes screens show it.
- **Afterwards:** every action taken with an emergency code raises a Flag that the admin reviews on return.

Not chosen: a hardware key or per-person TOTP as the emergency key (a short-lived code from the admin was
preferred); the admin issuing a code to themselves (it would leave the admin with no second person); the code
unlocking all four actions (new deploys and key rotation can do lasting damage alone).
