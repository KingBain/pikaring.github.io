// #33: source-neutral footprints -> batched, indexed GLB tiles. No downloads.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const T = require('../../ride-on-quest/play/renderer/vendor/three.min.js');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function footprint(building) {
  if (!Number.isSafeInteger(building.id) || !Array.isArray(building.rings) || !building.rings.length)
    throw Error('Invalid footprint identity or rings');
  for (const ring of building.rings) {
    if (ring.length < 4 || ring.some(p => p.length !== 2 || !p.every(Number.isFinite)) ||
        ring[0].some((v,i) => v !== ring.at(-1)[i])) throw Error(`Invalid closed ring ${building.id}`);
    // Reject self intersections, touching edges and zero-length edges rather than invent repairs.
    const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const on = (a,b,c) => cross(a,b,c) === 0 && c.every((v,k) => v >= Math.min(a[k],b[k]) && v <= Math.max(a[k],b[k]));
    for (let i=0;i<ring.length-1;i++) {
      const a=ring[i], b=ring[i+1];
      if (a.every((v,k)=>v===b[k])) throw Error('Zero length edge');
      for (let j=i+2;j<ring.length-1;j++) {
        if (i===0 && j===ring.length-2) continue;
        const c=ring[j], d=ring[j+1];
        if ((cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0) ||
            on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)) throw Error('Self intersecting ring');
      }
    }
  }
  if (!(building.area > 0) || !Number.isFinite(building.area)) throw Error('Invalid footprint area');
  const contains = (ring, point) => {
    let inside=false;
    for(let i=0,j=ring.length-2;i<ring.length-1;j=i++) {
      const a=ring[i],b=ring[j];
      if((a[1]>point[1])!==(b[1]>point[1]) &&
         point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
    }
    return inside;
  };
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const on=(a,b,c)=>cross(a,b,c)===0 && c.every((v,k)=>v>=Math.min(a[k],b[k]) && v<=Math.max(a[k],b[k]));
  for(let i=1;i<building.rings.length;i++) {
    const hole=building.rings[i];
    if(!contains(building.rings[0],hole[0])) throw Error('Courtyard outside footprint');
    for(let j=0;j<i;j++) {
      const other=building.rings[j];
      if(j>0 && (contains(other,hole[0]) || contains(hole,other[0]))) throw Error('Nested courtyards');
      for(let a=0;a<hole.length-1;a++) for(let b=0;b<other.length-1;b++) {
        const p=hole[a],q=hole[a+1],r=other[b],s=other[b+1];
        if((cross(p,q,r)*cross(p,q,s)<0 && cross(r,s,p)*cross(r,s,q)<0) ||
           on(p,q,r)||on(p,q,s)||on(r,s,p)||on(r,s,q)) throw Error('Intersecting courtyard');
      }
    }
  }
  const height = building.heightMetres;
  if (height !== undefined && (!Number.isFinite(height) || height <= 0 || height > 300))
    throw Error('Invalid measured height');
  // The source adapter must opt into measured height; register altitude is never a roof height.
  const estimated = height === undefined;
  const floors = 2 + parseInt(hash(String(building.id)).slice(0,8),16)%3;
  return {height: estimated ? floors*3.2+.6 : height, estimated};
}

function sampleGround(grid, x, z) {
  if (![x,z].every(Number.isFinite) || x < 0 || z < 0 || x > 6000 || z > 6000)
    throw Error('Footprint outside terrain');
  const c=Math.min(239,Math.floor(x/25)), r=Math.min(239,Math.floor(z/25));
  const u=x/25-c, v=z/25-r;
  const y=(1-v)*((1-u)*grid.heights[r*241+c]+u*grid.heights[r*241+c+1])+
    v*((1-u)*grid.heights[(r+1)*241+c]+u*grid.heights[(r+1)*241+c+1]);
  if (!Number.isFinite(y)) throw Error('Missing terrain height');
  return y;
}

function mesh(building, ground, origin) {
  const policy=footprint(building);
  const rings=building.rings.map(r=>r.slice(0,-1).map(([x,z])=>new T.Vector2(x-origin[0],origin[1]-z)));
  const shape=new T.Shape(rings[0]);
  shape.holes=rings.slice(1).map(r=>new T.Path(r));
  const geometry=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:1,steps:1});
  geometry.rotateX(-Math.PI/2);
  const p=geometry.attributes.position;
  let area=0;
  for(let i=0;i<p.count;i+=3) {
    const [a,b,c]=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,i+j));
    const n=b.sub(a).cross(c.sub(a));
    if(n.y>0) area+=n.y/2;
  }
  if(Math.abs(area-building.area)>Math.max(1,building.area*.01)) throw Error('Triangulation area mismatch');
  const bases=building.rings.flat().map(([x,z])=>ground(x,z));
  if(!bases.every(Number.isFinite)) throw Error('Missing terrain height');
  const roof=Math.max(...bases)+policy.height;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i)+origin[0], z=p.getZ(i)+origin[1];
    p.setY(i,p.getY(i)>.5 ? roof : ground(x,z)-.25);
  }
  geometry.computeVertexNormals();
  return {geometry, metadata:{id:building.id, heightMetres:policy.height,
    heightEstimated:policy.estimated, roofline:'flat', rooflineEstimated:true,
    groundMinMetres:Math.min(...bases), groundMaxMetres:Math.max(...bases),
    roofMetres:roof, courtyardCount:building.rings.length-1, roofAreaMetres2:area}};
}

function glb(parts, origin) {
  const positions=[], normals=[], indices=[], seen=new Map();
  const buildings=[];
  for(const {geometry,metadata} of parts) {
    const first=indices.length;
    const p=geometry.attributes.position, n=geometry.attributes.normal;
    for(let i=0;i<p.count;i++) {
      const xyz=[p.getX(i),p.getY(i),p.getZ(i)], normal=[n.getX(i),n.getY(i),n.getZ(i)];
      const key=[...xyz,...normal].join(',');
      if(!seen.has(key)) {seen.set(key,positions.length/3);positions.push(...xyz);normals.push(...normal);}
      indices.push(seen.get(key));
    }
    buildings.push({...metadata,firstIndex:first,indexCount:indices.length-first});
  }
  const pbuf=Buffer.alloc(positions.length*4), nbuf=Buffer.alloc(normals.length*4), ibuf=Buffer.alloc(indices.length*4);
  positions.forEach((v,i)=>pbuf.writeFloatLE(v,i*4));normals.forEach((v,i)=>nbuf.writeFloatLE(v,i*4));
  indices.forEach((v,i)=>ibuf.writeUInt32LE(v,i*4));
  const bin=Buffer.concat([pbuf,nbuf,ibuf]);
  const min=[0,1,2].map(a=>Math.min(...positions.filter((_,i)=>i%3===a)));
  const max=[0,1,2].map(a=>Math.max(...positions.filter((_,i)=>i%3===a)));
  const json={asset:{version:'2.0',generator:'ride-on-quest buildings v1'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{mesh:0,translation:[origin[0],0,origin[1]]}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0}],extras:{buildings}}],
    materials:[{name:'estimated-masonry',pbrMetallicRoughness:{baseColorFactor:[.58,.54,.46,1],metallicFactor:0,roughnessFactor:1}}],
    buffers:[{byteLength:bin.length}],bufferViews:[
      {buffer:0,byteOffset:0,byteLength:pbuf.length,target:34962},
      {buffer:0,byteOffset:pbuf.length,byteLength:nbuf.length,target:34962},
      {buffer:0,byteOffset:pbuf.length+nbuf.length,byteLength:ibuf.length,target:34963}],
    accessors:[{bufferView:0,componentType:5126,count:positions.length/3,type:'VEC3',min,max},
      {bufferView:1,componentType:5126,count:normals.length/3,type:'VEC3'},
      {bufferView:2,componentType:5125,count:indices.length,type:'SCALAR'}]};
  const raw=Buffer.from(JSON.stringify(json));
  const jbuf=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]);
  const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);
  header.writeUInt32LE(28+jbuf.length+bin.length,8);header.writeUInt32LE(jbuf.length,12);header.writeUInt32LE(0x4e4f534a,16);
  const bh=Buffer.alloc(8);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);
  return {bytes:Buffer.concat([header,jbuf,bh,bin]),buildings,triangles:indices.length/3,vertices:positions.length/3,min,max};
}

function build(block, ground) {
  if (!block.buildings?.length) throw Error('No buildings');
  const groups=new Map(), ids=new Set();
  for(const b of [...block.buildings].sort((a,b)=>a.id-b.id)) {
    if(ids.has(b.id)) throw Error('Duplicate building ID; source adapter must assign stable part IDs');
    ids.add(b.id);footprint(b);
    const ring=b.rings[0].slice(0,-1);
    const origin=[0,1].map(a=>Math.floor(ring.reduce((s,p)=>s+p[a],0)/ring.length/250)*250);
    const key=origin.join('-');
    if(!groups.has(key)) groups.set(key,{origin,parts:[]});
    groups.get(key).parts.push(mesh(b,ground,origin));
  }
  return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([key,{origin,parts}])=>({name:`buildings-${key}.glb`,origin,...glb(parts,origin)}));
}

async function main() {
  const [source,terrain,out]=process.argv.slice(2);
  if(!out) throw Error('Usage: node tools/geo/buildings.cjs block.json terrain.bin OUTPUT_OUTSIDE_CHECKOUT');
  const root=path.resolve(__dirname,'../..'), dest=path.resolve(out);
  if(dest===root || dest.startsWith(root+path.sep)) throw Error('Keep generated meshes outside checkout');
  const {decode}=await import(pathToFileURL(path.join(root,'ride-on-quest/play/renderer/montreal-grid.mjs')));
  const raw=fs.readFileSync(terrain), input=fs.readFileSync(source);
  const grid=decode(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
  const tiles=build(JSON.parse(input), (x,z)=>sampleGround(grid,x,z));
  fs.mkdirSync(dest,{recursive:true});
  const manifest={format:'glTF 2.0',axes:'east, up, south; metres CGVD28',revision:1,
    sourceSha256:hash(input),terrainSha256:hash(raw),
    attribution:'Québec MRNF, Référentiel québécois sur les bâtiments (Ville de Montréal), BATI20260601; CC BY 4.0. Projected and simplified footprints; estimated extrusion and terrain alignment.',
    heightPolicy:'Missing heights: (2 + first 32 SHA-256 bits of decimal source ID modulo 3) storeys * 3.2 m + 0.6 m. Measured heightMetres must be independently verified. Roof is flat and estimated. Base follows packaged terrain minus 0.25 m; roof is highest footprint vertex plus height.',
    tiles:tiles.map(({bytes,...tile})=>({...tile,bytes:bytes.length,sha256:hash(bytes)}))};
  for(const tile of tiles) fs.writeFileSync(path.join(dest,tile.name),tile.bytes);
  fs.writeFileSync(path.join(dest,'buildings.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(JSON.stringify(manifest,null,2));
}
if(require.main===module) main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={build,mesh,footprint,sampleGround};
