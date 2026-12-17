# Product-Feedback Memo: Four High-Leverage Gaps for Applied AI in Global & Public Health

**Author:** Aaron Bentley (Senior Healthcare-Integration Architect; Builder of HDIM & `fhir-public-health-mcp`)  
**Audience:** Frontier AI Product, MCP Ecosystem, Beneficial Deployments & Life Sciences / Public Health Engineering Teams  
**Context:** Synthesized from 15+ years building regional HIE / MPI / public-health reporting feeds and translating those failure modes into an Apache-2.0, zero-dependency MCP server + DHIS2/OpenHIE bridge (`fhir-public-health-mcp`).

---

## Executive Summary
Frontier models are already smart enough to summarize epidemiological literature and draft public-health communications. Where **real deployments in Ministries of Health, state public-health agencies, HIEs, and NGOs stall** is rarely raw model intelligence — it is **the gap between probabilistic reasoning and deterministic public-health governance, low-bandwidth reality, and staff trust**.

Below are **four concrete product and ecosystem capabilities** that would unlock an order-of-magnitude increase in safe, durable public-health deployments.

---

## 1. Native "Structured Governance Refusal" & Privacy-Budget Awareness in MCP Tool Loops
- **Field Reality:** When an MCP server fails closed (`blank_purpose_of_use_fail_closed`, `org_scope_boundary_violation`, or `k >= 11` complementary suppression), naive agent loops often treat `isError: true` as a transient bug to retry around — e.g., attempting alternate arguments, estimating suppressed counts from context, or silently guessing a `purposeOfUse` without asking the human operator.
- **Concrete Opportunity:** Standardize a first-class MCP error metadata convention (e.g. `governancePolicyDenied: true`, `retryable: false`, `doNotInferSuppressedValues: true`) that Claude's tool-use loop recognizes natively as a **hard policy stop** rather than a recoverable runtime error, immediately surfacing the structured explanation to the human steward.

## 2. Progressive, Ultra-Low-Token MCP Tool Discovery for Intermittent 2G/3G & Edge Settings
- **Field Reality:** Full clinical FHIR + DHIS2 + OpenMRS surfaces easily exceed 50–100+ tools. Sending large JSON tool schemas on every turn inflates latency, burns donor-funded API budgets, and degrades tool selection accuracy in resource-constrained field clinics.
- **Concrete Opportunity:** Pair Claude Code / MCP clients with standardized progressive disclosure profiles (mirroring HDIM's `high-value` 15-tool / `composite` 25-tool / `full-surface` 68-tool strategies) and lightweight offline-sync bundle handoffs so district teams can batch-process dirty clinic feeds over intermittent connectivity for pennies per audit.

## 3. Official Open-Source Starter Packs for OpenHIE, DHIS2 & WHO SMART Guidelines (CQL/FHIR)
- **Field Reality:** Most global public-health institutions run **DHIS2** (80+ countries), **OpenMRS**, **OpenHIE**, and **WHO SMART Guidelines (DAKs)** — yet almost all existing AI healthcare examples assume US Epic/Snowflake cloud warehouses.
- **Concrete Opportunity:** Co-maintain a small, zero-dependency Apache-2.0 starter suite of MCP connectors and Claude Skills (`SKILL.md`) for:
  1. **5-dimension feed DQM triage** (turning broken hospital/district reporting feeds into interface-engineer fix lists without rip-and-replace),
  2. **`k >= 11` privacy-safe DHIS2 `dataValueSets` generation**, and
  3. **Deterministic WHO SMART Guideline (FHIR + CQL) verification** paired with reproducible Claude behavioral eval suites (`Raw Claude` vs. `Governed MCP + Skill`).

## 4. Multilingual CHW Escalation Guardrails With Deterministic Human-in-the-Loop Gates
- **Field Reality:** Community Health Workers (CHWs) and district nurses work across local languages (`fr`, `es`, `sw`, regional dialects) with conflicting paper/mobile records. Free-form translation or auto-reconciliation risks subtle clinical errors (`HAZ-001` wrong-patient merges; `HAZ-002` silent vaccine overwrites).
- **Concrete Opportunity:** Combine Claude's multilingual fluency with **structured, deterministic escalation templates and conflict-preserving provenance schemas** — so models translate and explain *around* verified clinical facts and visibly surface data conflicts rather than smoothing them over.

---

## Reference Artifact
All four patterns are prototyped and testable offline in 60 seconds with zero PHI at:  
**https://github.com/mahoosuc-solutions/fhir-public-health-mcp**
