// Original Montréal massing kit. X frontage, Y up, negative Z faces the street.
export const atlas = {width:512,height:256,cells:8,rgbaBytes:512*256*4};
export const palette = Object.freeze({limestone:'#dfd5b8',brick:'#a85940',glass:'#283d42',
  timber:'#614838',copper:'#548c80',slate:'#43515a',ochre:'#bd6a39',trim:'#e9dfc4'});
const cells=Object.keys(palette);
export function random(seed) {
  let state=2166136261;
  for(const c of String(seed)) state=Math.imul(state^c.charCodeAt(0),16777619);
  return ()=>{state+=0x6d2b79f5;let n=state;n=Math.imul(n^(n>>>15),n|1);n^=n+Math.imul(n^(n>>>7),n|61);return ((n^(n>>>14))>>>0)/4294967296;};
}
export function planBlock(seed='saint-paul-34', count=9) {
  if(!Number.isInteger(count)||count<1||count>32) throw Error('Use 1–32 frontages');
  const rng=random(seed), buildings=[];
  let x=0;
  for(let i=0;i<count;i++) {
    const width=6+Math.floor(rng()*5), floors=2+Math.floor(rng()*2);
    buildings.push({id:`${seed}:${i}`,x,width,depth:9+Math.floor(rng()*4),floors,
      bays:2+Math.floor(rng()*2),wall:i%4===3?'brick':'limestone',
      roof:['mansard','gable','flat'][Math.floor(rng()*3)],
      roofMaterial:i%3===0?'copper':'slate',shop:i%3!==2,
      awning:rng()>.45,windowStyle:rng()>.5?'cross':'tall',stairs:i%4===3});
    x+=width+.15;
  }
  for(const b of buildings) b.x-=x/2;
  return buildings;
}

// All elements write into one indexed geometry with one shared atlas material.
// The normal stays in the vertex key so corners remain hard, never rounded.
export function createKit(T) {
  const geometries=[];
  function add(g, cell, x=0,y=0,z=0) {
    g.translate(x,y,z);
    const index=cells.indexOf(cell);
    if(index<0) throw Error('Unknown atlas cell');
    const uv=g.getAttribute('uv');
    const us=Array.from({length:uv.count},(_,i)=>uv.getX(i)), vs=Array.from({length:uv.count},(_,i)=>uv.getY(i));
    const u0=Math.min(...us),u1=Math.max(...us),v0=Math.min(...vs),v1=Math.max(...vs);
    for(let i=0;i<uv.count;i++) {
      const u=(uv.getX(i)-u0)/(u1-u0||1),v=(uv.getY(i)-v0)/(v1-v0||1);
      // Four-pixel gutters prevent bilinear sampling into neighbouring cells.
      uv.setXY(i,((index%4)*128+4+u*120)/512,
        1-(Math.floor(index/4)*128+4+(1-v)*120)/256);
    }
    geometries.push(g);
  }
  const box=(w,h,d,x,y,z,cell)=>add(new T.BoxGeometry(w,h,d),cell,x,y,z);
  function roof(b, top, low) {
    const {x,width:w,depth:d,roofMaterial:m}=b;
    if(b.roof==='flat') {box(w+.3,.45,d+.3,x+w/2,top+.2,d/2,m);return;}
    const rise=b.roof==='mansard'?2.4:3.1;
    const section=new T.Shape();
    section.moveTo(0,0);section.lineTo(d,0);
    if(b.roof==='mansard'){section.lineTo(d-.95,rise);section.lineTo(.95,rise);}
    else section.lineTo(d/2,rise);
    section.closePath();
    const g=new T.ExtrudeGeometry(section,{depth:w+.4,bevelEnabled:false,steps:1,curveSegments:1});
    // section X -> local Z, extrusion Z -> local X. Keep winding via rotation.
    g.rotateY(Math.PI/2);add(g,m,x-.2,top,d);
    if(!low) {
      for(let i=0;i<b.bays;i++) {
        const dx=x+(i+.5)*w/b.bays;
        dormer(dx,top+.9,.6,m);
      }
    }
  }
  function dormer(x,y,z,roofMaterial='copper') {
    box(1.25,1.6,1.6,x,y,z,'trim');
    box(.8,1.05,.08,x,y,z-.84,'glass');
    // A pitched cap creates a readable silhouette with only 12 triangles.
    const s=new T.Shape();s.moveTo(-.8,0);s.lineTo(.8,0);s.lineTo(0,.65);s.closePath();
    add(new T.ExtrudeGeometry(s,{depth:1.85,bevelEnabled:false,steps:1}),roofMaterial,x,y+.8,z-.95);
  }
  function storefront(b) {
    const {x,width:w}=b;
    box(w-.45,2.8,.25,x+w/2,1.45,-.16,'timber');
    box(w-1.2,1.9,.12,x+w/2,1.45,-.34,'glass');
    box(.18,2.4,.22,x+w*.36,1.4,-.47,'trim');
    box(.18,2.4,.22,x+w*.70,1.4,-.47,'trim');
    box(w-.25,.6,.3,x+w/2,3.05,-.25,b.awning?'ochre':'copper');
    if(b.awning) {
      const shade=new T.BoxGeometry(w-.3,.12,1.1);shade.rotateX(.12);
      add(shade,'ochre',x+w/2,2.65,-.8);
      box(w-.3,.25,.1,x+w/2,2.46,-1.33,'trim');
    }
  }
  function staircase(b) {
    const {x,width:w}=b, sx=x+w-.9;
    // Original straight exterior stair, a reusable neighbourhood variant.
    const steps=12, height=3.2, run=4.2;
    for(let i=0;i<steps;i++) box(1.1,.13,run/steps+.04,sx,(i+1)*height/steps,-1.4-(steps-i)*run/steps,'slate');
    box(1.6,.18,1.4,sx,height,-.8,'slate');
    const rail=new T.BoxGeometry(.08,Math.hypot(height,run),.08);
    rail.rotateX(Math.atan2(run,height));add(rail,'slate',sx-.6,height/2+.85,-1.4-run/2);
    for(let i=0;i<4;i++) box(.07,.95,.07,sx-.6,(i+.5)*height/4+.45,-1.4-(4-i-.5)*run/4,'slate');
  }
  function building(b,low=false) {
    const {x,width:w,depth:d,floors}=b, height=floors*3.2+3.5;
    box(w,height,d,x+w/2,height/2,d/2,b.wall);
    box(w+.25,.32,d+.25,x+w/2,height,d/2,'trim');
    if(!low) {
      box(.28,height,.18,x+.16,height/2,-.12,'trim');
      box(.28,height,.18,x+w-.16,height/2,-.12,'trim');
      box(w,.2,.2,x+w/2,3.6,-.15,'trim');
    }
    for(let f=0;f<floors;f++) for(let i=0;i<b.bays;i++) {
      const dx=x+(i+.5)*w/b.bays, y=4.9+f*3.2;
      if(!low) box(1.4,2.3,.2,dx,y,-.18,'trim');
      // Distant windows only need their street-facing surface.
      if(low) add(new T.PlaneGeometry(1.05,1.85).rotateY(Math.PI),'glass',dx,y,-.38);
      else box(1.05,1.85,.12,dx,y,-.32,'glass');
      if(!low) {
        box(1.6,.14,.4,dx,y-1.15,-.3,'trim');
        if(b.windowStyle==='cross') box(1.05,.08,.08,dx,y,-.42,'trim');
        box(.07,1.85,.08,dx,y,-.42,'trim');
      }
    }
    for(const side of b.exposed||[]) {
      const sx=x+(side>0?w:0)+.06*side;
      const bays=d>=9?3:2;
      for(let f=0;f<floors;f++)for(let i=0;i<bays;i++) {
        const pane=new T.PlaneGeometry(1.05,1.85).rotateY(side*Math.PI/2);
        add(pane,'glass',sx,4.9+f*3.2,(i+.5)*d/bays);
      }
    }
    if(b.shop) {
      if(low) box(w-.7,2.7,.12,x+w/2,1.5,-.18,'timber');
      else storefront(b);
    } else box(1.3,2.7,.15,x+w*.5,1.4,-.18,'timber');
    roof(b,height,low);
    if(!low && b.stairs) staircase(b);
  }
  function finish() {
    const positions=[],normals=[],uvs=[],indices=[],seen=new Map();
    for(const geometry of geometries) {
      const p=geometry.attributes.position,n=geometry.attributes.normal,u=geometry.attributes.uv;
      const order=geometry.index?.array??Array.from({length:p.count},(_,i)=>i);
      for(const i of order) {
        const values=[p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),u.getX(i),u.getY(i)];
        const key=values.join(',');
        if(!seen.has(key)){seen.set(key,positions.length/3);positions.push(...values.slice(0,3));normals.push(...values.slice(3,6));uvs.push(...values.slice(6));}
        indices.push(seen.get(key));
      }
      geometry.dispose();
    }
    geometries.length=0;
    const result=new T.BufferGeometry();
    result.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    result.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    result.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    result.setIndex(indices);result.computeBoundingBox();result.computeBoundingSphere();
    return result;
  }
  return {building,storefront,dormer,roof,staircase,finish};
}
export function buildBlock(T, plan, low=false) {
  const kit=createKit(T);
  for(const b of plan) kit.building(b,low);
  return kit.finish();
}
export function geometryCost(g) {
  return {triangles:g.index.count/3,vertices:g.attributes.position.count,
    bytes:Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)+g.index.array.byteLength};
}
