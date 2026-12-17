#!/usr/bin/env node
import http from 'node:http';
import { createPublicHealthMcpServer, SERVER_INFO } from '../src/mcp/server-core.js';

export function createHttpMcpServer(options = {}) {
  const mcp = createPublicHealthMcpServer(options);
  const apiKey = options.apiKey !== undefined ? options.apiKey : (process.env.MCP_EDGE_API_KEY || '');

  const httpServer = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200);
      res.end(
        JSON.stringify({
          status: 'ok',
          service: SERVER_INFO.name,
          version: SERVER_INFO.version,
          syntheticDemoMode: true,
          auditChainEntries: mcp.auditChain.entries.length,
        })
      );
      return;
    }

    if (req.method !== 'POST' || req.url !== '/mcp') {
      res.writeHead(404);
      res.end(JSON.stringify({ error: 'Not found. Use GET /health or POST /mcp.' }));
      return;
    }

    if (apiKey) {
      const provided = req.headers['x-api-key'] || '';
      if (provided !== apiKey) {
        res.writeHead(401);
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized: invalid API key' } }));
        return;
      }
    }

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        res.writeHead(413);
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
      }
    });

    req.on('end', async () => {
      let parsed;
      try {
        parsed = JSON.parse(body);
      } catch {
        res.writeHead(400);
        res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }));
        return;
      }

      const reqContext = {
        role: typeof req.headers['x-operator-role'] === 'string' ? req.headers['x-operator-role'] : undefined,
        profile: typeof req.headers['x-governance-profile'] === 'string' ? req.headers['x-governance-profile'] : undefined,
        orgScope: typeof req.headers['x-org-scope'] === 'string' ? req.headers['x-org-scope'] : undefined,
      };

      const response = await mcp.handleJsonRpc(parsed, reqContext);
      if (response === null) {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(200);
      res.end(JSON.stringify(response));
    });
  });

  return { httpServer, mcp };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 3300);
  const host = process.env.HOST || '127.0.0.1';
  const { httpServer } = createHttpMcpServer();
  httpServer.listen(port, host, () => {
    process.stderr.write(`[fhir-public-health-mcp] HTTP MCP listening on http://${host}:${port}/mcp (synthetic zero-PHI demo mode)\n`);
  });
}
