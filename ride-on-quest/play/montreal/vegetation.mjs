import {scenery,park} from '../renderer/ui/montreal-scenery.mjs';
import {sample,grid as crop,canopy,surfaceMask,surface as S} from './land-cover.mjs';
import {berths,inBasin} from './harbour.mjs';
import {pointDistance,inside,roadSegments,groundAt,policy} from './streets.mjs';
import {random} from './facades/kit.mjs';
import {batch} from '../assets/landmark/architecture.mjs';

// Radii include the widest crown at maximum scale.
const radius={maple:3.4,birch:2.4,pine:2.6,shrub:1.7,rocks:2};
const protectedGround=new Set([S.water,S.road,S.timber,S.quay,S.cobbles,S.gravel]);
export function vegetation(graph,grid,wet,cover,population,landmarks) {
  const roads=roadSegments(graph),items=[];
  const quayIds=new Set(graph.roads.edges.filter(e=>e.name.startsWith('Route verte')).map(e=>e.id));
  const quay=roads.filter(s=>quayIds.has(s.id));
  const buckets=new Map();
  function riverSide(x,z) {
    if(x<4590 || z<2650 || z>4520)return false;
    // Preserve the eastern sightline even on the diagonal parts of the quay.
    return quay.some(({a,b})=>{
      if(z<Math.min(a[1],b[1]) || z>Math.max(a[1],b[1]))return false;
      const t=(z-a[1])/(b[1]-a[1]||1);
      return x>=a[0]+t*(b[0]-a[0]);
    });
  }
  const plots=[...population.buildings,...population.fixed,...landmarks].map(({bounds})=>{
    const xs=bounds.map(p=>p[0]),zs=bounds.map(p=>p[1]);
    return {bounds,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...zs),bottom:Math.max(...zs)};
  });
  const surface=(x,z)=>sample(cover,x,z)&surfaceMask;
  function add({x,z,kind,size,angle}) {
    const r=radius[kind],p=[x,z];
    if(!r || protectedGround.has(surface(x,z)))return;
    // Leave open water visible from the promenade and the lookout.
    if(r>2 && (riverSide(x,z) || Math.hypot(x-1730,z-3103)<65))return;
    if(population.reserves.some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+r))return;
    if(berths.some(([bx,bz,,length,beam,start])=>x+r>=(start??bx-beam/2) &&
       x-r<=bx+beam/2 && Math.abs(z-bz)<length/2+r))return;
    if(plots.some(({bounds,left,right,top,bottom})=>x+r>=left && x-r<=right && z+r>=top && z-r<=bottom &&
      (inside(p,bounds)||bounds.some((v,i)=>pointDistance(p,v,bounds[(i+1)%bounds.length])<r))))return;
    if(roads.some(({a,b})=>Math.abs(a[0]-x)<=Math.abs(b[0]-a[0])+10 &&
      Math.abs(a[1]-z)<=Math.abs(b[1]-a[1])+10 && pointDistance(p,a,b)<policy.roadClearance+r))return;
    // Reject shoreline and pier pixels under the crown as well as the trunk.
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const u=x+i*r,v=z+j*r;
      if(wet(u,v)||inBasin(u,v)||protectedGround.has(surface(u,v)))return;
    }
    const key=Math.floor(x/8)+1024*Math.floor(z/8);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const nearby=buckets.get(key+i+1024*j);
      if(nearby?.some(q=>Math.hypot(q.x-x,q.z-z)<radius[q.kind]+r))return;
    }
    const item={x,z,kind,size,angle,y:groundAt(grid,x,z)};
    if(!buckets.has(key))buckets.set(key,[]);
    buckets.get(key).push(item);
    items.push(item);
  }

  // Keep #76's park and bank seeds even without the optional cover file.
  for(const item of scenery(graph,wet))if(item.kind!=='goose')add(item);
  // The preview keeps large symbols far from the road. Fill that gap at
  // rider height with smaller groups along Camillien-Houde.
  const climb=new Set(graph.roads.edges.filter(e=>e.name.includes('Camillien-Houde')).map(e=>e.id));
  for(const {id,a,b} of roads) {
    if(!climb.has(id))continue;
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const rand=random('mount-royal:'+id+':'+a);
    for(let d=rand()*9;d<length;d+=7+rand()*8) {
      const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
      for(const side of [-1,1]) {
        const setback=side*(12+rand()*19);
        const x=a[0]+dx*d-dz*setback,z=a[1]+dz*d+dx*setback;
        if(park(x,z))add({x,z,kind:['pine','maple','birch'][Math.floor(rand()*3)],
          size:.72+.28*rand(),angle:rand()*Math.PI*2});
      }
    }
  }
  if(!cover)return items;
  const rng=random('old-port-groves-v1');
  for(let row=1;row<crop.height-2;row+=3)for(let col=1;col<crop.width-2;col+=3) {
    const x=crop.x+col*crop.cell+rng()*4-2,z=crop.z+row*crop.cell+rng()*4-2;
    const v=sample(cover,x,z),id=v&surfaceMask;
    let kind;
    if(v&canopy)kind=rng()<.65?'maple':'birch';
    else if(id===S.grass)kind='shrub';
    else if(id===S.unknown && (wet(x+9,z)||wet(x-9,z)||wet(x,z+9)||wet(x,z-9)))kind='rocks';
    else continue;
    add({x,z,kind,size:.72+rng()*.28,angle:rng()*Math.PI*2});
  }
  // Authored planting beds on otherwise bare paving. These are game
  // scenery, independent of the source canopy and the rideable streets.
  const beds=random('pocket-gardens-v1');
  for(const [cx,cz,w,d] of [
    [4373,4680,23,50],[4450,4658,19,44], // Rue Smith
    [4056,3815,30,42],[4110,3884,28,16], // Saint-Jacques
    [4625,4440,36,80],[4620,4300,24,75]  // inland side of the canal approach
  ])for(let i=0;i<48;i++) {
    const x=cx+(2*beds()-1)*w,z=cz+(2*beds()-1)*d;
    if(surface(x,z)!==S.hardscape)continue;
    add({x,z,kind:beds()<.36?'shrub':beds()<.65?'maple':'birch',
      size:.7+.3*beds(),angle:beds()*Math.PI*2});
  }
  return items;
}

// Paint small lawns into the ride-only copy of the cover. Preserve the
// fine road canvas, quay, water and all non-paving samples.
export function plantedCover(cover,items) {
  if(!cover)return null;
  const result=cover.slice();
  for(const {x,z,kind} of items) {
    if(kind==='rocks' || sample(cover,x,z)!==S.hardscape)continue;
    const col=Math.round((x-crop.x)/crop.cell),row=Math.round((z-crop.z)/crop.cell);
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++) {
      if(i*i+j*j>5 || col+i<0 || col+i>=crop.width || row+j<0 || row+j>=crop.height)continue;
      const k=(row+j)*crop.width+col+i;
      if(cover[k]===S.hardscape)result[k]=S.grass;
    }
  }
  return result;
}

// One reusable low-poly silhouette per species, with baked face shading.
function model(T,kind) {
  const {part,finish}=batch(T);
  // Open trunks and overlapping tiers omit hidden caps.
  function drum(color,top,bottom,height,y,n,x=0,z=0) {
    const open=y>1 && (bottom<.4 || (y>=6 && y<7));
    part(new T.CylinderGeometry(top,bottom,height,n,1,open),color,x,y,z);
  }
  if(kind==='rocks') {
    drum(0x888985,.65,1.1,1,.1,5,-.7);
    drum(0x646c72,.4,.85,.75,0,5,.85,.3);
    drum(0xb3afa0,.24,.54,.42,0,5,.16,-.9);
  } else if(kind==='shrub') {
    drum(0x41704d,.65,1.1,1.15,.39,6,-.48);
    drum(0x80a646,.54,.89,.87,.25,5,.65,.3);
  } else {
    const birch=kind==='birch';

    drum(birch?0xe5dec5:0x684735,.16,.31,5.2,2.25,6);
    if(kind==='pine') {
      drum(0x20564b,.45,2.55,4,4,7);
      drum(0x30745b,.35,2.05,4.1,6.1,7);
      drum(0x468665,0,1.46,4,8.1,7);
    } else if(birch) {
      drum(0x577e39,2,1.4,2.3,4.8,6);
      drum(0x89a944,1.35,2,2.2,7.05,6);
      drum(0xb2c953,.7,1.35,1.3,8.8,6);
    } else {
      drum(0x28644b,2.9,1.7,2,4.3,7);
      drum(0x408447,2,2.9,2,6.3,7);
      drum(0x6ea64b,1.15,2,1.5,8.05,7);
      drum(0x539745,.82,1.5,1.9,5.8,5,1.75);
    }
  }
  return finish();
}

export function mountVegetation(T,scene,items) {
  const transform=new T.Object3D();
  const groups=Object.keys(radius).map(kind=>{
    const plants=items.filter(p=>p.kind===kind);
    const {geometry,material}=model(T,kind);
    const mesh=new T.InstancedMesh(geometry,material,plants.length);
    mesh.name='vegetation-'+kind;
    mesh.frustumCulled=false;
    scene.add(mesh);
    return {mesh,plants};
  });
  // Refill only after crossing a 40 m cell. The extra ring is beyond
  // the 250 m fog limit, even at the far corner of a cell.
  let lastX,lastZ;
  return (x,z,night)=>{
    const cx=Math.floor(x/40)*40+20,cz=Math.floor(z/40)*40+20;
    for(const {mesh,plants} of groups) {
      mesh.material.color.setScalar(night?.16:1);
      if(cx===lastX && cz===lastZ)continue;
      mesh.count=0;
      for(const p of plants) {
        if((p.x-cx)**2+(p.z-cz)**2>290**2)continue;
        transform.position.set(p.x,p.y,p.z);
        transform.rotation.y=p.angle;
        transform.scale.setScalar(p.size);
        transform.updateMatrix();
        mesh.setMatrixAt(mesh.count++,transform.matrix);
      }
      mesh.visible=mesh.count>0;
      mesh.instanceMatrix.needsUpdate=true;
    }
    lastX=cx;lastZ=cz;
  };
}
