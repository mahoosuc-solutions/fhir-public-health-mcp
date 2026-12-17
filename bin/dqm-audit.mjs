#!/usr/bin/env node
/**
 * Local zero-dependency FHIR R4 Bundle 5-Dimension DQM CLI Auditor.
 * Runs 100% locally — zero network calls, zero PHI leaves your boundary.
 *
 * Usage:
 *   node bin/dqm-audit.mjs --input examples/sample-fhir-bundle.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { scoreFhirBundle } from '../src/core/fhir-bundle-dqm.js';

function parseArgs(argv) {
  const out = { input: null, cadenceHours: 24, refNow: null };
  for (let i = 0; i < argv.length; i += 1) {
    if ((argv[i] === '--input' || argv[i] === '-i') && argv[i + 1]) out.input = argv[++i];
    else if (argv[i] === '--cadence-hours' && argv[i + 1]) out.cadenceHours = Number(argv[++i]);
    else if (argv[i] === '--ref-now' && argv[i + 1]) out.refNow = argv[++i];
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.input) {
  console.error('Usage: node bin/dqm-audit.mjs --input <path-to-fhir-bundle.json> [--cadence-hours 24]');
  process.exit(1);
}

const resolved = path.resolve(process.cwd(), args.input);
const raw = JSON.parse(fs.readFileSync(resolved, 'utf8'));
const report = scoreFhirBundle(raw, {
  expectedCadenceHours: args.cadenceHours,
  referenceNowIso: args.refNow,
});

console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
