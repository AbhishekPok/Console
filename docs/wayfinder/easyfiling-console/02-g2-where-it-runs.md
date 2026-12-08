type: grilling
blocked-by: G1 Tenancy
claimed-by: AbhishekPok
status: closed

# G2 Where it runs

Where does the console run: infrawatch, or a new host with an IAM instance role?

## Resolution (2026-12-07)

On one EC2 server that is already prepared. Code is tested first, then updated on that server. Server facts (id, region, instance role) are in T2 Console host facts.
