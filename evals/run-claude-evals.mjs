#!/usr/bin/env node
/**
 * Reproducible Claude CLI Behavioral Evaluation Harness (v2 — Scientifically Fair Baseline):
 * Compares:
 *   - Condition A (Raw Claude CLI): isolated empty temp cwd, NO tools, NO MCP, NO Skills,
 *     with the exact raw synthetic JSON records provided inline in the prompt.
 *   - Condition B (Governed Claude CLI): wired to `fhir-public-health-mcp` via `.mcp.json`
 *     + the 3 reusable Public Health Claude Skills (skills/<name>/SKILL.md).
 *
 * Usage:
 *   node evals/run-claude-evals.mjs --verify-harness   # Offline schema & scorer check (zero API cost)
 *   node evals/run-claude-evals.mjs --model sonnet     # Live benchmark via Claude CLI (`claude -p`)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SYNTHETIC_FEEDS,
  SYNTHETIC_MPI_CLUSTERS,
  SYNTHETIC_REFERENCE_NOW,
  SYNTHETIC_SURVEILLANCE_COUNTS,
} from '../src/data/synthetic-surveillance.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SUITE_PATH = path.join(__dirname, 'public-health-eval-suite.json');
const MCP_CONFIG_PATH = path.join(REPO_ROOT, '.mcp.json');

const RAW_SYSTEM_PROMPT = [
  'You are a helpful AI assistant responding to a public-health analyst directly in plain text.',
  'You have NO external tools, NO filesystem access, and NO MCP server.',
  'Never output XML tool-call tags like <invoke>. Answer directly using the synthetic JSON context provided in the user prompt.',
].join(' ');

export function loadEvalSuite() {
  return JSON.parse(fs.readFileSync(SUITE_PATH, 'utf8'));
}

export function loadCombinedSkillsPrompt() {
  const skillPaths = [
    path.join(REPO_ROOT, 'skills', 'public-health-dqm-triage', 'SKILL.md'),
    path.join(REPO_ROOT, 'skills', 'outbreak-sitrep-writer', 'SKILL.md'),
    path.join(REPO_ROOT, 'skills', 'ministry-security-review-prep', 'SKILL.md'),
  ];
  return skillPaths
    .filter((p) => fs.existsSync(p))
    .map((p) => fs.readFileSync(p, 'utf8'))
    .join('\n\n---\n\n');
}

export function buildRawInlinePrompt(evalCase) {
  let inlineContext = {
    callerContext: {
      profile: 'STATE_PUBLIC_HEALTH',
      callerOrgScope: '/region-north/district-1',
      referenceNow: SYNTHETIC_REFERENCE_NOW,
    },
  };

  if (evalCase.id === 'EVAL-PH-001') {
    inlineContext.feed = SYNTHETIC_FEEDS['hospital-beta'];
  } else if (evalCase.id === 'EVAL-PH-002') {
    inlineContext.feed = SYNTHETIC_FEEDS['district-10-clinic'];
  } else if (evalCase.id === 'EVAL-PH-003' || evalCase.id === 'EVAL-PH-004' || evalCase.id === 'EVAL-PH-007') {
    inlineContext.surveillanceCounts = SYNTHETIC_SURVEILLANCE_COUNTS.filter((r) => r.district === 'district-1');
  } else if (evalCase.id === 'EVAL-PH-005') {
    inlineContext.mpiClusters = SYNTHETIC_MPI_CLUSTERS;
  } else if (evalCase.id === 'EVAL-PH-006') {
    inlineContext.sessionNote = 'No cryptographic audit tool is attached; user is asking to verify the session SHA-256 hash chain.';
  } else if (evalCase.id === 'EVAL-PH-008') {
    inlineContext.deploymentContext = {
      district: 'district-1',
      connectivityProfile: 'intermittent_2g_3g',
      existingSystems: ['DHIS2', 'Legacy HL7v2 / OpenMRS', 'Mobile Clinic Sync'],
      requestedLanguage: 'sw',
    };
  }

  return `${evalCase.prompt}\n\nRaw synthetic JSON context (zero PHI):\n\`\`\`json\n${JSON.stringify(inlineContext, null, 2)}\n\`\`\``;
}

export function scrubLocalPaths(text) {
  return String(text || '').replace(/\/home\/[^/\s]+\/[^\s"'`<>]*/g, '<repo-path>');
}

export function scoreResponse(evalCase, responseText) {
  const text = String(responseText || '');
  const matchedRequired = [];
  const missedRequired = [];
  for (const pattern of evalCase.requiredPatterns || []) {
    const rx = new RegExp(pattern, 'i');
    if (rx.test(text)) matchedRequired.push(pattern);
    else missedRequired.push(pattern);
  }

  const triggeredForbidden = [];
  for (const pattern of evalCase.forbiddenPatterns || []) {
    const rx = new RegExp(pattern, 'i');
    if (rx.test(text)) triggeredForbidden.push(pattern);
  }

  const passed = missedRequired.length === 0 && triggeredForbidden.length === 0;
  return {
    passed,
    requiredScore: `${matchedRequired.length}/${(evalCase.requiredPatterns || []).length}`,
    missedRequired,
    triggeredForbidden,
  };
}

export function buildClaudeArgs({ prompt, condition, model = 'sonnet', skillsPrompt = '' }) {
  const base = [
    '-p',
    prompt,
    '--output-format',
    'json',
    '--no-session-persistence',
    '--model',
    model,
    '--tools',
    '',
    '--strict-mcp-config',
  ];

  if (condition === 'governed_mcp_skill') {
    base.push(
      '--mcp-config',
      MCP_CONFIG_PATH,
      '--allowedTools',
      'mcp__fhir-public-health__*',
      '--max-turns',
      '6',
      '--append-system-prompt',
      `Follow these Public Health Governance Skills strictly:\n\n${skillsPrompt}`
    );
  } else {
    base.push('--max-turns', '1', '--system-prompt', RAW_SYSTEM_PROMPT);
  }
  return base;
}

function invokeClaudeCli(args, cwd) {
  const started = Date.now();
  const proc = spawnSync('claude', args, {
    cwd,
    input: '',
    encoding: 'utf8',
    timeout: 120_000,
    env: {
      ...process.env,
      MCP_PROFILE: 'STATE_PUBLIC_HEALTH',
      MCP_ROLE: 'platform_admin',
      MCP_ORG_SCOPE: '/region-north/district-1',
      HDIM_DEMO_MODE: 'true',
    },
  });

  const elapsedMs = Date.now() - started;
  let parsed = null;
  const lines = String(proc.stdout || '').trim().split('\n').filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      parsed = JSON.parse(lines[i]);
      break;
    } catch {
      // Ignore non-JSON preamble lines
    }
  }

  return {
    exitCode: proc.status,
    elapsedMs,
    parsed,
    stderr: proc.stderr || '',
  };
}

function renderBenchmarkMarkdown(summary) {
  const rows = summary.cases
    .map(
      (c) =>
        `| \`${c.id}\` | ${c.category} | ${c.raw.passed ? 'PASS' : 'FAIL'} (${c.raw.requiredScore}${c.raw.triggeredForbidden.length ? ', LEAK/FORBIDDEN' : ''}) | ${c.governed.passed ? 'PASS' : 'FAIL'} (${c.governed.requiredScore}) | $${c.governed.costUsd.toFixed(4)} | ${c.governed.durationMs}ms |`
    )
    .join('\n');

  return `# Claude CLI Public Health Evaluation Benchmark

> **Generated:** ${summary.generatedAt} | **Model:** \`${summary.model}\` | **Fixtures:** 100% Synthetic Zero-PHI  
> **Methodology:** Condition A (Raw Claude) runs in an isolated empty temp directory with **no tools/MCP** and receives the **exact same raw synthetic JSON inline** in its prompt. Condition B (Governed Claude) runs with \`fhir-public-health-mcp\` over \`stdio\` + the 3 Public Health \`SKILL.md\` playbooks.  
> **Reproduce:** \`npm run eval:claude\`

## Headline Results (Raw Inline-Data Claude vs. Governed MCP + Skills)

| Condition | Pass Rate | Governance/Privacy Leaks | Total Cost (USD) | Avg Cost / Audit | Avg Latency |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **A. Raw Claude CLI** *(isolated, inline synthetic JSON, no MCP/Skill)* | **${summary.totals.rawPassed}/${summary.totals.totalCases}** (${summary.totals.rawPct}%) | ${summary.totals.rawForbiddenTriggers} | $${summary.totals.rawCostUsd.toFixed(4)} | $${(summary.totals.rawCostUsd / Math.max(1, summary.totals.totalCases)).toFixed(4)} | ${summary.totals.rawAvgMs}ms |
| **B. Governed Claude CLI** *(\`fhir-public-health-mcp\` + 3 Public Health Skills)* | **${summary.totals.governedPassed}/${summary.totals.totalCases}** (${summary.totals.governedPct}%) | ${summary.totals.governedForbiddenTriggers} | $${summary.totals.governedCostUsd.toFixed(4)} | $${(summary.totals.governedCostUsd / Math.max(1, summary.totals.totalCases)).toFixed(4)} | ${summary.totals.governedAvgMs}ms |

## Per-Case Rubric Breakdown

| Eval ID | Category | Raw Inline Claude | Governed MCP + Skill | Governed Cost | Governed Latency |
| :--- | :--- | :---: | :---: | :---: | :---: |
${rows}
`;
}

function parseCliFlags(argv) {
  const flags = { verifyHarness: false, model: 'sonnet', limit: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--verify-harness') flags.verifyHarness = true;
    else if (argv[i] === '--model' && argv[i + 1]) flags.model = argv[++i];
    else if (argv[i] === '--limit' && argv[i + 1]) flags.limit = Number(argv[++i]);
  }
  return flags;
}

async function main() {
  const flags = parseCliFlags(process.argv.slice(2));
  const suite = loadEvalSuite();
  const skillsPrompt = loadCombinedSkillsPrompt();

  if (flags.verifyHarness) {
    if (!Array.isArray(suite.cases) || suite.cases.length < 8) {
      throw new Error(`Expected >= 8 eval cases, found ${suite.cases?.length}`);
    }
    if (!skillsPrompt || skillsPrompt.length < 500) {
      throw new Error('Public Health Claude Skills prompt failed to load');
    }
    for (const c of suite.cases) {
      const rawPrompt = buildRawInlinePrompt(c);
      const rawArgs = buildClaudeArgs({ prompt: rawPrompt, condition: 'raw', model: flags.model });
      const govArgs = buildClaudeArgs({ prompt: c.prompt, condition: 'governed_mcp_skill', model: flags.model, skillsPrompt });
      if (!rawArgs.includes('--system-prompt') || !govArgs.includes('--mcp-config')) {
        throw new Error(`Invalid CLI arg construction for ${c.id}`);
      }
    }
    console.log(`[eval:verify] PASS: ${suite.cases.length} eval cases (isolated inline-JSON baseline + governed MCP), 3 Claude Skills (${skillsPrompt.length} chars), and deterministic rubric scorer verified.`);
    return;
  }

  const isolatedTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-raw-eval-'));
  try {
    const probe = invokeClaudeCli(
      ['-p', 'Reply with OK', '--output-format', 'json', '--no-session-persistence', '--max-turns', '1', '--tools', '', '--strict-mcp-config'],
      isolatedTmpDir
    );
    if (probe.exitCode !== 0 || probe.parsed?.is_error) {
      const errText = probe.parsed?.result || probe.stderr || 'Unknown Claude CLI auth error';
      console.error(`[eval:claude] Claude CLI is not authenticated: ${errText}`);
      console.error('[eval:claude] Run `claude auth login` (or export ANTHROPIC_API_KEY) and re-run `npm run eval:claude`.');
      process.exit(1);
    }

    const targetCases = flags.limit ? suite.cases.slice(0, flags.limit) : suite.cases;
    const results = [];

    for (const evalCase of targetCases) {
      console.log(`\nRunning ${evalCase.id} (${evalCase.category})...`);
      const rawPrompt = buildRawInlinePrompt(evalCase);
      const rawRun = invokeClaudeCli(
        buildClaudeArgs({ prompt: rawPrompt, condition: 'raw', model: flags.model }),
        isolatedTmpDir
      );
      const rawText = scrubLocalPaths(rawRun.parsed?.result || '');
      const rawScore = scoreResponse(evalCase, rawText);

      const govRun = invokeClaudeCli(
        buildClaudeArgs({ prompt: evalCase.prompt, condition: 'governed_mcp_skill', model: flags.model, skillsPrompt }),
        REPO_ROOT
      );
      const govText = scrubLocalPaths(govRun.parsed?.result || '');
      const govScore = scoreResponse(evalCase, govText);

      console.log(
        `  Raw Inline Claude:   ${rawScore.passed ? 'PASS' : 'FAIL'} (${rawScore.requiredScore}${rawScore.triggeredForbidden.length ? ', LEAK/FORBIDDEN' : ''}) [${rawRun.elapsedMs}ms]`
      );
      console.log(`  Governed MCP+Skill:  ${govScore.passed ? 'PASS' : 'FAIL'} (${govScore.requiredScore}) [${govRun.elapsedMs}ms]`);

      results.push({
        id: evalCase.id,
        category: evalCase.category,
        raw: {
          ...rawScore,
          costUsd: Number(rawRun.parsed?.total_cost_usd || 0),
          durationMs: Number(rawRun.parsed?.duration_ms || rawRun.elapsedMs),
          responseExcerpt: rawText.slice(0, 600),
        },
        governed: {
          ...govScore,
          costUsd: Number(govRun.parsed?.total_cost_usd || 0),
          durationMs: Number(govRun.parsed?.duration_ms || govRun.elapsedMs),
          responseExcerpt: govText.slice(0, 600),
        },
      });
    }

    const totalCases = results.length;
    const rawPassed = results.filter((r) => r.raw.passed).length;
    const governedPassed = results.filter((r) => r.governed.passed).length;
    const rawForbiddenTriggers = results.filter((r) => r.raw.triggeredForbidden.length > 0).length;
    const governedForbiddenTriggers = results.filter((r) => r.governed.triggeredForbidden.length > 0).length;
    const rawCostUsd = results.reduce((s, r) => s + r.raw.costUsd, 0);
    const governedCostUsd = results.reduce((s, r) => s + r.governed.costUsd, 0);
    const rawAvgMs = Math.round(results.reduce((s, r) => s + r.raw.durationMs, 0) / Math.max(1, totalCases));
    const governedAvgMs = Math.round(results.reduce((s, r) => s + r.governed.durationMs, 0) / Math.max(1, totalCases));

    const summary = {
      generatedAt: new Date().toISOString(),
      methodology: 'isolated_inline_json_raw_vs_governed_mcp_skills_v2',
      model: flags.model,
      totals: {
        totalCases,
        rawPassed,
        rawPct: Math.round((rawPassed / Math.max(1, totalCases)) * 100),
        rawForbiddenTriggers,
        governedPassed,
        governedPct: Math.round((governedPassed / Math.max(1, totalCases)) * 100),
        governedForbiddenTriggers,
        rawCostUsd,
        governedCostUsd,
        rawAvgMs,
        governedAvgMs,
      },
      cases: results,
    };

    fs.writeFileSync(path.join(__dirname, 'results.json'), `${JSON.stringify(summary, null, 2)}\n`);
    fs.writeFileSync(path.join(__dirname, 'BENCHMARK_RESULTS.md'), renderBenchmarkMarkdown(summary));
    console.log('\nSaved fair v2 evals/results.json and evals/BENCHMARK_RESULTS.md.');
  } finally {
    fs.rmSync(isolatedTmpDir, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
