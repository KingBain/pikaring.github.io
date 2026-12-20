import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import roadnet from '../ride-on-quest/play/renderer/game/roadnet.js';
import ride from '../ride-on-quest/play/renderer/game/ride.js';
import saveMap from '../ride-on-quest/play/renderer/game/save-map.js';
import phys from '../ride-on-quest/play/renderer/trainer/phys.js';
import protocol from '../ride-on-quest/play/renderer/trainer/protocol.js';
import {circuit} from '../ride-on-quest/play/montreal/circuit.mjs';

const read = path => readFileSync(new URL('../ride-on-quest/play/'+path, import.meta.url), 'utf8');
const map = JSON.parse(read('montreal/roads.json'));
const course = map.courses.find(c => c.id === 'mount-royal');
const open = saved => circuit(map,'out-back',{roadnet,ride,saveMap},saved);

test('150 W ride follows every road, stops once, then descends to the waterfront', () => {
  let lap = open(), speed = 0, stops = 0, previous = 0;
  const start = ride.info(lap.ride);
  const visited = [], grades = [];
  assert.equal(lap.summit.at.toFixed(1),'9098.2');
  assert.equal(lap.summit.ascent.toFixed(2),'254.05');
  assert.equal(lap.length.toFixed(1),'18196.3');
  assert.equal(lap.ascent.toFixed(2),'295.50');
  for (let i=0; i<120000 && !lap.ride.done; i++) {
    const info = ride.info(lap.ride);
    const id = lap.ride.net.roads[info.road].key;
    const leg = id+':'+info.dir;
    if (visited.at(-1) !== leg) {
      visited.push(leg);
      const saved = JSON.parse(JSON.stringify(lap.snapshot()));
      const restored = open(saved);
      assert.deepEqual(ride.info(restored.ride), info);
      assert.ok(Math.abs(restored.ride.ridden-lap.ride.ridden) < 1e-6);
      lap = restored;
    }
    if (id === 'aq-85-94893') grades.push(info.grade);
    assert.ok(lap.cue().at > lap.ride.ridden);
    assert.ok(lap.climbed() >= previous-1e-8);
    previous = lap.climbed();
    speed = phys.physStep(speed,150,info.grade,85,.05);
    if (lap.advance(.05,speed) === 'lookout') {
      stops++;
      assert.equal(lap.ride.ridden,lap.summit.at);
      assert.equal(ride.info(lap.ride).ele,229.99);
      assert.equal(lap.climbed().toFixed(2),'254.05');
      speed = 0;
    }
  }
  assert.equal(stops,1);
  assert.ok(lap.ride.done);
  const expected = sign => course.roads.map((id,i) => id+':'+(sign*course.directions[i]));
  assert.deepEqual(visited,[...expected(1),...expected(-1).reverse()]);
  assert.ok(Math.max(...grades) > .09 && Math.min(...grades) < -.09);
  const finish = ride.info(lap.ride);
  assert.deepEqual([finish.lat,finish.lon,finish.ele],[start.lat,start.lon,17.39]);
  assert.equal(lap.climbed().toFixed(2),'295.50');
  assert.equal(lap.snapshot(),null);
});

test('lookout checkpoint cannot resume as an Old Port loop', () => {
  const lap = open();
  lap.advance(10,5);
  assert.throws(() => circuit(map,'right',{roadnet,ride,saveMap},lap.snapshot()),/checkpoint/);
});

for (const kind of ['FTMS','TFEC']) test(kind+' manual mode never opens a control channel', async () => {
  const U = protocol.UUID;
  const requests = [], writes = [];
  const service = {
    getCharacteristics:async () => [],
    getCharacteristic:async id => {
      requests.push(id);
      return {
        addEventListener(){}, startNotifications:async () => {}, readValue:async () => new DataView(new ArrayBuffer(8)),
        writeValueWithResponse:async data => writes.push(data),
        writeValueWithoutResponse:async data => writes.push(data)
      };
    }
  };
  const gatt = {connected:true, connect:async () => gatt, getPrimaryService:async id => {
    if (id !== U[kind]) throw Error('Unsupported service');
    return service;
  }};
  const device = {name:'Test bike', gatt, addEventListener(){}};
  const window = {RQ:{protocol}};
  runInNewContext(read('renderer/trainer/trainer.js'), {
    window, performance, console, setTimeout:(fn,t) => setTimeout(fn,t).unref(), clearTimeout,
    BluetoothUUID:{getService:id => id}, navigator:{bluetooth:{requestDevice:async () => device}}
  });
  const trainer = window.RQ.trainer;
  await trainer.connect(null,{readOnly:true});
  assert.equal(trainer.state.src,'ble');
  assert.equal(trainer.state.canLoad,false);
  assert.ok(requests.includes(kind === 'FTMS' ? U.IBD : U.TFEC_RX));
  assert.ok(!requests.includes(U.CP) && !requests.includes(U.TFEC_TX));
  trainer.setGrade(.09);
  trainer.tick(performance.now()+2000);
  assert.deepEqual(writes,[]);
});
