import {surface as S} from './land-cover.mjs';
import {random} from './facades/kit.mjs';

// Ground ramps use the existing pixel patterns. Vegetation colours follow
// the model's tiers from bottom to top, leaving the trunks untouched.
export const seasons={
  summer:{effect:'clear',ground:{},plants:{}},
  spring:{effect:'rain',ground:{
    [S.grass]:[0x65613b,0x858448,0x91a557,0xacc563,0xd5df93],
    [S.water]:[0x284e65,0x396c82,0x44899a,0x7aaebe,0xbddde0],
    [S.hardscape]:[0x62686e,0x777e82,0x909898,0xa5aba8,0xbec4c0]
  },plants:{
    maple:[0x528747,0x8fbf4d,0xc2da65,0xafd650],
    birch:[0x729652,0xafcb64,0xe1ec98],shrub:[0x5e8e4b,0xb6c955]
  }},
  autumn:{effect:'leaves',ground:{
    [S.grass]:[0x815037,0x995f37,0xb2874b,0xcbaa52,0xe6be68],
    [S.gravel]:[0x784939,0x946448,0xb5865c,0xd2ae7d,0xe2c594]
  },plants:{
    maple:[0x9e342c,0xd74725,0xff9133,0xef5d24],
    birch:[0xb87622,0xf2ac26,0xffda55],shrub:[0x953a32,0xea8629],
    pine:[0x204b44,0x31644b,0x57764c]
  }},
  winter:{effect:'snow',ground:{
    [S.grass]:[0x9baec4,0xbecfe1,0xdde9f4,0xeaf4ff,0xffffff],
    [S.water]:[0x153953,0x265171,0x346381,0x638ca6,0xb2d3df],
    [S.hardscape]:[0x8196aa,0xaabfd0,0xc7d5df,0xd8e3eb,0xe2eff7],
    [S.quay]:[0x596c81,0x758a9b,0x99b1be,0xc0d5e4,0xe0ecfa],
    [S.gravel]:[0x8499b3,0xb8cfdb,0xc7dfea,0xdbe8f0,0xf7fcff]
  },plants:{
    maple:[0x81929e,0xbdced9,0xf5fbff,0xd3e4ec],
    birch:[0x94a7ba,0xc2d9e4,0xf7fcff],pine:[0x1b4943,0x477a79,0xeaf7ff],
    shrub:[0x668689,0xd1e5ec],rocks:[0xb3c9d6,0x97b0c4,0xe1eef9]
  }}
};

export function climate(settings) {
  const season=Object.hasOwn(seasons,settings.season)?settings.season:'summer';
  const weather=['clear','rain','snow'].includes(settings.weather)?settings.weather:'seasonal';
  const low=settings.lowEffects===true;
  return {season,weather,low,effect:low?'clear':weather==='seasonal'?seasons[season].effect:weather};
}

// The existing sky clock still owns dawn, dusk and night.
export function tintSky(sky,{season,effect}) {
  const rain=effect==='rain',snow=effect==='snow';
  const shade=rain?[.28,.38,.49]:snow?[.47,.59,.73]:season==='autumn'?[.29,.49,.71]:null;
  if(!shade)return;
  const weight=(1-sky.night)*(1-sky.glow);
  const horizon=rain?[.67,.76,.8]:snow?[.87,.93,.98]:[1,.84,.63];
  for(let i=0;i<3;i++){
    sky.zenith[i]+=(shade[i]-sky.zenith[i])*weight;
    sky.horizon[i]+=(horizon[i]-sky.horizon[i])*weight*.72;
  }
  if(rain||snow){
    sky.sun*=.15;
    sky.sunI*=1-weight*.32;
  }
}

export function seasonSettings(panel,settings,save) {
  if(settings.lowEffects==null)settings.lowEffects=settings.gfx==='light'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const box=document.createElement('section');
  box.className='montreal-climate';
  box.innerHTML=`<h2>Montréal</h2>
    <label>Season <select id="season"><option value="spring">Spring thaw</option><option value="summer">Summer</option><option value="autumn">Autumn</option><option value="winter">Winter</option></select></label>
    <label>Weather <select id="weather"><option value="seasonal">Follow season</option><option value="clear">Clear</option><option value="rain">Rain</option><option value="snow">Snow</option></select></label>
    <label><input type="checkbox" id="low-effects"> Low effects · colours only</label>`;
  const [season,weather,low]=box.querySelectorAll('select,input');
  const state=climate(settings);
  season.value=state.season;
  weather.value=state.weather;
  low.checked=weather.disabled=state.low;
  box.onchange=()=>{
    weather.disabled=low.checked;
    Object.assign(settings,{season:season.value,weather:weather.value,lowEffects:low.checked});
    save();
  };
  panel.querySelector('h2').after(box);
}

// One camera-centred volume of world-space particles. Wrapping each axis
// keeps snow attached to the street as the rider moves or turns around.
export function mountWeather(T,scene) {
  let particles;
  function create() {
    const rng=random('old-port-weather'),points=[];
    for(let i=0;i<1200;i++)points.push(rng()*32,rng()*16,rng()*32);
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{seconds:{value:0},effect:{value:0},dim:{value:1}},
      vertexShader:`
        uniform float seconds, effect;
        varying float alpha, seed;
        void main(){
          seed=fract(position.x*7.31);
          float t=seconds*(.8+seed*.4);
          bool rain=effect==1.;
          vec3 p=position+vec3(t*.7,-t*(rain?10.:1.45),0.);
          if(!rain)p.xz+=vec2(sin(t+position.x),cos(t*.7+position.z))*.57;
          vec3 size=vec3(32.,16.,32.);
          vec3 delta=mod(p-cameraPosition+size*.5,size)-size*.5;
          vec4 v=viewMatrix*vec4(cameraPosition+delta,1.);
          float d=length(delta);
          alpha=smoothstep(1.5,4.,d)*(1.-smoothstep(11.,16.,d));
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp((rain?50.:effect==2.?22.:42.)/max(1.,-v.z),1.,9.);
        }`,
      fragmentShader:`
        uniform float effect,dim;
        varying float alpha,seed;
        void main(){
          vec2 uv=gl_PointCoord-.5;
          vec3 tint=vec3(.95,.98,1.);
          float opacity=.82;
          if(effect==1.){
            if(abs(uv.x+uv.y*.16)>.105)discard;
            opacity=.43;
          }else if(effect==3.){
            if(abs(uv.x)+abs(uv.y)>.6)discard;
            tint=mix(vec3(.88,.22,.055),vec3(1.,.76,.10),seed);
          }else if(dot(uv,uv)>.24)discard;
          gl_FragColor=vec4(tint,opacity*alpha*dim);
        }`
    });
    particles=new T.Points(geometry,material);
    particles.name='montreal-weather';
    particles.frustumCulled=false;
    scene.add(particles);
  }
  return (effect,time,night)=>{
    if(effect==='clear'){
      if(particles)particles.visible=false;
      return;
    }
    if(!particles)create();
    particles.visible=true;
    particles.geometry.setDrawRange(0,effect==='leaves'?260:effect==='rain'?950:1200);
    const u=particles.material.uniforms;
    u.effect.value=effect==='rain'?1:effect==='snow'?2:3;
    u.seconds.value=time;
    u.dim.value=night?.56:1;
  };
}
