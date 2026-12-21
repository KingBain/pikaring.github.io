import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {decode} from '../ride-on-quest/play/renderer/montreal-grid.mjs';
import {overlap,populate,groundAt,roadSegments,polygonDistance,pointDistance,inside,chunkGeometry} from '../ride-on-quest/play/montreal/streets.mjs';
import {readFootprint} from '../ride-on-quest/play/montreal/footprint-mesh.mjs';
const require=createRequire(import.meta.url),T=require('../ride-on-quest/play/renderer/vendor/three.min.js');
const read=p=>fs.readFileSync('ride-on-quest/play/montreal/'+p);
const graph=JSON.parse(read('roads.json')),grid=decode(Uint8Array.from(read('terrain.bin')).buffer);
const fixed=JSON.parse(read('buildings/footprint.json'));
const wet=(x,z)=>grid.water[Math.round(z/25)*241+Math.round(x/25)]===1;
const plan=populate(graph,grid,wet,[fixed]);

test('repeat population and road array reorder preserve stable placements and street styles',()=>{
  assert.deepEqual(plan,populate(graph,grid,wet,[fixed]));
  assert.deepEqual(plan,populate({...graph,roads:{...graph.roads,edges:[...graph.roads.edges].reverse()}},grid,wet,[fixed]));
  assert.ok(plan.buildings.length>250);
  const narrow=plan.buildings.filter(b=>b.street==='Rue Saint-Paul Est');
  const broad=plan.buildings.filter(b=>b.street==='Rue McGill');
  assert.ok(narrow.length>25&&broad.length>10);
  assert.ok(narrow.every(b=>b.plan.wall==='limestone'&&b.plan.shop&&b.plan.floors===2));
  assert.ok(broad.some(b=>b.plan.wall==='brick'));
  assert.ok(plan.rejects.water>0&&plan.rejects.space>0&&plan.rejects.slope>0);
});

test('full-loop placement reserves roads, turn cues, landmarks and water',()=>{
  const segments=roadSegments(graph);
  for(const b of plan.buildings) {
    assert.equal(b.plan.stairs,false);
    for(const s of segments) assert.ok(polygonDistance(b.bounds,s.a,s.b)>=6-1e-6,`${b.id} road clearance`);
    for(const r of plan.reserves) {
      assert.ok(!inside([r.x,r.z],b.bounds));
      assert.ok(Math.min(...b.bounds.map((p,i)=>pointDistance([r.x,r.z],p,b.bounds[(i+1)%4])))>=r.radius);
    }
    assert.ok(b.groundMax-b.groundMin<=1.5);
    assert.ok(!wet(b.x,b.z));
  }
  assert.equal(plan.reserves.filter(r=>r.kind==='landmark').length,3);
  assert.ok(plan.reserves.filter(r=>r.kind==='turn').length>=8);
});

test('foundations meet exact terrain triangles across building and tile boundaries',()=>{
  const synthetic={heights:new Float32Array(241*241)};synthetic.heights[242]=100;
  assert.equal(groundAt(synthetic,12.5,12.5),0,'match triangle diagonal, not bilinear interpolation');
  assert.equal(groundAt(synthetic,18.75,18.75),50);
  assert.equal(groundAt(grid,6000,6000),grid.heights.at(-1));
  assert.throws(()=>groundAt(grid,-1,0),/Outside/);
  for(const b of plan.buildings) {
    const g=chunkGeometry(T,[b],grid,true),p=g.attributes.position;
    let grounded=0;
    for(let i=0;i<p.count;i++) {
      assert.ok([p.getX(i),p.getY(i),p.getZ(i)].every(Number.isFinite));
      if(p.getY(i)<b.base+.001) {
        assert.ok(Math.abs(p.getY(i)-groundAt(grid,p.getX(i),p.getZ(i))+.15)<.002);
        grounded++;
      }
    }
    assert.ok(grounded>=4);g.dispose();
  }
});

test('selected #33 mesh is reproducible, attributed, grounded and clear of roads/reserves',async()=>{
  const bytes=read('buildings/footprint.glb');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),fixed.sha256);
  assert.equal(bytes.length,fixed.bytes);assert.equal(fixed.sourceId,8575986);
  const mesh=readFootprint(T,Uint8Array.from(bytes).buffer);
  assert.equal(mesh.geometry.index.count/3,fixed.triangles);
  const poly=fixed.rings[0].slice(0,-1);
  for(const s of roadSegments(graph))assert.ok(polygonDistance(poly,s.a,s.b)>=6);
  for(const r of plan.reserves)assert.ok(!inside([r.x,r.z],poly)&&Math.min(...poly.map((p,i)=>pointDistance([r.x,r.z],p,poly[(i+1)%poly.length])))>=r.radius);
  const p=mesh.geometry.attributes.position,[x,,z]=mesh.translation,roof=fixed.buildings[0].roofMetres;
  for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i)-roof)<1e-4||Math.abs(p.getY(i)-groundAt(grid,p.getX(i)+x,p.getZ(i)+z)+.25)<1e-4);
  const bad=Uint8Array.from(bytes);bad[0]^=1;assert.throws(()=>readFootprint(T,bad.buffer),/Invalid/);
  const {generate}=require('../tools/package-street-footprint.cjs');
  const out=fs.mkdtempSync(path.join(os.tmpdir(),'pilot-building-'));
  try {await generate(out);assert.deepEqual(fs.readFileSync(path.join(out,'footprint.glb')),bytes);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'footprint.json'))),fixed);}
  finally{fs.rmSync(out,{recursive:true,force:true});}
});

test('a newly intersecting road removes affected buildings rather than blocking the rider',()=>{
  const b=plan.buildings[0],crossing={id:'audit-crossing',name:'Synthetic road',
    pts:[[b.z/25,(b.x-20)/25],[b.z/25,(b.x+20)/25]]};
  const revised=populate({...graph,roads:{...graph.roads,edges:[...graph.roads.edges,crossing]}},grid,wet,[fixed]);
  assert.ok(revised.rejects.road>0);
  assert.ok(!revised.buildings.some(candidate=>candidate.id===b.id));
});

test('city-side rows frame the quay opening without occupying the promenade',async()=>{
  const {registry}=await import('../ride-on-quest/play/montreal/landmarks.mjs');
  // The coarse test mask misclassifies the mill. Use it for the houses only.
  const landmarks=registry(graph,grid,()=>false,[fixed]);
  const {buildings}=populate(graph,grid,wet,[fixed],landmarks);
  const beacon=landmarks.find(l=>l.id==='quay-beacon');
  const infill=buildings.filter(b=>b.row!==undefined);
  assert.equal(new Set(buildings.map(b=>b.id)).size,buildings.length);
  for(const row of [0,1,2])assert.ok(infill.some(b=>b.row===row));
  for(const b of infill) {
    if(b.street.startsWith('Route verte'))assert.ok(b.tz>=.65);
    for(const l of landmarks)assert.ok(!overlap(b.bounds,l.bounds));
    for(const a of buildings)if(a!==b && Math.hypot(a.x-b.x,a.z-b.z)<35)
      assert.ok(!overlap(a.bounds,b.bounds));
  }
  assert.ok(infill.some(b=>b.row===2 && b.x<beacon.x && Math.abs(b.z-beacon.z)<25));
});

test('the distant skyline stays outside the local street cache in one mesh',async()=>{
  const {downtown}=await import('../ride-on-quest/play/montreal/street-scene.mjs');
  const mesh=downtown(T),g=mesh.geometry;
  assert.ok(mesh.isMesh && !mesh.material.fog);
  assert.ok(g.index.count/3<=450);
  assert.equal(g.groups.length,0);
  const p=g.attributes.position,roads=roadSegments(graph);
  for(let i=0;i<p.count;i++) {
    const v=[p.getX(i),p.getZ(i)];
    assert.ok(roads.every(s=>pointDistance(v,s.a,s.b)>280));
  }
  g.dispose();mesh.material.dispose();
});

test('Old Port basins approach the road while leaving the beacon and streets dry',async()=>{
  const {basins,inBasin,berths,mountHarbour}=await import('../ride-on-quest/play/montreal/harbour.mjs');
  const segments=roadSegments(graph);
  for(const rows of basins) {
    const polygon=[...rows.map(([z,x])=>[x,z]),...rows.map(([z,,x])=>[x,z]).reverse()];
    const gap=Math.min(...segments.map(s=>polygonDistance(polygon,s.a,s.b)));
    assert.ok(gap>=10 && gap<18,'leave a paved apron beside each basin');
  }
  assert.ok(inBasin(4635,3550));
  assert.ok(!inBasin(4630,3582));
  assert.ok(plan.buildings.every(b=>b.bounds.every(([x,z])=>!inBasin(x,z))));
  for(const [x,z,,length,beam,start] of berths) {
    assert.equal(basins.filter(rows=>z>=rows[0][0] && z<=rows.at(-1)[0]).length,1);
    if(start)assert.ok(!inBasin(start,z) && inBasin(x,z));
    const top=groundAt(grid,x,z)+(length>30?3.8:1.15);
    for(const dx of [-beam/2,beam/2])for(const dz of [-length/2,length/2])
      assert.ok(groundAt(grid,x+dx,z+dz)<top);
  }
  const scene=new T.Scene(),update=mountHarbour(T,scene,(x,z)=>groundAt(grid,x,z));
  assert.equal(scene.children.length,basins.length);
  update(4618,3557,false);
  assert.ok(scene.children.some(o=>o.visible));
  for(const mesh of scene.children) {
    assert.ok(mesh.geometry.index.count/3<1500);
    assert.ok([...mesh.geometry.attributes.position.array].every(Number.isFinite));
  }
  update(1700,3100,true);
  assert.ok(scene.children.every(o=>!o.visible));
});

test('canopy, canal and park placements are repeatable and respect the street scene',async()=>{
  const {vegetation,plantedCover,mountVegetation}=await import('../ride-on-quest/play/montreal/vegetation.mjs');
  const {registry}=await import('../ride-on-quest/play/montreal/landmarks.mjs');
  const {berths,inBasin}=await import('../ride-on-quest/play/montreal/harbour.mjs');
  const {decodeCover,surface:S,canopy,sample}=await import('../ride-on-quest/play/montreal/land-cover.mjs');
  const landmarks=registry(graph,grid,()=>false,[fixed]);
  const population=populate(graph,grid,wet,[fixed],landmarks);
  const cover=decodeCover(read('old-port.lc'));
  const run=data=>vegetation(graph,grid,wet,data,population,landmarks);
  const plants=run(cover),fallback=run(null);
  assert.deepEqual(plants,run(cover));
  const sparse=run(new Uint8Array(cover.length));
  assert.deepEqual(sparse.slice(0,fallback.length),fallback);
  assert.ok(sparse.slice(fallback.length).every(p=>p.kind==="rocks"));
  assert.ok(fallback.some(p=>p.kind==='pine' && p.x<2200));
  assert.ok(plants.some(p=>p.kind==='shrub' && sample(cover,p.x,p.z)===S.grass));
  assert.ok(plants.some(p=>p.kind==='maple' && (sample(cover,p.x,p.z)&canopy)));
  assert.ok(plants.some(p=>p.kind==='rocks'));
  const segments=roadSegments(graph),plots=[fixed,...landmarks,...population.buildings];
  for(const {x,z,y,kind} of plants){
    const p=[x,z],r={rocks:2,shrub:1.7,pine:2.6,birch:2.4,maple:3.4}[kind];
    assert.equal(y,groundAt(grid,x,z));
    assert.ok(!wet(x,z) && !inBasin(x,z));
    assert.ok(!segments.some(s=>pointDistance(p,s.a,s.b)<6+r));
    assert.ok(!population.reserves.some(q=>Math.hypot(q.x-x,q.z-z)<q.radius+r));
    assert.ok(!berths.some(([bx,bz,,len,beam,start])=>x+r>=(start??bx-beam/2) &&
      x-r<=bx+beam/2 && Math.abs(z-bz)<len/2+r));
    assert.ok(!plots.some(q=>inside(p,q.bounds)));
  }
  const lawns=plantedCover(cover,plants);
  assert.deepEqual(cover,decodeCover(read('old-port.lc')));
  assert.ok(lawns.some((id,i)=>id!==cover[i]));
  assert.ok(lawns.every((id,i)=>id===cover[i] || (cover[i]===S.hardscape && id===S.grass)));
  const scene=new T.Scene(),update=mountVegetation(T,scene,plants);
  update(4409,4693,false);
  assert.equal(scene.children.length,5);
  const visible=()=>scene.children.reduce((n,m)=>n+m.count,0);
  assert.ok(visible()>0 && visible()<plants.length);
  const versions=scene.children.map(m=>m.instanceMatrix.version);
  update(4410,4693,true);
  assert.deepEqual(scene.children.map(m=>m.instanceMatrix.version),versions);
  update(1750,2450,false);
  assert.ok(scene.children.find(m=>m.name==='vegetation-pine').visible);
});

test('street furniture uses the intended surfaces and fails closed without coverage',async()=>{
  const {permitted,furniture}=await import('../ride-on-quest/play/montreal/furniture.mjs');
  const {surface:S,canopy}=await import('../ride-on-quest/play/montreal/land-cover.mjs');
  for(const kind of ['sign','hydrant','dock','patio','ring']) {
    for(const id of [S.unknown,S.water,S.road,S.grass,S.timber,S.gravel,canopy,canopy|S.hardscape])
      assert.equal(permitted(kind,id),false);
    for(const id of [S.cobbles,S.hardscape])assert.equal(permitted(kind,id),kind!=='ring');
    assert.equal(permitted(kind,S.quay),['sign','hydrant','ring'].includes(kind));
  }
  assert.deepEqual(furniture(graph,grid,wet,null,plan,[],[]),[]);
});

test('both ride directions share stable, clear furniture sites and reusable meshes',async()=>{
  const {furniture,furnitureRadius}=await import('../ride-on-quest/play/montreal/furniture.mjs');
  const {mountFurniture}=await import('../ride-on-quest/play/montreal/furniture-view.mjs');
  const {vegetation,plantRadius,plantedCover}=await import('../ride-on-quest/play/montreal/vegetation.mjs');
  const {registry}=await import('../ride-on-quest/play/montreal/landmarks.mjs');
  const {basins,mooringPosts,berths,inBasin}=await import('../ride-on-quest/play/montreal/harbour.mjs');
  const {decodeCover}=await import('../ride-on-quest/play/montreal/land-cover.mjs');
  const landmarks=registry(graph,grid,()=>false,[fixed]);
  const population=populate(graph,grid,wet,[fixed],landmarks);
  const cover=decodeCover(read('old-port.lc'));
  const plants=vegetation(graph,grid,wet,cover,population,landmarks);
  const ground=plantedCover(cover,plants);
  const run=(g,data)=>furniture(g,grid,wet,data,population,landmarks,plants);
  const items=run(graph,ground);
  assert.deepEqual(run(graph,new Uint8Array(cover.length)),[]);
  assert.deepEqual(items,run({...graph,roads:{...graph.roads,edges:[...graph.roads.edges].reverse()}},ground));
  assert.deepEqual(new Set(items.map(p=>p.kind)),new Set(Object.keys(furnitureRadius)));
  const segments=roadSegments(graph),posts=basins.flatMap(mooringPosts);
  const plots=[fixed,...landmarks,...population.buildings];
  for(const [i,{kind,x,y,z}] of items.entries()) {
    const p=[x,z],r=furnitureRadius[kind];
    const road=Math.min(...segments.map(s=>pointDistance(p,s.a,s.b)));
    if(kind==='sign'||kind==='hydrant')assert.ok(road-r>3.6 && road+r<5.8);
    else assert.ok(road-r>5.8);
    assert.equal(y,groundAt(grid,x,z));
    assert.ok(!wet(x,z) && !inBasin(x,z));
    assert.ok(!population.reserves.some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+r));
    assert.ok(!plots.some(q=>inside(p,q.bounds)||q.bounds.some((v,j)=>
      pointDistance(p,v,q.bounds[(j+1)%q.bounds.length])<r)));
    assert.ok(!plants.some(q=>Math.hypot(q.x-x,q.z-z)<plantRadius[q.kind]+r));
    assert.ok(!posts.some(([a,b])=>Math.hypot(x-a,z-b)<r+2));
    assert.ok(!berths.some(([bx,bz,,len,beam,start])=>x+r>=(start??bx-beam/2) &&
      x-r<=bx+beam/2 && Math.abs(z-bz)<len/2+r));
    assert.ok(!items.slice(0,i).some(q=>Math.hypot(x-q.x,z-q.z)<r+furnitureRadius[q.kind]));
  }
  const scene=new T.Scene(),update=mountFurniture(T,scene,items);
  update(4758,3159,false);
  assert.equal(scene.children.length,5);
  assert.ok(scene.children.some(m=>m.visible && m.isInstancedMesh));
  for(const m of scene.children) {
    const r=furnitureRadius[m.name.slice('furniture-'.length)],pos=m.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)assert.ok(Math.hypot(pos.getX(i),pos.getZ(i))<=r,m.name);
  }
  update(1700,3100,true);
  assert.ok(scene.children.every(m=>!m.visible));
});
