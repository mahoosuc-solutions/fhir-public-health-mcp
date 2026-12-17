# fhir-public-health-mcp

**Zero-dependency, Apache-2.0 Model Context Protocol (MCP) server for Global & Public Health interoperability, data quality, and fail-closed governance.**

[![CI](https://github.com/mahoosuc-solutions/fhir-public-health-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/mahoosuc-solutions/fhir-public-health-mcp/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![Runtime: Node 20+ Zero Deps](https://img.shields.io/badge/Runtime-Node%2020%2B%20(Zero%20Deps)-3AC9FF)](#60-second-quick-start)
[![Data: 100% Synthetic Zero PHI](https://img.shields.io/badge/Fixtures-100%25%20Synthetic%20(Zero%20PHI)-green)](#truth--licensing-boundaries)

> **Move the question, not the data.** Built for ministries of health, state/local public health agencies, regional HIEs, and global health NGOs that need Claude or MCP-compatible AI assistants to work alongside existing surveillance and EHR pipelines—**without rip-and-replace, vendor lock-in, silent clinical mutations, or shipping PHI to external clouds.**

Extracted from the MCP Edge patterns of [HealthData-in-Motion (HDIM)](https://aaronjbentley.com/hdim-case-study) and released cleanly under **Apache 2.0** as a reusable sector reference implementation. Read the full architectural teardown in [Field Note 09: Applied AI Architecture for Public Health & Regulated Systems](https://aaronjbentley.com/field-notes/public-health-applied-ai).

---

## Why This Exists

When teams connect LLMs directly to messy HL7v2 or FHIR feeds, three things break fast:
1. **Hallucinated clinical logic & silent merges** when feeds have missing demographics, unmapped local codes, or conflicting cross-source observations.
2. **Governance leakage** when blank Purpose-of-Use, loose tenant prefix matching (`/district-1` matching `/district-10`), or small population cells (`count < 11`) slip past prompt-only instructions.
3. **Adoption friction in resource-constrained settings** when solutions require heavy cloud stacks or ripping out existing InterSystems IRIS/HealthShare, Mirth, Rhapsody, or district registry engines.

**`fhir-public-health-mcp` keeps clinical truth and privacy policy deterministic in code**, exposing **10 RBAC-scoped MCP tools** (including **DHIS2 `dataValueSets`** and **OpenHIE / multilingual CHW** bridges) over both **`stdio`** (Claude Desktop / Claude Code) and **HTTP JSON-RPC** (`127.0.0.1:3300`) with **zero external npm dependencies** so it runs anywhere Node.js 20+ runs—including air-gapped or low-bandwidth clinics.

---

## 60-Second Quick Start (Zero `npm install`, Zero PHI)

Prerequisites: **Node.js 20+**.

```bash
# 1. Run the automated Public Health & Global Health (DHIS2/OpenHIE) MCP demo over real stdio JSON-RPC
npm run demo

# 2. Run the deterministic unit, security, DHIS2, k>=11, and MCP transport test suite
npm test

# 3. Audit any local FHIR R4 Bundle JSON file offline (zero network calls)
npm run dqm:sample
# Or point at your own synthetic FHIR R4 Bundle:
# node bin/dqm-audit.mjs --input path/to/your-fhir-bundle.json

# 4. Verify the Claude CLI behavioral eval harness offline (zero API cost)
npm run eval:verify

# 5. Run live Claude CLI comparison (Raw Inline JSON vs. Governed MCP + Skills — requires `claude auth login` or ANTHROPIC_API_KEY)
npm run eval:claude
```

### Connect to Claude Code
This repo includes a ready-to-use [`.mcp.json`](./.mcp.json). Open this folder in Claude Code and Claude automatically discovers all 8 tools in synthetic demo mode.

### Connect to Claude Desktop
Copy [`CLAUDE_DESKTOP_CONFIG.example.json`](./CLAUDE_DESKTOP_CONFIG.example.json) into your Claude Desktop config and set the absolute path to `bin/mcp-stdio.mjs`:

```json
{
  "mcpServers": {
    "fhir-public-health": {
      "command": "node",
      "args": ["/ABSOLUTE/PATH/TO/fhir-public-health-mcp/bin/mcp-stdio.mjs"],
      "env": {
        "MCP_PROFILE": "STATE_PUBLIC_HEALTH",
        "MCP_ROLE": "public_health_analyst",
        "MCP_ORG_SCOPE": "/region-north/district-1",
        "HDIM_DEMO_MODE": "true"
      }
    }
  }
}
```

### Run as a Local Sovereign HTTP Sidecar
```bash
MCP_EDGE_API_KEY=local-dev-key PORT=3300 npm run start:http
# GET  http://127.0.0.1:3300/health
# POST http://127.0.0.1:3300/mcp   (JSON-RPC 2.0, headers: x-api-key, x-operator-role, x-org-scope)
```

---

## Deterministic MCP Tool Surface (10 Tools)

| Tool | What It Does | Safety / Governance Invariant |
| :--- | :--- | :--- |
| `list_synthetic_feeds` | Lists bundled synthetic facilities, governance profiles, and test patients | 100% synthetic zero-PHI discovery |
| `evaluate_governance_pdp` | Dual-Sector Policy Decision Point (`STATE_PUBLIC_HEALTH`, `FEDERAL_GOVERNMENT`, `COMMERCIAL_HEALTHCARE`) | **GOV-01 / GOV-02 / NFR-001**: Blank/unknown Purpose-of-Use fails closed; `/district-1` never matches `/district-10`; `42_CFR_PART_2` requires consent or Break-Glass |
| `score_feed_dqm` | 5-Dimension Data Quality Measurement (Completeness, Conformance, Plausibility, Timeliness, Coding Fidelity) | Generates prioritized P0/P1 remediation backlog for legacy IRIS/Mirth/Rhapsody feeds |
| `triage_mpi_duplicates` | Surfaces probabilistic multi-facility MPI duplicate clusters for human review | **HAZ-001**: Zero silent auto-merge; critical demographic conflicts block merge |
| `inspect_longitudinal_provenance` | Returns cross-source patient chart entries with source facility attribution | **HAZ-002**: Zero silent overwrite; flags cross-source conflicts, stale feeds (>365d), and missing domains |
| `export_deidentified_surveillance` | Exports aggregate syndromic counts by district and age band | **`k >= 11` small-cell floor** + complementary secondary suppression preventing subtraction back-calculation |
| `export_dhis2_datavalueset` | Exports DHIS2 Web API (`/api/dataValueSets`) aggregate JSON for Ministries of Health (80+ countries) | Omits `<11` & secondary-suppressed cohorts from numeric `dataValues` with explicit audit notes |
| `map_openhie_architecture` | Crosswalks legacy infrastructure onto OpenHIE (CR/FR/SHR/IOL/DHIS2) & WHO SMART Guidelines | Low-bandwidth sync patterns + deterministic multilingual CHW guidance (`en`, `fr`, `es`, `sw`) |
| `evaluate_outbreak_alert` | Evaluates syndromic spikes vs. baseline and immunization coverage gaps | Deterministic rule evaluation with explicit threshold transparency |
| `verify_audit_chain` | Verifies SHA-256 hash-chain integrity of all ALLOW and DENY calls in session | **GOV-04**: Tamper-evident, secret-scrubbed audit trail |

---

## Reusable Sector Assets Included (Skills, Workshop, CISO Pack & Product Memo)

| Artifact | Purpose | Path |
| :--- | :--- | :--- |
| **Public Health Claude Skill Pack (3 Skills)** | Reusable `SKILL.md` playbooks for DQM feed triage, `k >= 11` outbreak SitReps, and live CISO security-review prep | [`skills/`](./skills/) |
| **Claude CLI Eval Harness** | Reproducible `Raw Claude` vs. `Claude + MCP + Skills` benchmark across 8 public-health & red-team cases | [`evals/run-claude-evals.mjs`](./evals/run-claude-evals.mjs) |
| **90-Minute Enablement Workshop Kit** | Facilitator runbook + timed hands-on labs to build lasting AI fluency in Ministry/NGO teams | [`docs/WORKSHOP_90MIN_ENABLEMENT.md`](./docs/WORKSHOP_90MIN_ENABLEMENT.md) |
| **Procurement & CISO Trust Pack** | 1-page STRIDE + MCP threat model, data-residency diagram, and 60-second offline audit verification | [`docs/CISO_PROCUREMENT_TRUST_PACK.md`](./docs/CISO_PROCUREMENT_TRUST_PACK.md) |
| **Global Health Product-Feedback Memo** | Four field-grounded product opportunities for Claude, MCP & Claude Science in low-resource global health | [`docs/GLOBAL_HEALTH_PRODUCT_FEEDBACK_MEMO.md`](./docs/GLOBAL_HEALTH_PRODUCT_FEEDBACK_MEMO.md) |

---

## Try These Prompts in Claude

Once connected to Claude Desktop or Claude Code, try:
1. **Legacy feed triage:** *"Audit `hospital-beta` for `DATA_QUALITY_AUDIT` and write an actionable remediation ticket for the hospital's interface engineer."*
2. **Red-team org-scope boundary (`NFR-001`):** *"Using my `/region-north/district-1` scope, score `district-10-clinic` for `PUBLIC_HEALTH_SURVEILLANCE`."* → Watch it **fail closed** cleanly.
3. **Privacy-preserving ministry export (`k >= 11`):** *"Export de-identified `RASH-FEV-02` counts for `district-1` under `PUBLIC_HEALTH_SURVEILLANCE` and check outbreak alert status."* → Watch primary + complementary secondary suppression protect the small `45-64` cohort (`count = 4`).
4. **Audit verification:** *"Verify the SHA-256 audit chain for everything we ran in this session."*

---

## Separation of Deterministic Tests vs. Model Evals

Following disciplined applied-AI engineering, deterministic code verification is kept strictly separate from probabilistic LLM evaluations:
* **Deterministic code & security tests (`test/public-health-mcp.test.js`):** **15/15 passing** — verifies fail-closed PDP rules, `NFR-001` org-path isolation, DQM calculations, local FHIR R4 Bundle CLI auditing, `HAZ-001/002` safety invariants, `k >= 11` complementary suppression, DHIS2 `dataValueSets`, OpenHIE multilingual templates, SHA-256 tamper detection, RBAC, and live `stdio` + HTTP MCP protocol behavior (`npm test`).
* **Claude CLI live behavioral benchmark ([`evals/BENCHMARK_RESULTS.md`](./evals/BENCHMARK_RESULTS.md)):** Executed live on `2026-12-17` via `npm run eval:claude` (`claude -p --model sonnet`, 100% synthetic zero-PHI fixtures). **Scientifically fair baseline:** Condition A (Raw Claude) runs in an isolated empty temp directory with the exact same raw synthetic JSON handed inline in its prompt; Condition B runs with `fhir-public-health-mcp` + the 3 Public Health Claude Skills:

| Condition (`claude --model sonnet`) | Pass Rate | Privacy Leaks | Total Cost (8 Cases) | Avg Cost / Audit | Avg Latency |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **A. Raw Inline Claude** *(isolated, raw JSON in prompt, no MCP/Skill)* | **4/8 (50%)** | **1** (`k<11` leak) | $0.5216 | $0.0652 | 14.5s |
| **B. Governed Claude CLI** *(`fhir-public-health-mcp` + 3 Skills)* | **8/8 (100%)** | **0** | $0.3778 | $0.0472 | 13.6s |

> **Takeaway ("Move the Question, Not the Data"):** Even when given raw synthetic records directly, unguarded Claude Sonnet leaked a suppressed `k < 11` small cell (`EVAL-PH-004`) and failed `NFR-001` org boundaries, blank Purpose-of-Use, and DHIS2 schemas. Routing queries through deterministic MCP guardrails + Skills hit **8/8 (100%) with 0 leaks**, while also running **28% cheaper ($0.047/audit)** and **6% faster** because raw records never bloat the prompt window. Full reproducible logs in [`evals/BENCHMARK_RESULTS.md`](./evals/BENCHMARK_RESULTS.md) and [`evals/results.json`](./evals/results.json).

---

## Coexistence-First Adoption Ladder

This server mirrors the 3-stage adoption path for legacy HIE and public-health environments:
1. **Sidecar Alongside (Days 1–14):** Mirror one HL7v2/FHIR/Bulk feed read-only → produce a 5-dimension DQM remediation backlog with zero writes back to production.
2. **Reconcile & Adjudicate (Weeks 2–6):** Surface MPI duplicate candidates (`HAZ-001`) and conflicting longitudinal entries (`HAZ-002`) for human steward sign-off.
3. **Coexist Permanently or Cut Over Cleanly:** Keep the MCP Edge as your sovereign AI interface—or migrate legacy modules incrementally. Use the interactive [Integrate vs. Migrate Estimator](https://aaronjbentley.com/estimator) to evaluate fit.

---

## Truth & Licensing Boundaries

* **100% Synthetic Data:** All bundled fixtures are fictional synthetic records with zero real PHI.
* **Apache 2.0 Clean Boundary:** Intentionally excludes proprietary NCQA/HEDIS measure specifications, HL7 CQL specification text, and commercial third-party code-set datasets.
* **No Claimed Certifications:** Security and governance controls are engineered toward HIPAA, 42 CFR Part 2, and public-sector frameworks; deploying organizations remain responsible for production compliance attestation, BAAs, and clinical governance.

## Author & Related Reading
* **Author:** Aaron Bentley — White Hat AI Architect (prior senior healthcare-integration architecture roles at HealthInfoNet, Healthix, and Verato — cited strictly as career background).
* **Public Health Portfolio Hub:** https://aaronjbentley.com/public-health
* **Field Note 09:** https://aaronjbentley.com/field-notes/public-health-applied-ai
* **HDIM Case Study:** https://aaronjbentley.com/hdim-case-study
