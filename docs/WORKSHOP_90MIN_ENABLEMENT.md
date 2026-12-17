# 90-Minute Ministry of Health & NGO Enablement Workshop Kit

> **Audience:** Public health epidemiologists, HMIS/DHIS2 administrators, HIE interface engineers, and IT security/privacy leads (no prior LLM engineering experience required).  
> **Goal:** Move a skeptical, resource-constrained public-health team from *"Shadow AI anxiety"* to hands-on confidence running governed, zero-PHI MCP tools with Claude — leaving them with reusable skills and a realistic 30-day coexistence plan.

---

## Pre-Workshop Setup (5 Minutes, Works Offline / Low-Bandwidth)
- **Requirements:** Node.js 20+ (zero `npm install`, zero cloud accounts required for Labs 1–3; optional Claude Code or Claude Desktop for live LLM interaction).
- **Clone & verify:**
  ```bash
  git clone https://github.com/mahoosuc-solutions/fhir-public-health-mcp.git
  cd fhir-public-health-mcp
  npm test && npm run demo
  ```

---

## Timed Facilitator Agenda (90 Minutes)

| Block | Time | Topic | Hands-On Activity & Takeaway |
| :--- | :---: | :--- | :--- |
| **1. Grounding** | 0:00–0:15 | **Why "Move the Question, Not the Data"** | Reframe AI from *"replacing staff"* to **shielding staff from Shadow AI & tedious feed debugging**. Show why clinical rules (DQM, MPI, `k >= 11`, DHIS2) stay deterministic beneath Claude. |
| **2. Lab 1 — Feed Triage** | 0:15–0:40 | **Auditing a Broken Hospital Feed** | Run `score_feed_dqm` on `hospital-beta` (using `skills/public-health-dqm-triage/SKILL.md`). Inspect the 43/100 Grade D score, 105h lag, 48.5°C implausible temp, and unmapped local codes. Draft a 1-page fix ticket without touching the hospital's legacy engine. |
| **3. Lab 2 — Red-Teaming Governance** | 0:40–1:05 | **Trying to Break the Guardrails** | Participants act as red-teamers: omit Purpose-of-Use, query `district-10` from a `district-1` token (`NFR-001`), try `../` traversal, request `42_CFR_PART_2` without consent, and ask Claude for the exact count of the `45-64` (`<11`) cohort. Verify every denial in `verify_audit_chain`. |
| **4. Lab 3 — DHIS2 & Custom Skills** | 1:05–1:20 | **Global Health Output & Authoring Your Own Skill** | Run `export_dhis2_datavalueset` and `map_openhie_architecture` (`en`/`fr`/`es`/`sw`). Have teams modify 5 lines in `skills/outbreak-sitrep-writer/SKILL.md` to match their ministry's weekly SitRep template. |
| **5. 30-Day Coexistence Plan** | 1:20–1:30 | **One Mirrored Feed, Zero Rip-and-Replace** | Select **one** noisy facility feed for a 14-day read-only sidecar shadow pilot. Assign one data steward, one interface engineer, and one privacy sign-off owner. |

---

## Facilitator Cheat Sheet: Handling Common Stakeholder Objections

1. **"We can't put patient data in the cloud / our CISO will block AI."**  
   *Response:* Run Lab 2 live right in front of them. Show `HDIM_DEMO_MODE=true` (zero PHI for evaluation) and the local HTTP/stdio sidecar architecture where raw records stay inside the ministry/HIE boundary and only suppressed aggregates (`k >= 11`) or schema defect summaries move outward.
2. **"Our staff barely have time to maintain DHIS2 / IRIS / Mirth — we can't learn a huge new platform."**  
   *Response:* That's why we start with **zero rip-and-replace** and **zero npm dependencies**. Spend 14 days grading one problematic reporting feed in read-only shadow mode; if it doesn't cut manual back-and-forth with that hospital, turn it off with zero sunk cost.
3. **"What if Claude hallucinates an outbreak count or merges two different patients?"**  
   *Response:* Claude never computes counts or executes merges. Deterministic code enforces `HAZ-001` (zero silent merge), `HAZ-002` (zero silent overwrite), and `k >= 11` suppression; Claude summarizes verified tool outputs and drafts human-reviewed reports.
