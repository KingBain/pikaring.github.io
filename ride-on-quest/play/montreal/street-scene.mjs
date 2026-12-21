import {seasons,mountWeather,tintSky} from './seasons.mjs';
import {scenery} from '../renderer/ui/montreal-scenery.mjs';
import {wildlife,mountWildlife} from './wildlife.mjs';
import {mountSigns} from './street-signs.mjs';
import {addBlocks} from './blocks.mjs';
import {furniture} from './furniture.mjs';
import {mountFurniture} from './furniture-view.mjs';
import {vegetation,mountVegetation,plantedCover} from './vegetation.mjs';
import {loadCover} from './land-cover.mjs';
import {groundLayers,groundGLSL} from './ground-blend.mjs';
import {batch} from '../assets/landmark/architecture.mjs';
import {registry,shoreMask,mountLandmarks} from './landmarks.mjs';
import {paintQuays,mountHarbour} from './harbour.mjs';
import {groundAt,populate,chunkGeometry} from './streets.mjs';
import {readFootprint} from './footprint-mesh.mjs';

// No renderer, camera or clock. Prepare required assets before ride startup.
export async function prepareStreet(T,{graph,grid,shore,wet=shoreMask(shore)}) {
  const required=async name=>{const r=await fetch(new URL('buildings/'+name,import.meta.url));if(!r.ok)throw Error('Missing footprint asset');return r;};
  const fixed=await (await required('footprint.json')).json();
  const footprint=readFootprint(T,await (await required(fixed.glb)).arrayBuffer());
  const landmarks=registry(graph,grid,wet,[fixed]);
  const population=populate(graph,grid,wet,[fixed],landmarks),groups=new Map();
  const [atlas,cover]=await Promise.all([
    new T.TextureLoader().loadAsync(new URL('facades/atlas.svg',import.meta.url).href),
    loadCover().catch(error=>{console.warn('Using original terrain colours',error);return null;})
  ]);
  const seeds=scenery(graph,wet);
  const birds=wildlife(graph,grid,wet,cover,seeds);
  const plants=vegetation(graph,grid,wet,cover,population,landmarks,seeds);
  const ground=plantedCover(cover,plants);
  const props=furniture(graph,grid,wet,ground,population,landmarks,plants);
  addBlocks(graph,grid,wet,ground,population,landmarks,plants,props);
  for(const b of population.buildings) {
    if(!groups.has(b.tile))groups.set(b.tile,[]);
    groups.get(b.tile).push(b);
  }
  return {graph,grid,shore,footprint,landmarks,population,groups,atlas,cover:ground,plants,props,birds};
}

// A compressed downtown backdrop west of the quay, in world metres.
// Vary the roofline with stepped crowns and a cross-shaped office tower.
// These shapes sit beyond local fog and draw together behind the street.
export function downtown(T) {
  const {box,finish}=batch(T);
  const blue=0x7796a8,stone=0xb9b6ab,slate=0x627b92;
  for(const [x,z,w,h,color,cross=false] of [
    [3370,2730,68,82,blue],[3250,2840,84,122,stone],[3460,2940,54,78,slate],
    [3190,3060,90,148,blue],[3320,3180,68,115,slate],[3510,3260,85,89,stone],
    [3130,3350,82,174,slate],[3380,3410,66,125,blue],[3490,3500,74,94,stone],
    [3250,3600,95,171,stone,true],[3410,3710,64,133,blue],[3140,3800,88,152,slate],
    [3480,3890,85,97,blue],[3340,4010,77,113,stone],[3430,4140,64,76,slate]
  ]) {
    box(color,w,h+40,cross?32:w,x,h/2-20,z);
    if(cross)box(color,32,h+40,w,x,h/2-20,z);
    else {
      box(color,w*.72,12,w*.72,x,h+6,z);
      if(h>140)box(color,w*.44,15,w*.44,x,h+19,z);
    }
  }
  const mesh=finish();
  mesh.name='downtown';
  mesh.material.fog=false;
  return mesh;
}

export function mountStreet(T,parent,assets,courseId='old-port',webgl2=false,environment={season:'summer',effect:'clear'}) {
  const {graph,grid,shore,footprint,landmarks,groups}=assets;
  const scene=new T.Group();
  parent.add(scene);
  const atlas=assets.atlas.clone();
  atlas.encoding=T.sRGBEncoding;atlas.magFilter=T.NearestFilter;atlas.minFilter=T.NearestFilter;atlas.generateMipmaps=false;
  const material=new T.MeshLambertMaterial({map:atlas});
  const horizon=downtown(T);
  scene.add(horizon);
  const updateFurniture=mountFurniture(T,scene,assets.props);
  const signs=mountSigns(T,scene,assets.props);
  const updateWeather=mountWeather(T,scene);
  let season='summer';
  const updatePlants=mountVegetation(T,scene,assets.plants);
  const updateBirds=mountWildlife(T,scene,grid,assets.birds);
  const updateHarbour=mountHarbour(T,scene,(x,z)=>groundAt(grid,x,z));
  const updateLandmarks=mountLandmarks(T,scene,landmarks);
  const reference=new T.Mesh(footprint.geometry.clone(),new T.MeshLambertMaterial({color:'#dfd5b8'}));
  reference.position.fromArray(footprint.translation);scene.add(reference);
  const shoreTexture=new T.Texture(shore);shoreTexture.flipY=false;shoreTexture.minFilter=T.LinearFilter;shoreTexture.generateMipmaps=false;shoreTexture.needsUpdate=true;
  const roadCanvas=document.createElement('canvas');roadCanvas.width=roadCanvas.height=2048;
  const roadContext=roadCanvas.getContext('2d');
  const roadTexture=new T.CanvasTexture(roadCanvas);roadTexture.flipY=false;roadTexture.minFilter=T.LinearFilter;roadTexture.generateMipmaps=false;
  const layers=groundLayers(T,assets.cover,webgl2);
  const groundMaterial=new T.ShaderMaterial({uniforms:{...layers?.uniforms,season:{value:0},night:{value:false},shore:{value:shoreTexture},roads:{value:roadTexture},origin:{value:new T.Vector2()},extent:{value:new T.Vector2()}},
    vertexShader:`varying vec2 p; varying vec3 norm; varying float depth,vHeight;
      void main(){p=position.xz;vHeight=position.y;norm=normal;vec4 v=modelViewMatrix*vec4(position,1.);depth=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader:`uniform float season;uniform bool night;uniform sampler2D shore,roads;uniform vec2 origin,extent;varying vec2 p;varying vec3 norm;varying float depth,vHeight;
      ${layers?groundGLSL:''}
      void main(){float wet=texture2D(shore,(p/3.+.5)/2001.).r;
      float light=.83+.17*dot(normalize(norm),normalize(vec3(-.4,1.,-.4)));
      vec4 ink=texture2D(roads,(p-origin)/extent);
      if(ink.b-ink.r>.5){wet=max(wet,ink.a);ink.a=0.;}
      vec3 land=vec3(.79,.76,.65)*light;
      vec3 river=vec3(.20,.49,.52);
      if(p.x>4590. && p.x<5250. && p.y>2650. && p.y<4580.) {
        // World-aligned granite slabs and broken bands of reflected sky.
        vec2 slab=floor(p/vec2(3.,1.5));
        float grain=fract(dot(slab,vec2(.37,.61)));
        vec2 seam=fract(p/vec2(3.,1.5));
        float joint=step(.04,min(seam.x,seam.y));
        vec3 stone=mix(vec3(.39,.44,.47),vec3(.68,.68,.63),grain)*(.84+.16*joint);
        float apron=smoothstep(4590.,4610.,p.x)*smoothstep(2650.,2720.,p.y)
                    *(1.-smoothstep(4500.,4580.,p.y))*(1.-smoothstep(5180.,5250.,p.x));
        land=mix(land,stone*light,apron);
        vec2 wave=floor(p*vec2(.32,1.8));
        float fleck=fract(dot(wave,vec2(.173,.419))+.013*mod(wave.x,11.)*mod(wave.y,7.));
        vec3 blue=mix(vec3(.055,.32,.43),vec3(.14,.57,.63),fleck);
        blue+=vec3(.26,.25,.21)*step(.93,fleck);
        river=mix(river,blue,apron*(1.-smoothstep(60.,145.,depth)));
      }
      vec3 color=mix(land,river,wet);
      color=mix(color,vec3(.27,.42,.27)*light,smoothstep(65.,120.,vHeight));
      ${layers?'color=groundColour(p,color,light,wet,ink);':'color=mix(color,ink.rgb,ink.a);'}
      // Keep the painted road, yellow route and shoreline outside snow cover.
      // This also works without the optional WebGL2 texture array.
      if(season>0. && ink.a<1.){
        float landMask=(1.-wet)*(1.-ink.a);
        vec2 cell=floor(p*1.4);
        float fleck=fract(dot(cell,vec2(.73,.49)));
        float thaw=sin(p.x*.48+p.y*.24)+sin(p.y*.86-p.x*.12)+fleck*.55;
        vec3 snow=vec3(.83,.90,.96)*light+fleck*.045;
        if(season==1.){
          color=mix(color,snow,smoothstep(1.62,2.15,thaw)*landMask*.88);
        }else if(season==2.){
          color=mix(color,vec3(.84,.43,.12),landMask*step(.955,fleck)*.62);
        }else{
          color=mix(color,snow,landMask*(.53+.12*thaw));
        }
      }
      if(night) {
        color*=vec3(.23,.32,.49);
        if(ink.a>.5)color+=vec3(.07,.08,.09)+vec3(.55,.32,.09)*smoothstep(.06,.16,ink.r-ink.g);
      }
      vec3 sky=night?vec3(.055,.106,.21):vec3(.72,.80,.77);
      gl_FragColor=vec4(mix(color,sky,smoothstep(140.,250.,depth)),1.);}`});
  let patch,patchKey='';
  function groundPatch(x,z) {
    const c=Math.floor(x/100)*4,r=Math.floor(z/100)*4,key=c+':'+r;
    if(key===patchKey)return;patchKey=key;
    if(patch){scene.remove(patch);patch.geometry.dispose();}
    const ps=[],indices=[],left=Math.max(0,c-16),right=Math.min(240,c+20),top=Math.max(0,r-16),bottom=Math.min(240,r+20),width=right-left+1;
    for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++)ps.push(col*25,grid.heights[row*241+col],row*25);
    for(let row=0;row<bottom-top;row++)for(let col=0;col<right-left;col++) {
      const a=row*width+col,b=a+width,d=a+1;indices.push(a,b,d,b,b+1,d);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setIndex(indices);g.computeVertexNormals();
    patch=new T.Mesh(g,groundMaterial);scene.add(patch);
    const ox=left*25,oz=top*25,sx=(right-left)*25,sz=(bottom-top)*25;
    groundMaterial.uniforms.origin.value.set(ox,oz);groundMaterial.uniforms.extent.value.set(1024,1024);
    // 0.5 m texels on a world-aligned lattice: 100 m patch shifts are integer
    // texel translations, so moving between patches cannot shift the road edges.
    roadContext.clearRect(0,0,2048,2048);roadContext.save();roadContext.scale(2,2);roadContext.translate(-ox,-oz);
    roadContext.lineJoin=roadContext.lineCap='round';
    paintQuays(roadContext);
    // Paint unions in layers so junction curbs never cover crossing pavement.
    const course=new Set(graph.courses.find(c=>c.id===courseId).roads);
    for(const [width,color,routeOnly] of [[11.6,'#dcd2b8',false],[7.2,'#718279',false],[.6,'#d5a46a',true]]) {
      roadContext.strokeStyle=color;roadContext.lineWidth=width;
      for(const e of graph.roads.edges) {
        if(routeOnly&&!course.has(e.id))continue;
        roadContext.beginPath();e.pts.forEach(([r,c],i)=>roadContext[i?'lineTo':'moveTo'](c*25,r*25));roadContext.stroke();
      }
    }
    roadContext.restore();roadTexture.needsUpdate=true;
  }
  const cache=new Map();let switches=0;
  function update(x,z,night=false,time=0,battle=false) {
    if(environment.season!==season){
      season=environment.season;
      const palette=seasons[season];
      layers?.recolour(palette.ground);
      updatePlants.recolour(palette.plants);
      groundMaterial.uniforms.season.value=['summer','spring','autumn','winter'].indexOf(season);
    }
    updateWeather(battle?'clear':environment.effect,time,night);
    horizon.material.color.setScalar(night ? .19 : 1);
    groundMaterial.uniforms.night.value=night;
    groundPatch(x,z);
    for(const [key,buildings] of groups) {
      const distance=Math.min(...buildings.map(b=>Math.hypot(b.x-x,b.z-z)));
      let item=cache.get(key);
      if(distance>280) {
        if(item){scene.remove(item.mesh);item.mesh.geometry.dispose();cache.delete(key);}continue;
      }
      const low=item ? distance>(item.low?65:85) : distance>65;
      if(!item || item.low!==low) {
        if(item){scene.remove(item.mesh);item.mesh.geometry.dispose();switches++;}
        item={low,mesh:new T.Mesh(chunkGeometry(T,buildings,grid,low),material)};
        scene.add(item.mesh);cache.set(key,item);
      }
    }
    updatePlants(x,z,night);
    updateBirds(x,z,night,time);
    updateFurniture(x,z,night);
    if(signs)signs.material.color.setScalar(night ? .6 : 1);
    updateHarbour(x,z,night);
    updateLandmarks(x,z,undefined,night);
  }
  return {update,tintSky:sky=>tintSky(sky,environment),stats:()=>({chunks:cache.size,switches}),dispose(){
    parent.remove(scene);
    layers?.dispose();
    signs?.material.map.dispose();
    const materials=new Set();scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();if(o.material)materials.add(o.material);});
    for(const m of materials)m.dispose();atlas.dispose();shoreTexture.dispose();roadTexture.dispose();roadCanvas.width=roadCanvas.height=0;
  }};
}
