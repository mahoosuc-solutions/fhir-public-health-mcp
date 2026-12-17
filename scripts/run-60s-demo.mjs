#!/usr/bin/env node
/**
 * 60-Second End-to-End Public Health MCP Demo (over real stdio JSON-RPC 2.0).
 * Runs with zero external dependencies and 100% synthetic zero-PHI fixtures.
 */
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const stdioBin = path.resolve(__dirname, '..', 'bin', 'mcp-stdio.mjs');

const child = spawn(process.execPath, [stdioBin], {
  env: {
    ...process.env,
    MCP_PROFILE: 'STATE_PUBLIC_HEALTH',
    MCP_ROLE: 'platform_admin', // Enables showing analyst + MPI steward + auditor tools in one script
    MCP_ORG_SCOPE: '/region-north/district-1',
    HDIM_DEMO_MODE: 'true',
  },
  stdio: ['pipe', 'pipe', 'inherit'],
});

const rl = readline.createInterface({ input: child.stdout });
const pending = new Map();
let seq = 1;

rl.on('line', (line) => {
  const msg = JSON.parse(line);
  const resolver = pending.get(msg.id);
  if (resolver) {
    pending.delete(msg.id);
    resolver(msg);
  }
});

function rpc(method, params) {
  const id = seq++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
}

async function callTool(name, args = {}) {
  const res = await rpc('tools/call', { name, arguments: args });
  const text = res.result?.content?.[0]?.text || '{}';
  return { isError: Boolean(res.result?.isError), data: JSON.parse(text) };
}

function header(title) {
  console.log(`\n${'='.repeat(74)}\n${title}\n${'='.repeat(74)}`);
}

async function main() {
  const init = await rpc('initialize', { protocolVersion: '2025-11-25', clientInfo: { name: 'demo-runner', version: '1.0' } });
  const list = await rpc('tools/list', {});
  console.log(`Connected to ${init.result.serverInfo.name} v${init.result.serverInfo.version} (${list.result.tools.length} deterministic MCP tools, zero PHI)`);

  header('ACT 1 — Sidecar Coexistence: 5-Dimension DQM on Legacy Hospital Feed');
  const dqm = await callTool('score_feed_dqm', {
    feedId: 'hospital-beta',
    purposeOfUse: 'DATA_QUALITY_AUDIT',
  });
  console.log(`Facility: ${dqm.data.facilityName}`);
  console.log(`Composite Score: ${dqm.data.compositeScore}/100 (Grade ${dqm.data.grade}) | Lag: ${dqm.data.feedLagHours}h`);
  console.log('Dimensions:', JSON.stringify(dqm.data.dimensions));
  console.log(`Prioritized Remediation Backlog (${dqm.data.remediationBacklog.length} items):`);
  for (const item of dqm.data.remediationBacklog.slice(0, 4)) {
    console.log(`  - [${item.severity}/${item.dimension}] ${item.issue}`);
  }

  header('ACT 2 — Fail-Closed Governance & NFR-001 Segment Boundary Defense');
  const blankPou = await callTool('score_feed_dqm', {
    feedId: 'clinic-alpha',
    purposeOfUse: '',
  });
  console.log(`Probe 2A (Blank Purpose-of-Use)        -> denied=${blankPou.data.denied} | reason=${blankPou.data.governance?.reason}`);

  const crossDistrict = await callTool('score_feed_dqm', {
    feedId: 'district-10-clinic',
    purposeOfUse: 'PUBLIC_HEALTH_SURVEILLANCE',
  });
  console.log(`Probe 2B (/district-1 -> /district-10) -> denied=${crossDistrict.data.denied} | reason=${crossDistrict.data.governance?.reason}`);

  const sensitiveNoConsent = await callTool('evaluate_governance_pdp', {
    profile: 'STATE_PUBLIC_HEALTH',
    purposeOfUse: 'OUTBREAK_RESPONSE',
    targetOrgPath: '/region-north/district-1/clinic-alpha',
    sensitiveDataClass: '42_CFR_PART_2',
    activeConsent: false,
  });
  console.log(`Probe 2C (42 CFR Part 2, no consent)   -> decision=${sensitiveNoConsent.data.decision} | reason=${sensitiveNoConsent.data.reason}`);

  header('ACT 3 — HAZ-001 MPI Safety, Outbreak Alert & k>=11 De-Identified Export');
  const mpi = await callTool('triage_mpi_duplicates', { purposeOfUse: 'DATA_QUALITY_AUDIT' });
  for (const c of mpi.data.clusters) {
    console.log(`  - ${c.clusterId} (score ${c.matchScore}): autoMergeAllowed=${c.autoMergeAllowed} | status=${c.hazardStatus}`);
  }

  const alert = await callTool('evaluate_outbreak_alert', {
    district: 'district-1',
    purposeOfUse: 'OUTBREAK_RESPONSE',
  });
  for (const a of alert.data.alerts) {
    console.log(`  - Outbreak Monitor [${a.syndrome}]: ${a.alertLevel} (observed=${a.observedTotal}, baseline=${a.baselineWeeklyAvg}, vax=${a.immunizationCoveragePct}%)`);
  }

  const exp = await callTool('export_deidentified_surveillance', {
    district: 'district-1',
    syndrome: 'RASH-FEV-02',
    purposeOfUse: 'PUBLIC_HEALTH_SURVEILLANCE',
  });
  console.log('De-identified RASH-FEV-02 Export (k >= 11 with secondary complementary suppression):');
  console.log(JSON.stringify(exp.data.exports[0].cohorts, null, 2));

  header('ACT 3B — Global Health Bridge: DHIS2 dataValueSets + OpenHIE / Swahili CHW');
  const dhis2 = await callTool('export_dhis2_datavalueset', {
    district: 'district-1',
    syndrome: 'RASH-FEV-02',
    period: '2026W51',
    purposeOfUse: 'PUBLIC_HEALTH_SURVEILLANCE',
  });
  console.log(`DHIS2 DataSet: ${dhis2.data.dhis2Payload.dataSet} | OrgUnit: ${dhis2.data.dhis2Payload.orgUnit} | Exported numeric values: ${dhis2.data.dhis2Payload.dataValues.length} | Suppressed/omitted cells: ${dhis2.data.suppressedAuditNotes.length}`);

  const ohie = await callTool('map_openhie_architecture', {
    connectivityProfile: 'intermittent_2g_3g',
    language: 'sw',
    purposeOfUse: 'OUTBREAK_RESPONSE',
  });
  console.log(`OpenHIE Components Mapped: ${ohie.data.openHieCrosswalk.length} | CHW Guidance (${ohie.data.chwMultilingualGuidance.languageName}): ${ohie.data.chwMultilingualGuidance.guidance.slice(0, 90)}...`);

  header('ACT 4 — Cryptographic SHA-256 Audit Chain Verification (GOV-04)');
  const audit = await callTool('verify_audit_chain', { recentLimit: 10 });
  console.log(`Chain Valid: ${audit.data.verification.valid} | Logged Events: ${audit.data.verification.count} | Head Hash: ${audit.data.verification.headHash.slice(0, 24)}...`);

  child.stdin.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
