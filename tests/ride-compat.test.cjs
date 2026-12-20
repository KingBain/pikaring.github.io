// Run with node --test tests/ride-compat.test.cjs from the repository root.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const vm = require('node:vm');

const site = resolve(__dirname, '../ride-on-quest');
const renderer = resolve(site, 'play/renderer');
const moduleAt = path => require(resolve(renderer, path));
const course = moduleAt('game/course.js');
const battle = moduleAt('game/battle.js');
const progress = moduleAt('game/progress.js');
const saveMap = moduleAt('game/save-map.js');
const roads = moduleAt('game/roadnet.js');
const ride = moduleAt('game/ride.js');
const protocol = moduleAt('trainer/protocol.js');

// Browser-only scripts get a fresh window. No access to a rider's browser profile.
function browserScript(path, globals = {}) {
  const window = globals.window ?? { RQ: {} };
  const filename = resolve(renderer, path);
  vm.runInNewContext(readFileSync(filename, 'utf8'), { window, ...globals }, { filename });
  return window.RQ;
}

test('landing PIN rejects invalid input and forwards the route only after four correct digits', () => {
  const html = readFileSync(resolve(site, 'index.html'), 'utf8');
  assert.match(html, /<form[^>]*id="play"/);
  assert.match(html, /<input[^>]*id="pin"[^>]*maxlength="4"/);
  assert.match(html, /id="error"/);
  const script = html.match(/<script[^>]*src="([^"]*pin\.js)"/)[1];
  const events = {};
  const form = {
    id: 'play',
    addEventListener(name, handler) { events[name] = handler; },
    requestSubmit() { events.submit({ preventDefault() {} }); },
  };
  const pin = {
    form, addEventListener: form.addEventListener,
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; },
    focus() {},
  };
  const error = {};
  const visits = [];
  const base = 'https://example.invalid/ride-on-quest/';
  const location = { search: '?lang=en', hash: '#ride', assign: url => visits.push(url) };
  browserScript(resolve(site, script), {
    URL, location,
    document: {
      currentScript: { src: new URL(script, base).href },
      documentElement: { lang: 'en' },
      querySelector: key => ({ '#pin': pin, '#error': error })[key],
    },
  });
  pin.value = '0000';
  events.input();
  assert.equal(pin['aria-invalid'], 'true');
  assert.ok(error.textContent);
  assert.equal(pin.value, '');
  pin.value = '45x6';
  events.input();
  assert.equal(pin.value, '456');
  form.requestSubmit();
  assert.deepEqual(visits, []);
  pin.value += '7';
  events.input();
  assert.equal(pin['aria-invalid'], undefined);
  assert.deepEqual(visits, [base + 'play/renderer/game.html?lang=en#ride']);
  assert.ok(readFileSync(resolve(renderer, 'game.html')).length);
  location.hash = '#montreal';
  pin.value = '4567';
  events.input();
  assert.equal(visits[1], base + 'play/montreal/');
});

const map = browserScript('../assets/map/map-data.js').mapData;
const net = roads.build(map.roads, map.island, map.places);
const resume = moduleAt('game/resume.js').forMap(saveMap.create(map, net, roads));

test('every shipped course starts and moves in both directions', () => {
  assert.ok(map.courses.length > 0);
  for (const c of map.courses) {
    for (const side of ['left', 'right']) {
      const start = roads.courseStart(net, c, side);
      const plan = roads.coursePlan(net, c, side);
      assert.equal(plan.seq.length, c.roads.length);
      assert.deepEqual(plan.seq[0], { road: start.road, dir: start.dir });
      const rider = ride.createRide({ net, start, plan });
      ride.step(rider, 1, 5);
      assert.equal(rider.ridden, 5);
      const point = ride.info(rider);
      assert.ok([point.lat, point.lon, point.grade].every(Number.isFinite), c.id + ' ' + side);
    }
  }
});

test('FTMS cadence and watts decode correctly and stopped pedals contribute no power', () => {
  // Flags for cadence and power, 25.00 km/h, 170 half-RPM, 200 W.
  const bytes = Uint8Array.of(0x44, 0, 0xc4, 9, 170, 0, 200, 0);
  const sample = protocol.parseIBD(new DataView(bytes.buffer));
  assert.deepEqual(sample, { speed: 25, cad: 85, power: 200 });
  assert.equal(protocol.pedalPower(sample.power, sample.cad), 200);
  assert.equal(protocol.pedalPower(sample.power, 0), 0);
});

test('trainer simulator switches between grade and ERG and clears stale load', () => {
  let now = 100;
  const { trainer } = browserScript('trainer/trainer.js', {
    window: { RQ: { protocol } }, performance: { now: () => now },
  });
  trainer.startSim();
  const state = trainer.state;
  Object.assign(state.sim, { power: 180, cad: 80 });
  trainer.tick(now);
  assert.deepEqual([state.src, state.power, state.cad], ['sim', 180, 80]);
  trainer.setGrade(0.05);
  assert.deepEqual([state.grade, state.erg], [0.05, null]);
  trainer.setTargetPower(150);
  assert.deepEqual([state.grade, state.erg], [0, 150]);
  now += 60000;
  trainer.tick(now);
  assert.deepEqual([state.grade, state.erg], [0, null]);
});

const rng = () => 0.45;
const newQuest = () => course.createRun({ heroId: 'warrior', minutes: 15, rng });

test('a field leads to a battle and the result advances the workout once', () => {
  const run = newQuest();
  assert.equal(run.seg.type, 'field');
  course.skipField(run);
  assert.equal(run.seg.type, 'battle');
  const before = course.progressOf(run);
  const b = battle.createBattle(course.battleSetup(run));
  let sec = 0;
  while (b.phase !== 'end' && sec < 900) {
    battle.step(b, 0.25, { power: 200, cad: 85 });
    sec += 0.25;
  }
  assert.equal(b.phase, 'end');
  assert.equal(b.wins + b.fled, b.foes.length);
  course.finishBattle(run, { ...b, sec });
  assert.equal(run.stats.battles.length, 1);
  assert.equal(run.stats.battleSec, sec);
  assert.equal(run.stats.stars, b.stars);
  assert.equal(run.seg.type, 'field');
  assert.equal(course.progressOf(run).setNo, before.setNo + 1);
});

test('level boundary awards FTP once and negative gains cannot remove XP', () => {
  assert.deepEqual(progress.addXp(299, 1), { xp: 300, level: 2, from: 1, ups: 1, ftpUp: 5 });
  assert.deepEqual(progress.addXp(300, -1), { xp: 300, level: 2, from: 2, ups: 0, ftpUp: 0 });
});

function memoryStorage() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key: i => Array.from(data.keys())[i] ?? null,
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: k => data.delete(k),
  };
}

const t0 = Date.UTC(2025, 0, 1);
function snapshot(count = 35) {
  const run = newQuest();
  const c = map.courses[0];
  const start = roads.courseStart(net, c, 'left');
  const rider = ride.createRide({ net, start, plan: roads.coursePlan(net, c, 'left') });
  const samples = Array.from({ length: count }, (_, i) => {
    ride.step(rider, 1, 5);
    const p = ride.info(rider);
    return {
      t: t0 + i * 1000, p: 180, c: 85, hr: null, s: 5, d: rider.ridden, k: 'field',
      lat: p.lat, lon: p.lon, alt: p.ele, rd: p.road, rs: p.s, rdir: p.dir,
    };
  });
  return {
    at: t0 + count * 1000, kind: 'quest', heroId: run.heroId, run,
    pos: { road: rider.road, s: rider.s, dir: rider.dir },
    ghost: { course: c.id, side: 'left' },
    rec: { t0, date: new Date(t0), samples, dist: rider.ridden, sim: true, pauseMs: 0 },
  };
}

test('a reload restores position, workout and samples across a chunk boundary', () => {
  const storage = memoryStorage();
  const original = snapshot(resume.CHUNK + 1);
  course.skipField(original.run);
  course.finishBattle(original.run, { sec: 100, stars: 2 });
  course.skipField(original.run);
  const before = course.progressOf(original.run);
  assert.equal(resume.save(storage, original), true);
  const saved = resume.load(storage, original.at + 5000);
  assert.ok(resume.worthAsking(saved));
  assert.ok(resume.canContinue(saved));
  assert.deepEqual(saved.rec.samples, original.rec.samples);
  assert.deepEqual(saved.ghost, original.ghost);
  assert.equal(saved.rec.dist, original.rec.dist);
  assert.equal(resume.bridgeGap(saved.rec, original.at + 5000).pauseMs, 5000);
  const restarted = ride.createRide({ net, start: saved.pos });
  const { road, s, dir } = ride.info(restarted);
  assert.deepEqual({ road, s, dir }, original.pos);
  const restored = resume.unpackRun(saved.run, { rng });
  assert.equal(restored.heroId, original.heroId);
  assert.deepEqual(course.progressOf(restored), before);
  assert.equal(restored.stats.stars, 2);
  assert.equal(restored.stats.battles.length, 1);
  assert.equal(restored.seg.type, 'battle');
  assert.equal(battle.createBattle(course.battleSetup(restored)).phase, 'intro');
});

test('short, expired and malformed snapshots are excluded from the resume prompt', () => {
  const storage = memoryStorage();
  const short = snapshot(29);
  assert.ok(resume.save(storage, short));
  assert.equal(resume.worthAsking(resume.load(storage, short.at)), false);
  const valid = snapshot(30);
  assert.ok(resume.save(storage, valid));
  assert.ok(resume.worthAsking(resume.load(storage, valid.at)));
  assert.equal(resume.load(storage, valid.at + 24 * 3600 * 1000), null);
  storage.setItem(resume.KEY + '.c' + JSON.parse(storage.getItem(resume.KEY)).slot + '0', '{');
  assert.equal(resume.load(storage, valid.at), null);
  storage.setItem(resume.KEY, '{');
  assert.equal(resume.load(storage, valid.at), null);
});

test('failed exports preserve recovery and only a matching success clears the ride', async () => {
  const storage = memoryStorage();
  const original = snapshot();
  assert.ok(resume.save(storage, original));
  const failed = await resume.saveThenClear(storage, t0, async () => { throw Error('synthetic failure'); });
  assert.equal(failed.ok, false);
  assert.deepEqual(resume.load(storage, original.at).pos, original.pos);
  await resume.saveThenClear(storage, t0 - 1, async () => true);
  assert.ok(resume.load(storage, original.at));
  const success = await resume.saveThenClear(storage, t0, async () => true);
  assert.equal(success.ok, true);
  assert.equal(storage.length, 0);
});

// Captured with the unmodified v1 writer at 999fd3c using snapshot(30).
const legacySave = require('./fixtures/resume-v1.json');
const sampleMap = require('./fixtures/montreal-mini.json');
const now = legacySave['rq.resume'].at + 1000;
function oldStorage() {
  const storage = memoryStorage();
  for (const [key, value] of Object.entries(legacySave)) storage.setItem(key, JSON.stringify(value));
  return storage;
}

function montreal({ reverse = false, revision = 'synthetic-1' } = {}) {
  const data = structuredClone(sampleMap);
  data.revision = revision;
  // The current road builder indexes names. Use stable keys for that adapter.
  for (const edge of data.roads.edges) edge.name = edge.id;
  if (reverse) data.roads.edges.reverse();
  const network = roads.build(data.roads, data.island, data.places);
  const context = saveMap.create(data, network, roads);
  const spawn = roads.courseStart(network, data.courses[0], 'right');
  return { context, spawn, loader: moduleAt('game/resume.js').forMap(context) };
}

test('v1 on the original network preserves position and upgrades on the next save', () => {
  const store = oldStorage();
  const old = resume.load(store, now);
  assert.deepEqual(old, resume.load(store, now));
  assert.deepEqual(old.pos, { road: 0, s: 150, dir: 1 });
  assert.equal(old.rec.samples.at(-1).rd, 0);
  assert.equal(JSON.parse(store.getItem(resume.KEY)).v, 1);
  assert.ok(resume.save(store, old));
  const header = JSON.parse(store.getItem(resume.KEY));
  assert.equal(header.v, 2);
  assert.equal(header.pos.roadId, map.roads.edges[0].name);
  assert.equal(header.pos.road, undefined);
  assert.equal(store.getItem('rq.resume.c0'), null);
  const current = resume.load(store, now);
  assert.deepEqual(current, resume.load(store, now));
  assert.deepEqual(current.pos, old.pos);
  assert.deepEqual(current.rec.samples, old.rec.samples);
  assert.deepEqual(current.run, old.run);
});

test('legacy quest on Montréal resets once without attributing old samples to new streets', () => {
  const store = oldStorage();
  const { spawn, loader } = montreal();
  const first = loader.load(store, now);
  assert.deepEqual(first, loader.load(store, now));
  assert.equal(first.positionReset, true);
  assert.deepEqual(first.pos, spawn);
  assert.equal(first.outing.course, 'port-loop');
  assert.deepEqual(first.ghost, { course: 'port-loop', side: 'right' });
  assert.equal(first.rec.ghostFrom, 30);
  assert.equal(first.rec.dist, 150);
  assert.ok(first.rec.samples.every(s => s.rd == null));
  assert.equal(first.rec.samples[0].lat, legacySave['rq.resume.c0'].lat[0]);
  assert.deepEqual(first.run, legacySave['rq.resume'].run);
  assert.ok(loader.canContinue(first));
  assert.ok(loader.save(store, first));
  const after = loader.load(store, now);
  assert.deepEqual(after, loader.load(store, now));
  assert.equal(after.positionReset, undefined);
  assert.deepEqual(after.pos, spawn);
  assert.deepEqual(after.run, first.run);
  assert.ok(after.rec.samples.every(s => s.rd == null));
});

test('stable IDs survive road reordering while a new revision resets the route', () => {
  const store = oldStorage();
  const { loader } = montreal();
  const snap = loader.load(store, now);
  snap.pos = { road: 0, s: 42, dir: -1 };
  Object.assign(snap.rec.samples[0], { rd: 0, rs: 42, rdir: -1 });
  assert.ok(loader.save(store, snap));
  const reordered = montreal({ reverse: true }).loader.load(store, now);
  assert.deepEqual(reordered.pos, { road: 2, s: 42, dir: -1 });
  assert.equal(reordered.rec.samples[0].rd, 2);
  const updated = montreal({ revision: 'synthetic-2' });
  const changed = updated.loader.load(store, now);
  assert.equal(changed.positionReset, true);
  assert.deepEqual(changed.pos, updated.spawn);
  assert.equal(changed.rec.samples[0].rd, undefined);
});

test('invalid road offsets and missing stable IDs cannot redirect a saved quest', () => {
  const { loader, spawn } = montreal();
  for (const patch of [{ roadId: 'absent' }, { dir: 0 }, { s: -1 }, { s: 1e9 }]) {
    const store = oldStorage();
    assert.ok(loader.save(store, loader.load(store, now)));
    const header = JSON.parse(store.getItem(resume.KEY));
    Object.assign(header.pos, patch);
    store.setItem(resume.KEY, JSON.stringify(header));
    const saved = loader.load(store, now);
    assert.deepEqual(saved, loader.load(store, now));
    assert.deepEqual(saved.pos, spawn);
    assert.equal(saved.positionReset, true);
    assert.deepEqual(saved.run, header.run);
  }
});

test('broken headers and chunks stay untouched across repeated reads', () => {
  const { loader } = montreal();
  for (const [key, bad] of [
    ['rq.resume', '{'], ['rq.resume.c0', '{}'],
    ['rq.resume', JSON.stringify({ ...legacySave['rq.resume'], v: 99 })],
    ['rq.resume', JSON.stringify({ ...legacySave['rq.resume'], run: {} })],
  ]) {
    const store = oldStorage();
    store.setItem(key, bad);
    for (let i = 0; i < 2; i++) {
      assert.equal(loader.load(store, now), null);
      assert.equal(store.getItem(key), bad);
      assert.equal(store.length, 2);
    }
  }
});

test('a failed header commit keeps the old chunks readable for retry', () => {
  const store = oldStorage();
  const { loader } = montreal();
  const snap = loader.load(store, now);
  const write = store.setItem;
  const writer = {};
  store.setItem = (key, text) => {
    if (key === resume.KEY) throw Error('storage full');
    write(key, text);
  };
  assert.equal(loader.save(store, snap, writer), false);
  assert.deepEqual(resume.load(store, now).pos, legacySave['rq.resume'].pos);
  assert.deepEqual(loader.load(store, now), snap);
  store.setItem = write;
  assert.ok(loader.save(store, snap, writer));
  assert.deepEqual(loader.load(store, now).run, snap.run);
});

test('backup restore preserves rider progress and scopes only map-specific settings and badges', () => {
  const backup = moduleAt('platform/backup.js');
  const store = oldStorage();
  const { context, loader } = montreal();
  const profile = {
    'rq.heroes': { warrior: { level: 4, min: 22 } },
    'rq.player': { xp: 925 },
    'rq.ftp': [{ ftp: 205 }],
    'rq.records': [{ km: 18, min: 40 }],
    'rq.settings': { courseId: 'around', ftp: 205, minutes: 45, units: 'metric' },
    'rq.badges': { got: { island: '2025-01-01' }, c: { stars: 10, roads: [0, 1] } },
  };
  const ls = Object.fromEntries(Object.entries(profile).map(([k, v]) => [k, JSON.stringify(v)]));
  const restored = backup.parse(backup.toText(backup.build({ ls })));
  for (let i = 0; i < 2; i++) {
    backup.restoreLs(store, restored.ls);
    const settings = context.settings(JSON.parse(store.getItem('rq.settings')));
    const badges = context.badges(JSON.parse(store.getItem('rq.badges')));
    assert.deepEqual(settings, { ...profile['rq.settings'], courseMap: context.identity, courseId: 'port-loop' });
    assert.deepEqual(context.settings(settings), settings);
    assert.deepEqual(badges.got, profile['rq.badges'].got);
    assert.equal(badges.c.stars, 10);
    assert.deepEqual(badges.c.roads, []);
    assert.deepEqual(context.badges(badges), badges);
    assert.deepEqual(loader.load(store, now).run, legacySave['rq.resume'].run);
    assert.deepEqual(backup.collectLs(store), ls);
  }
});

test('completed quests and interrupted trials stay exportable without offering continuation', () => {
  const { loader } = montreal();
  for (const kind of ['quest', 'trial']) {
    const store = oldStorage();
    const header = JSON.parse(store.getItem(resume.KEY));
    header.kind = kind;
    header.run = kind === 'trial' ? null : { ...header.run, done: true, seg: null };
    store.setItem(resume.KEY, JSON.stringify(header));
    const saved = loader.load(store, now);
    assert.ok(loader.worthAsking(saved));
    assert.equal(loader.canContinue(saved), false);
    assert.equal(saved.rec.samples.length, 30);
    assert.deepEqual(saved, loader.load(store, now));
  }
});
