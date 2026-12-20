// Original local-metre models. Batch rigid parts into a single vertex-coloured
// mesh per moving assembly. Baked face shading also works on the unlit map.
const stone=0x968d80, trim=0xd7c8aa, slate=0x354553, shadow=0x263344;
const silver=0xb9ccd1, ivory=0xfff4d8, gold=0xe2a148, glass=0x216580;
const tau=Math.PI*2;

export function batch(T) {
  const positions=[],colors=[],indices=[];
  function part(g,color,x,y,z,roll=0,yaw=0) {
    g.rotateZ(roll).rotateY(yaw).translate(x,y,z);
    const base=positions.length/3, tint=new T.Color(color);
    const {position,normal}=g.attributes;
    for(let i=0;i<position.count;i++) {
      const shade=.77+.19*normal.getY(i)+.12*normal.getZ(i)-.14*normal.getX(i);
      positions.push(position.getX(i),position.getY(i),position.getZ(i));
      colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
    }
    for(const index of g.index.array) indices.push(index+base);
    g.dispose();
  }
  function box(color,w,h,d,x,y,z,roll=0,yaw=0) {
    part(new T.BoxGeometry(w,h,d),color,x,y,z,roll,yaw);
  }
  function drum(color,top,bottom,h,y,n=12,x=0,z=0) {
    part(new T.CylinderGeometry(top,bottom,h,n),color,x,y,z);
  }
  function finish() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);
    return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true}));
  }
  return {box,drum,part,finish};
}

function basilica(T,{box,part},far) {
  // Pointed lancets and three recessed portals between square bell towers.
  function arch(x,y,z,w,h) {
    const s=new T.Shape();
    s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,h*.7);
    s.quadraticCurveTo(w/2,h*.86,0,h);
    s.quadraticCurveTo(-w/2,h*.86,-w/2,h*.7);
    part(new T.ShapeGeometry(s,3),shadow,x,y,z);
    if(!far)box(trim,.16,h*.87,.16,x,y+h*.435,z+.05);
  }
  box(stone,27,22,20,0,8,0);
  for(const side of [-1,1]) {
    box(slate,15.6,1,20,side*6.8,22,0,-side*.48);
    const x=side*10.4;
    box(stone,7.8,38,8,x,16,6.5);
    for(const y of [19,26,35]) box(trim,8.4,.85,8.6,x,y,6.5);
    for(const i of [-1,1])for(const j of [-1,1]) {
      const px=x+i*3.55,pz=6.5+j*3.6;
      box(trim,.85,40,.85,px,17,pz);
      if(!far)part(new T.CylinderGeometry(0,.76,2,4),stone,px,38,pz);
    }
    for(const i of [-1,1]) {
      arch(x+i*1.45,27,10.55,2.15,7);
      box(shadow,.15,6,2,side*14.35,30.5,6.5+i*1.5);
      if(!far)arch(x+i*1.45,20,10.55,2,5);
    }
    if(!far)for(let i=-8;i<=1;i+=3) {
      box(trim,.7,20,.6,side*13.6,9,i);
      box(shadow,.2,10,1.4,side*13.55,11,i+1.5);
    }
  }
  for(const x of [-4,0,4]) {
    arch(x,0,10.1,3.5,9);
    arch(x,10,10.1,2.9,7.5);
    if(!far)box(trim,.4,19,.7,x-1.9,9,10);
  }
  box(trim,13,.7,1,0,18.7,10);
  box(gold,.4,3,.4,0,26,0);
  box(gold,2,.4,.4,0,26.5,0);
}

function market(T,{box,drum,part},far) {
  box(stone,49,13,12,0,3.5,0);
  box(trim,52,.8,12.6,0,10,0);
  for(const side of [-1,1]) {
    part(new T.BoxGeometry(52,.65,7.3).rotateX(side*.38),silver,0,11.6,side*3.2);
    const yaw=side===1?0:Math.PI;
    for(let i=-10;i<=10;i+=far?2:1) {
      part(new T.PlaneGeometry(1.1,3.1),shadow,i*2,7.6,side*6.08,0,yaw);
      if(!far)part(new T.PlaneGeometry(1.3,4),slate,i*2,3,side*6.08,0,yaw);
    }
    for(let i=-2;i<=2;i++)box(ivory,.58,9,.6,i*2,5.5,side*7);
    box(trim,10,1,2,0,10.3,side*6.5);
    box(trim,5,12,13,side*23,4,0);
    box(slate,5.5,1,13.4,side*23,10.6,0);
    for(const z of [-4,0,4])box(shadow,.22,4,2,side*25.5,6,z);
  }
  box(slate,51,1.5,9,0,10.7,0);
  const n=far?8:16;
  drum(trim,5,5,5,14,n);
  if(!far)for(let i=0;i<n;i++) {
    const a=i*tau/n;
    box(shadow,.9,2.8,.2,4.95*Math.sin(a),14.4,4.95*Math.cos(a),0,a);
  }
  drum(slate,5.6,5.6,.65,16.5,n);
  part(new T.SphereGeometry(5.5,n,far?3:6,0,tau,0,Math.PI/2),silver,0,16.8,0);
  drum(slate,1,1,2,23,8);
  drum(silver,0,1.4,2,25,8);
}

function clock(T,{box,part,drum},far) {
  box(ivory,5,30,5,0,12,0);
  for(const y of [1,20,26.8])box(trim,5.6,.65,5.6,0,y,0);
  for(const x of [-1,1])for(const z of [-1,1])
    box(ivory,.6,29,.6,x*2.4,12.5,z*2.4);
  for(let i=0;i<4;i++) {
    const a=i*tau/4,s=Math.sin(a),c=Math.cos(a);
    for(const [r,d,color] of [[2.1,2.6,shadow],[1.78,2.65,ivory]])
      part(new T.CircleGeometry(r,far?12:24),color,d*s,23.5,d*c,0,a);
    for(const angle of [-.95,1.15])
      box(shadow,.2,1.5,.12,2.74*s-.65*Math.sin(angle)*c,23.5+.65*Math.cos(angle),
        2.74*c+.65*Math.sin(angle)*s,angle,a);
    if(!far)for(const j of [-1,0,1])
      box(slate,.48,5,.18,2.5*s+j*c,16,2.5*c-j*s,0,a);
  }
  drum(slate,1.15,3.9,2.2,28,4);
  drum(gold,.08,.35,2,30,8);
  box(trim,5,7,.6,4,1,0);
  box(ivory,2,11,2,6.5,2.5,0);
  box(slate,2.3,.6,2.3,6.5,8,0);
}

function wheel(T,base,far) {
  const rotor=batch(T),n=far?18:36,r=20;
  base.box(slate,25,4,8,0,-1,0);
  for(const side of [-1,1])for(const face of [-1,1])
    base.box(ivory,1.1,26,1,side*5,12,face*3,side*.41);
  for(let i=0;i<n;i++) {
    const a=i*tau/n;
    rotor.box(ivory,.75,2*r*Math.tan(Math.PI/n)+.1,.8,r*Math.cos(a),r*Math.sin(a),0,a);
    if(i%2===0)rotor.box(silver,r,.32,.35,r*.5*Math.cos(a),r*.5*Math.sin(a),0,a);
  }
  rotor.part(new T.CylinderGeometry(2,2,7,12).rotateX(Math.PI/2),gold,0,0,0);
  const rim=rotor.finish();
  rim.position.y=24;
  const cabins=new T.InstancedMesh(new T.BoxGeometry(1.9,1.7,2.8),new T.MeshBasicMaterial({color:glass}),n);
  // The registry already distance-culls the wheel. Skip a moving instance union.
  cabins.frustumCulled=false;
  const matrix=new T.Matrix4();
  function spin(seconds) {
    const angle=seconds*tau/180;
    rim.rotation.z=angle;
    for(let i=0;i<n;i++) {
      const a=angle+(i+.5)*tau/n;
      cabins.setMatrixAt(i,matrix.makeTranslation(r*Math.cos(a),23+r*Math.sin(a),0));
    }
    cabins.instanceMatrix.needsUpdate=true;
  }
  spin(0);
  return {rim,cabins,spin};
}

export function architecture(T,name,far) {
  const group=new T.Group(),base=batch(T);
  if(name==='wheel') {
    const {rim,cabins,spin}=wheel(T,base,far);
    group.add(rim,cabins);
    group.userData.spin=spin;
  } else ({basilica,market,clock})[name](T,base,far);
  group.add(base.finish());
  return group;
}
