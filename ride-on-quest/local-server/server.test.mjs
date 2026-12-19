import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import { backup, localServer } from './server.mjs';
import share from '../play/renderer/platform/sharecore.js';
import saves from '../play/renderer/platform/backup.js';
import ghost from '../play/renderer/game/ghost.js';
import roadnet from '../play/renderer/game/roadnet.js';
import race from '../play/renderer/game/race.js';
import monthly from '../play/renderer/game/monthly.js';
import facts from '../play/renderer/game/storyfacts.js';

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'rq-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function start(t, dir = temp(t)) {
  const server = localServer({ dir });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  async function close() {
    if (!server.listening) return;
    server.close();
    await once(server, 'close');
  }
  t.after(close);
  const request = (url, init = {}) => fetch(new URL(url, base), {
    ...init, headers: { origin: base, ...init.headers },
  });
  function client() {
    let keys = {};
    return share.create({ fetch: request, store: { load: () => keys, save: data => { keys = data; } } });
  }
  return { base, request, client, close };
}

const samples = Array.from({ length: 301 }, (_, i) => ({
  t: 1770000000000 + i * 1000, p: 135, c: 84, hr: 141, s: 6, d: i * 6,
  rd: 0, rs: i * 6, rdir: 1, k: 'field',
}));
const net = { version: 'test-net', byName: new Map([['road', 0]]), roads: [{ name: 'road', len: 1800 }] };
const run = ghost.fromSamples(net, samples, { name: 'Rider', course: 'around', side: 'left' });
const owner = 'a'.repeat(64);
const ym = '2026-02';
const ride = monthly.rideMetrics(samples, { start: new Date(2026, 1, 5).getTime(), kind: 'ride' });
const post = body => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('fork client can publish, exclude its own ghosts, filter by direction and revoke', async t => {
  const { base, client, request } = await start(t);
  const a = client(), b = client();
  const query = { course: run.course, net: run.net, side: 'left' };
  const { id } = await a.upload(base, run);
  assert.deepEqual(await a.fetchGhosts(base, query), []);
  assert.deepEqual(await b.fetchGhosts(base, { ...query, side: 'right' }), []);
  assert.deepEqual(await b.fetchGhosts(base, { ...query, net: 'other' }), []);
  const [row] = await b.fetchGhosts(base, query);
  assert.equal(row.id, id);
  assert.equal(ghost.fromServer(net, row).sec, run.sec);
  assert.equal(row.key, undefined);
  assert.equal((await request('/ghosts/' + id, { method: 'DELETE', headers: { 'x-delete-key': 'wrong' } })).status, 403);
  assert.deepEqual(await a.revokeAll(base), { deleted: 1, failed: 0 });
  assert.deepEqual(await b.fetchGhosts(base, query), []);
});

test('race times sort by proximity and remain separate from casual rides', async t => {
  const { base, client } = await start(t);
  const rider = client(), viewer = client();
  const { courseId: course, laps } = race.RACE;
  for (const time of [292.9, 299.5, 255]) {
    const g = race.raceGhost(net, samples, time, laps);
    assert.ok(await rider.upload(base, g));
  }
  const q = { course, laps, net: net.version, near: 300 };
  assert.deepEqual((await viewer.fetchRaces(base, q)).map(g => g.race.time), [299.5, 292.9, 255]);
  assert.deepEqual(await viewer.fetchRaces(base, { ...q, laps: laps + 1 }), []);
  assert.deepEqual(await viewer.fetchGhosts(base, q), []);
});

test('server-mode rides survive restart, upsert by start, filter by month and isolate owners', async t => {
  const dir = temp(t);
  const first = await start(t, dir);
  const a = first.client();
  assert.equal(await a.ridesUpload(first.base, owner, ride), true);
  assert.equal(await a.ridesUpload(first.base, owner, { ...ride, samples }), true);
  await first.close();
  const { client, base } = await start(t, dir);
  const b = client();
  assert.deepEqual(await b.ridesFetch(base, owner, '2026-01', ym), [ride]);
  assert.deepEqual(await b.ridesFetch(base, owner, '2025-12', '2026-01'), []);
  assert.deepEqual(await b.ridesFetch(base, 'b'.repeat(64), ym, ym), []);
  assert.equal(await b.ridesDelete(base, 'b'.repeat(64)), 0);
  assert.equal(await b.ridesDelete(base, owner), 1);
  assert.deepEqual(await b.ridesFetch(base, owner, ym, ym), []);
});

test('snapshot restores a consistent database while the original stays live', async t => {
  const dir = temp(t);
  const { client, base } = await start(t, dir);
  const a = client();
  await a.upload(base, run);
  await a.ridesUpload(base, owner, ride);
  const other = join(dir, 'restore');
  mkdirSync(other);
  const target = join(other, 'records.sqlite');
  backup(dir, target);
  assert.throws(() => backup(dir, target));
  await a.revokeAll(base);
  await a.ridesDelete(base, owner);
  const restored = await start(t, other);
  const b = restored.client();
  assert.deepEqual(await b.ridesFetch(restored.base, owner, ym, ym), [ride]);
  assert.equal((await b.fetchGhosts(restored.base, run)).length, 1);
  assert.ok(!readFileSync(target).includes(owner));
});

test('adventure logs and reports use the actual client data formats in both languages', async t => {
  const { client, base } = await start(t);
  const api = client();
  for (const lang of ['ja', 'en']) {
    const story = facts.collect({ lang, kind: 'quest', min: 40, km: 17.5, stars: 2, wins: 1, gain: 135 });
    const log = await api.writeStory(base, story);
    assert.match(log, /17\.5 km/);
    assert.match(log, lang === 'ja' ? /星 2/ : /Stars earned 2/);
    const report = await api.writeReport(base, monthly.reportFacts([ride], { lang, ym }));
    assert.match(report, /2026-02/);
    assert.match(report, lang === 'ja' ? /1回/ : /Rides 1/);
    assert.match(await api.writeReport(base, monthly.reportFacts([ride], { lang, ym: '2026-03' })), /2026-02/);
  }
});

test('reject invalid input, large requests, cross-site reads and writes, and private file paths', async t => {
  const { request, base } = await start(t);
  assert.equal((await request('/rides')).status, 401);
  assert.equal((await request('/rides?from=2026-13&to=2027-01', { headers: { 'x-owner-key': owner } })).status, 422);
  assert.equal((await request('/ghosts', post({ ...run, pts: [[1, 1, 0], [0, 0, 0]] }))).status, 422);
  assert.equal((await request('/ghosts', post({ ...run, side: 'up' }))).status, 422);
  assert.equal((await request('/story', post({ extra: 'x'.repeat(70000) }))).status, 413);
  assert.equal((await request('/report', { ...post({}), body: '{' })).status, 400);
  assert.equal((await request('/story', { method: 'POST', body: 'bad' })).status, 415);
  assert.equal((await fetch(base + '/ghosts', post(run))).status, 403);
  const headers = { origin: 'https://example.org', 'content-type': 'application/json' };
  assert.equal((await request('/ghosts', { ...post(run), headers })).status, 403);
  assert.equal((await request('/health', { headers })).status, 403);
  for (const path of ['/records.sqlite', '/server.mjs', '/.git/config', '/assets/%2e%2e%2fserver.mjs', '/renderer/.env.js', '/itch/owns']) {
    assert.equal((await request(path)).status, 404, path);
  }
});

test('all initial scripts and styles load locally, with the private config before app startup', async t => {
  const { request, base } = await start(t);
  const page = await request('/');
  assert.equal(page.url, base + '/renderer/index.html');
  assert.match(page.headers.get('content-security-policy'), /connect-src 'self'/);
  const html = await page.text();
  const sources = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/g)].map(m => m[1]);
  assert.ok(sources.indexOf('/local.js') > sources.indexOf('game/sharecfg.js'));
  assert.ok(sources.indexOf('/local.js') < sources.indexOf('app.js'));
  for (const src of sources) {
    const url = new URL(src, page.url);
    assert.equal(url.origin, base, src);
    const response = await request(url);
    assert.equal(response.status, 200, src);
    const body = await response.text();
    assert.ok(body.length > 0);
    if (src.endsWith('.js')) new Script(body, { filename: src });
  }
});

test('a five-lap simulation on the checkout map round-trips through the API', async t => {
  const { request, base, client } = await start(t);
  const window = {};
  const source = await (await request('/assets/map/map-data.js')).text();
  new Script(source).runInNewContext({ window });
  const { roads, island, places, courses } = window.RQ.mapData;
  const map = roadnet.build(roads, island, places);
  const { courseId, laps } = race.RACE;
  const course = courses.find(c => c.id === courseId);
  const result = race.runner(map, course, laps, () => 190);
  assert.ok(result.time > 0);
  assert.ok(await client().upload(base, result.ghost));
  const [saved] = await client().fetchRaces(base, { net: map.version, course: courseId, near: result.time, laps });
  const imported = ghost.fromServer(map, saved);
  assert.equal(imported.race.time, result.time);
  const pos = ghost.positionAt(map, imported, result.time / 2);
  assert.ok(Number.isFinite(pos.lat) && Number.isFinite(pos.lon));
});

test('existing browser FIT encoder still produces a valid activity offline', async t => {
  const { request } = await start(t);
  const ctx = createContext({ window: {}, TextEncoder });
  for (const script of ['game/training.js', 'vendor/fit-encoder.js', 'platform/fitfile.js']) {
    new Script(await (await request('/renderer/' + script)).text()).runInContext(ctx);
  }
  const fit = ctx.window.RQ.fitFile;
  const bytes = await fit.buildActivityFit({ samples, ftp: 200, name: 'Test ride' });
  assert.equal(Buffer.from(bytes.slice(8, 12)).toString(), '.FIT');
  assert.equal(fit.crc16(bytes), 0);
});

async function loadSettings({ request, base }) {
  let controls;
  const field = { addEventListener() {}, removeAttribute() {}, after(...nodes) { controls = nodes; } };
  const document = { querySelector: () => field, createElement: () => ({ setAttribute() {} }) };
  const ctx = createContext({ window: {}, document, location: { origin: base }, fetch: request });
  for (const script of ['/renderer/i18n/i18n.js', '/renderer/game/sharecfg.js', '/local.js']) {
    new Script(await (await request(script)).text()).runInContext(ctx);
  }
  return { window: ctx.window, controls };
}

test('imported saves use the local origin and respect blank URLs and disabled auto-sharing', async t => {
  const { request, base } = await start(t);
  const { window } = await loadSettings({ request, base });
  const cfg = window.RQ.shareCfg;
  assert.equal(cfg.DEFAULT_URL, base);
  for (const url of ['https://example.org', '', 'http://127.0.0.1:9090']) {
    const settings = { shareAuto: false, shareUrl: url, shareDefaultApplied: true };
    const exported = saves.build({ ls: { 'rq.settings': JSON.stringify(settings), 'rq.ftp': '205' } });
    const { ls } = saves.parse(saves.toText(exported));
    const imported = JSON.parse(ls['rq.settings']);
    cfg.migrate(imported);
    assert.equal(imported.shareUrl, url === '' ? '' : base);
    assert.equal(imported.shareAuto, false);
    assert.equal(ls['rq.ftp'], '205');
    assert.equal(cfg.migrate(imported), false);
  }
});

test('the backup button saves an importable profile and matching database outside the served folders', async t => {
  const dir = temp(t);
  const api = await start(t, dir);
  const { window, controls: [button, note] } = await loadSettings(api);
  const entries = { 'rq.reportOwner': owner, 'rq.ftp': '205', 'rq.itch': 'excluded', unrelated: 'excluded' };
  window.localStorage = {
    length: Object.keys(entries).length, key: i => Object.keys(entries)[i], getItem: k => entries[k],
  };
  window.RQ.backup = saves;
  window.RQ.platform = { kind: 'web', backupGet: async () => ({ ghosts: [run], shareKeys: {} }) };
  assert.equal((await api.request('/backup', post({}))).status, 422);
  assert.ok(await api.client().ridesUpload(api.base, owner, ride));
  await button.onclick();
  assert.equal(button.disabled, false);
  const [folder] = readdirSync(join(dir, 'backups'));
  assert.ok(note.textContent.includes(folder));
  const snapshot = join(dir, 'backups', folder);
  const profile = saves.parse(readFileSync(join(snapshot, 'save.json'), 'utf8'));
  assert.deepEqual(profile.ls, { 'rq.reportOwner': owner, 'rq.ftp': '205' });
  assert.equal(profile.ghosts.length, 1);
  assert.equal((await api.request('/backups/' + folder + '/save.json')).status, 404);
  const restored = await start(t, snapshot);
  assert.deepEqual(await restored.client().ridesFetch(restored.base, profile.ls['rq.reportOwner'], ym, ym), [ride]);
});
