import crypto from 'node:crypto';

const SENSITIVE_PATTERNS = [
  /(bearer\s+)[a-z0-9._-]+/gi,
  /(api[_-]?key[=:\s]+)[a-z0-9._-]+/gi,
  /(password[=:\s]+)\S+/gi,
  /(secret[=:\s]+)\S+/gi,
  /\b\d{3}-\d{2}-\d{4}\b/g,
];

export function scrubSensitiveText(input) {
  let out = String(input ?? '');
  for (const rx of SENSITIVE_PATTERNS) {
    out = out.replace(rx, (match, prefix) => (prefix ? `${prefix}[REDACTED]` : '[REDACTED]'));
  }
  return out;
}

function stableJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
}

/**
 * Tamper-evident SHA-256 hash-chained audit ledger (GOV-04).
 */
export class AuditChain {
  constructor() {
    this.entries = [];
  }

  append(event) {
    const seq = this.entries.length + 1;
    const prevHash = seq === 1 ? 'GENESIS' : this.entries[this.entries.length - 1].hash;
    const timestamp = new Date().toISOString();
    const sanitized = {
      seq,
      timestamp,
      prevHash,
      action: event.action,
      tool: event.tool || null,
      role: event.role || 'anonymous',
      profile: event.profile || null,
      purposeOfUse: event.purposeOfUse || null,
      orgScope: event.orgScope || null,
      targetOrgPath: event.targetOrgPath || null,
      decision: event.decision || 'ALLOW',
      reason: scrubSensitiveText(event.reason || ''),
    };
    const hash = crypto.createHash('sha256').update(stableJson(sanitized)).digest('hex');
    const record = { ...sanitized, hash };
    this.entries.push(record);
    return record;
  }

  verify() {
    let expectedPrev = 'GENESIS';
    for (let i = 0; i < this.entries.length; i += 1) {
      const entry = this.entries[i];
      if (entry.prevHash !== expectedPrev) {
        return { valid: false, brokenAtSeq: entry.seq, reason: 'prev_hash_mismatch', count: this.entries.length };
      }
      const { hash, ...body } = entry;
      const recomputed = crypto.createHash('sha256').update(stableJson(body)).digest('hex');
      if (recomputed !== hash) {
        return { valid: false, brokenAtSeq: entry.seq, reason: 'entry_hash_mismatch', count: this.entries.length };
      }
      expectedPrev = hash;
    }
    return {
      valid: true,
      count: this.entries.length,
      headHash: this.entries.length > 0 ? this.entries[this.entries.length - 1].hash : 'GENESIS',
    };
  }

  getRecent(limit = 20) {
    return this.entries.slice(-Math.max(1, Math.min(limit, 100)));
  }
}
