import {basins,berths,inBasin} from './harbour.mjs';
import {groundAt,pointDistance,roadSegments} from './streets.mjs';
import {sample,surface} from './land-cover.mjs';
import {random} from './facades/kit.mjs';
import {batch} from '../assets/landmark/architecture.mjs';

const tau=2*Math.PI;
export function wildlife(graph,grid,wet,cover,seeds) {
  const pools=[],roads=roadSegments(graph);
  function pool(x,z) {
    // The entire swimming loop, including tails and wakes, fits inside
    // this square. Reserve the hull and the full length of each pier.
    if(berths.some(([bx,bz,,length,beam,start])=>x+8>=(start??bx-beam/2) &&
      x-8<=bx+beam/2 && Math.abs(z-bz)<length/2+8))return;
    if(roads.some(({a,b})=>pointDistance([x,z],a,b)<13) ||
      pools.some(p=>Math.hypot(x-p.x,z-p.z)<56))return;
    for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
      const u=x+i,v=z+j;
      if(!wet(u,v) && !inBasin(u,v))return;
      const id=sample(cover,u,v);
      if(id!==surface.water && id!==surface.unknown)return;
    }
    const rng=random('geese:'+x+':'+z);
    pools.push({x,z,count:rng()<.6?2:3,phase:rng()*tau,rate:.12+rng()*.09});
  }
  for(const p of seeds)if(p.kind==='goose')pool(p.x,p.z);
  // The authored basins cut into land on the source shoreline raster.
  for(const rows of basins)for(let i=1;i<rows.length;i++) {
    const [az,ax]=rows[i-1],[bz,bx]=rows[i];
    for(let z=az+12;z<bz;z+=21)pool(ax+(bx-ax)*(z-az)/(bz-az)+10,z);
  }
  // Broad circuits over open water and the wooded flanks of Mount Royal.
  // Keep the low flights away from the wheel, clock, mill and summit cross.
  const flights=[
    [4876,3033,39,5],[4764,3338,37,3],[4695,3605,38,5],
    [4688,3880,43,4],[4737,4280,45,5],[4775,4540,48,3],
    [1820,2420,65,5],[1490,2730,62,3],[1940,2900,76,5]
  ].map(([x,z,r,count],i)=>{
    const rng=random('flight:'+x+':'+z);
    let high=-Infinity;
    for(let a=0;a<tau;a+=tau/48)for(const d of [r-12,r,r+12])
      high=Math.max(high,groundAt(grid,x+d*Math.cos(a),z+d*Math.sin(a)));
    return {x,z,r,count,y:high+(x<2500?23:21),rate:(i%2?-1:1)*(9+rng()*3)/r,phase:rng()*tau};
  });
  return {pools,flights};
}

export function swimmer(p,i,time) {
  const a=p.phase+time*p.rate+i*tau/p.count;
  return {x:p.x+3.6*Math.cos(a),z:p.z+2.7*Math.sin(a),
    yaw:Math.atan2(-3.6*Math.sin(a),2.7*Math.cos(a)),bob:.045*Math.sin(3*a+i)};
}

// Trailing pairs take slightly wider and tighter paths around the same
// centre. Their noses follow the tangent and the flock banks into the turn.
export function flightPose(p,i,time) {
  const side=Math.sign(p.rate),row=Math.ceil(i/2);
  const a=p.phase+time*p.rate-side*row*5/p.r;
  const d=p.r+row*(i%2?4:-4);
  const beat=time*(2.3+i*.035)*tau+i*1.7;
  const effort=Math.min(1,Math.max(0,.6+1.6*Math.sin(time*1.25+p.phase+i*.4)));
  return {x:p.x+Math.cos(a)*d,z:p.z+Math.sin(a)*d,
    y:p.y+1.4*Math.sin(a*2)+row*.36+.09*effort*Math.sin(beat),
    yaw:-a+(side<0?Math.PI:0),bank:side*Math.atan(d*p.rate*p.rate/9.81),
    flap:.12+effort*.65*Math.sin(beat)};
}

const black=0x201f24,brown=0x856750,cream=0xfff4dd;
function goose(T,flying) {
  const {box,part,finish}=batch(T);
  const body=new T.SphereGeometry(1,8,5).scale(.34,.31,.66);
  part(body,brown,0,0,0);
  box(cream,.39,.16,.72,0,-.18,.02);
  box(black,.32,.13,.35,0,.01,-.62);
  const h=flying?.13:.79,z=flying?1.12:.47;
  if(flying)box(black,.145,.15,.8,0,h,.76);
  else {
    box(black,.155,h,.17,0,h/2,z);
    for(const s of [-1,1]){
      box(0x503e35,.105,.16,.78,.28*s,.07,-.06);
      box(0xb7dfe1,.045,.018,1.06,.46*s,-.045,-.83,0,-s*.22);
    }
  }
  box(black,.245,.235,.32,0,h,z);
  box(cream,.26,.105,.18,0,h-.045,z);
  box(black,.145,.09,.2,0,h-.01,z+.21);
  return finish();
}

function wing(T,side) {
  const {part,finish}=batch(T);
  // Swept, tapered primaries and a raised elbow. Hinge about the shoulder.
  const shape=new T.PlaneGeometry(1,1,2,1);
  shape.setAttribute('position',new T.Float32BufferAttribute([
    0,0,.27, .84,.18,.18, 1.85,.02,-.39,
    0,0,-.32, .84,.18,-.42, 1.68,.02,-.61
  ],3));
  shape.computeVertexNormals();
  shape.scale(side,1,1);
  part(shape,black,0,0,0);
  const mesh=finish();
  mesh.material.side=T.DoubleSide;
  return mesh;
}

export function mountWildlife(T,scene,grid,{pools,flights}) {
  const total=list=>list.reduce((n,p)=>n+p.count,0);
  function instances(name,source,n) {
    const mesh=new T.InstancedMesh(source.geometry,source.material,n);
    mesh.name=name;
    mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  }
  const swimming=instances('swimming-geese',goose(T,false),total(pools));
  const flying=instances('flying-geese',goose(T,true),total(flights));
  const wings=[-1,1].map(side=>instances('goose-wing',wing(T,side),total(flights)));
  const meshes=[swimming,flying,...wings],pose=new T.Object3D();
  function put(mesh,p,y,roll,scale) {
    pose.position.set(p.x,y,p.z);
    pose.rotation.set(0,p.yaw,roll,'YXZ');
    pose.scale.setScalar(scale);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++,pose.matrix);
  }
  return (x,z,night,time)=>{
    for(const m of meshes)m.count=0;
    if(!night) {
      for(const pool of pools) {
        if(Math.hypot(x-pool.x,z-pool.z)>160)continue;
        for(let i=0;i<pool.count;i++) {
          const p=swimmer(pool,i,time);
          put(swimming,p,groundAt(grid,p.x,p.z)+.09+p.bob,0,i===0?1.35:1.12);
        }
      }
      for(const flock of flights) {
        if(Math.hypot(x-flock.x,z-flock.z)>flock.r+265)continue;
        for(let i=0;i<flock.count;i++) {
          const p=flightPose(flock,i,time);
          put(flying,p,p.y,p.bank,1.4);
          put(wings[0],p,p.y,p.bank-p.flap,1.4);
          put(wings[1],p,p.y,p.bank+p.flap,1.4);
        }
      }
    }
    for(const m of meshes) {
      m.visible=m.count>0;
      if(m.visible)m.instanceMatrix.needsUpdate=true;
    }
  };
}
