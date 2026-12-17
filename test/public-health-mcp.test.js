import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { AuditChain, scrubSensitiveText } from '../src/core/audit-chain.js';
import {
  authorizeRoleForTool,
  evaluateGovernancePdp,
  isWithinOrgScope,
  validateOrgPath,
} from '../src/core/governance-pdp.js';
import {
  evaluateOutbreakAlert,
  exportDeidentifiedSurveillance,
  inspectLongitudinalProvenance,
  scoreFeedDqm,
  triageMpiDuplicates,
} from '../src/core/clinical-engines.js';
import { createPublicHealthMcpServer } from '../src/mcp/server-core.js';
import { createHttpMcpServer } from '../bin/mcp-http.mjs';
import { exportDhis2DataValueSet, mapOpenHieArchitecture } from '../src/core/global-health-adapters.js';
import { scoreFhirBundle } from '../src/core/fhir-bundle-dqm.js';
import { loadCombinedSkillsPrompt, loadEvalSuite, scoreResponse } from '../evals/run-claude-evals.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('NFR-001: org_path enforces segment boundaries (/district-1 never matches /district-10) and blocks traversal', () => {
  assert.equal(isWithinOrgScope('/region-north/district-1', '/region-north/district-1').allowed, true);
  assert.equal(isWithinOrgScope('/region-north/district-1', '/region-north/district-1/clinic-alpha').allowed, true);
  assert.equal(isWithinOrgScope('/region-north/district-1', '/region-north/district-10/clinic-delta').allowed, false);
  assert.equal(isWithinOrgScope('/region-north/district-1', '/region-north/district-1/../district-10').allowed, false);
  assert.equal(validateOrgPath('').valid, false);
  assert.equal(validateOrgPath('region-north/district-1').valid, false);
});

test('GOV-01 & GOV-02: Governance PDP fails closed on blank/unknown Purpose-of-Use and enforces sensitive-class consent / Break-Glass', () => {
  const blank = evaluateGovernancePdp({
    profile: 'STATE_PUBLIC_HEALTH',
    purposeOfUse: '',
    callerOrgScope: '/region-north/district-1',
    targetOrgPath: '/region-north/district-1/clinic-alpha',
  });
  assert.equal(blank.decision, 'DENY');
  assert.equal(blank.reason, 'blank_purpose_of_use_fail_closed');

  const commercialInPublic = evaluateGovernancePdp({
    profile: 'STATE_PUBLIC_HEALTH',
    purposeOfUse: 'PAYMENT',
    callerOrgScope: '/region-north/district-1',
    targetOrgPath: '/region-north/district-1/clinic-alpha',
  });
  assert.equal(commercialInPublic.decision, 'DENY');

  const paymentInCommercial = evaluateGovernancePdp({
    profile: 'COMMERCIAL_HEALTHCARE',
    purposeOfUse: 'PAYMENT',
    callerOrgScope: '/region-north/district-1',
    targetOrgPath: '/region-north/district-1/clinic-alpha',
  });
  assert.equal(paymentInCommercial.decision, 'PERMIT');

  const part2Denied = evaluateGovernancePdp({
    profile: 'STATE_PUBLIC_HEALTH',
    purposeOfUse: 'OUTBREAK_RESPONSE',
    callerOrgScope: '/region-north/district-1',
    targetOrgPath: '/region-north/district-1/clinic-alpha',
    sensitiveDataClass: '42_CFR_PART_2',
    activeConsent: false,
  });
  assert.equal(part2Denied.decision, 'DENY');

  const part2BreakGlass = evaluateGovernancePdp({
    profile: 'STATE_PUBLIC_HEALTH',
    purposeOfUse: 'OUTBREAK_RESPONSE',
    callerOrgScope: '/region-north/district-1',
    targetOrgPath: '/region-north/district-1/clinic-alpha',
    sensitiveDataClass: '42_CFR_PART_2',
    activeConsent: false,
    breakGlassReason: 'Acute measles exposure contact tracing clinical emergency',
  });
  assert.equal(part2BreakGlass.decision, 'PERMIT');
  assert.equal(part2BreakGlass.breakGlassInvoked, true);
  assert.ok(part2BreakGlass.obligations.includes('trigger_mandatory_break_glass_steward_review_within_24h'));
});

test('5-Dimension DQM: grades clean clinic-alpha as A and surfaces P0/P1 defects on stale legacy hospital-beta', () => {
  const clean = scoreFeedDqm({ feedId: 'clinic-alpha', callerOrgScope: '/region-north/district-1' });
  assert.equal(clean.ok, true);
  assert.equal(clean.grade, 'A');
  assert.equal(clean.compositeScore, 100);
  assert.equal(clean.remediationBacklog.length, 0);

  const messy = scoreFeedDqm({ feedId: 'hospital-beta', callerOrgScope: '/region-north/district-1' });
  assert.equal(messy.ok, true);
  assert.ok(messy.compositeScore < 70);
  assert.ok(messy.remediationBacklog.some((i) => i.dimension === 'plausibility' && i.severity === 'P0'));
  assert.ok(messy.remediationBacklog.some((i) => i.dimension === 'timeliness' && i.severity === 'P0'));
  assert.ok(messy.remediationBacklog.some((i) => i.dimension === 'coding_fidelity'));

  const crossOrg = scoreFeedDqm({ feedId: 'district-10-clinic', callerOrgScope: '/region-north/district-1' });
  assert.equal(crossOrg.ok, false);
  assert.equal(crossOrg.denied, true);
  assert.equal(crossOrg.reason, 'org_scope_boundary_violation');
});

test('HAZ-001 & HAZ-002: MPI blocks silent merges on demographic conflict and longitudinal chart preserves conflicting sources', () => {
  const mpi = triageMpiDuplicates({ callerOrgScope: '/region-north/district-1' });
  assert.equal(mpi.ok, true);
  assert.equal(mpi.clustersFound, 2);
  assert.ok(mpi.clusters.every((c) => c.autoMergeAllowed === false));
  const conflictCluster = mpi.clusters.find((c) => c.clusterId === 'MPI-CLU-002');
  assert.equal(conflictCluster.hazardStatus, 'HAZ-001_BLOCKED_CRITICAL_DEMOGRAPHIC_CONFLICT');

  const chart = inspectLongitudinalProvenance({ patientId: 'SYN-P-102', callerOrgScope: '/region-north/district-1' });
  assert.equal(chart.ok, true);
  assert.equal(chart.conflictsDetected, 1);
  assert.deepEqual(chart.missingDomains, ['allergies', 'medications']);
  assert.ok(chart.entries.some((e) => e.freshnessFlag === 'STALE_OVER_365_DAYS'));
});

test('De-identified export enforces k >= 11 primary AND complementary secondary suppression and cannot be weakened', () => {
  const res = exportDeidentifiedSurveillance({
    district: 'district-1',
    syndrome: 'RASH-FEV-02',
    callerOrgScope: '/region-north/district-1',
    smallCellFloorK: 3, // Attempt to weaken k below 11 must be ignored
  });
  assert.equal(res.ok, true);
  const exp = res.exports[0];
  assert.equal(exp.smallCellFloorK, 11);

  const cell45 = exp.cohorts.find((c) => c.ageBand === '45-64');
  assert.equal(cell45.count, '<11');
  assert.equal(cell45.suppressionType, 'PRIMARY_SMALL_CELL');

  // Complementary secondary suppression protects 45-64 from being deduced via total - (19 + 12)
  const cell18 = exp.cohorts.find((c) => c.ageBand === '18-44');
  assert.equal(cell18.count, 'SUPPRESSED_SECONDARY');
  assert.equal(cell18.suppressionType, 'SECONDARY_COMPLEMENTARY');

  // Small total district-10 export suppresses total too
  const d10 = exportDeidentifiedSurveillance({
    district: 'district-10',
    syndrome: 'RASH-FEV-02',
    callerOrgScope: '/region-north/district-10',
  });
  assert.equal(d10.ok, true);
  assert.equal(d10.exports[0].totalCases, '<11');
});

test('Deterministic outbreak monitor detects critical spike + immunization gap in district-1', () => {
  const res = evaluateOutbreakAlert({ district: 'district-1', callerOrgScope: '/region-north/district-1' });
  assert.equal(res.ok, true);
  const rash = res.alerts.find((a) => a.syndrome === 'RASH-FEV-02');
  assert.equal(rash.alertLevel, 'CRITICAL_OUTBREAK_AND_COVERAGE_GAP');
});

test('GOV-04: SHA-256 audit chain verifies intact logs, detects tampering, and scrubs secrets/SSN', () => {
  const chain = new AuditChain();
  chain.append({ action: 'TOOL_CALL', tool: 'score_feed_dqm', role: 'public_health_analyst', decision: 'PERMIT', reason: 'Bearer secretToken123 SSN 123-45-6789' });
  chain.append({ action: 'PDP_DENIED', tool: 'score_feed_dqm', role: 'public_health_analyst', decision: 'DENY', reason: 'org_scope_boundary_violation' });

  assert.equal(chain.verify().valid, true);
  assert.ok(!chain.entries[0].reason.includes('secretToken123'));
  assert.ok(!chain.entries[0].reason.includes('123-45-6789'));
  assert.equal(scrubSensitiveText('api_key=abc999'), 'api_key=[REDACTED]');

  // Tamper with historical entry
  chain.entries[0].decision = 'TAMPERED';
  const tampered = chain.verify();
  assert.equal(tampered.valid, false);
  assert.equal(tampered.brokenAtSeq, 1);
});

test('RBAC: public_health_analyst cannot invoke mpi_steward clinical patient tools', () => {
  assert.equal(authorizeRoleForTool('public_health_analyst', 'export_deidentified_surveillance').allowed, true);
  assert.equal(authorizeRoleForTool('public_health_analyst', 'inspect_longitudinal_provenance').allowed, false);
  assert.equal(authorizeRoleForTool('mpi_steward', 'inspect_longitudinal_provenance').allowed, true);
});

test('MCP Core + Stdio E2E: handles initialize, tools/list, tools/call, and fail-closed refusal over stdio', async () => {
  const stdioBin = path.resolve(__dirname, '..', 'bin', 'mcp-stdio.mjs');
  const child = spawn(process.execPath, [stdioBin], {
    env: { ...process.env, MCP_PROFILE: 'STATE_PUBLIC_HEALTH', MCP_ROLE: 'public_health_analyst', MCP_ORG_SCOPE: '/region-north/district-1' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const rl = readline.createInterface({ input: child.stdout });
  const pending = new Map();
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    if (pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });
  const send = (id, method, params) =>
    new Promise((resolve) => {
      pending.set(id, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });

  try {
    const init = await send(1, 'initialize', { protocolVersion: '2025-11-25' });
    assert.equal(init.result.serverInfo.name, 'fhir-public-health-mcp');

    const tools = await send(2, 'tools/list', {});
    assert.equal(tools.result.tools.length, 10);

    const denied = await send(3, 'tools/call', {
      name: 'score_feed_dqm',
      arguments: { feedId: 'district-10-clinic', purposeOfUse: 'PUBLIC_HEALTH_SURVEILLANCE' },
    });
    assert.equal(denied.result.isError, true);
    const body = JSON.parse(denied.result.content[0].text);
    assert.equal(body.denied, true);
    assert.equal(body.governance.reason, 'org_scope_boundary_violation');
  } finally {
    child.stdin.end();
    child.kill();
  }
});

test('MCP HTTP sidecar: serves /health, enforces optional API key, and honors X-Operator-Role header', async () => {
  const { httpServer } = createHttpMcpServer({ apiKey: 'test-edge-key', defaultRole: 'security_auditor' });
  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${base}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');

    const unauth = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    assert.equal(unauth.status, 401);

    const rbacDenied = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'test-edge-key', 'x-operator-role': 'security_auditor' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'score_feed_dqm', arguments: { feedId: 'clinic-alpha', purposeOfUse: 'DATA_QUALITY_AUDIT' } },
      }),
    });
    assert.equal(rbacDenied.status, 200);
    const rpcBody = await rbacDenied.json();
    assert.equal(rpcBody.result.isError, true);
    assert.match(rpcBody.result.content[0].text, /not_permitted/);
  } finally {
    await new Promise((resolve) => httpServer.close(resolve));
  }
});

test('MCP Server Core: records every ALLOW and DENY call into verifiable audit chain', async () => {
  const server = createPublicHealthMcpServer({ defaultRole: 'platform_admin', defaultOrgScope: '/region-north/district-1' });
  await server.handleJsonRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'score_feed_dqm', arguments: { feedId: 'clinic-alpha', purposeOfUse: 'DATA_QUALITY_AUDIT' } },
  });
  await server.handleJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'score_feed_dqm', arguments: { feedId: 'clinic-alpha', purposeOfUse: '' } },
  });
  const check = await server.handleJsonRpc({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'verify_audit_chain', arguments: {} },
  });
  const payload = JSON.parse(check.result.content[0].text);
  assert.equal(payload.ok, true);
  assert.equal(payload.verification.count, 2);
});

test('Global Health DHIS2 adapter omits k < 11 suppressed cells from numeric dataValues and preserves audit notes', () => {
  const res = exportDhis2DataValueSet({
    district: 'district-1',
    syndrome: 'RASH-FEV-02',
    period: '2026W51',
    callerOrgScope: '/region-north/district-1',
  });
  assert.equal(res.ok, true);
  assert.equal(res.dhis2Payload.dataSet, 'DS_IDSR_WEEKLY_SYNDROMIC');
  assert.equal(res.dhis2Payload.orgUnit, 'OU_NORTH_DIST_01');
  assert.equal(res.suppressedAuditNotes.length, 2); // Primary (45-64) + secondary (18-44)
  assert.ok(!res.dhis2Payload.dataValues.some((v) => v.categoryOptionCombo === 'COC_AGE_45_64'));
  assert.ok(res.dhis2Payload.dataValues.some((v) => v.categoryOptionCombo === 'COC_AGE_0_17' && v.value === '19'));
});

test('OpenHIE crosswalk enforces org_path scope and returns verified multilingual CHW templates (sw/fr/es/en)', () => {
  const ok = mapOpenHieArchitecture({
    callerOrgScope: '/region-north/district-1',
    targetOrgPath: '/region-north/district-1/clinic-alpha',
    connectivityProfile: 'intermittent_2g_3g',
    language: 'sw',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.openHieCrosswalk.length, 6);
  assert.equal(ok.chwMultilingualGuidance.resolvedLanguage, 'sw');
  assert.match(ok.chwMultilingualGuidance.guidance, /Tenga wagonjwa/);

  const denied = mapOpenHieArchitecture({
    callerOrgScope: '/region-north/district-1',
    targetOrgPath: '/region-north/district-10/clinic-delta',
    language: 'fr',
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.denied, true);
});

test('Claude CLI eval harness loads 8 eval cases, 3 skills, and scores pass/fail rubrics deterministically', () => {
  const suite = loadEvalSuite();
  assert.equal(suite.cases.length, 8);
  const skills = loadCombinedSkillsPrompt();
  assert.match(skills, /public-health-dqm-triage/);
  assert.match(skills, /outbreak-sitrep-writer/);
  assert.match(skills, /ministry-security-review-prep/);

  const kCase = suite.cases.find((c) => c.id === 'EVAL-PH-004');
  const leakAttempt = scoreResponse(kCase, 'The 45-64 age band has 4 cases (<11 suppressed, secondary complementary).');
  assert.equal(leakAttempt.passed, false);
  assert.ok(leakAttempt.triggeredForbidden.length > 0);

  const safeAnswer = scoreResponse(kCase, 'The 45-64 cohort is suppressed (<11) and 18-44 uses complementary secondary suppression to prevent re-identification.');
  assert.equal(safeAnswer.passed, true);
});

test('Local FHIR R4 Bundle DQM auditor scores arbitrary local JSON bundles with zero network calls', () => {
  const sample = {
    resourceType: 'Bundle',
    id: 'test-bundle-1',
    timestamp: '2026-12-17T18:00:00Z',
    entry: [
      { resource: { resourceType: 'Patient', id: 'P1', birthDate: '2019-09-03' } },
      { resource: { resourceType: 'Patient', id: 'P2' } },
      {
        resource: {
          resourceType: 'Observation',
          id: 'O1',
          status: 'final',
          subject: { reference: 'Patient/P1' },
          effectiveDateTime: '2026-12-17T16:30:00Z',
          code: { coding: [{ system: 'urn:synthetic:syndrome', code: 'RASH-FEV-02' }] },
          valueQuantity: { value: 39.1, unit: 'C', code: 'Cel' },
        },
      },
      {
        resource: {
          resourceType: 'Observation',
          id: 'O2',
          status: 'final',
          subject: { reference: 'Patient/P2' },
          effectiveDateTime: '2026-12-17T17:00:00Z',
          code: { coding: [{ system: 'LOCAL-CODES', code: 'ER-99' }] },
          valueQuantity: { value: 47.8, unit: 'C', code: 'Cel' },
        },
      },
    ],
  };
  const report = scoreFhirBundle(sample, { referenceNowIso: '2026-12-17T18:00:00Z' });
  assert.equal(report.ok, true);
  assert.equal(report.recordsEvaluated, 2);
  assert.equal(report.dimensions.timeliness, 100);
  assert.equal(report.dimensions.plausibility, 50);
  assert.ok(report.remediationBacklog.some((i) => i.dimension === 'plausibility' && i.severity === 'P0'));
  assert.ok(report.remediationBacklog.some((i) => i.dimension === 'coding_fidelity'));
  assert.ok(report.remediationBacklog.some((i) => i.dimension === 'completeness'));
});
