import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import roadnet from '../ride-on-quest/play/renderer/game/roadnet.js';
import ride from '../ride-on-quest/play/renderer/game/ride.js';
import saveMap from '../ride-on-quest/play/renderer/game/save-map.js';
import phys from '../ride-on-quest/play/renderer/trainer/phys.js';
import {circuit} from '../ride-on-quest/play/montreal/circuit.mjs';

const map = JSON.parse(readFileSync(new URL('../ride-on-quest/play/montreal/roads.json', import.meta.url)));
const api = {roadnet, ride, saveMap};
const course = map.courses.find(c => c.id === 'old-port');

for (const side of ['right','left']) test('waterfront to waterfront at 150 W, '+side, () => {
  let lap = circuit(map, side, api);
  const names = ['Old Port','Place d’Armes','Bonsecours Market'];
  assert.deepEqual(lap.places.map(p => p.name), side === 'right' ? names : names.reverse());
  const start = ride.info(lap.ride);
  const roads = [], turns = new Set();
  let speed = 0, ascent = 0, previous = start.ele;
  for (let i = 0; i < 40000 && !lap.ride.done; ++i) {
    const info = ride.info(lap.ride);
    ascent += Math.max(0, info.ele - previous);
    previous = info.ele;
    const id = lap.ride.net.roads[info.road].key;
    if (roads.at(-1) !== id) {
      roads.push(id);
      const snapshot = JSON.parse(JSON.stringify(lap.snapshot()));
      assert.equal(snapshot.pos.roadId, id);
      lap = circuit(map, side, api, snapshot);
      assert.deepEqual(ride.info(lap.ride), info);
    }
    const cue = lap.cue();
    assert.ok(cue.at > lap.ride.ridden);
    turns.add(cue.action);
    speed = phys.physStep(speed, 150, info.grade, 85, .05);
    lap.advance(.05, speed);
  }
  assert.deepEqual(roads, side === 'right' ? course.roads : [...course.roads].reverse());
  assert.ok(['Left','Right','Finish'].every(action => turns.has(action)));
  assert.ok(lap.ride.done);
  assert.equal(lap.snapshot(), null);
  assert.deepEqual(ride.info(lap.ride), start);
  assert.equal(lap.ride.ridden.toFixed(1), '5214.5');
  assert.equal(lap.ascent.toFixed(2), '24.59');
  assert.ok(Math.abs(ascent-lap.ascent) < .2);
});

test('reject stale, misdirected and out-of-range checkpoint data', () => {
  const lap = circuit(map,'right',api);
  lap.advance(5, 8);
  const save = lap.snapshot();
  for (const bad of [{worldId:'other'}, {revision:'old'}, {side:'left'}, {clock:-1},
    {pos:{...save.pos,s:1e7}}, {pos:{...save.pos,dir:-save.pos.dir}}, {pos:{...save.pos,roadId:'unknown'}}])
    assert.throws(() => circuit(map,'right',api,{...save,...bad}), /checkpoint/);
});
