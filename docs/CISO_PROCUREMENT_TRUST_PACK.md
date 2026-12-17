# Procurement, Security & CISO Trust Pack

> **Purpose:** Concise, evidence-backed security and governance brief for Ministries of Health, state/local public health agencies, NGOs, and HIE security review boards evaluating **`fhir-public-health-mcp`** alongside Claude / MCP clients.  
> **Honest Boundary:** This open-source reference server is engineered toward HIPAA, 42 CFR Part 2, GDPR/DPIA, and public-sector security controls and runs on 100% synthetic zero-PHI fixtures out of the box. **No external SOC 2, HITRUST, FedRAMP, or HIPAA certification is claimed**; deploying organizations remain responsible for production hosting, BAAs, key management, and regulatory attestation.

---

## 1. Architecture & Data Residency ("Move the Question, Not the Data")

```
[Legacy HIE / EHR / OpenMRS / DHIS2]  <-- Read-only mirror (no writes back)
               │
               ▼  (Inside Partner Sovereign Network Boundary)
┌─────────────────────────────────────────────────────────────────────────┐
│  Deterministic Core + Fail-Closed Governance PDP (fhir-public-health-mcp)│
│  • RBAC Role Enforcement (analyst / mpi_steward / clinical / auditor)   │
│  • GOV-01: Blank/unknown Purpose-of-Use fails closed                    │
│  • NFR-001: Materialized org_path segment-boundary isolation            │
│  • GOV-02: Sensitive class consent / audited Break-Glass                │
│  • HAZ-001/002: Zero silent MPI merge; zero silent chart overwrite      │
│  • Privacy Floor: k >= 11 primary + complementary secondary suppression │
│  • GOV-04: Tamper-evident SHA-256 hash-chained audit ledger             │
└──────────────┬──────────────────────────────────────────────────────────┘
               │  Only scoped, scrubbed, policy-permitted JSON responses
               ▼
[Claude Desktop / Claude Code / Enterprise Claude API (Zero-Data-Retention)]
```

---

## 2. Supply-Chain & Low-Resource Security Posture
- **Zero Runtime Dependencies:** Uses strictly Node.js 20+ built-in modules (`node:crypto`, `node:http`, `node:readline`, `node:test`). Zero transitive npm dependency tree to audit or patch for CVEs.
- **Air-Gapped & Sovereign Friendly:** Runs cleanly on a single commodity Linux/Docker node (`127.0.0.1` loopback by default) or air-gapped workstation with `HDIM_DEMO_MODE=true`.
- **No Proprietary Third-Party Code Tables:** Intentionally excludes NCQA/HEDIS specifications, HL7 CQL specification text, and commercial terminology datasets (CPT, SNOMED CT, LOINC) so agencies avoid hidden licensing exposure.

---

## 3. Threat Model (STRIDE + Applied AI / MCP Risks)

| Threat / Failure Mode | Deterministic Control Implemented | Verification Test |
| :--- | :--- | :--- |
| **Prompt injection induces cross-district data exfiltration** | `isWithinOrgScope()` enforces exact segment boundaries (`/district-1` never matches `/district-10`) and rejects `..` traversal in code before query execution | `test/public-health-mcp.test.js` (`NFR-001`) |
| **LLM omits Purpose-of-Use or invents unauthorized clinical query** | `evaluateGovernancePdp()` fails closed on blank/unknown `purposeOfUse` and validates against active sector profile (`STATE_PUBLIC_HEALTH`, `FEDERAL_GOVERNMENT`, `COMMERCIAL_HEALTHCARE`) | `test/public-health-mcp.test.js` (`GOV-01`) |
| **Re-identification via small population cells or subtraction attack** | `exportDeidentifiedSurveillance()` & `exportDhis2DataValueSet()` enforce `k >= 11` (cannot be lowered by caller) + complementary secondary suppression | `test/public-health-mcp.test.js` (`k >= 11`) |
| **Unauthorized sensitive behavioral/substance-use access** | `42_CFR_PART_2`, `VA_TITLE_38_7332`, `HIV_STIGMA_PROTECTED` require explicit `activeConsent` or clinical `breakGlassReason` (>=12 chars) triggering mandatory 24h steward review obligation | `test/public-health-mcp.test.js` (`GOV-02`) |
| **Silent clinical corruption by agentic automation** | `HAZ-001` (`autoMergeAllowed: false` on all MPI clusters; blocks critical DOB/sex conflict) and `HAZ-002` (preserves both conflicting longitudinal sources with provenance & freshness flags) | `test/public-health-mcp.test.js` (`HAZ-001/002`) |
| **Secrets, tokens, or SSNs leaked into error logs / audit records** | `scrubSensitiveText()` redacts Bearer tokens, API keys, passwords, secrets, and SSN patterns prior to audit persistence | `test/public-health-mcp.test.js` (`GOV-04`) |
| **Post-hoc audit log tampering** | Every `PERMIT` and `DENY` decision appends a SHA-256 hash-chained entry verified by `verify_audit_chain` | `test/public-health-mcp.test.js` (`GOV-04`) |

---

## 4. 60-Second Offline Verification Command for Security Reviewers
A security engineer or procurement reviewer can verify every control locally with zero PHI and zero network calls:

```bash
git clone https://github.com/mahoosuc-solutions/fhir-public-health-mcp.git
cd fhir-public-health-mcp
npm test && npm run demo
```
