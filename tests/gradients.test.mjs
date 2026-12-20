import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import RN from '../ride-on-quest/play/renderer/game/roadnet.js';
import RD from '../ride-on-quest/play/renderer/game/ride.js';
import protocol from '../ride-on-quest/play/renderer/trainer/protocol.js';

const map = JSON.parse(readFileSync(new URL('../ride-on-quest/play/montreal/roads.json', import.meta.url)));
const net = RN.build(map.roads, map.grid);
const road = key => net.roads[net.byName.get(key)];

test('physical profiles ignore visual relief and preserve directional ascent', () => {
  assert.equal(net.scale, 1);
  const visual = RN.build(map.roads, {...map.grid, elev: Array.from({length:241}, () => Array(241).fill(500))});
  assert.deepEqual(visual.roads, net.roads);
  for (const [id, up, down] of [['old-port',24.59,24.59], ['mount-royal',254.05,41.45]]) {
    const course = map.courses.find(c => c.id === id);
    for (const way of ['right','left']) {
      const {seq} = RN.coursePlan(net, course, way);
      const ascent = seq.reduce((sum, s) => sum + net.roads[s.road][s.dir > 0 ? 'up' : 'down'], 0);
      assert.equal(+ascent.toFixed(2), way === 'right' ? up : down);
    }
  }
});

test('flat quay, Berri crossing and Camillien-Houde climb', () => {
  const quay = road('aq-16-23714'), climb = road('aq-85-94893');
  assert.ok(Math.abs(RD.gradeAt(quay, quay.len/2, 1)) < .01);
  assert.equal(road('aq-16-22907').points.at(-1)[2], 35.19);
  assert.equal(road('aq-16-23103').points[0][2], 35.19);
  const g = RD.gradeAt(climb, climb.len/2, 1);
  assert.ok(g > .09 && g < .10);
  assert.equal(RD.gradeAt(climb, climb.len/2, -1), -g);
  assert.equal(protocol.gradeUnits(g), 956);
  assert.equal(protocol.gradeUnits(-.12), -1000);
  assert.equal(protocol.gradeUnits(.18), 1500);
});

test('reject unsupported scale, missing samples and disconnected heights', () => {
  const copy = structuredClone(map.roads);
  copy.profile.scale = .2;
  assert.throws(() => RN.build(copy, map.grid), /Unsupported/);
  copy.profile.scale = 1;
  const e = copy.edges.find(r => r.profileCm.length > 3 && net.nodes[r.a].ends.length > 1);
  e.profileCm[0]++;
  assert.throws(() => RN.build(copy, map.grid), /Height mismatch/);
  e.profileCm.length = 2;
  assert.throws(() => RN.build(copy, map.grid), /Invalid height/);
});
