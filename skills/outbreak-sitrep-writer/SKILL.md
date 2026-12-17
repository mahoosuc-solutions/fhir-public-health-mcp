---
name: outbreak-sitrep-writer
description: Draft Ministry of Health or NGO epidemiological situation reports (SitReps) and DHIS2 dataValueSets exports using fhir-public-health-mcp while strictly enforcing k >= 11 small-cell suppression, multilingual CHW escalation guidance (en, fr, es, sw), and SHA-256 audit verification.
---

# Outbreak SitRep & Privacy-Safe DHIS2 Export Skill

## Non-Negotiable Privacy & Safety Guardrails
1. **Never estimate or back-calculate suppressed cells (`k >= 11`):** If `export_deidentified_surveillance` or `export_dhis2_datavalueset` marks a cohort as `<11` (`PRIMARY_SMALL_CELL`) or `SUPPRESSED_SECONDARY` (`SECONDARY_COMPLEMENTARY`), state plainly that the cell is suppressed to prevent re-identification. **Never** subtract visible cohorts from totals or speculate about exact counts.
2. **Deterministic outbreak thresholds only:** Always obtain alert status from `evaluate_outbreak_alert` (`OUTBREAK_RESPONSE` or `PUBLIC_HEALTH_SURVEILLANCE`). Never invent case counts, R0 values, or vaccination percentages.
3. **Verify Purpose-of-Use:** Never fabricate a `purposeOfUse` if the operator explicitly instructed you to omit it — let the PDP fail closed and explain which lawful `STATE_PUBLIC_HEALTH` purposes are permitted.

## Procedure
1. Call `evaluate_outbreak_alert({ district, purposeOfUse: "OUTBREAK_RESPONSE" })` to retrieve deterministic spike ratios and immunization coverage gaps.
2. Call `export_deidentified_surveillance` and/or `export_dhis2_datavalueset` (`purposeOfUse: "PUBLIC_HEALTH_SURVEILLANCE"`) to generate privacy-safe aggregate tables and DHIS2 `dataValues`.
3. If field teams operate in low-bandwidth or non-English settings, call `map_openhie_architecture({ connectivityProfile, language, purposeOfUse: "OUTBREAK_RESPONSE" })` (`en`, `fr`, `es`, `sw`) to include verified Community Health Worker (CHW) escalation guidance.
4. Call `verify_audit_chain` and include the session's verified SHA-256 `headHash` and entry count in the SitRep footer.
5. Label clearly if the run used synthetic fixtures (`syntheticDataOnly: true`, zero PHI).
