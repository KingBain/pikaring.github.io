import {plotter,footprint,inside,pointDistance} from './streets.mjs';
import {random,planBlock} from './facades/kit.mjs';
import {sample,surface} from './land-cover.mjs';
import {plantRadius} from './vegetation.mjs';
import {furnitureRadius} from './furniture.mjs';

// Authored street walls in east/south metres. The first two coordinates
// start a run and the last two end it. Depth extends along (-tz, tx).
// Independent runs let the streets turn without closing off the river.
const rows=[
  // Smith and Ann: warehouse blocks on both sides and across the bends.
  ['smith-west',4340,4570,4328,4780],
  ['smith-east',4486,4756,4486,4570],
  ['smith-north',4480,4588,4330,4588],
  ['smith-south',4280,4802,4510,4802],
  ['ann',4349,4550,4335,4670],
  ['smith-rise',4437,4750,4445,4590],
  ['smith-yard',4386,4600,4370,4770],
  // West of the path only. Leave the basins, mill and canal bank open.
  ['quay',4633,4090,4633,4400],
  ['canal',4590,4320,4590,4690],
  ['mill-yard',4470,4730,4600,4704],
  // A deeper limestone street wall behind the McGill and Dollard parks.
  ['mcgill',4010,3740,4010,3920],
  ['jacques',4210,3705,3970,3705],
  ['dollard',3990,3912,4170,3930],
  ['square',4068,3890,4180,3680],
  // Cross streets visible through the Notre-Dame and Saint-Paul corners.
  ['notre-dame',4280,3805,4090,3700],
  ['saint-laurent',4460,3160,4360,3360],
  ['saint-paul',4490,3420,4580,3455],
  ['dollard-east',4145,3800,4255,3860],
  ['boulevard',4600,3315,4460,3245],
  ['market-inland',4678,3050,4720,2900],
  ['quay-bend',4650,4350,4650,4510],
  ['old-town',4500,3410,4550,3320]
];

export function addBlocks(graph,grid,wet,cover,population,landmarks,plants,props) {
  if(!cover)return;
  const place=plotter(graph,grid,wet,landmarks,population);
  const occupied=[...plants.map(p=>({x:p.x,z:p.z,r:plantRadius[p.kind]})),
    ...props.map(p=>({x:p.x,z:p.z,r:furnitureRadius[p.kind]}))];
  function clear(b) {
    // Check the interior as well as the centre, including painted lawns.
    for(let u=-b.plan.width/2;u<=b.plan.width/2;u++)for(let v=-1;v<=b.plan.depth;v++) {
      const id=sample(cover,b.x+b.tx*u-b.tz*v,b.z+b.tz*u+b.tx*v);
      if(id!==surface.hardscape)return false;
    }
    const poly=footprint(b);
    return !occupied.some(({x,z,r})=>{
      if(Math.abs(x-b.x)>22 || Math.abs(z-b.z)>22)return false;
      const p=[x,z];
      return inside(p,poly)||poly.some((a,i)=>pointDistance(p,a,poly[(i+1)%4])<r+.25);
    });
  }
  for(const [name,x,z,endX,endZ] of rows) {
    const length=Math.hypot(endX-x,endZ-z),tx=(endX-x)/length,tz=(endZ-z)/length;
    const warehouse=/^(smith|ann|quay|canal|mill)/.test(name);
    for(let d=6;d<length;d+=13) {
      const id='block:'+name+':'+d,rng=random(id);
      const style=planBlock(id,1)[0];
      const floors=(warehouse?3:4)+Math.floor(rng()*3);
      const wall=rng()<(warehouse ? .78 : .28)?'brick':'limestone';
      // Step each lot independently. If a full building would span too
      // much grade or touch a neighbour, retry a shallower, narrower bay.
      for(const [width,depth,offset] of [[12,10,0],[9,7,0],[8,6,12],[8,6,24],[6,5,0]]) {
        const plan={...style,id,x:-width/2,width,depth,wall,floors,stairs:false,
          roof:warehouse?'flat':style.roof,roofMaterial:warehouse?'slate':style.roofMaterial,
          shop:!warehouse,bays:width===12?4:3};
        const b={id,x:x+tx*d-tz*offset,z:z+tz*d+tx*offset,tx,tz,plan,row:3,street:name};
        if(clear(b) && place(b))break;
      }
    }
  }

  // Give exposed end walls windows where the rider can see between lots.
  // Keep shared walls plain. Test from just beyond the middle of each side.
  for(const b of population.buildings) {
    const {x,z,tx,tz,plan}=b;
    b.exposed=[-1,1].filter(side=>{
      const u=side*(plan.width/2+2.5);
      const p=[x+tx*u-tz*plan.depth/2,z+tz*u+tx*plan.depth/2];
      return !population.buildings.some(q=>q!==b && Math.abs(q.x-p[0])<18 &&
        Math.abs(q.z-p[1])<18 && inside(p,q.bounds));
    });
  }
}
