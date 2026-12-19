import { createServer } from 'node:http';
import {
  createReadStream, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { RequestError, openRecords, ownerKey } from './records.mjs';
import { report, story } from './summaries.mjs';

const host = '127.0.0.1';
const defaultDir = join(homedir(), '.ride-on-quest');
const play = realpathSync(join(import.meta.dirname, '..', 'play'));
const types = new Map(Object.entries({
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.ttf': 'font/ttf', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webm': 'audio/webm',
}));

function gamePage() {
  const html = readFileSync(join(play, 'renderer', 'index.html'), 'utf8');
  const entry = '<script src="app.js"></script>';
  if (!html.includes(entry)) throw new Error('Cannot find the client entry point. Check the renderer version.');
  // Keep the original checkout untouched. Never load analytics on the private origin.
  return html.replace(/<script[^>]*src="https:\/\/www\.googletagmanager\.com\/[^"]+"[^>]*><\/script>/g, '')
    .replace(entry, '<script src="/local.js"></script>\n' + entry);
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req, limit = 64 * 1024) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'JSON required');
  }
  if (Number(req.headers['content-length']) > limit) throw new RequestError(413, 'body too large');
  let length = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) throw new RequestError(413, 'body too large');
    chunks.push(chunk);
  }
  let body;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* reject below */ }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, 'invalid JSON object');
  return body;
}

async function staticFile(req, res, path, html) {
  if (['/', '/index.html', '/renderer/'].includes(path)) {
    res.writeHead(302, { Location: '/renderer/index.html' });
    return res.end();
  }
  if (path === '/renderer/index.html') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(html);
  }
  if (path === '/local.js') {
    res.setHeader('Content-Type', types.get('.js'));
    return res.end(readFileSync(join(import.meta.dirname, 'local.js')));
  }
  const type = types.get(extname(path));
  if (!type || !/^\/(assets|renderer)\/[A-Za-z0-9_./-]+$/.test(path) || path.includes('/.')) {
    throw new RequestError(404, 'not found');
  }
  const file = realpathSync(join(play, path));
  if (!file.startsWith(play + sep) || !statSync(file).isFile()) throw new RequestError(404, 'not found');
  res.setHeader('Content-Type', type);
  if (req.method === 'HEAD') return res.end();
  await pipeline(createReadStream(file), res);
}

export function localServer({ dir = defaultDir } = {}) {
  const html = gamePage();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const location = realpathSync(dir);
  if (location === play || location.startsWith(play + sep)) throw new Error('Keep private data outside play/');
  const db = openRecords(join(dir, 'records.sqlite'));
  const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");
    try {
      const origin = 'http://' + host + ':' + req.socket.localPort;
      const method = req.method;
      const read = method === 'GET' || method === 'HEAD';
      // Bind the API to this page even if a remote site tries to reach the loopback port.
      if (req.headers.host !== new URL(origin).host || !/^\/(?!\/)/.test(req.url)
        || (req.headers.origin !== undefined && req.headers.origin !== origin)
        || (!read && req.headers.origin !== origin)
        || (req.headers['sec-fetch-site'] === 'cross-site' && req.headers['sec-fetch-mode'] !== 'navigate')) {
        throw new RequestError(403, 'local origin required');
      }
      const { pathname: path, searchParams: q } = new URL(req.url, origin);
      if (read && path === '/health') return json(res, 200, { ok: true, races: true });
      if (read && (path === '/ghosts' || path === '/races')) {
        return json(res, 200, { ghosts: db.ghosts(q, path === '/races') });
      }
      if (method === 'POST' && path === '/ghosts') {
        return json(res, 201, db.addGhost(await readJson(req, 512 * 1024)));
      }
      if (method === 'DELETE' && /^\/ghosts\/[0-9a-f]{24}$/.test(path)) {
        db.deleteGhost(path.slice('/ghosts/'.length), req.headers['x-delete-key']);
        res.writeHead(204);
        return res.end();
      }
      if (path === '/rides') {
        const owner = ownerKey(req.headers['x-owner-key']);
        if (read) return json(res, 200, { rides: db.rides(owner, q.get('from'), q.get('to')) });
        if (method === 'POST') {
          db.saveRide(owner, await readJson(req));
          return json(res, 201, { ok: true });
        }
        if (method === 'DELETE') return json(res, 200, { deleted: db.deleteRides(owner) });
      }
      if (method === 'POST' && (path === '/story' || path === '/report')) {
        const format = path === '/story' ? story : report;
        return json(res, 200, { text: format(await readJson(req)) });
      }
      if (method === 'POST' && path === '/backup') {
        const save = await readJson(req, 30 * 1024 * 1024);
        return json(res, 201, { folder: snapshot(dir, save) });
      }
      if (read) return await staticFile(req, res, path, html);
      throw new RequestError(404, 'not found');
    } catch (e) {
      if (!req.complete) req.resume();
      if (res.headersSent || res.destroyed) return res.destroy();
      if (e instanceof RequestError) return json(res, e.status, { error: e.message });
      if (['ENOENT', 'ENOTDIR'].includes(e.code)) return json(res, 404, { error: 'not found' });
      console.error('Local request failed', e.code || e.name);
      json(res, 500, { error: 'server error' });
    }
  });
  server.on('close', () => db.close());
  return server;
}

// A browser save contains the keys that link its profile to the database.
// Only publish the backup folder once both parts have been written.
function snapshot(dir, save) {
  const data = save.data;
  if (save.format !== 'ride-on-quest-backup' || save.v !== 1 || !Array.isArray(data?.ghosts)
    || !data.ls || typeof data.ls !== 'object' || Array.isArray(data.ls)
    || Object.entries(data.ls).some(([k, v]) => !k.startsWith('rq.') || typeof v !== 'string')) {
    throw new RequestError(422, 'invalid save data');
  }
  const root = join(dir, 'backups');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(join(root, '.pending-'));
  const name = new Date().toISOString().replace(/[:.]/g, '-') + '-' + staging.slice(-6);
  try {
    writeFileSync(join(staging, 'save.json'), JSON.stringify(save), { flag: 'wx', mode: 0o600 });
    backup(dir, join(staging, 'records.sqlite'));
    renameSync(staging, join(root, name));
    return name;
  } catch (e) {
    rmSync(staging, { recursive: true, force: true });
    throw e;
  }
}

export function backup(dir, target) {
  const db = new DatabaseSync(join(dir, 'records.sqlite'), { readOnly: true });
  try {
    db.prepare('VACUUM INTO ?').run(resolve(target));
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  process.umask(0o077);
  const dir = resolve(process.env.RQ_DATA_DIR || defaultDir);
  if (process.argv[2] === '--backup' && process.argv.length === 4) {
    backup(dir, process.argv[3]);
    console.log('Database backup saved to', resolve(process.argv[3]));
  } else if (process.argv.length === 2) {
    const port = Number(process.env.RQ_PORT ?? 8787);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('RQ_PORT must be 1024–65535');
    const server = localServer({ dir });
    server.listen(port, host, () => {
      console.log('Open http://' + host + ':' + port + '/ in Chrome or Edge. Press Ctrl+C to stop.');
      console.log('Database directory', dir);
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close());
  } else {
    throw new Error('Usage: node server.mjs [--backup destination.sqlite]');
  }
}
