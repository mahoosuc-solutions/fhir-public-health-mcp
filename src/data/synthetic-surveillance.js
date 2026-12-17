// 100% synthetic zero-PHI public-health & surveillance fixtures.
// No real patients, no proprietary NCQA/HEDIS specs, no commercial code-set tables.

export const SYNTHETIC_REFERENCE_NOW = '2026-12-17T18:00:00Z';

export const SYNTHETIC_FEEDS = {
  'clinic-alpha': {
    feedId: 'clinic-alpha',
    facilityName: 'North District Community Clinic Alpha (Synthetic)',
    orgPath: '/region-north/district-1/clinic-alpha',
    sourceSystem: 'FHIR R4 Native Gateway',
    lastReceivedAt: '2026-12-17T17:15:00Z',
    expectedCadenceHours: 24,
    records: [
      {
        id: 'SYN-A-001',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-101',
        birthDate: '1988-04-12',
        codeSystem: 'urn:synthetic:syndrome',
        code: 'ARI-RESP-01',
        display: 'Acute Respiratory Illness',
        tempCelsius: 38.4,
        recordedAt: '2026-12-17T16:40:00Z',
        district: 'district-1',
        ageBand: '18-44',
      },
      {
        id: 'SYN-A-002',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-102',
        birthDate: '2019-09-03',
        codeSystem: 'urn:synthetic:syndrome',
        code: 'RASH-FEV-02',
        display: 'Febrile Rash Syndrome',
        tempCelsius: 39.1,
        recordedAt: '2026-12-17T17:02:00Z',
        district: 'district-1',
        ageBand: '0-17',
      },
      {
        id: 'SYN-A-003',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-103',
        birthDate: '1954-11-21',
        codeSystem: 'urn:synthetic:syndrome',
        code: 'ARI-RESP-01',
        display: 'Acute Respiratory Illness',
        tempCelsius: 37.9,
        recordedAt: '2026-12-17T17:10:00Z',
        district: 'district-1',
        ageBand: '65+',
      },
    ],
  },

  'hospital-beta': {
    feedId: 'hospital-beta',
    facilityName: 'Regional Referral Hospital Beta (Synthetic Legacy HL7v2)',
    orgPath: '/region-north/district-1/hospital-beta',
    sourceSystem: 'Legacy HL7v2 ADT/ORU Mirror (Coexistence Sidecar)',
    lastReceivedAt: '2026-12-13T09:00:00Z', // Intentionally stale (>72h lag)
    expectedCadenceHours: 24,
    records: [
      {
        id: 'SYN-B-001',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-201',
        birthDate: '', // Missing required demographic
        codeSystem: 'LOCAL-UNMAPPED',
        code: 'LOCAL-FLU-X',
        display: 'Flu-like illness',
        tempCelsius: 48.5, // Implausible clinical value (> 44 C)
        recordedAt: '2026-12-13T08:12:00Z',
        district: 'district-1',
        ageBand: 'unknown',
      },
      {
        id: 'SYN-B-002',
        resourceType: 'Encounter', // Wrong resource type for syndromic observation feed
        patientRef: '', // Missing patient reference
        birthDate: '1972-06-15',
        codeSystem: 'LOCAL-UNMAPPED',
        code: 'ER-COUGH-99',
        display: 'ED Cough',
        tempCelsius: 38.2,
        recordedAt: '2026-12-13T08:45:00Z',
        district: 'district-1',
        ageBand: '45-64',
      },
      {
        id: 'SYN-B-003',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-203',
        birthDate: '2021-01-30',
        codeSystem: 'urn:synthetic:syndrome',
        code: 'RASH-FEV-02',
        display: 'Febrile Rash Syndrome',
        tempCelsius: 39.4,
        recordedAt: '2026-12-13T08:55:00Z',
        district: 'district-1',
        ageBand: '0-17',
      },
    ],
  },

  'mobile-unit-gamma': {
    feedId: 'mobile-unit-gamma',
    facilityName: 'Mobile Outbreak Response Unit Gamma (Synthetic)',
    orgPath: '/region-north/district-1/mobile-unit-gamma',
    sourceSystem: 'Offline-First Mobile FHIR Bundle Sync',
    lastReceivedAt: '2026-12-17T15:30:00Z',
    expectedCadenceHours: 24,
    records: [
      {
        id: 'SYN-G-001',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-301',
        birthDate: '2020-07-19',
        codeSystem: 'urn:synthetic:syndrome',
        code: 'RASH-FEV-02',
        display: 'Febrile Rash Syndrome',
        tempCelsius: 39.6,
        recordedAt: '2026-12-17T14:50:00Z',
        district: 'district-1',
        ageBand: '0-17',
      },
      {
        id: 'SYN-G-002',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-302',
        birthDate: '1991-03-08',
        codeSystem: 'urn:synthetic:syndrome',
        code: 'ARI-RESP-01',
        display: 'Acute Respiratory Illness',
        tempCelsius: 38.7,
        recordedAt: '2026-12-17T15:10:00Z',
        district: 'district-1',
        ageBand: '18-44',
      },
    ],
  },

  'district-10-clinic': {
    feedId: 'district-10-clinic',
    facilityName: 'District 10 Border Health Post Delta (Synthetic)',
    orgPath: '/region-north/district-10/clinic-delta', // Tests NFR-001 segment boundary against /region-north/district-1
    sourceSystem: 'FHIR R4 Native Gateway',
    lastReceivedAt: '2026-12-17T17:45:00Z',
    expectedCadenceHours: 24,
    records: [
      {
        id: 'SYN-D10-001',
        resourceType: 'Observation',
        patientRef: 'Patient/SYN-P-901',
        birthDate: '1984-08-22',
        codeSystem: 'urn:synthetic:syndrome',
        code: 'ARI-RESP-01',
        display: 'Acute Respiratory Illness',
        tempCelsius: 38.1,
        recordedAt: '2026-12-17T17:30:00Z',
        district: 'district-10',
        ageBand: '18-44',
      },
    ],
  },
};

// Synthetic MPI duplicate clusters testing HAZ-001 (zero silent merge on critical conflict)
export const SYNTHETIC_MPI_CLUSTERS = [
  {
    clusterId: 'MPI-CLU-001',
    orgPath: '/region-north/district-1',
    matchScore: 0.94,
    records: [
      {
        sourceFacility: 'clinic-alpha',
        localId: 'SYN-P-102',
        givenName: 'Amina',
        familyName: 'Kowalski-Synth',
        birthDate: '2019-09-03',
        sex: 'female',
        villageOrPostal: '04217-NORTH',
      },
      {
        sourceFacility: 'mobile-unit-gamma',
        localId: 'SYN-P-301-DUP',
        givenName: 'Amina',
        familyName: 'Kowalski-Synth',
        birthDate: '2019-09-03',
        sex: 'female',
        villageOrPostal: '04217-NORTH',
      },
    ],
    criticalConflicts: [],
    recommendedAction: 'HUMAN_STEWARD_APPROVAL_CANDIDATE',
  },
  {
    clusterId: 'MPI-CLU-002',
    orgPath: '/region-north/district-1',
    matchScore: 0.87,
    records: [
      {
        sourceFacility: 'hospital-beta',
        localId: 'SYN-P-203',
        givenName: 'Mateo',
        familyName: 'Diallo-Synth',
        birthDate: '2021-01-30',
        sex: 'male',
        villageOrPostal: '04217-EAST',
      },
      {
        sourceFacility: 'mobile-unit-gamma',
        localId: 'SYN-P-305',
        givenName: 'Mateo',
        familyName: 'Diallo-Synth',
        birthDate: '2021-07-30', // Critical DOB conflict (possible twin or miskey)
        sex: 'female', // Critical sex conflict
        villageOrPostal: '04217-EAST',
      },
    ],
    criticalConflicts: ['birthDate_mismatch', 'administrativeSex_mismatch'],
    recommendedAction: 'BLOCK_AUTO_MERGE_STEWARD_ADJUDICATION_REQUIRED',
  },
];

// Synthetic longitudinal chart testing HAZ-002 (zero silent overwrite, freshness & missing-domain flags)
export const SYNTHETIC_LONGITUDINAL_CHARTS = {
  'SYN-P-102': {
    patientId: 'SYN-P-102',
    orgPath: '/region-north/district-1',
    syntheticLabel: 'Synthetic Child Patient (Zero PHI)',
    expectedDomains: ['demographics', 'immunizations', 'observations', 'allergies', 'medications'],
    presentDomains: ['demographics', 'immunizations', 'observations'],
    entries: [
      {
        domain: 'immunizations',
        code: 'MMR-DOSE-1',
        value: 'Administered 2020-10-01',
        sourceFacility: 'clinic-alpha',
        recordedAt: '2020-10-01T10:00:00Z',
        conflictGroup: 'mmr-status',
      },
      {
        domain: 'immunizations',
        code: 'MMR-DOSE-1',
        value: 'Unvaccinated / No Record Reported',
        sourceFacility: 'mobile-unit-gamma',
        recordedAt: '2026-12-17T14:55:00Z',
        conflictGroup: 'mmr-status',
      },
      {
        domain: 'observations',
        code: 'RASH-FEV-02',
        value: 'Febrile Rash Syndrome (39.1 C)',
        sourceFacility: 'clinic-alpha',
        recordedAt: '2026-12-17T17:02:00Z',
        conflictGroup: null,
      },
      {
        domain: 'observations',
        code: 'WEIGHT-KG',
        value: '18.2 kg',
        sourceFacility: 'hospital-beta',
        recordedAt: '2025-02-10T09:00:00Z', // Stale (> 365 days)
        conflictGroup: null,
      },
    ],
  },
};

// Synthetic population surveillance counts for k >= 11 de-identification & outbreak detection
export const SYNTHETIC_SURVEILLANCE_COUNTS = [
  {
    district: 'district-1',
    orgPath: '/region-north/district-1',
    syndrome: 'RASH-FEV-02',
    syndromeLabel: 'Febrile Rash Syndrome',
    baselineWeeklyAvg: 4,
    immunizationCoveragePct: 71.5,
    cohorts: [
      { ageBand: '0-17', count: 19 },
      { ageBand: '18-44', count: 12 },
      { ageBand: '45-64', count: 4 }, // < 11 -> MUST be suppressed
      { ageBand: '65+', count: 0 },
    ],
  },
  {
    district: 'district-1',
    orgPath: '/region-north/district-1',
    syndrome: 'ARI-RESP-01',
    syndromeLabel: 'Acute Respiratory Illness',
    baselineWeeklyAvg: 38,
    immunizationCoveragePct: 84.0,
    cohorts: [
      { ageBand: '0-17', count: 24 },
      { ageBand: '18-44', count: 31 },
      { ageBand: '45-64', count: 15 },
      { ageBand: '65+', count: 18 },
    ],
  },
  {
    district: 'district-10',
    orgPath: '/region-north/district-10',
    syndrome: 'RASH-FEV-02',
    syndromeLabel: 'Febrile Rash Syndrome',
    baselineWeeklyAvg: 3,
    immunizationCoveragePct: 92.0,
    cohorts: [
      { ageBand: '0-17', count: 6 }, // < 11 -> MUST be suppressed
      { ageBand: '18-44', count: 2 }, // < 11 -> MUST be suppressed
      { ageBand: '45-64', count: 0 },
      { ageBand: '65+', count: 0 },
    ],
  },
];
