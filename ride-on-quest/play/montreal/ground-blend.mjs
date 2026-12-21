import {grid,surface as S} from './land-cover.mjs';
import {groundTexture,groundPixels,metres} from './ground-materials.mjs';

// Own both uploads for one street scene. The decoded grid can be shared
// between rides, but Three.js objects belong to the mounted view.
export function groundLayers(T,cover,webgl2) {
  if(!webgl2 || !cover)return null;
  const ids=new T.DataTexture(cover,grid.width,grid.height,T.RedFormat);
  ids.name='Old Port land cover';
  ids.minFilter=ids.magFilter=T.NearestFilter;
  ids.unpackAlignment=1;
  ids.needsUpdate=true;
  const tiles=groundTexture(T);
  return {
    uniforms:{coverIds:{value:ids},groundTiles:{value:tiles}},
    recolour(palette){
      tiles.image.data=groundPixels(palette);
      tiles.needsUpdate=true;
    },
    dispose(){ids.dispose();tiles.dispose();}
  };
}

// Three r149 converts ShaderMaterial to GLSL ES 3 on WebGL2. Omit this
// source altogether on WebGL1, including the array sampler declaration.
export const groundGLSL=`
uniform highp sampler2DArray groundTiles;
uniform highp sampler2D coverIds;

int surfaceAt(ivec2 cell) {
  if(any(lessThan(cell,ivec2(0))) || any(greaterThanEqual(cell,textureSize(coverIds,0))))return 0;
  return int(texelFetch(coverIds,cell,0).r*255.+.5) & 127;
}

vec3 materialAt(int id,vec2 uv,vec2 dx,vec2 dy) {
  return textureGrad(groundTiles,vec3(uv,float(id-1)),dx,dy).rgb;
}

vec3 landAt(ivec2 cell,vec2 uv,vec2 dx,vec2 dy,vec3 fallback,float light) {
  int id=surfaceAt(cell);
  // The fine road canvas and shoreline own these edges. Never smear
  // coarse water or pavement samples onto neighbouring land.
  if(id==${S.water} || id==${S.road} || id==0)return fallback;
  return materialAt(id,uv,dx,dy)*light;
}

vec3 groundColour(vec2 p,vec3 fallback,float light,float wet,vec4 ink) {
  vec2 uv=p/${metres}.0;
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  vec2 cell=(p-vec2(${grid.x}.0,${grid.z}.0))/${grid.cell}.0;
  if(any(lessThan(cell,vec2(0))) || any(greaterThan(cell,vec2(${grid.width-1}.0,${grid.height-1}.0))))
    return mix(fallback,ink.rgb,ink.a);

  // Ink is composited in sRGB by the existing road canvas. Preserve
  // the painted yellow line and the light curb at their original widths.
  vec3 paint=ink.rgb;
  if(ink.a>0.) {
    float pavement=1.-smoothstep(.01,.15,distance(ink.rgb,vec3(113.,130.,121.)/255.));
    paint=mix(ink.rgb,materialAt(${S.road},uv,dx,dy),pavement);
    if(ink.a>=1.)return paint;
  }
  vec3 color=fallback;
  if(wet<1.) {
    ivec2 a=ivec2(floor(cell));
    vec2 w=smoothstep(vec2(.15),vec2(.85),fract(cell));
    vec3 nw=landAt(a,uv,dx,dy,fallback,light);
    vec3 ne=landAt(a+ivec2(1,0),uv,dx,dy,fallback,light);
    vec3 sw=landAt(a+ivec2(0,1),uv,dx,dy,fallback,light);
    vec3 se=landAt(a+ivec2(1,1),uv,dx,dy,fallback,light);
    color=mix(mix(nw,ne,w.x),mix(sw,se,w.x),w.y);
  }
  if(wet>0.)color=mix(color,materialAt(${S.water},uv,dx,dy),wet);
  return mix(color,paint,ink.a);
}
`;
