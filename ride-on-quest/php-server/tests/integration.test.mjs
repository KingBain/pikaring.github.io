// Run only against a disposable HTTPS installation. Exercises the actual browser client.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, test } from 'node:test';
import share from '../../play/renderer/platform/sharecore.js';
import ghost from '../../play/renderer/game/ghost.js';
import race from '../../play/renderer/game/race.js';
import monthly from '../../play/renderer/game/monthly.js';
import facts from '../../play/renderer/game/storyfacts.js';

const { RQ_TEST_URL: base, RQ_TEST_USER: user, RQ_TEST_PASSWORD: password } = process.env;
const secret = () => randomBytes(32).toString('hex');
const samples = Array.from({ length: 301 }, (_, i) => ({
  t: 1770000000000 + i * 1000, p: 135, c: 84, hr: 141, s: 6, d: i * 6,
  rd: 0, rs: i * 6, rdir: 1, k: 'field',
}));
const net = { version: 'test-' + secret().slice(0, 16), byName: new Map([['road', 0]]), roads: [{ name: 'road', len: 1800 }] };
const run = ghost.fromSamples(net, samples, { name: "O'Neil 山", course: 'around', side: 'left' });
const ride = monthly.rideMetrics(samples, { start: new Date(2026, 1, 5).getTime(), kind: 'ride' });
const ym = '2026-02';
const post = body => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('PHP + MySQL integration', { skip: !base && 'Set RQ_TEST_URL for the test installation' }, () => {
  if (!base) return;
  assert.ok(user && password, 'Set RQ_TEST_USER and RQ_TEST_PASSWORD');
  const { origin, protocol } = new URL(base);
  assert.equal(protocol, 'https:');
  assert.equal(share.baseUrl(base), base);
  const authorization = 'Basic ' + Buffer.from(user + ':' + password).toString('base64');
  function request(url, init = {}) {
    assert.ok(url.startsWith(base + '/'));
    return fetch(url, { ...init, redirect: 'error', headers: { authorization, origin, ...init.headers } });
  }
  function client() {
    let keys = {};
    return share.create({ fetch: request, store: { load: () => keys, save: value => { keys = value; } } });
  }

  test('authentication, same-origin checks and restricted file access', async () => {
    const anonymous = await fetch(base + '/health', { redirect: 'manual' });
    assert.ok([401, 403].includes(anonymous.status));
    assert.deepEqual(await (await request(base + '/health')).json(), { ok: true, races: true });
    const headers = { origin: 'https://wrong.example', 'content-type': 'application/json' };
    assert.equal((await request(base + '/health', { headers })).status, 403);
    assert.equal((await request(base + '/ghosts', { ...post({}), headers })).status, 403);
    assert.equal((await fetch(base + '/backup', { ...post({}), headers: { authorization } })).status, 403);
    for (const path of ['private/config.php', 'assets/.hidden.js', 'renderer/.env', 'schema.sql', 'itch/owns']) {
      assert.equal((await request(base + '/' + path)).status, 404, path);
    }
  });

  test('browser client gets private settings before startup', async () => {
    const result = await request(base + '/renderer/index.html');
    assert.match(result.headers.get('content-security-policy'), /connect-src 'self'/);
    const html = await result.text();
    assert.match(html, /src="\.\.\/hosted\.js"><\/script><script src="app\.js"/);
    assert.doesNotMatch(html, /<script[^>]+src="https?:/);
    assert.equal((await request(base + '/hosted.js')).status, 200);
    assert.equal((await request(base + '/renderer/app.js')).status, 200);
  });

  test('the audio player can seek without reloading the whole track', async () => {
    const url = base + '/assets/audio/umioiku.webm';
    const head = await request(url, { method: 'HEAD' });
    const size = Number(head.headers.get('content-length'));
    assert.equal(head.status, 200);
    assert.ok(size > 32);
    const range = value => request(url, { headers: { range: 'bytes=' + value } });
    const clip = await range('8-15');
    assert.equal(clip.status, 206);
    assert.equal(clip.headers.get('content-range'), 'bytes 8-15/' + size);
    assert.equal((await clip.arrayBuffer()).byteLength, 8);
    assert.deepEqual(await (await range('-16')).arrayBuffer(), await (await range((size - 16) + '-')).arrayBuffer());
    assert.equal((await range(size + '-')).status, 416);
  });

  test('ghosts are replayable, filtered and removable only with their key', async t => {
    const rider = client(), viewer = client();
    t.after(() => rider.revokeAll(base));
    const { id } = await rider.upload(base, run);
    assert.deepEqual(await rider.fetchGhosts(base, run), []);
    assert.deepEqual(await viewer.fetchGhosts(base, { ...run, side: 'right' }), []);
    const [row] = await viewer.fetchGhosts(base, run);
    assert.equal(row.id, id);
    assert.equal(row.name, run.name);
    assert.equal(ghost.fromServer(net, row).sec, run.sec);
    assert.equal(row.key, undefined);
    const wrong = await request(base + '/ghosts/' + id, { method: 'DELETE', headers: { 'x-delete-key': 'wrong' } });
    assert.equal(wrong.status, 403);
    assert.deepEqual(await rider.revokeAll(base), { deleted: 1, failed: 0 });
    assert.deepEqual(await viewer.fetchGhosts(base, run), []);
  });

  test('race times match by laps and proximity, apart from normal rides', async t => {
    const rider = client(), viewer = client();
    t.after(() => rider.revokeAll(base));
    const { courseId: course, laps } = race.RACE;
    for (const time of [292.9, 299.5, 255]) assert.ok(await rider.upload(base, race.raceGhost(net, samples, time, laps)));
    const query = { course, laps, net: net.version, near: 300 };
    assert.deepEqual((await viewer.fetchRaces(base, query)).map(g => g.race.time), [299.5, 292.9, 255]);
    assert.deepEqual(await viewer.fetchRaces(base, { ...query, laps: laps + 1 }), []);
    assert.deepEqual(await viewer.fetchGhosts(base, query), []);
  });

  test('mode B stores aggregates once per owner and start time without raw samples', async t => {
    const api = client(), owner = secret(), other = secret();
    t.after(() => api.ridesDelete(base, owner));
    assert.ok(await api.ridesUpload(base, owner, { ...ride, km: 0 }));
    assert.ok(await api.ridesUpload(base, owner, { ...ride, samples }));
    assert.deepEqual(await api.ridesFetch(base, owner, '2026-01', ym), [ride]);
    assert.deepEqual(await api.ridesFetch(base, owner, '2026-03', '2026-04'), []);
    assert.deepEqual(await api.ridesFetch(base, other, ym, ym), []);
    assert.equal(await api.ridesDelete(base, other), 0);
    assert.equal(await api.ridesDelete(base, owner), 1);
    assert.deepEqual(await api.ridesFetch(base, owner, ym, ym), []);
  });

  test('adventure logs and monthly reports in English and Japanese', async () => {
    const api = client();
    for (const lang of ['en', 'ja']) {
      const story = facts.collect({ lang, kind: 'quest', min: 40, km: 17.5, stars: 2, wins: 1, gain: 135 });
      assert.match(await api.writeStory(base, story), lang === 'ja' ? /星 2/ : /Stars earned 2/);
      const report = await api.writeReport(base, monthly.reportFacts([ride], { lang, ym }));
      assert.match(report, lang === 'ja' ? /1回/ : /Rides 1/);
    }
  });

  test('malformed, oversized and unsupported requests fail', async () => {
    assert.equal((await request(base + '/ghosts', post({ ...run, pts: [[1, 0, 0], [0, 0, 0]] }))).status, 422);
    assert.equal((await request(base + '/ghosts', post({ ...run, side: 'up' }))).status, 422);
    assert.equal((await request(base + '/rides')).status, 401);
    assert.equal((await request(base + '/rides?from=2026-13&to=2027-01', { headers: { 'x-owner-key': secret() } })).status, 422);
    assert.equal((await request(base + '/story', post({ large: 'x'.repeat(70000) }))).status, 413);
    assert.equal((await request(base + '/report', { ...post({}), body: '{' })).status, 400);
    assert.equal((await request(base + '/story', { method: 'POST', body: 'bad' })).status, 415);
    assert.equal((await request(base + '/backup')).status, 405);
  });

  test('the SQL snapshot includes both tables, without the raw owner key', async t => {
    const api = client(), owner = secret();
    t.after(() => api.ridesDelete(base, owner));
    t.after(() => api.revokeAll(base));
    const { id } = await api.upload(base, run);
    assert.ok(await api.ridesUpload(base, owner, ride));
    const result = await request(base + '/backup', post({}));
    assert.equal(result.status, 200);
    const sql = await result.text();
    for (const table of ['rq_ghosts', 'rq_rides']) {
      assert.ok(sql.includes('CREATE TABLE ' + table));
      assert.ok(sql.includes('INSERT INTO ' + table));
    }
    assert.ok(sql.includes(Buffer.from(id).toString('hex')));
    assert.ok(!sql.includes(owner) && !sql.includes(Buffer.from(owner).toString('hex')));
    assert.ok(sql.endsWith('COMMIT;\n-- End of ride backup\n'));
  });
});
