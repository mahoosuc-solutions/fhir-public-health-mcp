// Local, zero-dependency FHIR R4 Bundle 5-Dimension DQM Auditor.
// Lets HIE, hospital, and public-health engineers grade any synthetic or local FHIR R4 Bundle JSON
// strictly on their own machine (zero network calls, zero PHI leaving the boundary).

const STANDARD_SYSTEM_PREFIXES = [
  'http://loinc.org',
  'http://snomed.info/sct',
  'http://hl7.org/fhir/sid/icd-10',
  'http://hl7.org/fhir/sid/cvx',
  'urn:synthetic:syndrome',
];

function isStandardSystem(system) {
  if (typeof system !== 'string' || !system.trim()) return false;
  return STANDARD_SYSTEM_PREFIXES.some((prefix) => system.startsWith(prefix));
}

export function scoreFhirBundle(bundle, { expectedCadenceHours = 24, referenceNowIso = null } = {}) {
  if (!bundle || bundle.resourceType !== 'Bundle' || !Array.isArray(bundle.entry)) {
    return {
      ok: false,
      error: 'Input JSON must be a valid FHIR R4 Bundle with an `entry` array.',
    };
  }

  const resources = bundle.entry.map((e) => e?.resource).filter(Boolean);
  const patientsByRef = new Map();
  const clinicalRecords = [];

  for (const r of resources) {
    if (r.resourceType === 'Patient' && r.id) {
      patientsByRef.set(`Patient/${r.id}`, r);
    } else if (r.resourceType === 'Observation' || r.resourceType === 'Encounter' || r.resourceType === 'Condition') {
      clinicalRecords.push(r);
    }
  }

  if (clinicalRecords.length === 0) {
    return {
      ok: false,
      error: 'Bundle contains zero Observation, Encounter, or Condition entries to grade.',
    };
  }

  const total = clinicalRecords.length;
  let completeCount = 0;
  let conformantCount = 0;
  let plausibleCount = 0;
  let standardCodedCount = 0;
  let latestTimestampMs = 0;
  const remediationBacklog = [];

  for (const rec of clinicalRecords) {
    const recId = rec.id || 'UNKNOWN_ID';
    const subjectRef = rec.subject?.reference || '';
    const linkedPatient = patientsByRef.get(subjectRef);

    // 1. Completeness
    const missing = [];
    if (!subjectRef) missing.push('subject.reference');
    if (linkedPatient && !linkedPatient.birthDate) missing.push('Patient.birthDate');
    if (!rec.code?.coding?.[0]?.code) missing.push('code.coding[0].code');
    if (!rec.effectiveDateTime && !rec.period?.start && !rec.recordedDate) missing.push('timestamp');

    if (missing.length === 0) {
      completeCount += 1;
    } else {
      remediationBacklog.push({
        severity: 'P1',
        dimension: 'completeness',
        recordId: recId,
        issue: `Missing required FHIR element(s): ${missing.join(', ')}`,
        action: `Populate ${missing.join(', ')} in upstream HL7v2/FHIR mapping before ingest`,
      });
    }

    // 2. Conformance
    if (rec.resourceType === 'Observation' && rec.status) {
      conformantCount += 1;
    } else if (rec.resourceType !== 'Observation') {
      remediationBacklog.push({
        severity: 'P1',
        dimension: 'conformance',
        recordId: recId,
        issue: `Non-Observation resource (${rec.resourceType}) received in syndromic Observation bundle`,
        action: 'Route Encounter/Condition resources to their respective FHIR profiles',
      });
    } else {
      remediationBacklog.push({
        severity: 'P1',
        dimension: 'conformance',
        recordId: recId,
        issue: 'Observation missing required `status` field (FHIR R4 cardinality 1..1)',
        action: 'Set valid Observation.status (e.g. final, preliminary)',
      });
    }

    // 3. Plausibility (check body temperature if Celsius quantity present)
    const qty = rec.valueQuantity;
    const isCelsiusTemp =
      qty &&
      typeof qty.value === 'number' &&
      (qty.unit === 'C' || qty.unit === 'Cel' || qty.code === 'Cel');
    if (isCelsiusTemp && (qty.value < 34.0 || qty.value > 43.0)) {
      remediationBacklog.push({
        severity: 'P0',
        dimension: 'plausibility',
        recordId: recId,
        issue: `Clinically implausible body temperature: ${qty.value} ${qty.unit || qty.code} (expected 34.0-43.0 C)`,
        action: 'Quarantine record and verify source F-to-C unit conversion in interface engine',
      });
    } else {
      plausibleCount += 1;
    }

    // 4. Coding Fidelity
    const coding = rec.code?.coding?.[0];
    if (coding && isStandardSystem(coding.system)) {
      standardCodedCount += 1;
    } else {
      remediationBacklog.push({
        severity: 'P1',
        dimension: 'coding_fidelity',
        recordId: recId,
        issue: `Unmapped or non-standard code system: ${coding?.system || 'MISSING'}:${coding?.code || 'MISSING'}`,
        action: 'Map local hospital code to canonical public-health / FHIR terminology crosswalk',
      });
    }

    const ts = Date.parse(rec.effectiveDateTime || rec.period?.start || rec.recordedDate || '');
    if (!Number.isNaN(ts) && ts > latestTimestampMs) {
      latestTimestampMs = ts;
    }
  }

  // 5. Timeliness
  const refMs = referenceNowIso ? Date.parse(referenceNowIso) : (Date.parse(bundle.timestamp || '') || Date.now());
  const lagHours = latestTimestampMs > 0 ? Math.max(0, Number(((refMs - latestTimestampMs) / 3600000).toFixed(1))) : null;
  const timelinessScore =
    lagHours === null
      ? 0
      : lagHours <= expectedCadenceHours
        ? 100
        : Math.max(0, Math.round(100 - ((lagHours - expectedCadenceHours) / expectedCadenceHours) * 25));

  if (lagHours === null || lagHours > expectedCadenceHours) {
    remediationBacklog.push({
      severity: 'P0',
      dimension: 'timeliness',
      recordId: 'BUNDLE-LEVEL',
      issue: lagHours === null ? 'No valid clinical timestamps found in bundle' : `Stale feed lag: ${lagHours}h (SLA <= ${expectedCadenceHours}h)`,
      action: 'Check facility export scheduler / interface queue latency',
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
    bundleId: bundle.id || 'unnamed-bundle',
    recordsEvaluated: total,
    patientsLinked: patientsByRef.size,
    feedLagHours: lagHours,
    compositeScore,
    grade,
    dimensions,
    remediationBacklog,
  };
}
