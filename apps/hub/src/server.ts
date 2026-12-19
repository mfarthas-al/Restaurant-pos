import { createServer, type Server } from 'node:http';
import { sqliteInfo, type HubDb } from './db';

/**
 * Hub HTTP server, dev mode (plain HTTP on localhost). The real hub API,
 * LAN TLS and the realtime socket arrive in M3 (doc 22).
 */
export function createHubServer(db: HubDb): Server {
  return createServer((req, res) => {
    const send = (status: number, body: unknown, type = 'application/json') => {
      res.writeHead(status, { 'content-type': type });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET' && req.url === '/v1/health') {
      try {
        send(200, { status: 'ok', service: 'branch-hub', mode: 'dev', sqlite: sqliteInfo(db) });
      } catch {
        send(503, { status: 'degraded', service: 'branch-hub' });
      }
      return;
    }
    send(
      404,
      { type: 'about:blank', title: 'Not found', status: 404, detail: `${req.method} ${req.url}` },
      'application/problem+json',
    );
  });
}
