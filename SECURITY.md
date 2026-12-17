# Security & Privacy Policy

## Zero-PHI Synthetic Demo Guarantee
All fixtures in `src/data/` are 100% synthetic. Never commit real Protected Health Information (PHI), patient identifiers, API keys, or credentials to this repository.

## Core Security Invariants
1. **Fail-Closed Purpose-of-Use (`GOV-01`)**: Blank or unrecognized `purposeOfUse` values are denied by default.
2. **Hierarchical Org-Scope Isolation (`NFR-001`)**: Materialized `org_path` prefixes enforce strict segment boundaries (`/region-north/district-1` never matches `/region-north/district-10`), and path traversal (`..`) fails closed.
3. **Sensitive-Data Segmentation & Break-Glass (`GOV-02`)**: Sensitive classes (`42_CFR_PART_2`, `VA_TITLE_38_7332`, `HIV_STIGMA_PROTECTED`) require explicit active consent or a justified, audited clinical Break-Glass reason.
4. **Zero Silent Clinical Mutations (`HAZ-001` / `HAZ-002`)**: Ambiguous MPI duplicate candidates and conflicting cross-source clinical observations are never silently merged or overwritten; they are routed for human steward review.
5. **De-Identification Small-Cell Floor (`k >= 11`)**: Population surveillance exports suppress any cell with `count > 0 && count < 11` and apply secondary suppression so suppressed counts cannot be deduced from totals.
6. **Tamper-Evident Audit Chain (`GOV-04`)**: Every governance decision and tool call appends a SHA-256 hash-chained audit entry.

## Reporting Vulnerabilities
Please report security issues privately to `aaron@mahoosuc.solutions` rather than opening a public issue.
