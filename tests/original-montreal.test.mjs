import test from 'node:test';
import assert from 'node:assert/strict';
import vm from "node:vm";
import {readFileSync} from 'node:fs';
import {adaptWorld} from '../ride-on-quest/play/renderer/montreal-game.mjs';
import {decode} from '../ride-on-quest/play/renderer/montreal-grid.mjs';
import RN from '../ride-on-quest/play/renderer/game/roadnet.js';
import RD from '../ride-on-quest/play/renderer/game/ride.js';
import saves from '../ride-on-quest/play/renderer/game/save-map.js';

const read=file=>readFileSync(new URL('../ride-on-quest/play/montreal/'+file,import.meta.url));
const graph=JSON.parse(read('roads.json'));
const grid=decode(Uint8Array.from(read('terrain.bin')).buffer);
const {map,net}=adaptWorld(graph,grid,RN);
const [course]=map.courses;

test('game adapter provides only Old Port and rejects incompatible packages before boot',()=>{
  assert.deepEqual(map.courses.map(c=>c.id),['old-port']);
  assert.equal(net.scale,1);
  assert.equal(map.island.elev[50][100],grid.heights[50*241+100]);
  assert.ok(net.spots.some(p=>p.name==='Bonsecours Market'));
  const codec=saves.create(map,net,RN);
  assert.equal(codec.settings({courseId:'around'}).courseId,course.id);
  const stale=codec.restore({v:2,map:{worldId:'legacy',revision:'fl1u3d'},rec:{samples:[]}});
  assert.ok(stale.positionReset);
  assert.equal(stale.ghost.course,'old-port');
  for(const corrupt of [
    g=>g.worldId='legacy',g=>g.revision='old',g=>g.grid.cell=10,
    g=>g.courses=[],g=>g.courses[0].directions[0]*=-1,
    g=>g.roads.edges[0].profileCm=[],g=>g.roads.edges[0].pts[0]=[500,2]
  ]) {
    const bad=structuredClone(graph);corrupt(bad);
    assert.throws(()=>adaptWorld(bad,grid,RN));
  }
});

for(const side of ['right','left'])test('original free ride follows the signed Old Port profile '+side,()=>{
  const plan=RN.coursePlan(net,course,side);
  const r=RD.createRide({net,start:RN.courseStart(net,course,side),plan,minutes:60});
  const pilot=RN.build(graph.roads,graph.grid);
  const seen=[],grades=new Set();
  let up=0,last=RD.info(r).ele;
  while(r.ridden<course.dist-1) {
    const info=RD.info(r),key=net.roads[r.road].key;
    if(seen.at(-1)!==key)seen.push(key);
    const other=RD.info({...r,net:pilot});
    assert.equal(info.grade,other.grade);
    assert.equal(info.grade,-RD.info({...r,dir:-r.dir}).grade);
    grades.add(Math.sign(info.grade));
    up+=Math.max(0,info.ele-last);last=info.ele;
    RD.step(r,.1,10);
  }
  assert.deepEqual(seen,side==='right'?course.roads:course.roads.slice().reverse());
  assert.ok(grades.has(-1)&&grades.has(1));
  assert.ok(Math.abs(up-24.59)<.2);
  assert.equal(course.dist.toFixed(1),'5214.5');
});

test('opt-in precedes game initialization and confines storage to its revision',()=>{
  const select=read('../renderer/world-select.js').toString();
  const html=read('../renderer/game.html').toString();
  const order=['world-select.js','i18n/i18n.js','platform/web.js','app.js'].map(src=>html.indexOf('src="'+src+'"'));
  assert.ok(order.every((index,i)=>index>=0 && (!i||index>order[i-1])));
  const writes=[];
  const localStorage={
    'rq.resume':'real ride','rq.settings':'real settings','roq.montreal.old-port.v1':'pilot',
    getItem(k){return this[k]??null},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}
  };
  function start(search) {
    const ctx={location:{search},document:{write:s=>writes.push(s)},URLSearchParams,localStorage};
    ctx.window=ctx;
    vm.runInNewContext(select,ctx);
    return ctx.RQ?.experiment;
  }
  const experiment=start('?world=montreal');
  assert.deepEqual(writes,[]);
  assert.equal(experiment.prefix,'rq.montreal.'+graph.revision+'.');
  const store=experiment.storage();
  assert.equal(store.getItem('rq.resume'),null);
  store.setItem('rq.settings','city');
  store.setItem('rq.records','ride');
  store.removeItem('rq.resume');
  assert.equal(store.length,2);
  assert.equal(start('?world=montreal').storage().getItem('rq.settings'),'city');
  assert.equal(localStorage['rq.settings'],'real settings');
  assert.equal(localStorage['rq.resume'],'real ride');
  assert.equal(localStorage['roq.montreal.old-port.v1'],'pilot');
  assert.equal(start(''),undefined);
  assert.match(writes[0],/map-data.js/);
});
