import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {classify,encodeCover} from '../tools/build-land-cover.mjs';
import {sample,decodeCover,grid,length,canopy,surfaceMask,surface as S} from '../ride-on-quest/play/montreal/land-cover.mjs';
import {berths} from '../ride-on-quest/play/montreal/harbour.mjs';

const read=name=>readFileSync(new URL('../ride-on-quest/play/montreal/'+name,import.meta.url));
const bytes=read('old-port.lc'),data=decodeCover(bytes);
const graph=JSON.parse(read('roads.json'));
const at=(x,z)=>sample(data,x,z)&surfaceMask;

test('published grid round trips and malformed runs fail closed',()=>{
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '6ecf9177bf6e714a943a7a305a8284d6bab3189c2630869454e37b33cd17abfd');
  assert.equal(data.length,451401);
  assert.deepEqual(encodeCover(data),bytes);
  for(const bad of [bytes.subarray(1),bytes.subarray(2),bytes.subarray(0,-2),
    Buffer.concat([bytes,Buffer.from([1,0])])])assert.throws(()=>decodeCover(bad));
  for(const [offset,value] of [[4,0],[5,9]]) {
    const bad=Buffer.from(bytes);
    bad[offset]=value;
    assert.throws(()=>decodeCover(bad));
  }
});

test('sample centres include both ends and never wrap across rows',()=>{
  const corners=new Uint8Array(length);
  corners[0]=1;corners[500]=2;corners[length-501]=3;corners[length-1]=4;
  for(const [x,z,id] of [[3750,2400,1],[5250,2400,2],[3750,5100,3],[5250,5100,4],
    [3747,2400,0],[5253,2400,0],[3750,2397,0],[5250,5103,0],[NaN,0,0]])
    assert.equal(sample(corners,x,z),id);
  assert.equal(sample(null,3750,2400),S.unknown);
});

test('every metre along Old Port retains the signed road in the crop',()=>{
  const ids=new Set(graph.courses.find(c=>c.id==='old-port').roads);
  let count=0;
  for(const edge of graph.roads.edges.filter(e=>ids.has(e.id))) {
    for(let i=1;i<edge.pts.length;i++) {
      const [r,c]=edge.pts[i-1],[rr,cc]=edge.pts[i];
      const n=Math.max(1,Math.ceil(25*Math.hypot(rr-r,cc-c)));
      for(let j=0;j<=n;j++) {
        assert.equal(at(25*(c+(cc-c)*j/n),25*(r+(rr-r)*j/n)),S.road,edge.id);
        count++;
      }
    }
  }
  assert.ok(count>5200);
});

test('beacon, water, authored surfaces and independent tree cover',()=>{
  for(const [x,z,id] of [[4618,3557,S.road],[4635,3550,S.water],[4630,3582,S.quay],
    [4623,3628,S.timber],[4610,3328,S.cobbles],[4650,3710,S.gravel],
    [4650,3740,S.grass],[4098,3510,S.hardscape]])assert.equal(at(x,z),id);
  for(const [x,z] of berths)assert.equal(at(x,z),S.water);
  assert.equal(sample(data,4647,2667),canopy|S.road);
  assert.ok(data.every(v=>!(v&canopy) || ![S.water,S.timber].includes(v&surfaceMask)));
});

test('local fallback is deterministic and ignores paving on water',()=>{
  const shore=new Uint8Array(length),missing=new Uint8Array(length);
  shore[0]=1;
  const patch=[[S.gravel,[[3749,2399],[3755,2399],[3755,2405],[3749,2405]]]];
  const build=()=>classify(graph,shore,missing,patch);
  const a=build();
  assert.deepEqual(a,build());
  assert.equal(a[0],S.water);
  assert.equal(a[1],S.gravel);
  assert.equal(a[grid.width+5],S.unknown);
  assert.equal(sample(a,4635,3550),S.water);
  assert.equal(sample(a,4618,3557),S.road);
  assert.ok(a.every(v=>!(v&canopy)));
});
