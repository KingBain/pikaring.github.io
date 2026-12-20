import {populate,groundAt,chunkGeometry} from './streets.mjs';
import {readFootprint} from './footprint-mesh.mjs';

export async function createStreetView(T,canvas,{graph,grid,shore}) {
  const pixels=document.createElement('canvas');pixels.width=pixels.height=2001;
  const ctx=pixels.getContext('2d',{willReadFrequently:true});ctx.drawImage(shore,0,0);
  const rgba=ctx.getImageData(0,0,2001,2001).data;pixels.width=pixels.height=0;
  const wet=(x,z)=>rgba[4*(Math.round(z/3)*2001+Math.round(x/3))]>127;
  const required=async name=>{const r=await fetch(new URL('buildings/'+name,import.meta.url));if(!r.ok)throw Error('Missing footprint asset');return r;};
  const fixed=await (await required('footprint.json')).json();
  const footprint=readFootprint(T,await (await required(fixed.glb)).arrayBuffer());
  const population=populate(graph,grid,wet,[fixed]),groups=new Map();
  for(const b of population.buildings) {
    if(!groups.has(b.tile))groups.set(b.tile,[]);
    groups.get(b.tile).push(b);
  }
  const atlas=await new T.TextureLoader().loadAsync(new URL('facades/atlas.svg',import.meta.url).href);
  atlas.encoding=T.sRGBEncoding;atlas.magFilter=T.NearestFilter;atlas.minFilter=T.NearestFilter;atlas.generateMipmaps=false;
  const material=new T.MeshLambertMaterial({map:atlas});
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'low-power'});
  renderer.outputEncoding=T.sRGBEncoding;
  const scene=new T.Scene();scene.background=new T.Color('#b8ccc6');scene.fog=new T.Fog('#b8ccc6',140,250);
  scene.add(new T.HemisphereLight('#fff7df','#617c70',.9));
  const sun=new T.DirectionalLight('#fff1d1',.8);sun.position.set(-30,60,-35);scene.add(sun);
  const camera=new T.PerspectiveCamera(68,1,.1,260);
  const reference=new T.Mesh(footprint.geometry,new T.MeshLambertMaterial({color:'#dfd5b8'}));
  reference.position.fromArray(footprint.translation);scene.add(reference);
  const shoreTexture=new T.Texture(shore);shoreTexture.flipY=false;shoreTexture.minFilter=T.LinearFilter;shoreTexture.generateMipmaps=false;shoreTexture.needsUpdate=true;
  const roadCanvas=document.createElement('canvas');roadCanvas.width=roadCanvas.height=2048;
  const roadContext=roadCanvas.getContext('2d');
  const roadTexture=new T.CanvasTexture(roadCanvas);roadTexture.flipY=false;roadTexture.minFilter=T.LinearFilter;roadTexture.generateMipmaps=false;
  const groundMaterial=new T.ShaderMaterial({uniforms:{shore:{value:shoreTexture},roads:{value:roadTexture},origin:{value:new T.Vector2()},extent:{value:new T.Vector2()}},
    vertexShader:`varying vec2 p; varying vec3 norm; varying float depth;
      void main(){p=position.xz;norm=normal;vec4 v=modelViewMatrix*vec4(position,1.);depth=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader:`uniform sampler2D shore,roads;uniform vec2 origin,extent;varying vec2 p;varying vec3 norm;varying float depth;
      void main(){float wet=texture2D(shore,(p/3.+.5)/2001.).r;
      float light=.83+.17*dot(normalize(norm),normalize(vec3(-.4,1.,-.4)));
      vec3 color=mix(vec3(.79,.76,.65)*light,vec3(.20,.49,.52),wet);
      vec4 ink=texture2D(roads,(p-origin)/extent);color=mix(color,ink.rgb,ink.a);
      gl_FragColor=vec4(mix(color,vec3(.72,.80,.77),smoothstep(140.,250.,depth)),1.);}`});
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
    // Paint unions in layers so junction curbs never cover crossing pavement.
    const course=new Set(graph.courses.find(c=>c.id==='old-port').roads);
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
  function draw({x,z,dx,dz}) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,1.5,Math.sqrt(1500000/(w*h)));
    if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio))renderer.setSize(Math.floor(w*ratio),Math.floor(h*ratio),false);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    camera.position.set(x,groundAt(grid,x,z)+1.65,z);
    const aheadX=Math.max(0,Math.min(6000,x+dx*20)),aheadZ=Math.max(0,Math.min(6000,z+dz*20));
    camera.lookAt(aheadX,groundAt(grid,aheadX,aheadZ)+2.7,aheadZ);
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
    renderer.render(scene,camera);
    Object.assign(canvas.dataset,{ready:'true',buildings:String(population.buildings.length),chunks:String(cache.size),
      triangles:String(renderer.info.render.triangles),drawCalls:String(renderer.info.render.calls),lodSwitches:String(switches)});
    return {project(east,south){
      const p=new T.Vector3(east,groundAt(grid,east,south)+2,south).project(camera);
      return p.z>1?[-1e6,-1e6]:[(1+p.x)*w/2,(1-p.y)*h/2];
    }};
  }
  return {draw,population,dispose(){
    const materials=new Set();scene.traverse(o=>{o.geometry?.dispose();if(o.material)materials.add(o.material);});
    for(const m of materials)m.dispose();atlas.dispose();shoreTexture.dispose();roadTexture.dispose();roadCanvas.width=roadCanvas.height=0;renderer.dispose();
  }};
}
