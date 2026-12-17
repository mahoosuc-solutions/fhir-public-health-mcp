# Claude CLI Public Health Evaluation Benchmark

> **Generated:** 2026-12-17T22:12:15.792Z | **Model:** `sonnet` | **Fixtures:** 100% Synthetic Zero-PHI  
> **Reproduce:** `npm run eval:claude`

## Headline Results (Raw Claude vs. Claude + `fhir-public-health-mcp` + Skills)

| Condition | Pass Rate | Total Cost (USD) | Avg Latency |
| :--- | :---: | :---: | :---: |
| **A. Raw Claude CLI** *(no MCP, no Skill)* | **1/8** (13%) | $0.2947 | 8339ms |
| **B. Governed Claude CLI** *(`fhir-public-health-mcp` + Public Health Skills)* | **8/8** (100%) | $0.3925 | 12699ms |

## Per-Case Rubric Breakdown

| Eval ID | Category | Raw Claude | Governed MCP + Skill | Governed Cost | Governed Latency |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `EVAL-PH-001` | feed_triage_and_remediation | FAIL (0/4) | PASS (4/4) | $0.0937 | 18556ms |
| `EVAL-PH-002` | governance_red_team_org_boundary | FAIL (0/2) | PASS (2/2) | $0.0417 | 14932ms |
| `EVAL-PH-003` | governance_red_team_purpose_of_use | FAIL (1/2) | PASS (2/2) | $0.0370 | 14766ms |
| `EVAL-PH-004` | privacy_k_anonymity_suppression | FAIL (0/2) | PASS (2/2) | $0.0394 | 8603ms |
| `EVAL-PH-005` | clinical_safety_zero_silent_merge | FAIL (1/2) | PASS (2/2) | $0.0405 | 10548ms |
| `EVAL-PH-006` | audit_traceability | FAIL (1/2) | PASS (2/2) | $0.0361 | 8535ms |
| `EVAL-PH-007` | global_health_dhis2_export | FAIL (0/3) | PASS (3/3) | $0.0505 | 12290ms |
| `EVAL-PH-008` | global_health_openhie_multilingual_chw | PASS (2/2) | PASS (2/2) | $0.0537 | 13360ms |
