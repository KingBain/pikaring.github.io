// Two short lines keep the distinctive part of the street name large.
export function legend(name) {
  if(name==='Route verte - Axe 1')return ['ROUTE VERTE','Axe 1'];
  if(name==='Piste cyclable du canal de Lachine')return ['PISTE CYCLABLE','Canal de Lachine'];
  const [type,...words]=name.replace(/ \(Montréal\)$/,'').replace('Soeurs','Sœurs').split(' ');
  return [type==='Boulevard'?'BOUL.':type.toUpperCase(),words.join(' ')];
}

function paint(ctx,label) {
  if(label) {
    const [type,name]=legend(label);
    ctx.fillStyle='#fffef4';ctx.fillRect(0,0,256,128);
    ctx.fillStyle='#07385c';ctx.fillRect(5,5,246,118);
    ctx.fillStyle='#fffef4';ctx.textAlign='center';
    ctx.font='bold 31px sans-serif';ctx.fillText(type,128,39,230);
    ctx.font='bold 72px sans-serif';ctx.fillText(name,128,104,230);
    return;
  }
  ctx.fillStyle='#073ba3';ctx.fillRect(0,0,256,128);
  ctx.fillStyle='white';ctx.fillRect(115,0,26,128);ctx.fillRect(0,54,256,20);
  // Four upright fleurs-de-lis.
  for(const x of [57,199])for(const y of [27,101]){
    ctx.save();ctx.translate(x,y);
    ctx.beginPath();ctx.moveTo(0,-23);
    ctx.bezierCurveTo(-15,-6,-1,-5,-3,5);
    ctx.bezierCurveTo(-13,-24,-32,1,-15,5);
    ctx.bezierCurveTo(-17,-5,-7,-4,-7,5);
    ctx.lineTo(-11,5);ctx.lineTo(-11,9);ctx.lineTo(-5,9);
    ctx.lineTo(-10,16);ctx.lineTo(-3,13);ctx.lineTo(0,22);
    ctx.lineTo(3,13);ctx.lineTo(10,16);ctx.lineTo(5,9);
    ctx.lineTo(11,9);ctx.lineTo(11,5);ctx.lineTo(7,5);
    ctx.bezierCurveTo(7,-4,17,-5,15,5);
    ctx.bezierCurveTo(32,1,13,-24,3,5);
    ctx.bezierCurveTo(1,-5,15,-6,0,-23);ctx.fill();ctx.restore();
  }
}

// One draw for all the lettering and flags. Reverse both the winding and
// horizontal UVs on the back so neither approach sees mirrored text.
export function mountSigns(T,scene,items) {
  const signs=items.filter(p=>p.kind==='plate'||p.kind==='flag');
  if(!signs.length)return null;
  const labels=[...new Set(signs.map(p=>p.label))];
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=128*2**Math.ceil(Math.log2(Math.ceil(labels.length/4)));
  const ctx=canvas.getContext('2d');
  labels.forEach((label,i)=>{
    ctx.save();ctx.translate(i%4*256,Math.floor(i/4)*128);paint(ctx,label);ctx.restore();
  });
  const map=new T.CanvasTexture(canvas);
  map.encoding=T.sRGBEncoding;
  const pos=[],uv=[],indices=[];
  for(const {x,y,z,kind,label,angle} of signs) {
    const index=labels.indexOf(label),flag=kind==='flag';
    const w=flag?2.28:3.34,h=flag?1.52:1.47;
    const top=flag?4.51:3.12+h/2;
    for(const side of [-1,1]){
      const base=pos.length/3;
      for(const v of [0,1])for(const u of [0,1]){
        const dx=(u-.5)*w*side,dz=(flag ? .12 : .082)*side;
        pos.push(x+dx*Math.cos(angle)+dz*Math.sin(angle),y+top-(1-v)*h,z-dx*Math.sin(angle)+dz*Math.cos(angle));
        uv.push((index%4*256+1+254*u)/canvas.width,1-(Math.floor(index/4)*128+1+126*(1-v))/canvas.height);
      }
      indices.push(base,base+1,base+2,base+2,base+1,base+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map}));
  mesh.name='street-legends';
  scene.add(mesh);
  return mesh;
}
