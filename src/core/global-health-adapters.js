// Global Health Interoperability Adapters: DHIS2 dataValueSets + OpenHIE Component Crosswalk
// + Multilingual Community Health Worker (CHW) deterministic escalation templates.
// 100% synthetic IDs and fixtures; zero PHI, zero proprietary commercial code tables.

import { exportDeidentifiedSurveillance } from './clinical-engines.js';
import { isWithinOrgScope } from './governance-pdp.js';

const DHIS2_ORG_UNIT_MAP = Object.freeze({
  'district-1': 'OU_NORTH_DIST_01',
  'district-10': 'OU_NORTH_DIST_10',
});

const DHIS2_DATA_ELEMENT_MAP = Object.freeze({
  'RASH-FEV-02': 'DE_IDSR_FEBRILE_RASH',
  'ARI-RESP-01': 'DE_IDSR_ACUTE_RESP',
});

const DHIS2_CATEGORY_OPTION_COMBO = Object.freeze({
  '0-17': 'COC_AGE_0_17',
  '18-44': 'COC_AGE_18_44',
  '45-64': 'COC_AGE_45_64',
  '65+': 'COC_AGE_65_PLUS',
});

const CHW_MULTILINGUAL_TEMPLATES = Object.freeze({
  en: {
    languageName: 'English',
    escalationHeader: 'Public Health Escalation Brief (Synthetic)',
    guidance:
      'Isolate suspected febrile rash cases per district IDSR protocol, verify immunization cards before updating records, and transmit batch FHIR/DHIS2 updates once connectivity resumes.',
  },
  fr: {
    languageName: 'French',
    escalationHeader: 'Note d’alerte de santé publique (Synthétique)',
    guidance:
      'Isoler les cas suspects d’éruption fébrile selon le protocole SIMR du district, vérifier les carnets de vaccination avant toute mise à jour et synchroniser les lots FHIR/DHIS2 dès le retour du réseau.',
  },
  es: {
    languageName: 'Spanish',
    escalationHeader: 'Aviso de escalamiento de salud pública (Sintético)',
    guidance:
      'Aislar los casos sospechosos de exantema febril según el protocolo distrital de vigilancia, verificar los carnés de vacunación antes de actualizar registros y sincronizar lotes FHIR/DHIS2 al recuperar conexión.',
  },
  sw: {
    languageName: 'Swahili',
    escalationHeader: 'Taarifa ya Dharura ya Afya ya Umma (Kielelezo)',
    guidance:
      'Tenga wagonjwa wanaoshukiwa kuwa na upele wa homa kufuatia mwongozo wa wilaya, hakiki kadi za chanjo kabla ya kubadilisha kumbukumbu, na tuma taarifa za FHIR/DHIS2 mtandao ukirejea.',
  },
});

/**
 * Export a DHIS2-compatible `dataValueSets` JSON payload enforcing k >= 11 suppression.
 * Suppressed cells are omitted from numeric `dataValues` and explicitly documented in `suppressedAuditNotes`
 * so downstream Ministry of Health DHIS2 instances never ingest re-identifiable small cells.
 */
export function exportDhis2DataValueSet({
  district,
  syndrome,
  period = '2026W51',
  callerOrgScope,
  smallCellFloorK = 11,
}) {
  const deid = exportDeidentifiedSurveillance({
    district,
    syndrome,
    callerOrgScope,
    smallCellFloorK,
  });

  if (!deid.ok) {
    return deid;
  }

  const dataValues = [];
  const suppressedAuditNotes = [];

  for (const exp of deid.exports) {
    const orgUnit = DHIS2_ORG_UNIT_MAP[exp.district] || `OU_${exp.district.toUpperCase()}`;
    const dataElement = DHIS2_DATA_ELEMENT_MAP[exp.syndrome] || `DE_${exp.syndrome}`;

    for (const cohort of exp.cohorts) {
      const categoryOptionCombo = DHIS2_CATEGORY_OPTION_COMBO[cohort.ageBand] || 'COC_DEFAULT';
      if (cohort.suppressed) {
        suppressedAuditNotes.push({
          orgUnit,
          dataElement,
          categoryOptionCombo,
          ageBand: cohort.ageBand,
          suppressionType: cohort.suppressionType,
          exportedValue: cohort.count,
          reason: `Omitted from numeric DHIS2 payload to preserve k >= ${exp.smallCellFloorK} anonymity floor`,
        });
      } else {
        dataValues.push({
          dataElement,
          period,
          orgUnit,
          categoryOptionCombo,
          value: String(cohort.count),
          comment: `synthetic_demo_verified_k_gte_${exp.smallCellFloorK}`,
        });
      }
    }
  }

  return {
    ok: true,
    syntheticDataOnly: true,
    standard: 'DHIS2 Web API /api/dataValueSets (OpenHIE HMIS pattern)',
    smallCellFloorK: Math.max(11, Number(smallCellFloorK) || 11),
    dhis2Payload: {
      dataSet: 'DS_IDSR_WEEKLY_SYNDROMIC',
      completeDate: '2026-12-17',
      period,
      orgUnit: DHIS2_ORG_UNIT_MAP[district] || `OU_${String(district || 'ALL').toUpperCase()}`,
      dataValues,
    },
    suppressedAuditNotes,
    lowResourceNotes: [
      'Payload is compact JSON suitable for intermittent 2G/3G batch sync.',
      'No patient-level identifiers or PHI cross the facility/district boundary.',
    ],
  };
}

/**
 * Deterministic OpenHIE + WHO SMART Guidelines architectural crosswalk & low-resource readiness check.
 * Maps existing US/global health components onto OpenHIE without rip-and-replace,
 * and returns a localized deterministic CHW escalation template (en/fr/es/sw).
 */
export function mapOpenHieArchitecture({
  callerOrgScope,
  targetOrgPath = '/region-north/district-1',
  connectivityProfile = 'intermittent_2g_3g',
  language = 'en',
  existingSystems = ['DHIS2', 'Legacy HL7v2 / OpenMRS', 'Mobile Clinic Sync'],
}) {
  const scope = isWithinOrgScope(callerOrgScope, targetOrgPath);
  if (!scope.allowed) {
    return {
      ok: false,
      denied: true,
      reason: scope.reason,
      callerOrgScope,
      targetOrgPath,
    };
  }

  const langKey = CHW_MULTILINGUAL_TEMPLATES[language] ? language : 'en';
  const chwTemplate = CHW_MULTILINGUAL_TEMPLATES[langKey];

  return {
    ok: true,
    syntheticDataOnly: true,
    targetOrgPath: scope.targetOrgPath,
    connectivityProfile,
    existingSystems,
    openHieCrosswalk: [
      {
        openHieComponent: 'Client Registry (CR)',
        hdimMcpEquivalent: 'triage_mpi_duplicates (HAZ-001 zero silent merge)',
        coexistenceRole: 'Overlays existing OpenMRS/HIE patient registries; flags demographic conflicts for human stewards.',
      },
      {
        openHieComponent: 'Facility / Org Registry (FR)',
        hdimMcpEquivalent: 'validateOrgPath & isWithinOrgScope (NFR-001)',
        coexistenceRole: 'Enforces hierarchical ministry -> region -> district -> clinic segment boundaries.',
      },
      {
        openHieComponent: 'Shared Health Record (SHR)',
        hdimMcpEquivalent: 'inspect_longitudinal_provenance (HAZ-002)',
        coexistenceRole: 'Preserves conflicting offline-sync entries with facility attribution and staleness flags.',
      },
      {
        openHieComponent: 'Interoperability Layer (OpenHIM / IOL)',
        hdimMcpEquivalent: 'score_feed_dqm + fail-closed Governance PDP (GOV-01/02/04)',
        coexistenceRole: 'Scores incoming feeds across 5 DQM dimensions and enforces Purpose-of-Use before routing.',
      },
      {
        openHieComponent: 'HMIS (DHIS2)',
        hdimMcpEquivalent: 'export_dhis2_datavalueset (k >= 11 primary + secondary suppression)',
        coexistenceRole: 'Produces standards-compliant aggregate DHIS2 payloads without leaking small cells.',
      },
      {
        openHieComponent: 'WHO SMART Guidelines (DAK / CQL)',
        hdimMcpEquivalent: 'evaluate_outbreak_alert + deterministic FHIR/CQL rule floor',
        coexistenceRole: 'Keeps clinical and epidemiological thresholds deterministic beneath Claude workflows.',
      },
    ],
    lowBandwidthReadiness: {
      zeroNpmDependencies: true,
      offlineDemoSupported: true,
      recommendedSyncPattern:
        connectivityProfile === 'offline_batch' || connectivityProfile === 'intermittent_2g_3g'
          ? 'Store-and-forward FHIR Bundle / compact DHIS2 dataValueSets sync with conflict-preserving HAZ-002 merge on reconnect.'
          : 'Real-time FHIR R4 / Kafka event stream with local MCP sidecar.',
    },
    chwMultilingualGuidance: {
      requestedLanguage: language,
      resolvedLanguage: langKey,
      ...chwTemplate,
      supportedLanguages: Object.keys(CHW_MULTILINGUAL_TEMPLATES),
    },
  };
}
