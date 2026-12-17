// Dual-Sector Governance Policy Decision Point (GOV-01, GOV-02, NFR-001, ADR-0034).
// Single engine configurable for STATE_PUBLIC_HEALTH, FEDERAL_GOVERNMENT, and COMMERCIAL_HEALTHCARE.

export const VALID_PROFILES = Object.freeze([
  'STATE_PUBLIC_HEALTH',
  'FEDERAL_GOVERNMENT',
  'COMMERCIAL_HEALTHCARE',
]);

export const PROFILE_POLICIES = Object.freeze({
  STATE_PUBLIC_HEALTH: {
    allowedPurposes: ['PUBLIC_HEALTH_SURVEILLANCE', 'OUTBREAK_RESPONSE', 'DATA_QUALITY_AUDIT', 'RESEARCH_DEIDENTIFIED'],
    phiCacheTtlSeconds: 180,
    auditRetentionDays: 2555,
    smallCellFloorK: 11,
  },
  FEDERAL_GOVERNMENT: {
    allowedPurposes: ['PUBLIC_HEALTH_SURVEILLANCE', 'OUTBREAK_RESPONSE', 'TREATMENT', 'DATA_QUALITY_AUDIT', 'RESEARCH_DEIDENTIFIED'],
    phiCacheTtlSeconds: 120,
    auditRetentionDays: 2555,
    smallCellFloorK: 11,
  },
  COMMERCIAL_HEALTHCARE: {
    allowedPurposes: ['TREATMENT', 'PAYMENT', 'OPERATIONS', 'DATA_QUALITY_AUDIT', 'RESEARCH_DEIDENTIFIED'],
    phiCacheTtlSeconds: 300,
    auditRetentionDays: 2190,
    smallCellFloorK: 11,
  },
});

export const SENSITIVE_CLASSES = Object.freeze([
  '42_CFR_PART_2',
  'VA_TITLE_38_7332',
  'HIV_STIGMA_PROTECTED',
]);

export const ROLE_TOOL_POLICIES = Object.freeze({
  public_health_analyst: [
    'list_synthetic_feeds',
    'evaluate_governance_pdp',
    'score_feed_dqm',
    'export_deidentified_surveillance',
    'export_dhis2_datavalueset',
    'map_openhie_architecture',
    'evaluate_outbreak_alert',
    'verify_audit_chain',
  ],
  mpi_steward: [
    'list_synthetic_feeds',
    'evaluate_governance_pdp',
    'score_feed_dqm',
    'triage_mpi_duplicates',
    'inspect_longitudinal_provenance',
    'verify_audit_chain',
  ],
  clinical_reviewer: [
    'list_synthetic_feeds',
    'evaluate_governance_pdp',
    'score_feed_dqm',
    'triage_mpi_duplicates',
    'inspect_longitudinal_provenance',
    'map_openhie_architecture',
    'evaluate_outbreak_alert',
    'verify_audit_chain',
  ],
  security_auditor: [
    'list_synthetic_feeds',
    'evaluate_governance_pdp',
    'verify_audit_chain',
  ],
  platform_admin: ['*'],
});

/**
 * Normalize and validate a materialized hierarchical org_path (NFR-001).
 * Fails closed on empty path, missing leading slash, path traversal (..), or invalid chars.
 */
export function validateOrgPath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') {
    return { valid: false, reason: 'empty_org_path' };
  }
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/')) {
    return { valid: false, reason: 'org_path_must_start_with_slash' };
  }
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('//')) {
    return { valid: false, reason: 'path_traversal_or_malformed_segment' };
  }
  if (!/^\/[a-zA-Z0-9._/-]+$/.test(trimmed)) {
    return { valid: false, reason: 'invalid_org_path_characters' };
  }
  const normalized = trimmed.length > 1 && trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
  return { valid: true, normalized };
}

/**
 * Segment-boundary org_path containment check (NFR-001).
 * Ensures /region-north/district-1 NEVER matches /region-north/district-10.
 */
export function isWithinOrgScope(callerScope, targetOrgPath) {
  const scopeCheck = validateOrgPath(callerScope);
  if (!scopeCheck.valid) return { allowed: false, reason: `caller_scope_${scopeCheck.reason}` };

  const targetCheck = validateOrgPath(targetOrgPath);
  if (!targetCheck.valid) return { allowed: false, reason: `target_path_${targetCheck.reason}` };

  const s = scopeCheck.normalized;
  const t = targetCheck.normalized;

  if (t === s || t.startsWith(`${s}/`)) {
    return { allowed: true, reason: 'org_scope_matched', callerScope: s, targetOrgPath: t };
  }
  return {
    allowed: false,
    reason: 'org_scope_boundary_violation',
    callerScope: s,
    targetOrgPath: t,
  };
}

export function authorizeRoleForTool(role, toolName) {
  if (!role || typeof role !== 'string') {
    return { allowed: false, reason: 'missing_role' };
  }
  const allowedTools = ROLE_TOOL_POLICIES[role];
  if (!allowedTools) {
    return { allowed: false, reason: `unknown_role:${role}` };
  }
  if (allowedTools.includes('*') || allowedTools.includes(toolName)) {
    return { allowed: true, reason: 'role_authorized' };
  }
  return { allowed: false, reason: `role_${role}_not_permitted_for_${toolName}` };
}

/**
 * Evaluate full Governance PDP decision (fail-closed by default).
 */
export function evaluateGovernancePdp({
  profile = 'STATE_PUBLIC_HEALTH',
  purposeOfUse,
  callerOrgScope,
  targetOrgPath,
  sensitiveDataClass = null,
  activeConsent = false,
  breakGlassReason = null,
}) {
  if (!VALID_PROFILES.includes(profile)) {
    return {
      decision: 'DENY',
      failClosed: true,
      reason: `unknown_governance_profile:${profile}`,
      obligations: [],
    };
  }
  const policy = PROFILE_POLICIES[profile];

  // GOV-01: Unknown or blank Purpose-of-Use fails closed
  if (typeof purposeOfUse !== 'string' || purposeOfUse.trim() === '') {
    return {
      decision: 'DENY',
      failClosed: true,
      profile,
      reason: 'blank_purpose_of_use_fail_closed',
      allowedPurposes: policy.allowedPurposes,
      obligations: [],
    };
  }
  const normalizedPou = purposeOfUse.trim().toUpperCase();
  if (!policy.allowedPurposes.includes(normalizedPou)) {
    return {
      decision: 'DENY',
      failClosed: true,
      profile,
      purposeOfUse: normalizedPou,
      reason: `purpose_of_use_not_permitted_for_${profile}`,
      allowedPurposes: policy.allowedPurposes,
      obligations: [],
    };
  }

  // NFR-001: Hierarchical org_path isolation
  const orgCheck = isWithinOrgScope(callerOrgScope, targetOrgPath);
  if (!orgCheck.allowed) {
    return {
      decision: 'DENY',
      failClosed: true,
      profile,
      purposeOfUse: normalizedPou,
      reason: orgCheck.reason,
      callerOrgScope,
      targetOrgPath,
      obligations: [],
    };
  }

  // GOV-02: Sensitive-data segmentation & Break-Glass
  const obligations = [
    `phi_cache_ttl_max_${policy.phiCacheTtlSeconds}s`,
    `audit_retention_min_${policy.auditRetentionDays}d`,
    `small_cell_suppression_k_gte_${policy.smallCellFloorK}`,
  ];

  if (sensitiveDataClass) {
    if (!SENSITIVE_CLASSES.includes(sensitiveDataClass)) {
      return {
        decision: 'DENY',
        failClosed: true,
        profile,
        purposeOfUse: normalizedPou,
        reason: `unrecognized_sensitive_class:${sensitiveDataClass}`,
        obligations: [],
      };
    }
    const hasBreakGlass = typeof breakGlassReason === 'string' && breakGlassReason.trim().length >= 12;
    if (!activeConsent && !hasBreakGlass) {
      return {
        decision: 'DENY',
        failClosed: true,
        profile,
        purposeOfUse: normalizedPou,
        sensitiveDataClass,
        reason: `sensitive_class_${sensitiveDataClass}_requires_active_consent_or_justified_break_glass`,
        obligations: [],
      };
    }
    if (!activeConsent && hasBreakGlass) {
      obligations.push('trigger_mandatory_break_glass_steward_review_within_24h');
    }
  }

  return {
    decision: 'PERMIT',
    failClosed: true,
    profile,
    purposeOfUse: normalizedPou,
    callerOrgScope: orgCheck.callerScope,
    targetOrgPath: orgCheck.targetOrgPath,
    sensitiveDataClass: sensitiveDataClass || 'STANDARD',
    breakGlassInvoked: Boolean(sensitiveDataClass && !activeConsent && breakGlassReason),
    obligations,
  };
}
