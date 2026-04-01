#!/usr/bin/env node
/**
 * Simplified broker daemon without database dependency
 * Uses in-memory storage for testing purposes
 */

import { createServer, IncomingMessage, ServerResponse } from 'http';
import { URL } from 'url';

const PORT = parseInt(process.env.CLAUDE_PEERS_PORT ?? "7899", 10);

// In-memory storage
const peers = new Map<string, any>();
const messages = new Map<string, any[]>();

// Generate unique ID
function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '', `http://localhost:${PORT}`);

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  let body = '';
  req.on('data', chunk => body += chunk);
  req.on('end', async () => {
    try {
      const data = JSON.parse(body);

      if (url.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok' }));
        return;
      }

      if (url.pathname === '/register') {
        const id = generateId();
        const peer = {
          id,
          pid: data.pid,
          cwd: data.cwd,
          git_root: data.git_root,
          tty: data.tty,
          summary: data.summary || '',
          registered_at: new Date().toISOString(),
          last_seen: new Date().toISOString()
        };
        peers.set(id, peer);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id }));
        return;
      }

      if (url.pathname === '/heartbeat') {
        const peer = peers.get(data.id);
        if (peer) {
          peer.last_seen = new Date().toISOString();
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (url.pathname === '/set-summary') {
        const peer = peers.get(data.id);
        if (peer) {
          peer.summary = data.summary;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (url.pathname === '/list-peers') {
        let result = Array.from(peers.values());

        if (data.scope === 'directory') {
          result = result.filter((p: any) => p.cwd === data.cwd);
        } else if (data.scope === 'repo') {
          result = result.filter((p: any) => p.git_root === data.git_root);
        }

        if (data.exclude_id) {
          result = result.filter((p: any) => p.id !== data.exclude_id);
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
        return;
      }

      if (url.pathname === '/send-message') {
        const target = peers.get(data.to_id);
        if (!target) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'Peer not found' }));
          return;
        }

        const msgId = generateId();
        const msg = {
          id: msgId,
          from_id: data.from_id,
          to_id: data.to_id,
          text: data.text,
          sent_at: new Date().toISOString(),
          delivered: false
        };

        if (!messages.has(data.to_id)) {
          messages.set(data.to_id, []);
        }
        messages.get(data.to_id)!.push(msg);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      if (url.pathname === '/poll-messages') {
        const peerMsgs = messages.get(data.id) || [];
        messages.set(data.id, []);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ messages: peerMsgs }));
        return;
      }

      if (url.pathname === '/unregister') {
        peers.delete(data.id);
        messages.delete(data.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      console.error('Error:', err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  });
}

const server = createServer(handleRequest);
server.listen(PORT, '127.0.0.1', () => {
  console.error(`[broker] Listening on http://127.0.0.1:${PORT}`);
});

// Cleanup on exit
process.on('SIGINT', () => {
  server.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  server.close();
  process.exit(0);
});