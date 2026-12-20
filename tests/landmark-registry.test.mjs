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
  assert.ok(!populate(graph,grid,dry,[fixed],entries).buildings.some(b=>entries.some(p=>overlap(b.bounds,p.bounds))));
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
        const box=new T.Box3().setFromObject(child,true);
        assert.ok(box.min.x>=p.bounds[0][0] && box.max.x<=p.bounds[2][0]);
        assert.ok(box.min.z>=p.bounds[0][1] && box.max.z<=p.bounds[2][1]);
        assert.ok(box.min.y<Math.min(...p.bounds.map(([x,z])=>groundAt(grid,x,z)*relief)));
        triangles.push(child.children.reduce((n,m)=>n+m.geometry.index.count*(m.isInstancedMesh?m.count:1)/3,0));
      }
      assert.ok(triangles[1]<triangles[0]);
    }
  }
});

test('Old Montréal silhouettes keep their scale and geometry budgets at both distances',()=>{
  const scene=new T.Scene();
  mountLandmarks(T,scene,entries);
  for(const [id,height,calls] of [['basilica',38,1],['market',26,1],['clock',31,1],['wheel',44,3]]) {
    const root=scene.getObjectByName(id);
    root.updateMatrixWorld();
    for(const variant of root.children) {
      const box=new T.Box3().setFromObject(variant,true);
      assert.ok(Math.abs(box.max.y-root.position.y-height)<1.1,id);
      assert.equal(variant.children.length,calls);
      for(const mesh of variant.children) {
        assert.ok(mesh.geometry.index.count/3<1500);
        assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
      }
    }
  }
});

test('wheel keeps cabins level, repeats in 180 seconds and skips inactive geometry',()=>{
  const scene=new T.Scene(),update=mountLandmarks(T,scene,entries);
  const p=entries.find(e=>e.id==='wheel');
  const [near,far]=scene.getObjectByName('wheel').children;
  const [rim,cabins]=near.children;
  const first=new T.Matrix4();
  const check=(time,x,y)=>{
    update(p.x,p.z,time);
    cabins.getMatrixAt(0,first);
    assert.ok(Math.abs(first.elements[12]-x)<.001);
    assert.ok(Math.abs(first.elements[13]-y)<.001);
    assert.ok(first.setPosition(0,0,0).equals(new T.Matrix4()));
  };
  const a=Math.PI/36,x=20*Math.cos(a),y=20*Math.sin(a);
  check(0,x,23+y);
  check(45,-y,23+x);
  assert.equal(rim.rotation.z,Math.PI/2);
  check(180,x,23+y);
  const version=cabins.instanceMatrix.version;
  update(p.x+140,p.z,45);
  assert.equal(far.children[0].rotation.z,Math.PI/2);
  update(p.x+300,p.z,90);
  assert.equal(far.children[0].rotation.z,Math.PI/2);
  assert.equal(cabins.instanceMatrix.version,version);
});

test('skyline lights switch independently of the structure and preserve real-world scale',()=>{
  const scene=new T.Scene(),update=mountLandmarks(T,scene,entries);
  for(const [id,width,height,lit] of [['mount-royal-cross',11,31.4,0xffffff],['five-roses',27,32,0xff1510]]) {
    const p=entries.find(e=>e.id===id);
    const root=scene.getObjectByName(id);
    for(const [i,variant] of root.children.entries()) {
      const x=p.x+(i?p.simplifyAt+1:60);
      update(x,p.z,0,false);
      const [frame,lamps]=variant.children;
      const bounds=frame.geometry.boundingBox??new T.Box3().setFromBufferAttribute(frame.geometry.attributes.position);
      assert.ok(Math.abs(bounds.max.x-bounds.min.x-width)<.01);
      assert.ok(Math.abs(bounds.max.y-height)<.01);
      const day=lamps.material.color.getHex();
      update(x,p.z,0,true);
      assert.ok(root.visible && variant.visible);
      assert.equal(lamps.material.color.getHex(),lit);
      assert.equal(lamps.material.fog,false);
      assert.ok(frame.material.color.r<.3);
      update(x,p.z,0,false);
      assert.equal(lamps.material.color.getHex(),day);
      assert.equal(lamps.material.fog,true);
      assert.equal(frame.material.color.r,1);
    }
  }
});
