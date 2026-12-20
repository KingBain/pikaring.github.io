import {planBlock,buildBlock,geometryCost} from './kit.mjs';
const T=window.THREE, $=s=>document.querySelector(s);
const canvas=$('canvas'), status=$('#status');
let renderer;
try {
  renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene();scene.background=new T.Color('#b8ccc6');scene.fog=new T.Fog('#b8ccc6',90,180);
  const camera=new T.PerspectiveCamera(57,1,.1,220);
  scene.add(new T.HemisphereLight('#fffae5','#6e827a',.9));
  const sun=new T.DirectionalLight('#fff0c9',.85);sun.position.set(-30,55,-35);scene.add(sun);
  const texture=await new T.TextureLoader().loadAsync(new URL('atlas.svg',import.meta.url).href);
  texture.encoding=T.sRGBEncoding;texture.magFilter=T.NearestFilter;texture.minFilter=T.NearestFilter;texture.generateMipmaps=false;
  const material=new T.MeshLambertMaterial({map:texture});
  const floorMaterials=['#d6cdb7','#e1d8be','#627975','#d39969'].map(color=>new T.MeshLambertMaterial({color}));
  const environment=floorMaterials.map(()=>[]);
  function box(w,h,d,x,y,z,m){environment[m].push({w,h,d,x,y,z});}
  box(240,.2,180,0,-.15,25,0);box(150,.15,12,0,-.07,-12.5,2);
  box(150,.24,6.5,0,.02,-3.25,1);box(150,.24,3,0,.02,-19,1);
  box(145,.012,.09,0,.02,-15,3);
  for(let x=-65;x<70;x+=7) box(3,.012,.08,x,.025,-12,1);
  // A quiet opposite street edge frames the kit without borrowed city imagery.
  for(let x=-60;x<=60;x+=20) {
    box(.12,5.4,.12,x,2.7,-6.2,2);box(1,.12,.65,x+.38,5.35,-6.2,2);
  }
  environment.forEach((boxes,index)=>{
    const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),floorMaterials[index],boxes.length);
    const transform=new T.Object3D();
    boxes.forEach((b,i)=>{transform.position.set(b.x,b.y,b.z);transform.scale.set(b.w,b.h,b.d);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);});
    mesh.instanceMatrix.needsUpdate=true;scene.add(mesh);
  });
  let near,far,mode='street',plan;
  function regenerate(seed) {
    plan=planBlock(seed);
    for(const mesh of [near,far]) if(mesh){scene.remove(mesh);mesh.geometry.dispose();}
    near=new T.Mesh(buildBlock(T,plan),material);far=new T.Mesh(buildBlock(T,plan,true),material);
    scene.add(near,far);
    for(const [mesh,id] of [[near,'near'],[far,'far']]) {
      const cost=geometryCost(mesh.geometry);
      $(`#${id}-cost`).textContent=`${cost.triangles.toLocaleString()} tris · ${(cost.bytes/1024).toFixed(1)} KiB`;
    }
  }
  function render() {
    const rect=canvas.getBoundingClientRect();
    if(rect.width<1||rect.height<1)return;
    renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;
    camera.updateProjectionMatrix();
    const x=Number($('#ride').value);
    camera.position.set(x,1.65,mode==='street'?-21:-98);
    camera.lookAt(mode==='street'?x+13:0,mode==='street'?5.7:7.5,2);
    // Same threshold available to #35: remove ornament beyond 65 m.
    const low=camera.position.distanceTo(new T.Vector3(0,5,0))>=65;
    near.visible=!low;far.visible=low;
    renderer.render(scene,camera);
    canvas.dataset.ready='true';canvas.dataset.detail=low?'far':'near';
    canvas.dataset.triangles=renderer.info.render.triangles;
    canvas.dataset.drawCalls=renderer.info.render.calls;
  }
  regenerate($('#seed').value);render();status.hidden=true;
  $('#seed-form').onsubmit=e=>{e.preventDefault();regenerate($('#seed').value||'saint-paul-34');render();};
  for(const name of ['street','distant']) $('#'+name).onclick=()=>{
    mode=name;
    for(const id of ['street','distant']) $('#'+id).setAttribute('aria-pressed',id===mode);
    $('#view-label').textContent=mode==='street'?'RIDER VIEW':'DISTANT VIEW';render();
  };
  $('#ride').oninput=render;
  canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();$('#ride').value=Number($('#ride').value)+(e.key==='ArrowLeft'?-2:2);render();}};
  new ResizeObserver(render).observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();status.hidden=false;status.textContent='Graphics paused. Reload to restore the block.';});
} catch(error) {
  console.error(error);status.hidden=false;status.textContent='The block could not load. Check WebGL and the local texture atlas, then reload. The field notes below are still available.';
  renderer?.dispose();
}
