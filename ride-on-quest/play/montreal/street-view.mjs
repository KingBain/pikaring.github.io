import {prepareStreet,mountStreet} from './street-scene.mjs';
import {groundAt} from './streets.mjs';

export async function createStreetView(T,canvas,data,courseId='old-port') {
  const assets=await prepareStreet(T,data);
  const {grid}=assets;
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'low-power'});
  renderer.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene();scene.background=new T.Color('#b8ccc6');scene.fog=new T.Fog('#b8ccc6',140,250);
  const ambient=new T.HemisphereLight('#fff7df','#617c70',.9);scene.add(ambient);
  const sun=new T.DirectionalLight('#fff1d1',.8);sun.position.set(-30,60,-35);scene.add(sun);
  const camera=new T.PerspectiveCamera(68,1,.1,4000);
  const street=mountStreet(T,scene,assets,courseId,renderer.capabilities.isWebGL2);
  let previousNight=false;
  function draw({x,z,dx,dz,night=false,time=0}) {
    if(previousNight!==night) {
      previousNight=night;
      scene.background.set(night?'#0e1b36':'#b8ccc6');
      scene.fog.color.copy(scene.background);
      ambient.intensity=night?.21:.9;
      sun.intensity=night?.09:.8;
    }
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,1.5,Math.sqrt(1500000/(w*h)));
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(Math.floor(w*ratio),Math.floor(h*ratio),false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    camera.position.set(x,groundAt(grid,x,z)+1.65,z);
    const aheadX=Math.max(0,Math.min(6000,x+dx*20)),aheadZ=Math.max(0,Math.min(6000,z+dz*20));
    camera.lookAt(aheadX,groundAt(grid,aheadX,aheadZ)+2.7,aheadZ);
    street.update(x,z,night,time);
    const {chunks,switches}=street.stats();
    renderer.render(scene,camera);
    Object.assign(canvas.dataset,{ready:'true',buildings:String(assets.population.buildings.length),chunks:String(chunks),
      triangles:String(renderer.info.render.triangles),drawCalls:String(renderer.info.render.calls),lodSwitches:String(switches)});
    return {project(east,south){
      const p=new T.Vector3(east,groundAt(grid,east,south)+2,south).project(camera);
      return p.z>1?[-1e6,-1e6]:[(1+p.x)*w/2,(1-p.y)*h/2];
    }};
  }
  return {draw,population:assets.population,dispose(){
    street.dispose();assets.atlas.dispose();assets.footprint.geometry.dispose();renderer.dispose();
  }};
}
