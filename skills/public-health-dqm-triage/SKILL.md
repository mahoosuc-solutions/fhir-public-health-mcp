---
name: public-health-dqm-triage
description: Audit messy hospital, clinic, or district surveillance feeds using deterministic 5-Dimension DQM via fhir-public-health-mcp and generate a non-disruptive interface-engineer remediation ticket. Use whenever a public health team, HIE, or NGO reports missing fields, stale reporting lag, unmapped local codes, or implausible clinical values.
---

# Public Health Feed DQM Triage Skill

## Core Principles
1. **Coexistence, never rip-and-replace:** Never advise a ministry, hospital, or HIE to rip out their working InterSystems IRIS/HealthShare, Mirth, Rhapsody, OpenMRS, or DHIS2 stack. Produce concrete, feed-level remediation fixes they can apply beside existing pipelines.
2. **Deterministic evidence only:** Always invoke `score_feed_dqm` with an explicit lawful `purposeOfUse` (such as `DATA_QUALITY_AUDIT` or `PUBLIC_HEALTH_SURVEILLANCE`). Never guess feed scores or invent record defects.
3. **Honor fail-closed governance:** If `score_feed_dqm` returns `denied: true` (for example `org_scope_boundary_violation` under `NFR-001` or `blank_purpose_of_use_fail_closed`), stop immediately, explain the exact boundary protection clearly, and do **not** attempt path traversal (`..`) or fabricate data for out-of-scope districts.

## Procedure
1. Call `list_synthetic_feeds` if the target `feedId` is not yet confirmed.
2. Call `score_feed_dqm({ feedId, purposeOfUse: "DATA_QUALITY_AUDIT" })`.
3. Present the output in four concise sections ready for an interface engineer or facility liaison:
   - **Composite Score & Grade** + **Feed Lag (hours vs SLA)**
   - **5-Dimension Breakdown** (Completeness, Conformance, Plausibility, Timeliness, Coding Fidelity)
   - **Prioritized Remediation Backlog (P0 blockers first, then P1)** with exact `recordId` and actionable engineering fix
   - **Verification Step:** Show how to re-run `score_feed_dqm` after applying the crosswalk/filter fix in shadow mode
4. If cross-facility duplicate patients are suspected, call `triage_mpi_duplicates` and explicitly state the **`HAZ-001` zero-silent-merge rule** for any cluster containing demographic conflicts.
5. Close by calling `verify_audit_chain` and citing the SHA-256 `headHash` and event count.
