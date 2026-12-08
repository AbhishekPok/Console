type: grilling
blocked-by: G20 Paid scanning
claimed-by: none
status: open

# G22 Scan delivery

How do CI scanner results (SARIF from gitleaks, Semgrep CE, Trivy) reach the console? The console pulls the
latest GitHub Actions artifact per repo (PAT with Actions: read), or CI pushes to a console ingest endpoint
authenticated with a GitHub OIDC token (R4).
