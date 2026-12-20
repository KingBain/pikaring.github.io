import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import RN from '../ride-on-quest/play/renderer/game/roadnet.js';
import RD from '../ride-on-quest/play/renderer/game/ride.js';
import {decode, side} from '../ride-on-quest/play/renderer/montreal-grid.mjs';

function graph(nodes, pairs, reverse = false) {
  const edges = pairs.map(([a,b], i) => {
    if (reverse) [a,b] = [b,a];
    return {id:'edge-' + i, name:'Rue du Port', a, b, pts:[nodes[a],nodes[b]]};
  });
  return RN.build({nodes,edges}, {cell:10, rows:31, cols:31, lat0:45.51, lat1:45.5073,
    lon0:-73.56, lon1:-73.556, elev:Array.from({length:31}, () => Array(31).fill(10))});
}
const nodes = {s:[25,15], j:[15,15], w:[15,5], n:[5,15], e:[15,25]};
const pairs = [['s','j'], ['w','j'], ['j','n'], ['e','j']];

for (const reverse of [false, true]) {
  const dir = reverse ? -1 : 1;
  for (const degree of [3,4]) test(degree + '-way from every arm, orientation ' + dir, () => {
    const net = graph(nodes, pairs.slice(0,degree), reverse);
    for (const arm of net.nodes.j.ends) {
      const start = {road:arm.road, dir:arm.end === 'a' ? -1 : 1};
      const rider = RD.createRide({net,start});
      const choices = RD.choice(rider).options;
      assert.equal(choices.length, degree - 1);
      const visited = new Set();
      for (const option of choices) {
        visited.add(RD.choice(rider).turn);
        RD.toggle(rider);
        const r = RD.createRide({net,start});
        assert.ok(RD.toggle(r, option.key));
        assert.equal(RD.stateAt(r, 105).road, option.road);
        RD.step(r, 10.5, 10);
        assert.equal(r.road, option.road);
        assert.equal(r.dir, option.dir);
        assert.equal(r.s, option.dir > 0 ? 5 : 95);
        assert.equal(net.roads[r.road][r.dir > 0 ? 'a' : 'b'], 'j');
      }
      assert.equal(visited.size, degree - 1);
    }
  });

  test('straight course, forced turn and duplicate display names ' + dir, () => {
    const net = graph(nodes, pairs, reverse);
    const course = {start:'s',end:'n',loop:false,roads:['edge-0','edge-2']};
    const start = RN.courseStart(net, course, 'right');
    const rider = RD.createRide({net,start,plan:RN.coursePlan(net,course,'right')});
    assert.deepEqual(RD.choice(rider).options.map(o => o.to), ['w','n','e']);
    assert.equal(RD.choice(rider).turn, 'straight');
    assert.equal(RD.toggle(rider,'bad'), false);
    const race = RD.createRide({net,start,force:new Set([0,2])});
    assert.equal(RD.toggle(race), false);
    RD.step(race, 11, 10);
    assert.equal(race.road, 2);
    assert.equal(race.dir, dir);
  });

  test('dead end returns along the same road without joining an overpass ' + dir, () => {
    const net = graph(nodes, [['s','n'],['w','e']], reverse);
    for (const road of [0,1]) {
      const rider = RD.createRide({net,start:{road,dir}});
      const ch = RD.choice(rider);
      assert.equal(ch.options.length,1);
      assert.equal(ch.turn,'uturn');
      assert.equal(RD.toggle(rider),false);
      RD.step(rider,21,10);
      assert.equal(rider.road,road);
      assert.equal(rider.dir,-dir);
      assert.equal(rider.s,dir > 0 ? 190 : 10);
    }
  });

  test('advance selection survives a short link and resets at consecutive turns ' + dir, () => {
    const net = graph({...nodes, mid:[16,15], k:[14,15], left:[14,5], right:[14,25]},
      [['s','mid'],['mid','j'],['j','w'],['j','k'],['k','left'],['k','right']],reverse);
    const r = RD.createRide({net,start:{road:0,dir}});
    RD.step(r,1,10);
    assert.ok(r.approached);
    assert.equal(RD.choice(r).remain,90);
    RD.toggle(r,'right');
    assert.equal(RD.stateAt(r,95).road,3);
    const mini = RD.routeAhead(r);
    assert.equal(mini.turn, 'right');
    assert.deepEqual(mini.next.at(-1), [net.nodes.k.lat, net.nodes.k.lon].map(v => +v.toFixed(6)));
    RD.step(r,9.5,10);
    assert.equal(r.road,3);
    assert.equal(r.selected,null);
    assert.ok(r.approached);
    assert.equal(RD.choice(r).remain,5);
    RD.toggle(r,'left');
    RD.step(r,1,10);
    assert.equal(r.road,4);
    RD.reverse(r);
    assert.equal(r.dir,-dir);
    assert.equal(r.selected,null);
  });
}

test('follow every pilot segment on the real grid in both directions', () => {
  const read = name => readFileSync(new URL('../ride-on-quest/play/montreal/'+name, import.meta.url));
  const map = JSON.parse(read('roads.json'));
  const {heights} = decode(Uint8Array.from(read('terrain.bin')).buffer);
  const elev = Array.from({length:side}, (_,r) => heights.subarray(r * side,(r+1)*side));
  const net = RN.build(map.roads,{...map.grid,elev});
  for (const course of map.courses) for (const way of ['left','right']) {
    const plan = RN.coursePlan(net,course,way);
    const r = RD.createRide({net,start:RN.courseStart(net,course,way),plan});
    for (const [i,segment] of plan.seq.entries()) {
      const j = way === 'right' ? i : course.roads.length - i - 1;
      assert.equal(net.roads[r.road].key, course.roads[j]);
      assert.equal(r.dir, course.directions[j] * (way === 'right' ? 1 : -1));
      assert.equal(r.road,segment.road);
      const remaining = r.dir > 0 ? net.roads[r.road].len-r.s : r.s;
      RD.step(r, (remaining + .01) / 10, 10);
    }
    if (course.loop) assert.equal(r.road,plan.seq[0].road);
  }
});
