import {climate,seasonSettings} from '../montreal/seasons.mjs';
import {loadTerrain} from './ui/montreal-view3d.mjs';
import {prepareStreet,mountStreet} from '../montreal/street-scene.mjs';
import {groundAt} from '../montreal/streets.mjs';

export function adaptWorld(graph,grid,RN) {
  const g=graph.grid,c=graph.courses.find(c=>c.id==='old-port');
  const check=ok=>{if(!ok)throw Error('Invalid Old Port world');};
  check(graph.worldId==='montreal' && graph.revision==='aq-b39a483b7c14b2bf' &&
    graph.schemaVersion===1 && g.cell===25 && g.rows===241 && g.cols===241 &&
    g.horizontal==='EPSG:2950' && [g.lat0,g.lat1,g.lon0,g.lon1].every(Number.isFinite) && g.lat0>g.lat1 && g.lon1>g.lon0 &&
    grid.heights.length===241*241 && grid.heights.every(Number.isFinite) &&
    graph.roads.profile && c?.loop && c.start===c.end && c.roads.length>0 &&
    c.roads.length===c.directions.length);
  const island={...g,vScale:1,elev:Array.from({length:241},(_,i)=>grid.heights.subarray(i*241,(i+1)*241))};
  const valid=p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&x>=0&&x<=240);
  for(const e of graph.roads.edges) {
    check(e.id && typeof e.name==='string' && !/[<>]/.test(e.name) &&
      valid(graph.roads.nodes[e.a]) && valid(graph.roads.nodes[e.b]) &&
      e.pts.length>=2 && e.pts.every(valid) && e.profileCm?.every(Number.isSafeInteger) &&
      e.pts[0].every((v,i)=>v===graph.roads.nodes[e.a][i]) &&
      e.pts.at(-1).every((v,i)=>v===graph.roads.nodes[e.b][i]));
  }
  const places={'Waterfront':graph.roads.nodes[c.start]};
  for(const [name,id] of [['Old Port','aq-16-23723'],['Place d’Armes','aq-85-88215'],['Bonsecours Market','aq-97-547777']]) {
    check(c.roads.includes(id));
    const p=graph.roads.edges.find(e=>e.id===id).pts;
    places[name]=p[0].map((x,i)=>(x+p.at(-1)[i])/2);
  }
  const net=RN.build(graph.roads,island,places);
  let node=c.start,dist=0,up=0,maxGrade=0;
  for(const [i,id] of c.roads.entries()) {
    const road=net.roads[net.byName.get(id)],dir=c.directions[i];
    check(road && (dir===1||dir===-1) && node===(dir===1?road.a:road.b));
    node=dir===1?road.b:road.a;
    dist+=road.len;up+=dir===1?road.up:road.down;maxGrade=Math.max(maxGrade,road.maxGrade);
  }
  check(node===c.start && Math.abs(dist-c.metres)<.1 && Math.abs(dist-5214.5)<.1);
  const course={...c,name:'Old Port',level:'Montréal',desc:'Waterfront · McGill · Saint-Paul',dist,up:Math.round(up),maxGrade};
  const map={...graph,island,places,courses:[course],roles:{default:c.id},trialStarts:[],features:{},landmarks:[]};
  return {map,net};
}

export const portEncounter={
  id:'old-port-crow', foe:'crow', warm:60, recovery:60,
  intro:{name:'Dockhand',lines:[
    ['npc','That crow snatched the key to the Clock Tower!'],
    ['hero','I’ll catch it before it reaches the wheel.']
  ]},
  win:'The key is back at the Clock Tower. Thanks for the chase!',
  miss:'The crow got away. We’ll keep watch on the quay.'
};

export async function loadGame(RQ,T) {
  const {grid,shore,graph}=await loadTerrain(T);
  const {map,net}=adaptWorld(graph,grid,RQ.roadnet);
  const assets=await prepareStreet(T,{grid,graph,shore:shore.image});
  RQ.mapData=map;
  RQ.data.WORLD.island='Montréal';
  const environment=climate({});
  RQ.montreal={encounter:portEncounter,net,grid,seasonSettings,
    applySettings(settings){Object.assign(environment,climate(settings));},
    groundAt:(x,z)=>groundAt(grid,x,z),
    mount:(scene,webgl2)=>mountStreet(T,scene,assets,'old-port',webgl2,environment)};

}
