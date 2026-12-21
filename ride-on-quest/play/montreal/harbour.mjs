import {batch} from '../assets/landmark/architecture.mjs';

// Authored Old Port inlets, in metres [south, quay east, river east].
// End the water before the Clock Tower, wheel, beacon and pier approaches.
// Only the street scene uses these cuts. The source shoreline stays intact.
export const basins=[
  [[2965,4850,4922],[3025,4824,4904],[3110,4791,4875]],
  [[3245,4739,4810],[3325,4698,4770],[3390,4675,4747]],
  [[3510,4646,4760],[3550,4633,4708],[3570,4639,4700],
   [3595,4639,4700],[3610,4621,4698],[3650,4619,4698]],
  [[3775,4623,4690],[3825,4627,4698],[3925,4650,4715],[4010,4678,4730]],
  [[4195,4695,4720],[4250,4688,4719],[4335,4683,4717]]
];

export function inBasin(x,z) {
  if(x<4619 || x>4922)return false;
  for(const rows of basins)for(let i=1;i<rows.length;i++) {
    const [a,left,right]=rows[i-1],[b,l,r]=rows[i];
    if(z<a || z>b)continue;
    const t=(z-a)/(b-a);
    return x>=left+t*(l-left) && x<=right+t*(r-right);
  }
  return false;
}

// Reuse the half-metre road canvas. Saturated blue marks water for the
// terrain shader. Streets are painted last, above the stone apron.
export function paintQuays(ctx) {
  ctx.save();
  for(const rows of basins) {
    ctx.beginPath();
    rows.forEach(([z,x],i)=>i?ctx.lineTo(x,z):ctx.moveTo(x,z));
    ctx.lineWidth=2.2;
    ctx.strokeStyle='#414e54';
    ctx.stroke();
    ctx.lineWidth=1.1;
    ctx.strokeStyle='#d4cfb6';
    ctx.stroke();
    for(const [z,,x] of [...rows].reverse())ctx.lineTo(x,z);
    ctx.closePath();
    ctx.fillStyle='#0033ff';
    ctx.fill();
  }
  ctx.restore();
}

export const berths=[
  // east, south, vessel, length, beam, timber pier start (if moored)
  [4859,3005,'sail',13,4,4829],
  [4822,3060,'tug',18,6,4804],
  [4820,3300,'cargo',67,14],
  [4710,3345,'sail',14,4,4685],
  [4745,3550,'ferry',52,14],
  [4635,3628,'tug',13,5,4616],
  [4636,3815,'sail',15,5,4622],
  [4760,3890,'cargo',80,14],
  [4680,3960,'tug',18,6,4652],
  [4712,4250,'sail',16,5,4683],
  [4720,4310,'ferry',24,6]
];

function pier(parts,height,start,end,z) {
  const y=height(start,z)+.38;
  parts.box(0x624236,end-start,.56,3,start+(end-start)/2,y-.32,z);
  const n=Math.ceil((end-start)/1.1),step=(end-start)/n;
  for(let i=0;i<n;i++)
    parts.box(i%3?0xb97948:0xce9865,step-.06,.15,3.1,start+(i+.5)*step,y,z);
  for(const x of [start+1,end-1])for(const side of [-1,1]) {
    parts.box(0x453433,.45,4,.45,x,y-1.2,z+side*1.5);
    parts.box(0xe9dfbd,.49,.18,.49,x,y+.82,z+side*1.5);
  }
}

function vessel(T,parts,height,[x,z,kind,length,beam,start]) {
  if(start) pier(parts,height,start,x-beam/2-.6,z);
  const large=length>30,deck=height(x,z)+(large?3.8:1.15);
  const navy=0x18374c,cream=0xfff3d5,red=0xc7472c,glass=0x23566a;
  const box=(color,w,h,d,dx,y,dz)=>parts.box(color,w,h,d,x+dx,deck+y,z+dz);
  // Narrow bow and flat stern. Sink the keel below the sampled terrain.
  const hull=new T.BoxGeometry(beam,large?7:3,length,1,1,4);
  const p=hull.attributes.position;
  for(let i=0;i<p.count;i++) {
    const t=p.getZ(i)/length;
    p.setX(i,p.getX(i)*(t < -.45 ? .14 : t < -.2 ? .87 : 1)*(p.getY(i)<0 ? .75 : 1));
  }
  hull.computeVertexNormals();
  parts.part(hull,kind==='tug'?red:navy,x,deck-(large?3.5:1.5),z);
  box(cream,beam*1.02,.28,length*.69,0,.1,length*.11);
  if(kind==='cargo') {
    for(let i=0;i<5;i++)for(let j=-1;j<=1;j++) {
      const h=(i+j)%2?5:7;
      box([0xbd4934,0x317783,0xe29e39,0x44608a][(i+j+1)%4],
        beam*.28,h,length*.105,j*beam*.3,h/2,(i-2.55)*length*.115);
    }
    box(cream,beam*.77,10,9,0,5,length*.35);
    box(glass,beam,2,10,0,9,length*.35);
    box(cream,beam*1.04,.6,11,0,10.3,length*.35);
    box(red,3,5,3,0,12,length*.39);
  } else if(kind==='sail') {
    box(cream,beam*.75,1,4,0,.6,2);
    box(navy,.18,14,.18,0,7,0);
    // Opposite windings keep each triangular sail visible from both sides.
    for(const side of [-1,1]) {
      const sail=new T.BufferGeometry();
      sail.setAttribute('position',new T.Float32BufferAttribute([
        0,0,.25*side, 0,0,5*side, 0,side<0?9:12,.25*side
      ],3));
      sail.setIndex([0,1,2,2,1,0]);
      sail.setAttribute('normal',new T.Float32BufferAttribute([1,0,0,1,0,0,1,0,0],3));
      parts.part(sail,side<0?0xe87638:cream,x,deck+1.3,z);
    }
  } else {
    const h=large?3:1.6;
    for(let i=0;i<(kind==='ferry'?2:1);i++) {
      const d=length*(kind==='tug' ? .36 : .65-i*.15);
      box(cream,beam*.79,h,d,0,h*(i+.5),0);
      box(glass,beam*.81,h*.44,d+.1,0,h*(i+.66),0);
      box(cream,beam*.96,.3,d+.55,0,h*(i+1),0);
    }
    box(red,beam*.26,h*2,beam*.32,0,h,length*.32);
    box(navy,beam*.28,.48,beam*.34,0,h*2,length*.32);
  }
}

export function mooringPosts(rows) {
  const posts=[];
  for(let i=1;i<rows.length;i++) {
    const [a,left]=rows[i-1],[b,right]=rows[i];
    for(let z=a+6;z<b;z+=18) {
      if(berths.some(berth=>berth[5] && Math.abs(berth[1]-z)<3))continue;
      posts.push([left+(right-left)*(z-a)/(b-a)-.45,z]);
    }
  }
  return posts;
}

export function mountHarbour(T,scene,height) {
  // One draw per basin, including its mooring posts and timber decks.
  const groups=[];
  for(const rows of basins) {
    const parts=batch(T);
    const local=berths.filter(([,z])=>z>=rows[0][0] && z<=rows.at(-1)[0]);
    for(const berth of local)vessel(T,parts,height,berth);
    for(const [x,z] of mooringPosts(rows)) {
      const y=height(x,z);
      parts.box(0x243645,.48,1.12,.48,x,y+.42,z);
      parts.box(0xeeb436,.67,.24,.67,x,y+.99,z);
    }
    const mesh=parts.finish();
    mesh.name='old-port-berths';
    mesh.geometry.computeBoundingSphere();
    scene.add(mesh);
    groups.push(mesh);
  }
  return (x,z,night)=>{
    for(const mesh of groups) {
      const {center,radius}=mesh.geometry.boundingSphere;
      mesh.visible=Math.hypot(x-center.x,z-center.z)<radius+280;
      mesh.material.color.setScalar(night ? .29 : 1);
    }
  };
}
