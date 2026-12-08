type: prototype
blocked-by: G9 Write actions, G15 Approval with two people
claimed-by: AbhishekPok
status: closed

# P2 Approval flow

A rough mock of a v2 approval: request a service restart, the second person approves, an audit entry is written. Include the emergency-code path: the admin issues a code, the holder runs a rollback alone, a Flag is raised for review.

Prototype: /tmp/claude-1000/s/885128679752/scratchpad/p2-approval-flow-mock.txt (throwaway text mock, outside the repo)

## Resolution (2026-12-07)

The mock (three paths: normal request, emergency code, admin alone) shows the intended behaviour, with these settled:

- **Requests:** an operator requests a write action with a reason; approvers are notified (email, Slack later);
  the approver sees the request with context (health, last deploy) and approves or rejects with a reason. Nobody
  sees an Approve button on their own request. The approved action runs; the audit entry records requester,
  approver and result.
- **Request lifetime:** the requester picks how long it waits, 15 minutes to 24 hours, default 1 hour; then it
  closes as expired.
- **Emergency code delivery:** the console never sends the code. It is shown once with a Copy button and a prompt
  to store it safely; the admin must confirm "I've saved it". The admin passes it on personally, preferably by
  call or a disappearing message.
- **Emergency code use:** unlimited uses while active; each use is audited as EMERGENCY and raises its own Flag
  for the admin. Only previously deployed commits are offered for deploy; new commits and key rotation are greyed
  out.

Not chosen: a fixed 1-hour or no request expiry (emergency and planned requests need different waits); delivering
the code inside the junior's session or in split halves (no second factor, or too fiddly); a single-use or capped
code (further emergencies would move outside the console's audit trail).
