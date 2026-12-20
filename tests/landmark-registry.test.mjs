import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {decode} from '../ride-on-quest/play/renderer/montreal-grid.mjs';
import {populate,groundAt,overlap} from '../ride-on-quest/play/montreal/streets.mjs';
import {registry,mountLandmarks} from '../ride-on-quest/play/montreal/landmarks.mjs';
import {placements} from '../ride-on-quest/play/assets/landmark/montreal.mjs';

const require=createRequire(import.meta.url),T=require('../ride-on-quest/play/renderer/vendor/three.min.js');
const read=p=>fs.readFileSync('ride-on-quest/play/montreal/'+p);
const graph=JSON.parse(read('roads.json')),grid=decode(Uint8Array.from(read('terrain.bin')).buffer);
const fixed=JSON.parse(read('buildings/footprint.json'));
const dry=()=>false;
const entries=registry(graph,grid,dry,[fixed]);
test('quay and sloped lookout use existing anchors with independent geographic references',()=>{
  const [quay,hill]=entries;
  assert.ok(Math.abs(quay.x-4629.85)<1e-6 && Math.abs(quay.z-3581.7)<1e-6);
  assert.ok(Math.abs(hill.x-1730.4)<1e-6 && Math.abs(hill.z-3102.8)<1e-6);
  const heights=hill.bounds.map(([x,z])=>groundAt(grid,x,z));
  assert.ok(Math.max(...heights)-Math.min(...heights)>.5);
  for(const p of entries) assert.equal(p.y,groundAt(grid,p.x,p.z)+p.groundOffset);
  const reference={lat:45.5,lon:-73.55};
  assert.deepEqual(registry(graph,grid,dry,[],[{...placements[0],reference}]),[{...quay,reference}]);
});

test('reject wet corners, road conflicts, duplicate shells and bad manifest data',()=>{
  const [p]=placements;
  assert.throws(()=>registry(graph,grid,(x,z)=>x===4632 && z===3585),/Wet/);
  assert.throws(()=>registry(graph,grid,dry,[entries[0]]),/Blocked/);
  assert.throws(()=>registry(graph,grid,dry,[],[p,{...p,id:'other'}]),/Blocked/);
  assert.throws(()=>registry(graph,grid,dry,[],[p,p]),/Invalid/);
  for(const change of [{east:0},{edge:'unknown'},{yaw:NaN},{reference:{lat:91,lon:0}},
    {model:'absent'},{visibleTo:30},{groundOffset:Infinity},{south:6000}])
    assert.throws(()=>registry(graph,grid,dry,[],[{...p,...change}]));
});

test('a new reservation suppresses an ordinary building even outside cue clearings',()=>{
  const original=populate(graph,grid,dry,[fixed]);
  const target=original.buildings[0];
  const result=populate(graph,grid,dry,[fixed],[target]);
  assert.ok(!result.buildings.some(b=>overlap(b.bounds,target.bounds)));
  assert.ok(!original.buildings.some(b=>entries.some(p=>overlap(b.bounds,p.bounds))));
});

test('both model types face the authored direction and switch exclusively at distance',()=>{
  for(const relief of [1,2.5]) {
    const scene=new T.Scene(),update=mountLandmarks(T,scene,entries,relief);
    for(const p of entries) {
      const root=scene.getObjectByName(p.id);
      assert.equal(root.rotation.y,p.yaw);
      assert.equal(root.position.y,p.y*relief);
      for(const [distance,expected] of [[0,0],[p.simplifyAt,1],[p.visibleTo,1],[p.visibleTo+1,-1]]) {
        update(p.x+distance,p.z);
        assert.equal(root.visible,expected!==-1);
        if(root.visible) assert.deepEqual(root.children.filter(c=>c.visible),[root.children[expected]]);
      }
      root.updateMatrixWorld();
      const triangles=[];
      for(const child of root.children) {
        const box=new T.Box3().setFromObject(child);
        assert.ok(box.min.x>=p.x-p.radius && box.max.x<=p.x+p.radius);
        assert.ok(box.min.z>=p.z-p.radius && box.max.z<=p.z+p.radius);
        assert.ok(box.min.y<Math.min(...p.bounds.map(([x,z])=>groundAt(grid,x,z)*relief)));
        triangles.push(child.children.reduce((n,m)=>n+m.geometry.index.count/3,0));
      }
      assert.ok(triangles[1]<triangles[0]);
    }
  }
});
