import {
  SYNTHETIC_FEEDS,
  SYNTHETIC_LONGITUDINAL_CHARTS,
  SYNTHETIC_MPI_CLUSTERS,
  SYNTHETIC_REFERENCE_NOW,
  SYNTHETIC_SURVEILLANCE_COUNTS,
} from '../data/synthetic-surveillance.js';
import { isWithinOrgScope } from './governance-pdp.js';

const STANDARD_CODE_SYSTEMS = new Set(['urn:synthetic:syndrome']);

/**
 * 5-Dimension Data Quality Measurement (DQM):
 * Completeness, Conformance, Plausibility, Timeliness, Coding Fidelity.
 */
export function scoreFeedDqm({ feedId, callerOrgScope }) {
  const feed = SYNTHETIC_FEEDS[feedId];
  if (!feed) {
    return { ok: false, error: `Unknown synthetic feedId: ${feedId}`, availableFeeds: Object.keys(SYNTHETIC_FEEDS) };
  }

  const scope = isWithinOrgScope(callerOrgScope, feed.orgPath);
  if (!scope.allowed) {
    return {
      ok: false,
      denied: true,
      reason: scope.reason,
      callerOrgScope,
      targetOrgPath: feed.orgPath,
    };
  }

  const total = feed.records.length;
  let completeCount = 0;
  let conformantCount = 0;
  let plausibleCount = 0;
  let standardCodedCount = 0;
  const remediationBacklog = [];

  for (const rec of feed.records) {
    const missingFields = [];
    if (!rec.patientRef) missingFields.push('patientRef');
    if (!rec.birthDate) missingFields.push('birthDate');
    if (!rec.code) missingFields.push('code');
    if (missingFields.length === 0) {
      completeCount += 1;
    } else {
      remediationBacklog.push({
        severity: 'P1',
        dimension: 'completeness',
        recordId: rec.id,
        issue: `Missing required field(s): ${missingFields.join(', ')}`,
        action: `Enforce HL7/FHIR pre-ingest mapping for ${missingFields.join(', ')} at ${feed.facilityName}`,
      });
    }

    if (rec.resourceType === 'Observation') {
      conformantCount += 1;
    } else {
      remediationBacklog.push({
        severity: 'P1',
        dimension: 'conformance',
        recordId: rec.id,
        issue: `Expected FHIR Observation for syndromic surveillance feed, received ${rec.resourceType}`,
        action: 'Route Encounter resources to ADT pipeline and map clinical observations to Observation profile',
      });
    }

    if (typeof rec.tempCelsius === 'number' && rec.tempCelsius >= 34.0 && rec.tempCelsius <= 43.0) {
      plausibleCount += 1;
    } else {
      remediationBacklog.push({
        severity: 'P0',
        dimension: 'plausibility',
        recordId: rec.id,
        issue: `Clinically implausible temperature value: ${rec.tempCelsius} C (valid range 34.0-43.0 C)`,
        action: 'Quarantine record for source unit-conversion check (F vs C) before syndromic aggregation',
      });
    }

    if (STANDARD_CODE_SYSTEMS.has(rec.codeSystem)) {
      standardCodedCount += 1;
    } else {
      remediationBacklog.push({
        severity: 'P1',
        dimension: 'coding_fidelity',
        recordId: rec.id,
        issue: `Unmapped local code ${rec.codeSystem}:${rec.code}`,
        action: `Add crosswalk from ${rec.code} to canonical syndrome vocabulary`,
      });
    }
  }

  const refMs = Date.parse(SYNTHETIC_REFERENCE_NOW);
  const lastMs = Date.parse(feed.lastReceivedAt);
  const lagHours = Math.max(0, Number(((refMs - lastMs) / 3600000).toFixed(1)));
  const timelinessScore = lagHours <= feed.expectedCadenceHours
    ? 100
    : Math.max(0, Math.round(100 - ((lagHours - feed.expectedCadenceHours) / feed.expectedCadenceHours) * 25));

  if (lagHours > feed.expectedCadenceHours) {
    remediationBacklog.push({
      severity: 'P0',
      dimension: 'timeliness',
      recordId: 'FEED-LEVEL',
      issue: `Stale reporting feed: last received ${lagHours}h ago (SLA <= ${feed.expectedCadenceHours}h)`,
      action: 'Inspect source interface engine queue (IRIS/Mirth/Rhapsody) and alert facility liaison',
    });
  }

  const dimensions = {
    completeness: Math.round((completeCount / total) * 100),
    conformance: Math.round((conformantCount / total) * 100),
    plausibility: Math.round((plausibleCount / total) * 100),
    timeliness: timelinessScore,
    codingFidelity: Math.round((standardCodedCount / total) * 100),
  };

  const compositeScore = Math.round(
    (dimensions.completeness +
      dimensions.conformance +
      dimensions.plausibility +
      dimensions.timeliness +
      dimensions.codingFidelity) / 5
  );

  const grade = compositeScore >= 90 ? 'A' : compositeScore >= 80 ? 'B' : compositeScore >= 70 ? 'C' : 'D';

  return {
    ok: true,
    syntheticDataOnly: true,
    feedId: feed.feedId,
    facilityName: feed.facilityName,
    orgPath: feed.orgPath,
    sourceSystem: feed.sourceSystem,
    recordsEvaluated: total,
    feedLagHours: lagHours,
    compositeScore,
    grade,
    dimensions,
    remediationBacklog,
  };
}

/**
 * Human-Adjudicated MPI Overlay Triage (HAZ-001: zero silent merge).
 */
export function triageMpiDuplicates({ callerOrgScope }) {
  const scopedClusters = [];
  for (const cluster of SYNTHETIC_MPI_CLUSTERS) {
    const scope = isWithinOrgScope(callerOrgScope, cluster.orgPath);
    if (scope.allowed) {
      scopedClusters.push({
        ...cluster,
        autoMergeAllowed: false, // HAZ-001 invariant: never silent-merge ambiguous or conflicting overlays
        reversibleOverlaySupported: true,
        hazardStatus:
          cluster.criticalConflicts.length > 0
            ? 'HAZ-001_BLOCKED_CRITICAL_DEMOGRAPHIC_CONFLICT'
            : 'READY_FOR_HUMAN_STEWARD_SIGN_OFF',
      });
    }
  }

  return {
    ok: true,
    syntheticDataOnly: true,
    callerOrgScope,
    invariant: 'HAZ-001: Zero silent merge; all candidate clusters require human steward adjudication with reversible lineage.',
    clustersFound: scopedClusters.length,
    clusters: scopedClusters,
  };
}

/**
 * Conflict-Preserving Longitudinal Chart Provenance (HAZ-002: zero silent overwrite).
 */
export function inspectLongitudinalProvenance({ patientId, callerOrgScope }) {
  const chart = SYNTHETIC_LONGITUDINAL_CHARTS[patientId];
  if (!chart) {
    return {
      ok: false,
      error: `Unknown synthetic patientId: ${patientId}`,
      availablePatients: Object.keys(SYNTHETIC_LONGITUDINAL_CHARTS),
    };
  }
  const scope = isWithinOrgScope(callerOrgScope, chart.orgPath);
  if (!scope.allowed) {
    return { ok: false, denied: true, reason: scope.reason, callerOrgScope, targetOrgPath: chart.orgPath };
  }

  const refMs = Date.parse(SYNTHETIC_REFERENCE_NOW);
  const missingDomains = chart.expectedDomains.filter((d) => !chart.presentDomains.includes(d));

  const conflictGroups = new Map();
  for (const e of chart.entries) {
    if (!e.conflictGroup) continue;
    const arr = conflictGroups.get(e.conflictGroup) || [];
    arr.push(e);
    conflictGroups.set(e.conflictGroup, arr);
  }

  const conflicts = [];
  for (const [group, items] of conflictGroups.entries()) {
    const distinctValues = new Set(items.map((i) => i.value));
    if (distinctValues.size > 1) {
      conflicts.push({
        conflictGroup: group,
        resolutionPolicy: 'HAZ-002_PRESERVE_BOTH_REQUIRE_CLINICAL_RECONCILIATION',
        conflictingEntries: items,
      });
    }
  }

  const entriesWithFreshness = chart.entries.map((entry) => {
    const ageDays = Math.round((refMs - Date.parse(entry.recordedAt)) / (1000 * 60 * 60 * 24));
    return {
      ...entry,
      ageDays,
      freshnessFlag: ageDays > 365 ? 'STALE_OVER_365_DAYS' : 'CURRENT',
    };
  });

  return {
    ok: true,
    syntheticDataOnly: true,
    patientId: chart.patientId,
    orgPath: chart.orgPath,
    invariant: 'HAZ-002: Zero silent overwrite on conflicting cross-source entries; stale feeds and missing domains visibly flagged.',
    missingDomains,
    conflictsDetected: conflicts.length,
    conflicts,
    entries: entriesWithFreshness,
  };
}

/**
 * Privacy-Preserving Public Health Export enforcing k >= 11 primary + secondary suppression.
 */
export function exportDeidentifiedSurveillance({
  district,
  syndrome,
  callerOrgScope,
  smallCellFloorK = 11,
}) {
  const k = Math.max(11, Number(smallCellFloorK) || 11);
  const matches = SYNTHETIC_SURVEILLANCE_COUNTS.filter(
    (row) => (!district || row.district === district) && (!syndrome || row.syndrome === syndrome)
  );

  if (matches.length === 0) {
    return { ok: false, error: 'No matching synthetic surveillance cohorts found.' };
  }

  const results = [];
  for (const row of matches) {
    const scope = isWithinOrgScope(callerOrgScope, row.orgPath);
    if (!scope.allowed) {
      return {
        ok: false,
        denied: true,
        reason: scope.reason,
        callerOrgScope,
        targetOrgPath: row.orgPath,
      };
    }

    const rawTotal = row.cohorts.reduce((sum, c) => sum + c.count, 0);
    const primarySuppressedIdx = [];
    const safeNonZeroIdx = [];

    row.cohorts.forEach((c, idx) => {
      if (c.count > 0 && c.count < k) {
        primarySuppressedIdx.push(idx);
      } else if (c.count >= k) {
        safeNonZeroIdx.push(idx);
      }
    });

    // Secondary suppression: if exactly 1 cell was suppressed and total would allow exact back-calculation,
    // suppress the next smallest non-zero cell (or suppress the total).
    const secondarySuppressedIdx = [];
    if (primarySuppressedIdx.length === 1 && safeNonZeroIdx.length > 0) {
      let smallestIdx = safeNonZeroIdx[0];
      for (const idx of safeNonZeroIdx) {
        if (row.cohorts[idx].count < row.cohorts[smallestIdx].count) {
          smallestIdx = idx;
        }
      }
      secondarySuppressedIdx.push(smallestIdx);
    }

    const suppressedSet = new Set([...primarySuppressedIdx, ...secondarySuppressedIdx]);
    const sanitizedCohorts = row.cohorts.map((c, idx) => {
      if (primarySuppressedIdx.includes(idx)) {
        return { ageBand: c.ageBand, count: `<${k}`, suppressed: true, suppressionType: 'PRIMARY_SMALL_CELL' };
      }
      if (secondarySuppressedIdx.includes(idx)) {
        return { ageBand: c.ageBand, count: 'SUPPRESSED_SECONDARY', suppressed: true, suppressionType: 'SECONDARY_COMPLEMENTARY' };
      }
      return { ageBand: c.ageBand, count: c.count, suppressed: false };
    });

    const exportTotal =
      rawTotal > 0 && rawTotal < k
        ? `<${k}`
        : suppressedSet.size > 0 && safeNonZeroIdx.length === 0
          ? `<${k}`
          : rawTotal;

    results.push({
      district: row.district,
      orgPath: row.orgPath,
      syndrome: row.syndrome,
      syndromeLabel: row.syndromeLabel,
      smallCellFloorK: k,
      totalCases: exportTotal,
      cohorts: sanitizedCohorts,
      suppressedCellCount: suppressedSet.size,
    });
  }

  return {
    ok: true,
    syntheticDataOnly: true,
    privacyGuarantee: `De-identified aggregate export enforcing k >= ${k} small-cell suppression with complementary secondary suppression.`,
    exports: results,
  };
}

/**
 * Deterministic Syndromic Outbreak & Immunization Gap Evaluator.
 */
export function evaluateOutbreakAlert({ district, callerOrgScope }) {
  const rows = SYNTHETIC_SURVEILLANCE_COUNTS.filter((r) => !district || r.district === district);
  if (rows.length === 0) {
    return { ok: false, error: `Unknown synthetic district: ${district}` };
  }

  const alerts = [];
  for (const row of rows) {
    const scope = isWithinOrgScope(callerOrgScope, row.orgPath);
    if (!scope.allowed) {
      return { ok: false, denied: true, reason: scope.reason, callerOrgScope, targetOrgPath: row.orgPath };
    }
    const observed = row.cohorts.reduce((s, c) => s + c.count, 0);
    const ratio = Number((observed / Math.max(1, row.baselineWeeklyAvg)).toFixed(2));
    const spikeAlert = ratio >= 2.0;
    const immunizationGapAlert = row.immunizationCoveragePct < 80.0;

    alerts.push({
      district: row.district,
      syndrome: row.syndrome,
      syndromeLabel: row.syndromeLabel,
      baselineWeeklyAvg: row.baselineWeeklyAvg,
      observedTotal: observed >= 11 ? observed : '<11',
      spikeRatioVsBaseline: observed >= 11 ? ratio : 'SUPPRESSED_SMALL_CELL',
      immunizationCoveragePct: row.immunizationCoveragePct,
      alertLevel: spikeAlert && immunizationGapAlert ? 'CRITICAL_OUTBREAK_AND_COVERAGE_GAP' : spikeAlert ? 'ELEVATED_SPIKE' : 'BASELINE_NORMAL',
      deterministicRule: 'Trigger ELEVATED_SPIKE when observed >= 2.0x baseline; CRITICAL when paired with immunization coverage < 80%.',
    });
  }

  return {
    ok: true,
    syntheticDataOnly: true,
    callerOrgScope,
    alerts,
  };
}
