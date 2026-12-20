import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {planBlock,buildBlock,createKit,geometryCost,atlas,palette} from '../ride-on-quest/play/montreal/facades/kit.mjs';
const T=createRequire(import.meta.url)('../ride-on-quest/play/renderer/vendor/three.min.js');

test('stable seeds vary frontage, windows, shops and rooflines without real footprints',()=>{
  const first=planBlock();assert.deepEqual(first,planBlock());
  assert.notDeepEqual(first,planBlock('another-street'));
  for(const property of ['width','bays','shop','roof','windowStyle','wall','awning'])
    assert.ok(new Set(first.map(b=>b[property])).size>1,property);
  for(let i=1;i<first.length;i++) assert.ok(first[i].x>=first[i-1].x+first[i-1].width);
  assert.throws(()=>planBlock('x',0),/frontages/);assert.throws(()=>planBlock('x',33),/frontages/);
});

test('street and distant geometry are deterministic, indexed and share a bounded atlas',()=>{
  const plan=planBlock();
  const near=buildBlock(T,plan),repeat=buildBlock(T,plan),far=buildBlock(T,plan,true);
  for(const [name,attr] of Object.entries(near.attributes)) assert.deepEqual(attr.array,repeat.attributes[name].array);
  assert.deepEqual(near.index.array,repeat.index.array);
  assert.equal(geometryCost(near).triangles,5360);
  assert.equal(geometryCost(far).triangles,1096);
  assert.ok(geometryCost(far).bytes<geometryCost(near).bytes*.25);
  assert.equal(near.boundingBox.max.y,far.boundingBox.max.y,'retain primary roof profile');
  assert.equal(atlas.rgbaBytes,524288);assert.equal(Object.keys(palette).length,atlas.cells);
  for(const g of [near,far]) {
    assert.equal(g.groups.length,0,'one shared material, no per-part draw groups');
    const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
    assert.ok([...g.index.array].every(i=>i<p.count));
    assert.ok([...p.array,...n.array,...uv.array].every(Number.isFinite));
    for(let i=0;i<p.count;i++) {
      assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<1e-5);
      const u=uv.getX(i)*512,v=(1-uv.getY(i))*256;
      for(const value of [u,v]) assert.ok(value%128>=3.999 && value%128<=124.001,'UV stays inside cell gutter');
    }
  }
});

test('individual kit elements compile into the same geometry format',()=>{
  const b=planBlock().find(b=>b.stairs);
  const kit=createKit(T);kit.storefront(b);kit.dormer(0,10,0);kit.staircase(b);
  const g=kit.finish();assert.ok(g.index.count>0);assert.ok(g.boundingBox.min.z<0);
  const empty=kit.finish();assert.equal(empty.index.count,0,'finish releases accumulated components');
});

test('multiple seeded blocks have valid bounds and substantial distant reduction',()=>{
  for(const seed of ['canal','plateau','0','église','shop-row']) {
    const plan=planBlock(seed),near=buildBlock(T,plan),far=buildBlock(T,plan,true);
    assert.ok(near.boundingBox.min.y>-.001);
    assert.ok(near.boundingBox.max.y<20);
    assert.ok(geometryCost(far).triangles<geometryCost(near).triangles*.3);
  }
});

test('preview uses local kit and atlas and preserves a root PIN link',()=>{
  const html=fs.readFileSync('ride-on-quest/play/montreal/facades/index.html','utf8');
  assert.match(html,/href="\.\.\/\.\.\/\.\.\/"/);
  assert.match(html,/src="workshop.mjs"/);
  assert.match(html,/src="\.\.\/\.\.\/renderer\/vendor\/three.min.js"/);
  const svg=fs.readFileSync('ride-on-quest/play/montreal/facades/atlas.svg','utf8');
  assert.match(svg,/width="512" height="256"/);
  assert.doesNotMatch(svg,/<image|(?:href|src)=["']https?:\/\//,'original editable vector art with no external assets');
});
