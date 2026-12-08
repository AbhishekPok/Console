type: grilling
blocked-by: R4 Posture sources, T1 Account checks
claimed-by: AbhishekPok
status: closed

# G20 Paid scanning

Buy GitHub Secret Protection ($19) / Code Security ($30) per active committer per month and Amazon Inspector, or use free scanners in CI (gitleaks, Semgrep CE, Trivy) feeding the console as SARIF? T1: none is enabled today (R4).

## Resolution (2026-12-07)

Free scanners only for now. A shared CI workflow step runs gitleaks (secrets), Semgrep CE (code flaws) and Trivy
(dependency and image CVEs) in each repo; results reach the console as SARIF keyed by repo and commit SHA, images by
digest. These sit beside the free API sources: SonarQube (main branch), ECR basic scanning, Dependabot alerts.

The console treats GitHub security alerts and CI SARIF as interchangeable sources: if EasyFiling later buys Secret
Protection, Code Security or Inspector, that source is switched on in settings, no rewrite. GitHub Secret
Protection (push protection, about $19 per committer per month) is the paid feature most worth proposing to
EasyFiling, because it blocks a leaked secret before it reaches GitHub.

Not chosen: buying everything now (about $245 a month for 5 committers plus Inspector, paid by the client); Secret
Protection only, now (deferred to a conversation with EasyFiling).
