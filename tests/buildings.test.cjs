const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {build,footprint,sampleGround}=require('../tools/geo/buildings.cjs');
const block={buildings:[{id:8184898,area:84,rings:[
  [[4560,3260],[4570,3260],[4570,3270],[4560,3270],[4560,3260]],
  [[4562,3262],[4562,3266],[4566,3266],[4566,3262],[4562,3262]]]}]};
function parse(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const length=bytes.readUInt32LE(12);
  const json=JSON.parse(bytes.toString('utf8',20,20+length));
  assert.equal(bytes.readUInt32LE(24+length),0x004e4942);
  const bin=bytes.subarray(28+length);
  assert.equal(bin.length,json.buffers[0].byteLength);
  function accessor(index) {
    const a=json.accessors[index], v=json.bufferViews[a.bufferView];
    const count=a.count*(a.type==='VEC3'?3:1);
    return Array.from({length:count},(_,i)=>a.componentType===5126?bin.readFloatLE(v.byteOffset+i*4):bin.readUInt32LE(v.byteOffset+i*4));
  }
  return {json,p:accessor(0),n:accessor(1),indices:accessor(2)};
}

test('indexed GLB preserves courtyard, north-up axes and sloped terrain alignment',()=>{
  const ground=(x,z)=>10+(x-4560)*.1;
  const [tile]=build(block,ground);
  const {json,p,n,indices}=parse(tile.bytes);
  assert.equal(json.meshes[0].primitives.length,1);
  assert.equal(json.materials.length,1);
  assert.ok(tile.vertices<indices.length);
  assert.equal(tile.buildings[0].courtyardCount,1);
  assert.equal(tile.buildings[0].heightEstimated,true);
  assert.equal(tile.buildings[0].rooflineEstimated,true);
  assert.equal(tile.buildings[0].groundMinMetres,10);
  assert.equal(tile.buildings[0].groundMaxMetres,11);
  const [ox,,oz]=json.nodes[0].translation;
  let roofArea=0, roofTriangles=0;
  for(let i=0;i<indices.length;i+=3) {
    const vertices=indices.slice(i,i+3).map(k=>p.slice(k*3,k*3+3));
    const [a,b,c]=vertices;
    const ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    if(ny>0 && vertices.every(v=>Math.abs(v[1]-tile.buildings[0].roofMetres)<1e-4)) {
      roofTriangles++;
      roofArea+=ny/2;
      const x=ox+(a[0]+b[0]+c[0])/3,z=oz+(a[2]+b[2]+c[2])/3;
      assert.ok(!(x>4562 && x<4566 && z>3262 && z<3266),'roof must not cover courtyard');
    }
  }
  assert.ok(roofTriangles>0);
  assert.equal(roofArea,84);
  for(let i=0;i<p.length;i+=3) {
    const x=p[i]+ox,z=p[i+2]+oz,y=p[i+1];
    assert.ok(x>=4560 && x<=4570 && z>=3260 && z<=3270);
    assert.ok(Math.abs(y-tile.buildings[0].roofMetres)<1e-4 || Math.abs(y-(ground(x,z)-.25))<1e-4);
    assert.ok(Math.abs(Math.hypot(...n.slice(i,i+3))-1)<1e-5);
  }
});

test('build is byte reproducible, batches tiles and preserves stable metadata',()=>{
  const second={...block.buildings[0],id:8575986};
  const forward=build({buildings:[block.buildings[0],second]},()=>12);
  const reverse=build({buildings:[second,block.buildings[0]]},()=>12);
  assert.equal(forward.length,1);
  assert.deepEqual(forward[0].bytes,reverse[0].bytes);
  assert.equal(forward[0].buildings.length,2);
  assert.equal(forward[0].triangles,64);
  assert.ok(forward[0].bytes.length<16000);
});

test('missing heights use source ID policy; invalid solids and heights fail closed',()=>{
  const b=block.buildings[0];
  assert.equal(footprint(b).estimated,true);
  assert.deepEqual(footprint({...b,heightMetres:17}),{height:17,estimated:false});
  for(const height of [NaN,Infinity,-1,0,301,null]) assert.throws(()=>build({buildings:[{...b,heightMetres:height}]},()=>0),/height/);
  assert.throws(()=>build({buildings:[{...b,rings:[[[0,0],[1,1],[0,1],[1,0],[0,0]]]}]},()=>0),/intersect/);
  assert.throws(()=>build({buildings:[{...b,area:2}]},()=>0),/area/);
  assert.throws(()=>build({buildings:[b,b]},()=>0),/Duplicate/);
  assert.throws(()=>build(block,()=>NaN),/terrain/);
  const outside=[[4580,3280],[4581,3280],[4581,3281],[4580,3281],[4580,3280]];
  assert.throws(()=>build({buildings:[{...b,rings:[b.rings[0],outside]}]},()=>0),/outside/);
  const touching=[[4560,3262],[4560,3266],[4566,3266],[4566,3262],[4560,3262]];
  assert.throws(()=>build({buildings:[{...b,rings:[b.rings[0],touching]}]},()=>0),/courtyard/);
  assert.throws(()=>build({buildings:[{...b,rings:[[[0,0],[1,0],[1,1]]]}]},()=>0),/closed/);
});

test('packaged terrain is sampled with east/south axes and boundary checks', async()=>{
  const {decode}=await import('../ride-on-quest/play/renderer/montreal-grid.mjs');
  const bytes=fs.readFileSync('ride-on-quest/play/montreal/terrain.bin');
  const grid=decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  assert.ok(Number.isFinite(sampleGround(grid,4560,3260))); 
  assert.equal(sampleGround(grid,6000,6000),grid.heights.at(-1));
  assert.throws(()=>sampleGround(grid,-1,0),/outside/);
  const [tile]=build(block,(x,z)=>sampleGround(grid,x,z));
  assert.ok(tile.buildings[0].groundMinMetres>0);
  const artificial={heights:Float32Array.from({length:241*241},(_,i)=>Math.floor(i/241)*2+i%241)};
  assert.equal(sampleGround(artificial,12.5,12.5),1.5);
});

test('seven pinned MRNF footprints reproduce all three tiles and both courtyards', async()=>{
  const sample=JSON.parse(fs.readFileSync('tests/fixtures/montreal-buildings.json'));
  const {decode}=await import('../ride-on-quest/play/renderer/montreal-grid.mjs');
  const raw=fs.readFileSync('ride-on-quest/play/montreal/terrain.bin');
  const grid=decode(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  const ground=(x,z)=>sampleGround(grid,x,z);
  const tiles=build(sample,ground), again=build(sample,ground);
  assert.equal(sample.buildings.length,7);
  assert.equal(tiles.length,3);
  assert.equal(tiles.reduce((sum,t)=>sum+t.triangles,0),468);
  assert.equal(tiles.reduce((sum,t)=>sum+t.bytes.length,0),36300);
  assert.equal(tiles.flatMap(t=>t.buildings).reduce((sum,b)=>sum+b.courtyardCount,0),2);
  for(let t=0;t<tiles.length;t++) {
    const tile=tiles[t];
    assert.deepEqual(tile.bytes,again[t].bytes);
    const {json,p,indices}=parse(tile.bytes);
    const [ox,,oz]=json.nodes[0].translation;
    for(const b of tile.buildings) {
      const input=sample.buildings.find(x=>x.id===b.id);
      assert.equal(b.heightEstimated,true);
      assert.equal(b.rooflineEstimated,true);
      let roofArea=0;
      for(let i=b.firstIndex;i<b.firstIndex+b.indexCount;i+=3) {
        const v=indices.slice(i,i+3).map(k=>p.slice(k*3,k*3+3));
        for(const [x,y,z] of v) {
          assert.ok(Math.abs(y-b.roofMetres)<1e-4 || Math.abs(y-ground(x+ox,z+oz)+.25)<1e-4);
          assert.ok(input.rings.flat().some(([east,south])=>Math.abs(east-x-ox)<1e-4 && Math.abs(south-z-oz)<1e-4),'east/south vertex registration');
        }
        if(v.every(p=>Math.abs(p[1]-b.roofMetres)<1e-4)) {
          const [a,c,d]=v;
          const signed=((c[2]-a[2])*(d[0]-a[0])-(c[0]-a[0])*(d[2]-a[2]))/2;
          assert.ok(signed>0,'roof faces up');
          roofArea+=signed;
        }
      }
      assert.ok(Math.abs(roofArea-input.area)<1);
    }
  }
});
