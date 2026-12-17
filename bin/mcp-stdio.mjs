#!/usr/bin/env node
import readline from 'node:readline';
import { createPublicHealthMcpServer } from '../src/mcp/server-core.js';

const server = createPublicHealthMcpServer();

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } })}\n`);
    return;
  }

  const response = await server.handleJsonRpc(parsed);
  if (response !== null) {
    process.stdout.write(`${JSON.stringify(response)}\n`);
  }
});

rl.on('close', () => {
  process.exit(0);
});
