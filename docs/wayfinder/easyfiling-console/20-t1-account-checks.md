type: task
blocked-by: none
claimed-by: AbhishekPok
status: closed

# T1 Account checks

Checklist for the owner:

- [x] Is Bedrock model-invocation logging on? (Bedrock console, Settings)
- [x] Does the EasyFiling-Inc GitHub org have Advanced Security? (Org settings, Code security)
- [x] Are AWS Security Hub or AWS Config enabled, and in which regions?

## Resolution (2026-12-07)

Answered by the owner: none of the three is in place.
- Bedrock model-invocation logging is **off**: there are no per-app token logs yet (R1 relies on them).
- The EasyFiling-Inc org has **no** GitHub Advanced Security, Secret Protection or Code Security: code and secret
  scanning alerts are not available through the API for private repos (R4).
- AWS Security Hub and AWS Config are **not enabled**: no managed rule evaluations exist to read (R3).
