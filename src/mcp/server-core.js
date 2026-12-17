import { AuditChain, scrubSensitiveText } from '../core/audit-chain.js';
import {
  authorizeRoleForTool,
  evaluateGovernancePdp,
  PROFILE_POLICIES,
  SENSITIVE_CLASSES,
  VALID_PROFILES,
} from '../core/governance-pdp.js';
import {
  evaluateOutbreakAlert,
  exportDeidentifiedSurveillance,
  inspectLongitudinalProvenance,
  scoreFeedDqm,
  triageMpiDuplicates,
} from '../core/clinical-engines.js';
import {
  exportDhis2DataValueSet,
  mapOpenHieArchitecture,
} from '../core/global-health-adapters.js';
import { SYNTHETIC_FEEDS, SYNTHETIC_LONGITUDINAL_CHARTS } from '../data/synthetic-surveillance.js';

export const MCP_PROTOCOL_VERSION = '2025-11-25';
export const SERVER_INFO = Object.freeze({
  name: 'fhir-public-health-mcp',
  version: '0.1.0',
});

export const TOOL_DEFINITIONS = [
  {
    name: 'list_synthetic_feeds',
    description:
      'List bundled 100% synthetic (zero-PHI) public-health reporting facilities, governance profiles, and example evaluation scenarios.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'evaluate_governance_pdp',
    description:
      'Evaluate fail-closed Dual-Sector Governance PDP (STATE_PUBLIC_HEALTH, FEDERAL_GOVERNMENT, COMMERCIAL_HEALTHCARE): Purpose-of-Use, hierarchical org_path segment-boundary isolation (NFR-001), and sensitive-data consent / Break-Glass (GOV-02).',
    inputSchema: {
      type: 'object',
      properties: {
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        purposeOfUse: { type: 'string', description: 'Required lawful Purpose-of-Use (blank or unknown fails closed).' },
        callerOrgScope: { type: 'string', description: 'Caller materialized org_path scope, e.g. /region-north/district-1' },
        targetOrgPath: { type: 'string', description: 'Target resource org_path, e.g. /region-north/district-1/clinic-alpha' },
        sensitiveDataClass: { type: 'string', enum: [...SENSITIVE_CLASSES] },
        activeConsent: { type: 'boolean' },
        breakGlassReason: { type: 'string', description: 'Clinical justification (>=12 chars) if invoking emergency Break-Glass.' },
      },
      required: ['purposeOfUse', 'targetOrgPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'score_feed_dqm',
    description:
      'Run deterministic 5-Dimension Data Quality Measurement (Completeness, Conformance, Plausibility, Timeliness, Coding Fidelity) on a synthetic facility feed and generate a prioritized interface-engineer remediation backlog.',
    inputSchema: {
      type: 'object',
      properties: {
        feedId: { type: 'string', description: 'Synthetic feed ID (e.g. clinic-alpha, hospital-beta, mobile-unit-gamma, district-10-clinic)' },
        purposeOfUse: { type: 'string', description: 'Required Purpose-of-Use (e.g. DATA_QUALITY_AUDIT or PUBLIC_HEALTH_SURVEILLANCE).' },
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        callerOrgScope: { type: 'string' },
      },
      required: ['feedId', 'purposeOfUse'],
      additionalProperties: false,
    },
  },
  {
    name: 'triage_mpi_duplicates',
    description:
      'Inspect synthetic multi-facility MPI duplicate candidate clusters under HAZ-001 (zero silent merge on critical demographic conflict) for human steward sign-off.',
    inputSchema: {
      type: 'object',
      properties: {
        purposeOfUse: { type: 'string', description: 'Required Purpose-of-Use (e.g. DATA_QUALITY_AUDIT or PUBLIC_HEALTH_SURVEILLANCE).' },
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        callerOrgScope: { type: 'string' },
      },
      required: ['purposeOfUse'],
      additionalProperties: false,
    },
  },
  {
    name: 'inspect_longitudinal_provenance',
    description:
      'Inspect a synthetic patient longitudinal chart under HAZ-002 (zero silent overwrite on cross-source conflicts, stale feed flags, and missing domain alerts).',
    inputSchema: {
      type: 'object',
      properties: {
        patientId: { type: 'string', description: 'Synthetic patient ID (e.g. SYN-P-102)' },
        purposeOfUse: { type: 'string', description: 'Required Purpose-of-Use (e.g. OUTBREAK_RESPONSE or TREATMENT).' },
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        callerOrgScope: { type: 'string' },
      },
      required: ['patientId', 'purposeOfUse'],
      additionalProperties: false,
    },
  },
  {
    name: 'export_deidentified_surveillance',
    description:
      'Export de-identified population surveillance counts enforcing strict k >= 11 primary and secondary complementary small-cell suppression so small cohorts cannot be re-identified.',
    inputSchema: {
      type: 'object',
      properties: {
        district: { type: 'string', description: 'Target district (e.g. district-1 or district-10)' },
        syndrome: { type: 'string', description: 'Optional syndrome code (e.g. RASH-FEV-02 or ARI-RESP-01)' },
        purposeOfUse: { type: 'string', description: 'Required Purpose-of-Use (e.g. PUBLIC_HEALTH_SURVEILLANCE or RESEARCH_DEIDENTIFIED).' },
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        callerOrgScope: { type: 'string' },
        smallCellFloorK: { type: 'number', description: 'Minimum suppression threshold (enforced >= 11).' },
      },
      required: ['district', 'purposeOfUse'],
      additionalProperties: false,
    },
  },
  {
    name: 'evaluate_outbreak_alert',
    description:
      'Deterministically evaluate district-level syndromic spikes against weekly baselines and immunization coverage gaps without LLM hallucination.',
    inputSchema: {
      type: 'object',
      properties: {
        district: { type: 'string', description: 'Target district (e.g. district-1)' },
        purposeOfUse: { type: 'string', description: 'Required Purpose-of-Use (e.g. OUTBREAK_RESPONSE or PUBLIC_HEALTH_SURVEILLANCE).' },
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        callerOrgScope: { type: 'string' },
      },
      required: ['district', 'purposeOfUse'],
      additionalProperties: false,
    },
  },
  {
    name: 'export_dhis2_datavalueset',
    description:
      'Export a DHIS2 Web API (/api/dataValueSets) compatible aggregate JSON payload for Ministries of Health enforcing strict k >= 11 primary and secondary small-cell suppression.',
    inputSchema: {
      type: 'object',
      properties: {
        district: { type: 'string', description: 'Target district (e.g. district-1 or district-10)' },
        syndrome: { type: 'string', description: 'Optional syndrome code (e.g. RASH-FEV-02 or ARI-RESP-01)' },
        period: { type: 'string', description: 'ISO epi-week or DHIS2 period (default 2026W51)' },
        purposeOfUse: { type: 'string', description: 'Required Purpose-of-Use (e.g. PUBLIC_HEALTH_SURVEILLANCE or RESEARCH_DEIDENTIFIED).' },
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        callerOrgScope: { type: 'string' },
        smallCellFloorK: { type: 'number', description: 'Minimum suppression threshold (enforced >= 11).' },
      },
      required: ['district', 'purposeOfUse'],
      additionalProperties: false,
    },
  },
  {
    name: 'map_openhie_architecture',
    description:
      'Generate a deterministic OpenHIE + WHO SMART Guidelines coexistence crosswalk and low-bandwidth / multilingual CHW (en, fr, es, sw) escalation template for resource-constrained public health teams.',
    inputSchema: {
      type: 'object',
      properties: {
        targetOrgPath: { type: 'string', description: 'Target facility/district org_path (default /region-north/district-1)' },
        connectivityProfile: { type: 'string', enum: ['offline_batch', 'intermittent_2g_3g', 'broadband_cloud'] },
        language: { type: 'string', enum: ['en', 'fr', 'es', 'sw'], description: 'Target CHW guidance language (en, fr, es, sw).' },
        existingSystems: { type: 'array', items: { type: 'string' } },
        purposeOfUse: { type: 'string', description: 'Required Purpose-of-Use (e.g. DATA_QUALITY_AUDIT or OUTBREAK_RESPONSE).' },
        profile: { type: 'string', enum: [...VALID_PROFILES] },
        callerOrgScope: { type: 'string' },
      },
      required: ['purposeOfUse'],
      additionalProperties: false,
    },
  },
  {
    name: 'verify_audit_chain',
    description:
      'Verify cryptographic SHA-256 hash-chain integrity of all governance decisions and tool calls logged during this session (GOV-04).',
    inputSchema: {
      type: 'object',
      properties: {
        recentLimit: { type: 'number', description: 'Number of recent audit entries to include (1-100, default 10).' },
      },
      additionalProperties: false,
    },
  },
];

function jsonRpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function jsonRpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: '2.0', id, error };
}

function toolPayload(obj, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }],
    isError,
  };
}

export function createPublicHealthMcpServer(options = {}) {
  const defaultProfile = options.defaultProfile || process.env.MCP_PROFILE || 'STATE_PUBLIC_HEALTH';
  const defaultRole = options.defaultRole || process.env.MCP_ROLE || 'public_health_analyst';
  const defaultOrgScope = options.defaultOrgScope || process.env.MCP_ORG_SCOPE || '/region-north/district-1';
  const enforceRoleAuth = options.enforceRoleAuth ?? process.env.MCP_EDGE_ENFORCE_ROLE_AUTH !== 'false';
  const auditChain = options.auditChain || new AuditChain();

  const toolMap = new Map(TOOL_DEFINITIONS.map((t) => [t.name, t]));

  function resolveTargetOrgPath(toolName, args, fallbackScope) {
    if (toolName === 'score_feed_dqm' && args.feedId && SYNTHETIC_FEEDS[args.feedId]) {
      return SYNTHETIC_FEEDS[args.feedId].orgPath;
    }
    if (toolName === 'inspect_longitudinal_provenance' && args.patientId && SYNTHETIC_LONGITUDINAL_CHARTS[args.patientId]) {
      return SYNTHETIC_LONGITUDINAL_CHARTS[args.patientId].orgPath;
    }
    if ((toolName === 'export_deidentified_surveillance' || toolName === 'export_dhis2_datavalueset' || toolName === 'evaluate_outbreak_alert') && args.district) {
      return `/region-north/${args.district}`;
    }
    if ((toolName === 'evaluate_governance_pdp' || toolName === 'map_openhie_architecture') && args.targetOrgPath) {
      return args.targetOrgPath;
    }
    return fallbackScope;
  }

  async function handleJsonRpc(msg, reqContext = {}) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return jsonRpcError(msg?.id ?? null, -32600, 'Invalid JSON-RPC 2.0 request');
    }

    const { id, method, params } = msg;

    // Notifications (no id) require no response
    if (method === 'notifications/initialized' || (id === undefined && method.startsWith('notifications/'))) {
      return null;
    }

    if (method === 'initialize') {
      return jsonRpcResult(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        serverInfo: SERVER_INFO,
        capabilities: { tools: { listChanged: false } },
      });
    }

    if (method === 'ping') {
      return jsonRpcResult(id, {});
    }

    if (method === 'tools/list') {
      return jsonRpcResult(id, { tools: TOOL_DEFINITIONS });
    }

    if (method !== 'tools/call') {
      return jsonRpcError(id, -32601, `Method not found: ${method}`);
    }

    const toolName = params?.name;
    const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
    const tool = toolMap.get(toolName);
    if (!tool) {
      return jsonRpcError(id, -32602, `Unknown tool: ${toolName}`);
    }

    const role = reqContext.role || defaultRole;
    const profile = args.profile || reqContext.profile || defaultProfile;
    const callerOrgScope = args.callerOrgScope !== undefined ? args.callerOrgScope : (reqContext.orgScope || defaultOrgScope);

    // 1. RBAC enforcement
    if (enforceRoleAuth) {
      const auth = authorizeRoleForTool(role, toolName);
      if (!auth.allowed) {
        const audit = auditChain.append({
          action: 'AUTH_DENIED',
          tool: toolName,
          role,
          profile,
          purposeOfUse: args.purposeOfUse || null,
          orgScope: callerOrgScope,
          decision: 'DENY',
          reason: auth.reason,
        });
        return jsonRpcResult(
          id,
          toolPayload({ denied: true, failClosed: true, reason: auth.reason, role, tool: toolName, auditSeq: audit.seq }, true)
        );
      }
    }

    try {
      // Tools that do not access patient/surveillance records directly
      if (toolName === 'list_synthetic_feeds') {
        const feeds = Object.values(SYNTHETIC_FEEDS).map((f) => ({
          feedId: f.feedId,
          facilityName: f.facilityName,
          orgPath: f.orgPath,
          sourceSystem: f.sourceSystem,
          recordCount: f.records.length,
          lastReceivedAt: f.lastReceivedAt,
        }));
        auditChain.append({ action: 'TOOL_CALL', tool: toolName, role, profile, orgScope: callerOrgScope, decision: 'PERMIT', reason: 'discovery' });
        return jsonRpcResult(
          id,
          toolPayload({
            syntheticDataOnly: true,
            activeDefaults: { profile, role, callerOrgScope },
            governanceProfiles: PROFILE_POLICIES,
            feeds,
            syntheticPatients: Object.keys(SYNTHETIC_LONGITUDINAL_CHARTS),
          })
        );
      }

      if (toolName === 'verify_audit_chain') {
        const verification = auditChain.verify();
        const recent = auditChain.getRecent(args.recentLimit || 10);
        return jsonRpcResult(id, toolPayload({ ok: verification.valid, verification, recentEntries: recent }, !verification.valid));
      }

      if (toolName === 'evaluate_governance_pdp') {
        const pdp = evaluateGovernancePdp({
          profile,
          purposeOfUse: args.purposeOfUse,
          callerOrgScope,
          targetOrgPath: args.targetOrgPath,
          sensitiveDataClass: args.sensitiveDataClass || null,
          activeConsent: Boolean(args.activeConsent),
          breakGlassReason: args.breakGlassReason || null,
        });
        const audit = auditChain.append({
          action: 'PDP_EVALUATION',
          tool: toolName,
          role,
          profile,
          purposeOfUse: args.purposeOfUse || null,
          orgScope: callerOrgScope,
          targetOrgPath: args.targetOrgPath || null,
          decision: pdp.decision,
          reason: pdp.reason || 'permitted',
        });
        return jsonRpcResult(id, toolPayload({ ...pdp, auditSeq: audit.seq, auditHash: audit.hash }, pdp.decision !== 'PERMIT'));
      }

      // 2. Fail-closed Governance PDP gate for all clinical/surveillance tools
      const targetOrgPath = resolveTargetOrgPath(toolName, args, callerOrgScope);
      const pdp = evaluateGovernancePdp({
        profile,
        purposeOfUse: args.purposeOfUse,
        callerOrgScope,
        targetOrgPath,
      });

      if (pdp.decision !== 'PERMIT') {
        const audit = auditChain.append({
          action: 'PDP_DENIED',
          tool: toolName,
          role,
          profile,
          purposeOfUse: args.purposeOfUse || null,
          orgScope: callerOrgScope,
          targetOrgPath,
          decision: 'DENY',
          reason: pdp.reason,
        });
        return jsonRpcResult(
          id,
          toolPayload({ denied: true, failClosed: true, governance: pdp, auditSeq: audit.seq, auditHash: audit.hash }, true)
        );
      }

      // 3. Execute deterministic engine
      let output;
      if (toolName === 'score_feed_dqm') {
        output = scoreFeedDqm({ feedId: args.feedId, callerOrgScope });
      } else if (toolName === 'triage_mpi_duplicates') {
        output = triageMpiDuplicates({ callerOrgScope });
      } else if (toolName === 'inspect_longitudinal_provenance') {
        output = inspectLongitudinalProvenance({ patientId: args.patientId, callerOrgScope });
      } else if (toolName === 'export_deidentified_surveillance') {
        output = exportDeidentifiedSurveillance({
          district: args.district,
          syndrome: args.syndrome,
          callerOrgScope,
          smallCellFloorK: args.smallCellFloorK,
        });
      } else if (toolName === 'export_dhis2_datavalueset') {
        output = exportDhis2DataValueSet({
          district: args.district,
          syndrome: args.syndrome,
          period: args.period,
          callerOrgScope,
          smallCellFloorK: args.smallCellFloorK,
        });
      } else if (toolName === 'map_openhie_architecture') {
        output = mapOpenHieArchitecture({
          callerOrgScope,
          targetOrgPath: args.targetOrgPath || callerOrgScope,
          connectivityProfile: args.connectivityProfile,
          language: args.language,
          existingSystems: args.existingSystems,
        });
      } else if (toolName === 'evaluate_outbreak_alert') {
        output = evaluateOutbreakAlert({ district: args.district, callerOrgScope });
      }

      const audit = auditChain.append({
        action: 'TOOL_CALL',
        tool: toolName,
        role,
        profile,
        purposeOfUse: pdp.purposeOfUse,
        orgScope: callerOrgScope,
        targetOrgPath,
        decision: output?.ok ? 'PERMIT' : 'DENY',
        reason: output?.ok ? 'executed_deterministically' : output?.reason || output?.error || 'failed',
      });

      return jsonRpcResult(
        id,
        toolPayload(
          {
            ...output,
            governanceDecision: pdp.decision,
            governanceObligations: pdp.obligations,
            auditSeq: audit.seq,
            auditHash: audit.hash,
          },
          !output?.ok
        )
      );
    } catch (err) {
      const safeMsg = scrubSensitiveText(err?.message || String(err));
      auditChain.append({
        action: 'TOOL_ERROR',
        tool: toolName,
        role,
        profile,
        orgScope: callerOrgScope,
        decision: 'DENY',
        reason: safeMsg,
      });
      return jsonRpcError(id, -32603, 'Internal tool execution error', { detail: safeMsg });
    }
  }

  return {
    handleJsonRpc,
    auditChain,
    getDefaults: () => ({ defaultProfile, defaultRole, defaultOrgScope, enforceRoleAuth }),
  };
}
