import {skyline} from '../assets/landmark/skyline.mjs';
import {architecture} from '../assets/landmark/architecture.mjs';
import * as core from '../renderer/game/landmarks.js';
import {models,placements} from '../assets/landmark/montreal.mjs';
import {groundAt,roadSegments,polygonDistance,overlap,policy} from './streets.mjs';
const {placeMontreal}=core.default ?? globalThis.RQ.landmarks;

export function shoreMask(image) {
  const pixels=document.createElement('canvas');
  pixels.width=pixels.height=2001;
  const ctx=pixels.getContext('2d');
  ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,2001,2001).data;
  pixels.width=pixels.height=0;
  return (x,z)=>rgba[4*(Math.round(z/3)*2001+Math.round(x/3))]>127;
}

export function registry(graph,grid,wet,fixed=[],list=placements) {
  const roads=roadSegments(graph);
  const entries=placeMontreal(graph,list,models,(x,z)=>groundAt(grid,x,z));
  for(const [i,p] of entries.entries()) {
    const [[west,north],,[east,south]]=p.bounds;
    if(west<0 || north<0 || east>6000 || south>6000 ||
       roads.some(({a,b})=>polygonDistance(p.bounds,a,b)<policy.roadClearance) ||
       fixed.some(f=>overlap(p.bounds,f.bounds)) ||
       entries.slice(0,i).some(q=>overlap(p.bounds,q.bounds)))
      throw Error('Blocked landmark: '+p.id);
    // Visit every 3 m shoreline pixel touched by the exclusion box.
    for(let x=Math.round(west/3);x<=Math.round(east/3);x++)
      for(let z=Math.round(north/3);z<=Math.round(south/3);z++)
        if(wet(x*3,z*3)) throw Error('Wet landmark: '+p.id);
  }
  return entries;
}

function model(T,spec) {
  if(spec.type==='skyline')return skyline(T,spec.name,spec.far);
  if(spec.type==='architecture')return architecture(T,spec.name,spec.far);
  const group=new T.Group();
  function add(geometry,color,x,y,z) {
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color}));
    mesh.position.set(x,y,z);
    group.add(mesh);
  }
  if(spec.type==='authored') {
    for(const [color,w,h,d,x,y,z] of spec.parts)
      add(new T.BoxGeometry(w,h,d),color,x,y,z);
  } else if(spec.type==='procedural') {
    const height=7/spec.tiers;
    for(let i=0;i<spec.tiers;i++) {
      const radius=1.5-i/spec.tiers;
      add(new T.CylinderGeometry(radius-.35,radius,height,spec.sides),
        i%2 ? 0xd0ad75 : 0x594a41,0,(i+.5)*height-1,0);
    }
    add(new T.ConeGeometry(1,2,spec.sides),0xc54828,0,7,0);
  } else throw Error('Unknown landmark model');
  return group;
}

export function mountLandmarks(T,scene,entries,relief=1) {
  const items=entries.map(p=>{
    const root=new T.Group();
    root.name=p.id;
    root.position.set(p.x,p.y*relief,p.z);
    root.rotation.y=p.yaw;
    root.scale.y=relief;
    root.add(model(T,models[p.model]),model(T,models[p.simplified]));
    root.visible=false;
    scene.add(root);
    return {p,root};
  });
  let previousNight;
  return (x,z,seconds=performance.now()/1000,night=false)=>{
    if(previousNight!==night) {
      for(const {root} of items)for(const variant of root.children) {
        variant.traverse(o=>{
          if(!o.material)return;
          const day=o.userData.dayColor??=o.material.color.clone();
          o.material.color.copy(day).multiplyScalar(night?.22:1);
        });
        variant.userData.illuminate?.(night);
      }
      previousNight=night;
    }
    for(const {p,root} of items) {
      const distance=Math.hypot(x-p.x,z-p.z);
      root.visible=distance<=p.visibleTo;
      root.children[0].visible=distance<p.simplifyAt;
      root.children[1].visible=!root.children[0].visible;
      if(root.visible)root.children[root.children[0].visible?0:1].userData.spin?.(seconds);
    }
  };
}
