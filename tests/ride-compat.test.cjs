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
const resume = moduleAt('game/resume.js');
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
  browserScript(resolve(site, script), {
    URL,
    location: { search: '?lang=en', hash: '#ride', assign: url => visits.push(url) },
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
});

const map = browserScript('../assets/map/map-data.js').mapData;
const net = roads.build(map.roads, map.island, map.places);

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
  storage.setItem(resume.KEY + '.c0', '{');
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
