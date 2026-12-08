type: grilling
blocked-by: G5 Stack
claimed-by: AbhishekPok
status: closed

# G14 Backend framework

Which Python framework: FastAPI (async, light, typed APIs) or Django (admin, ORM, auth built in)?

## Resolution (2026-12-07)

FastAPI for the whole backend. The AI gateway runs as its own process, deployed separately, so a console deploy or
crash never interrupts customers' AI calls. Standard pieces are added as libraries: SQLAlchemy (database),
Alembic (migrations), a scheduler for collectors, and an OAuth library for GitHub login.

Not chosen: Django for everything (async streaming for the gateway is awkward, and its built-in permissions do not
fit the custom roles and emergency codes); Django plus a FastAPI gateway (two frameworks for a team of two).
