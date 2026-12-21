// Original Montréal pixel art. Generate once per palette, never per frame.
// Each layer repeats every four metres in both directions.
import {surface as S,surfaceMask} from './land-cover.mjs';

export const size=128, metres=4;
export const materials=Object.freeze([
  S.water,S.grass,S.hardscape,S.road,S.quay,S.cobbles,S.timber,S.gravel
]);

// Unknown ground retains the caller's existing terrain colour.
export function layerFor(packed) {
  return materials.indexOf(packed & surfaceMask);
}

// Five shades per material, from deep shadow to highlight. A season can
// replace any subset of the ramps without changing the drawing or UVs.
const ramps={
  [S.water]:    [0x175464,0x1b6471,0x257782,0x409497,0x84c5bb],
  [S.grass]:    [0x386344,0x527c46,0x6b914e,0x8aab55,0xb5c970],
  [S.hardscape]:[0x81837e,0x999b93,0xadada2,0xb9b8aa,0xcdcbb9],
  [S.road]:     [0x414950,0x4a5358,0x535e62,0x60696a,0x777e79],
  [S.quay]:     [0x535957,0x757873,0x939289,0xa8a497,0xc5bdac],
  [S.cobbles]:  [0x655d55,0x8d8070,0xa99881,0xc0ae91,0xd7c5a5],
  [S.timber]:   [0x593e32,0x82553b,0xa06b46,0xbc8958,0xd4a470],
  [S.gravel]:   [0x716759,0x8c816e,0xa59b84,0xb9ae96,0xd0c6b1]
};

function draw(id) {
  const tile=new Uint8Array(size*size).fill(2);
  let seed=0x4d544c00+id;
  function pick(n) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed*n/4294967296);
  }
  // Wrap each stroke, including chips and grass blades across tile edges.
  function dot(x,y,tone) {
    tile[(y & (size-1))*size+(x & (size-1))]=tone;
  }
  function bar(x,y,w,tone) {
    for(let i=0;i<w;i++)dot(x+i,y,tone);
  }
  function grit(count) {
    for(let i=0;i<count;i++)bar(pick(size),pick(size),1+pick(2),pick(2)?1:3);
  }
  function masonry(w,h,bevel) {
    tile.fill(0);
    for(let y=0;y<size;y+=h)for(let col=0;col<size;col+=w) {
      const x=col+((y/h)%2)*w/2;
      const base=pick(5)===0?1:2+pick(2);
      for(let j=1;j<h;j++) {
        const inset=(j===1 || j===h-1)?bevel:0;
        bar(x+1+inset,y+j,w-1-2*inset,j===1?4:j===h-1?1:base);
        if(j>1 && j<h-1) {
          dot(x+1,y+j,Math.min(4,base+1));
          dot(x+w-1,y+j,1);
        }
      }
      for(let n=0;n<w*h/22;n++)
        dot(x+2+pick(w-3),y+2+pick(h-3),pick(2)?1:3);
      if(pick(3)===0)dot(x+1+pick(w-2),y+1,1);
    }
  }
  switch(id) {
    case S.road:
      grit(1600);
      for(let i=0;i<170;i++)dot(pick(size),pick(size),pick(4)?0:4);
      break;
    case S.hardscape:
      grit(550);
      for(let i=0;i<size;i++)for(const joint of [0,64]) {
        dot(joint,i,0);dot(joint+1,i,3);
        dot(i,joint,0);dot(i,joint+1,3);
      }
      break;
    case S.quay: masonry(32,16,1);break;
    case S.cobbles: masonry(8,8,1);break;
    case S.timber:
      for(let y=0;y<size;y+=8) {
        const seam=pick(4)*32,base=pick(2)+2;
        for(let j=0;j<8;j++)bar(0,y+j,size,j===0?0:j===1?4:base);
        for(let i=0;i<12;i++)bar(pick(size),y+2+pick(6),3+pick(17),pick(2)?1:base-1);
        for(let j=1;j<8;j++)dot(seam,y+j,1);
        for(const x of [seam-2,seam+2])for(const j of [2,6])dot(x,y+j,0);
      }
      break;
    case S.gravel:
      grit(1500);
      for(let i=0;i<960;i++) {
        const x=pick(size),y=pick(size),w=1+pick(3);
        bar(x,y+1,w,0);bar(x,y,w,pick(2)?1:3);dot(x,y-1,4);
      }
      break;
    case S.grass:
      for(let i=0;i<115;i++) {
        const x=pick(size),y=pick(size),tone=pick(2)+1;
        for(let j=0;j<6;j++)bar(x+pick(6),y+j,4+pick(7),tone);
      }
      for(let i=0;i<690;i++) {
        const x=pick(size),y=pick(size);
        bar(x-1,y,3,1);dot(x,y-1,3);dot(x+1,y-2,pick(4)?3:4);
        if(!pick(3))dot(x-1,y-1,0);
      }
      break;
    case S.water:
      for(let i=0;i<180;i++) {
        const x=pick(size),y=pick(size),w=4+pick(15);
        bar(x,y,w,1);bar(x+3,y+1,w,1);
        bar(x+pick(6),y-1,w-2,pick(3)?3:0);
        if(!pick(4))bar(x+3,y-2,2+pick(5),4);
      }
      break;
  }
  return tile;
}

export function groundPixels(palette={}) {
  const rgba=new Uint8Array(size*size*4*materials.length);
  let offset=0;
  for(const id of materials) {
    const ramp=palette[id]??ramps[id];
    if(!Array.isArray(ramp) || ramp.length!==5 ||
       !Array.from(ramp).every(n=>Number.isInteger(n) && n>=0 && n<=0xffffff))
      throw Error('Expected five RGB colours for surface '+id);
    for(const shade of draw(id)) {
      const rgb=ramp[shade];
      rgba[offset++]=rgb>>>16;
      rgba[offset++]=rgb>>>8;
      rgba[offset++]=rgb;
      rgba[offset++]=255;
    }
  }
  return rgba;
}

// Match the current terrain shader's direct RGB output. Repeat within
// each WebGL2 array layer so mip levels cannot sample another material.
export function groundTexture(T,palette) {
  const map=new T.DataArrayTexture(groundPixels(palette),size,size,materials.length);
  map.name='Old Port ground';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.NearestFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}
