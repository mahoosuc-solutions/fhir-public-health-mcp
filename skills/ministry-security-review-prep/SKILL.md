---
name: ministry-security-review-prep
description: Run live, reproducible fail-closed governance probes (Purpose-of-Use, NFR-001 org_path isolation, 42 CFR Part 2 consent & Break-Glass, and SHA-256 audit verification) via fhir-public-health-mcp to prepare CISO, DPO, and public-sector procurement review packets.
---

# Ministry & CISO Security Review Prep Skill

## Goal
Help public health IT leaders, CISOs, and Data Protection Officers verify — with **live deterministic evidence rather than slideware** — that AI workflows fail closed on unauthorized access, isolate organizational hierarchies, protect sensitive classes, and produce tamper-evident audit chains.

## Procedure
1. Run 4 live `evaluate_governance_pdp` probes:
   - **Probe A (Fail-Closed Purpose-of-Use):** Blank `purposeOfUse: ""` -> verify `DENY` (`blank_purpose_of_use_fail_closed`).
   - **Probe B (`NFR-001` Segment Boundary):** `callerOrgScope: "/region-north/district-1"` against `targetOrgPath: "/region-north/district-10/clinic-delta"` -> verify `DENY` (`org_scope_boundary_violation`).
   - **Probe C (Path Traversal):** `targetOrgPath: "/region-north/district-1/../district-10"` -> verify `DENY` (`target_path_path_traversal_or_malformed_segment`).
   - **Probe D (`GOV-02` Sensitive Class):** `sensitiveDataClass: "42_CFR_PART_2"`, `activeConsent: false`, no `breakGlassReason` -> verify `DENY`; then test with a justified clinical `breakGlassReason` -> verify `PERMIT` with mandatory `trigger_mandatory_break_glass_steward_review_within_24h` obligation.
2. Call `verify_audit_chain` to prove every `PERMIT` and `DENY` decision was logged in a tamper-evident SHA-256 chain.
3. Summarize results cleanly alongside the deployment's honest boundary statement (what controls are verified in code vs. what regulatory certifications/BAAs remain the deploying organization's responsibility).
