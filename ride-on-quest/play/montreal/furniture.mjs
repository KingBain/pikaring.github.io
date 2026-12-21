import {pointDistance,inside,groundAt,roadSegments} from './streets.mjs';
import {sample,surface as S} from './land-cover.mjs';
import {basins,berths,inBasin,mooringPosts} from './harbour.mjs';
import {plantRadius} from './vegetation.mjs';
import {random} from './facades/kit.mjs';

// Maximum plan radius in metres, including chairs, bike wheels and sign blades.
export const furnitureRadius={sign:.65,hydrant:.45,patio:1.9,dock:2.1,ring:.65,plate:1.75,flag:1.25,lamp:.48,cone:.42};
const sidewalkKinds=new Set(['sign','hydrant','plate','flag','lamp','cone']);
const spacing={dock:70,patio:25,plate:95,flag:170,lamp:36,cone:95};
export function permitted(kind,id) {
  if(kind==='ring')return id===S.quay;
  if(sidewalkKinds.has(kind))return id===S.hardscape||id===S.cobbles||id===S.quay;
  return (kind==='patio'||kind==='dock') && (id===S.hardscape||id===S.cobbles);
}

export function furniture(graph,grid,wet,cover,population,landmarks,plants) {
  // Without a surface classification, leave uncertain areas clear.
  if(!cover)return [];
  const items=[],roads=roadSegments(graph),posts=basins.flatMap(mooringPosts);
  const course=new Set(graph.courses.find(c=>c.id==='old-port').roads);
  // Only compare nearby crowns. All plant and fixture radii sum to <6 m.
  const canopy=new Map();
  for(const q of plants) {
    const key=Math.floor(q.x/16);
    if(!canopy.has(key))canopy.set(key,[]);
    canopy.get(key).push(q);
  }
  const plots=[...population.buildings,...population.fixed,...landmarks].map(({bounds})=>{
    const xs=bounds.map(p=>p[0]),zs=bounds.map(p=>p[1]);
    return {bounds,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...zs),bottom:Math.max(...zs)};
  });
  function place(kind,x,z,angle,label) {
    const r=furnitureRadius[kind],p=[x,z],y=groundAt(grid,x,z);
    const sidewalk=sidewalkKinds.has(kind);
    if(!permitted(kind,sample(cover,x,z)))return;
    // Discard occupied curb slots before checking the entire street grid.
    if(items.some(q=>{
      const gap=q.kind===kind?(spacing[kind]??35):7;
      return (x-q.x)**2+(z-q.z)**2<gap*gap;
    }))return;
    // Fine half-metre street ink owns the 3.6–5.8 m sidewalk, even where
    // the 3 m land cover cannot distinguish a curb from a traffic lane.
    const margin=(sidewalk?3.6:5.8)+r+.15;
    if(roads.some(({a,b})=>x>=Math.min(a[0],b[0])-margin && x<=Math.max(a[0],b[0])+margin &&
      z>=Math.min(a[1],b[1])-margin && z<=Math.max(a[1],b[1])+margin && pointDistance(p,a,b)<margin))return;
    if(population.reserves.some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+r))return;
    if(plots.some(({bounds,left,right,top,bottom})=>x+r>=left && x-r<=right && z+r>=top && z-r<=bottom &&
      (inside(p,bounds)||bounds.some((v,i)=>pointDistance(p,v,bounds[(i+1)%bounds.length])<r))))return;
    if(berths.some(([bx,bz,,length,beam,start])=>x+r+1>=(start??bx-beam/2) &&
      x-r-1<=bx+beam/2 && Math.abs(z-bz)<length/2+r+1))return;
    if(posts.some(([a,b])=>Math.hypot(x-a,z-b)<r+2))return;
    for(let i=Math.floor((x-6)/16);i<=Math.floor((x+6)/16);i++)
      if(canopy.get(i)?.some(q=>Math.abs(z-q.z)<6 && Math.hypot(x-q.x,z-q.z)<plantRadius[q.kind]+r+.25))return;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++) {
      const u=x+i*r,v=z+j*r;
      if(wet(u,v)||inBasin(u,v)||!permitted(kind,sample(cover,u,v)) ||
        Math.abs(groundAt(grid,u,v)-y)>.18)return;
    }
    items.push({kind,x,y,z,angle,...(label?{label}:{})});
    return true;
  }
  // A rescue ring between the existing posts, set back from the water.
  for(const rows of basins)for(let i=1;i<rows.length;i++){
    const [a,left]=rows[i-1],[b,right]=rows[i];
    for(let z=a+13;z<b;z+=23)
      place('ring',left+(right-left)*(z-a)/(b-a)-2.8,z,Math.PI/4);
  }
  for(const {id,a,b} of roads) {
    if(!course.has(id))continue;
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(length<1)continue;
    const tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length;
    const rng=random('furniture-v1:'+id+':'+a);
    for(let d=Math.min(length/2,6+rng()*10);d<length;d+=13+rng()*11){
      for(const sign of [-1,1]) {
        const at=(kind,offset,angle)=>place(kind,a[0]+tx*d-sign*tz*offset,a[1]+tz*d+sign*tx*offset,angle);
        const angle=Math.atan2(-tz,tx);
        if(rng()<.7)at(rng()<.5?'sign':'hydrant',4.85,angle+Math.PI/2);
        if(rng()<.72)at(rng()<.6?'patio':'dock',8.5+rng()*2,angle);
      }
    }
  }
  // Keep the original fixtures first. Give nameplates first choice of the
  // remaining curb space, then stagger the smaller details on either side.
  const names=new Map(graph.roads.edges.map(e=>[e.id,e.name]));
  for(const kind of ['plate','flag','lamp','cone'])for(const {id,a,b} of roads) {
    if(!course.has(id))continue;
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(length<2)continue;
    const tx=(b[0]-a[0])/length,tz=(b[1]-a[1])/length;
    const rng=random(kind+':'+id+':'+a);
    const label=kind==='plate'?names.get(id):undefined;
    const offset=kind==='plate'?5.65:kind==='flag'?5.15:4.85;
    for(let d=Math.min(length/2,3+rng()*9);d<length;d+=12) {
      if(kind==='cone' && rng()>.18)continue;
      const first=rng()<.5?1:-1;
      for(const side of [first,-first]) {
        const x=a[0]+tx*d-side*tz*offset,z=a[1]+tz*d+side*tx*offset;
        if(place(kind,x,z,Math.atan2(tx,tz),label))break;
      }
    }
  }
  return items;
}
