// Authored streetscape placement. Source roads, route distances and profiles stay unchanged.
import {inBasin} from './harbour.mjs';
import {planBlock, random, buildBlock} from './facades/kit.mjs';
export const policy = Object.freeze({version:1,roadClearance:6,frontage:9,turnRadius:22,landmarkRadius:50,tile:100,maxSlope:1.5});

// Match the terrain's actual two triangles, including the diagonal. Bilinear
// sampling would leave gaps where the four corners aren't coplanar.
export function groundAt(grid,x,z) {
  if(!Number.isFinite(x+z)||x<0||z<0||x>6000||z>6000) throw Error('Outside pilot terrain');
  const c=Math.min(239,Math.floor(x/25)),r=Math.min(239,Math.floor(z/25)),u=x/25-c,v=z/25-r;
  const h=(rr,cc)=>grid.heights[rr*241+cc];
  return u+v<=1 ? h(r,c)+(h(r,c+1)-h(r,c))*u+(h(r+1,c)-h(r,c))*v :
    h(r+1,c+1)+(h(r+1,c)-h(r+1,c+1))*(1-u)+(h(r,c+1)-h(r+1,c+1))*(1-v);
}
export function pointDistance(p,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);
}
export function inside(p,poly) {
  let yes=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++) {
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]) yes=!yes;
  }
  return yes;
}
function segmentDistance(a,b,c,d) {
  const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  if(cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0) return 0;
  return Math.min(pointDistance(a,c,d),pointDistance(b,c,d),pointDistance(c,a,b),pointDistance(d,a,b));
}
export function polygonDistance(poly,a,b) {
  if(inside(a,poly)||inside(b,poly))return 0;
  return Math.min(...poly.map((p,i)=>segmentDistance(p,poly[(i+1)%poly.length],a,b)));
}
export function overlap(a,b) {
  // Separating axes of oriented rectangles (touching counts as overlap).
  for(const poly of [a,b])for(let i=0;i<2;i++) {
    const p=poly[i],q=poly[i+1],axis=[q[1]-p[1],p[0]-q[0]];
    const values=poly=>poly.map(p=>p[0]*axis[0]+p[1]*axis[1]);
    const aa=values(a),bb=values(b);
    if(Math.max(...aa)<Math.min(...bb)||Math.max(...bb)<Math.min(...aa))return false;
  }
  return true;
}
export function roadSegments(graph) {
  return [...graph.roads.edges].sort((a,b)=>a.id.localeCompare(b.id)).flatMap(e=>
    e.pts.slice(1).map((p,i)=>({id:e.id,a:[e.pts[i][1]*25,e.pts[i][0]*25],b:[p[1]*25,p[0]*25]})));
}
export function reservations(graph) {
  const edges=new Map(graph.roads.edges.map(e=>[e.id,e]));
  const course=graph.courses.find(c=>c.id==='old-port'),result=[];
  for(const id of ['aq-16-23723','aq-85-88215','aq-97-547777']) {
    const pts=edges.get(id).pts,a=pts[0],b=pts.at(-1);
    result.push({kind:'landmark',id,x:(a[1]+b[1])*12.5,z:(a[0]+b[0])*12.5,radius:policy.landmarkRadius});
  }
  const oriented=course.roads.map((id,i)=>{const p=edges.get(id).pts;return course.directions[i]===1?p:[...p].reverse();});
  for(let i=0;i<oriented.length;i++) {
    const a=oriented[i],b=oriented[(i+1)%oriented.length],p=a.at(-1),q=a.at(-2),r=b[1];
    const dot=(p[0]-q[0])*(r[0]-p[0])+(p[1]-q[1])*(r[1]-p[1]);
    const cos=dot/(Math.hypot(p[0]-q[0],p[1]-q[1])*Math.hypot(r[0]-p[0],r[1]-p[1]));
    if(cos<Math.cos(Math.PI/6) || i===oriented.length-1)
      result.push({kind:'turn',id:course.roads[i],x:p[1]*25,z:p[0]*25,radius:policy.turnRadius});
  }
  return result;
}
export function footprint(b) {
  // Includes cornices, dormers, windows and the full awning; stairs are disabled.
  return [[-b.plan.width/2-.3,-1.5],[b.plan.width/2+.3,-1.5],
    [b.plan.width/2+.3,b.plan.depth+.3],[-b.plan.width/2-.3,b.plan.depth+.3]].map(([u,v])=>
      [b.x+b.tx*u-b.tz*v,b.z+b.tz*u+b.tx*v]);
}
// Both passes share the same road, slope, water and reservation checks.
export function plotter(graph,grid,wet,landmarks,{buildings:accepted,reserves,fixed,rejects}) {
  const segments=roadSegments(graph);
  // Leave the quay between the waterfront attractions and the cycle path open.
  const plots=landmarks.map(l=>l.bounds);
  for(const l of landmarks.filter(l=>l.promenade)) {
    const c=Math.cos(l.yaw),s=Math.sin(l.yaw);
    plots.push([[-80,-4],[80,-4],[80,26],[-80,26]].map(([x,z])=>
      [l.x+c*x+s*z,l.z-s*x+c*z]));
  }
  // Reject distant roads before the more expensive polygon checks.
  return function place(b) {
    const poly=footprint(b);
    if(poly.some(([x,z])=>x<0||z<0||x>6000||z>6000))return;
    if(reserves.some(r=>inside([r.x,r.z],poly)||Math.min(...poly.map((v,i)=>pointDistance([r.x,r.z],v,poly[(i+1)%4])))<r.radius)) {rejects.space++;return;}
    const centre=[b.x,b.z];
    const radius=Math.max(...poly.map(([x,z])=>Math.hypot(x-b.x,z-b.z)));
    if(segments.some(({a,b})=>pointDistance(centre,a,b)<radius+policy.roadClearance &&
       polygonDistance(poly,a,b)<policy.roadClearance)) {rejects.road++;return;}
    if(plots.some(bounds=>overlap(bounds,poly)) || fixed.some(f=>overlap(f.bounds,poly)) || accepted.some(a=>Math.hypot(a.x-b.x,a.z-b.z)<35 && overlap(a.bounds,poly))) {rejects.overlap++;return;}
    const samples=[];let water=false;
    for(let u=-b.plan.width/2-.3;u<=b.plan.width/2+.3+2;u+=2)for(let v=-1.5;v<=b.plan.depth+.3+2;v+=2) {
      const uu=Math.min(u,b.plan.width/2+.3),vv=Math.min(v,b.plan.depth+.3),x=b.x+b.tx*uu-b.tz*vv,z=b.z+b.tz*uu+b.tx*vv;
      if(wet(x,z) || inBasin(x,z))water=true;
      samples.push(groundAt(grid,x,z));
    }
    if(water){rejects.water++;return;}
    const min=Math.min(...samples),max=Math.max(...samples);
    if(max-min>policy.maxSlope){rejects.slope++;return;}
    b.base=max+.05;b.groundMin=min;b.groundMax=max;b.bounds=poly;
    b.tile=Math.floor(b.x/policy.tile)+'-'+Math.floor(b.z/policy.tile);
    accepted.push(b);
    return true;
  };
}

export function populate(graph,grid,wet=()=>false,fixed=[],landmarks=[]) {
  const population={policy,buildings:[],reserves:reservations(graph),rejects:{road:0,water:0,space:0,slope:0,overlap:0},fixed};
  const place=plotter(graph,grid,wet,landmarks,population);
  const used=new Set(graph.courses.find(c=>c.id==='old-port').roads);
  const streets=graph.roads.edges.filter(e=>used.has(e.id)).sort((a,b)=>a.id.localeCompare(b.id));
  for(const edge of streets) {
    const pts=(edge.a<edge.b?edge.pts:[...edge.pts].reverse()).map(([r,c])=>[c*25,r*25]);
    for(let s=1;s<pts.length;s++) {
      const a=pts[s-1],q=pts[s],len=Math.hypot(q[0]-a[0],q[1]-a[1]),tx=(q[0]-a[0])/len,tz=(q[1]-a[1])/len;
      for(let slot=0,at=8;at<len-6;slot++) {
        const seed=`street-v1:${edge.id}:${s}:${slot}`,rng=random(seed),p=planBlock(seed,1)[0];
        const tight=/Saint-Paul/.test(edge.name);
        const gap=tight?1+rng()*2:3+rng()*6;
        at+=p.width/2;
        if(at+p.width/2>len-5)break;
        for(const sign of [-1,1]) {
          const authored=planBlock(seed+':'+sign,1)[0],sideRandom=random(seed+':'+sign+':materials');
          const b={id:seed+':'+sign,road:edge.id,street:edge.name,x:a[0]+tx*at-tz*sign*policy.frontage,
            z:a[1]+tz*at+tx*sign*policy.frontage,tx:tx*sign,tz:tz*sign,
            plan:{...authored,width:p.width,id:seed+':'+sign,x:-p.width/2,stairs:false,roofMaterial:sideRandom()>.5?'copper':'slate',
              floors:tight?2:authored.floors,wall:tight || /Notre-Dame/.test(edge.name)?'limestone':rng()>.55?'brick':'limestone',
              shop:tight||authored.shop}};
          place(b);
        }
        at+=p.width/2+gap;
      }
    }
  }
  // Keep the original façades first. Try narrower plots across short segment
  // seams, then step back inland on the Old Port stretch of Route verte.
  // The last row is deep enough to read behind the 50 m beacon clearing.
  for(const [row,setback] of [9,32,62].entries()) for(const edge of streets) {
    const quay=edge.name.startsWith('Route verte');
    if((row && !quay) || /canal/i.test(edge.name))continue;
    for(let i=1;i<edge.pts.length;i++) {
      const [r,c]=edge.pts[i-1],[rr,cc]=edge.pts[i];
      const len=Math.hypot(rr-r,cc-c)*25;
      if(len<1)continue;
      for(const sign of [-1,1]) {
        const tx=sign*(cc-c)*25/len,tz=sign*(rr-r)*25/len;
        if(quay && tz<.65)continue; // only west-facing offsets, never the river side
        const pitch=row?13:7;
        const count=Math.max(1,Math.floor(len/pitch));
        for(let slot=0;slot<count;slot++) {
          const at=(slot+.5)*len/count;
          const x=c*25+sign*tx*at-tz*setback,z=r*25+sign*tz*at+tx*setback;
          if(quay && (z<2800 || z>4100))continue;
          const id='infill:'+edge.id+':'+i+':'+sign+':'+row+':'+slot;
          const rng=random(id),width=row?9+Math.floor(3*rng()):6;
          const tight=/Saint-Paul/.test(edge.name);
          const plan={...planBlock(id,1)[0],id,width,x:-width/2,stairs:false,
            floors:tight?2:2+row+Math.floor(rng()*2),shop:!row,
            roofMaterial:rng()<.4?'copper':'slate',
            wall:tight || /Notre-Dame/.test(edge.name) || rng()<.6?'limestone':'brick'};
          place({id,road:edge.id,street:edge.name,x,z,tx,tz,plan,row});
        }
      }
    }
  }
  return population;
}
export function chunkGeometry(T,buildings,grid,low=false) {
  const ps=[],ns=[],uvs=[],indices=[];
  // Infill keeps the simpler mesh even in close chunks to bound geometry costs.
  for(const b of buildings) {
    const plan=b.exposed?.length ? {...b.plan,exposed:b.exposed} : b.plan;
    const g=buildBlock(T,[plan],low || b.row!==undefined);
    const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,offset=ps.length/3;
    for(let i=0;i<p.count;i++) {
      const x=b.x+b.tx*p.getX(i)-b.tz*p.getZ(i),z=b.z+b.tz*p.getX(i)+b.tx*p.getZ(i);
      // Sink low-detail door and shop thresholds into each terraced foundation.
      const y=p.getY(i)<(b.row===3 ? .2 : .001) ? groundAt(grid,x,z)-.15 : b.base+p.getY(i);
      ps.push(x,y,z);ns.push(b.tx*n.getX(i)-b.tz*n.getZ(i),n.getY(i),b.tz*n.getX(i)+b.tx*n.getZ(i));uvs.push(uv.getX(i),uv.getY(i));
    }
    for(const i of g.index.array)indices.push(i+offset);
    g.dispose();
  }
  const result=new T.BufferGeometry();result.setAttribute('position',new T.Float32BufferAttribute(ps,3));
  result.setAttribute('normal',new T.Float32BufferAttribute(ns,3));result.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  result.setIndex(indices);result.computeBoundingSphere();return result;
}
