import {climate,seasons,mountWeather,tintSky} from "../ride-on-quest/play/montreal/seasons.mjs";
import {mountVegetation} from "../ride-on-quest/play/montreal/vegetation.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {groundLayers} from "../ride-on-quest/play/montreal/ground-blend.mjs";
import {grid} from "../ride-on-quest/play/montreal/land-cover.mjs";
import {surface as S,canopy} from '../ride-on-quest/play/montreal/land-cover.mjs';
import {materials,layerFor,groundPixels,groundTexture,size,metres} from '../ride-on-quest/play/montreal/ground-materials.mjs';
const T=createRequire(import.meta.url)('../ride-on-quest/play/renderer/vendor/three.min.js');
const pixels=groundPixels(),stride=size*size*4;
const layer=(data,id)=>data.subarray(layerFor(id)*stride,(layerFor(id)+1)*stride);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

test('all eight #93 ground classes keep the same identity under canopy',()=>{
  assert.deepEqual(materials,[S.water,S.grass,S.hardscape,S.road,S.quay,S.cobbles,S.timber,S.gravel]);
  for(const [index,id] of materials.entries()) {
    assert.equal(layerFor(id),index);
    assert.equal(layerFor(id|canopy),index);
  }
  for(const id of [S.unknown,canopy,9,255])assert.equal(layerFor(id),-1);
});

test('tiles are distinct, opaque and repeatable at 32 texels per metre',()=>{
  assert.equal(size/metres,32);
  assert.equal(pixels.length,524288);
  assert.deepEqual(pixels,groundPixels());
  assert.equal(hash(pixels),'678d4ab717a2ee5524555e81897fd856c64cbd97bc440c756c639b16ed1a4ee2');
  assert.equal(new Set(materials.map(id=>hash(layer(pixels,id)))).size,8);
  for(const id of materials) {
    const tile=layer(pixels,id),tones=new Set();
    for(let i=0;i<tile.length;i+=4) {
      tones.add(tile[i]);
      assert.equal(tile[i+3],255);
    }
    assert.ok(tones.size>=4);
  }
});

test('seasonal ramps change only their own layer and preserve placement',()=>{
  const ramp=[0,0x202020,0x808080,0xaaaaaa,0xffffff];
  const snow=groundPixels({[S.grass]:ramp});
  for(const id of materials) {
    if(id!==S.grass)assert.deepEqual(layer(snow,id),layer(pixels,id));
  }
  const a=layer(pixels,S.grass),b=layer(snow,S.grass),tones=new Map();
  for(let i=0;i<stride;i+=4) {
    if(tones.has(a[i]))assert.equal(b[i],tones.get(a[i]));
    tones.set(a[i],b[i]);
  }
  assert.equal(new Set(tones.values()).size,5);
  for(const invalid of [[],[1,2,3,4,-1],[0,1,2,3,0x1000000],Array(5)])
    assert.throws(()=>groundPixels({[S.water]:invalid}),/five RGB/);
});

test('Three.js uses one repeating array with independent mip chains',()=>{
  const map=groundTexture(T);
  assert.ok(map.isDataArrayTexture && map.generateMipmaps && !map.flipY);
  assert.deepEqual([map.image.width,map.image.height,map.image.depth],[128,128,8]);
  assert.equal(map.wrapS,T.RepeatWrapping);
  assert.equal(map.wrapT,T.RepeatWrapping);
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter);
  assert.equal(map.magFilter,T.NearestFilter);
  assert.deepEqual(map.image.data,pixels);
  map.dispose();
});

test('asphalt stays darker than adjoining stone by day and at night',()=>{
  function brightness(id,factors) {
    const tile=layer(pixels,id);
    let y=0;
    for(let i=0;i<stride;i+=4)
      y+=.2126*tile[i]*factors[0]+.7152*tile[i+1]*factors[1]+.0722*tile[i+2]*factors[2];
    return y/(size*size);
  }
  for(const [light,gap] of [[[1,1,1],40],[[.23,.32,.49],12]])
    for(const id of [S.hardscape,S.quay,S.cobbles])
      assert.ok(brightness(id,light)-brightness(S.road,light)>gap);
});

test('street terrain allocates nothing without cover or WebGL2 and releases both uploads on exit',()=>{
  const data=new Uint8Array(grid.width*grid.height);
  assert.equal(groundLayers(null,null,true),null);
  assert.equal(groundLayers(null,data,false),null);
  const layers=groundLayers(T,data,true);
  const ids=layers.uniforms.coverIds.value,tiles=layers.uniforms.groundTiles.value;
  assert.equal(ids.image.data,data);
  assert.deepEqual([ids.image.width,ids.image.height],[grid.width,grid.height]);
  assert.equal(ids.format,T.RedFormat);
  assert.equal(ids.unpackAlignment,1);
  assert.equal(ids.minFilter,T.NearestFilter);
  assert.equal(ids.magFilter,T.NearestFilter);
  assert.equal(tiles.image.depth,materials.length);
  const released=[];
  for(const t of [ids,tiles])t.addEventListener('dispose',()=>released.push(t));
  layers.dispose();
  assert.deepEqual(released,[ids,tiles]);
});

test('season changes preserve painted roads, tree positions and the original summer colours',()=>{
  const layers=groundLayers(T,new Uint8Array(grid.width*grid.height),true);
  const tiles=layers.uniforms.groundTiles.value;
  const scene=new T.Scene(),update=mountVegetation(T,scene,[{kind:'maple',x:10,y:0,z:20,angle:0}]);
  update(10,20,false);
  const [tree]=scene.children,geometry=tree.geometry;
  const matrix=tree.instanceMatrix.array.slice(),original=geometry.attributes.color.array.slice();
  for(const season of ['spring','autumn','winter','summer']){
    const {plants,ground}=seasons[season];
    layers.recolour(ground);
    update.recolour(plants);
    assert.equal(layers.uniforms.groundTiles.value,tiles);
    assert.deepEqual(layer(tiles.image.data,S.road),layer(pixels,S.road));
    assert.equal(geometry,tree.geometry);
    assert.deepEqual(matrix,tree.instanceMatrix.array);
    const compare=season==='summer'?assert.deepEqual:assert.notDeepEqual;
    compare(geometry.attributes.color.array,original);
    compare(layer(tiles.image.data,S.grass),layer(pixels,S.grass));
  }
  layers.dispose();
});

test('local weather defaults, overrides and low effects share a single particle buffer',()=>{
  assert.deepEqual(climate({season:'constructor',weather:'bad'}),climate({}));
  assert.deepEqual(['spring','summer','autumn','winter'].map(season=>climate({season}).effect),
    ['rain','clear','leaves','snow']);
  assert.equal(climate({season:'winter',weather:'rain'}).effect,'rain');
  const scene=new T.Scene(),update=mountWeather(T,scene);
  update('clear',0,false);
  assert.equal(scene.children.length,0);
  update('snow',5,false);
  const [mesh]=scene.children;
  assert.equal(mesh.geometry.drawRange.count,1200);
  update('leaves',7,true);
  assert.equal(mesh.geometry.drawRange.count,260);
  assert.equal(mesh.material.uniforms.seconds.value,7);
  assert.equal(scene.children.length,1);
  update(climate({season:'winter',weather:'rain',lowEffects:true}).effect,7,true);
  assert.equal(mesh.visible,false);
  const night={zenith:[0,0,.1],horizon:[0,0,.2],sun:0,sunI:.4,night:1,glow:0};
  const original=structuredClone(night);
  tintSky(night,climate({season:'spring'}));
  assert.deepEqual(night,original);
});
