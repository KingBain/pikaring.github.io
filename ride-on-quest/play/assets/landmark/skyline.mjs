import {batch} from './architecture.mjs';

// Local +Z faces the approach. Tubes are separate from the structure so
// switching light levels never rebuilds geometry or adds a postprocess pass.
function cross(frame,lamps,far) {
  frame.box(0x877f73,5,4,5,0,-1,0);
  const steel=0x344556;
  for(const side of [-1,1]) {
    frame.box(steel,.38,31,1.8,side*.94,15.9,0);
    frame.box(steel,11,.38,1.8,0,23+side*.94,0);
    if(!far) {
      for(let i=0;i<15;i++)
        frame.box(steel,.18,2.73,.2,0,2+i*1.94,side*.8,side*.77);
      for(let i=-2;i<=2;i++)
        frame.box(steel,.18,2.7,.2,i*2,23,side*.8,side*.77);
    }
    for(const face of [-1,1]) {
      for(const [h,y] of [[21,11.5],[7.4,27.7]])
        lamps.box(0xffffff,.48,h,.14,side*.94,y,face*.96);
      for(const arm of [-1,1])
        lamps.box(0xffffff,4.6,.48,.14,arm*3.2,23+side*.94,face*.96);
      lamps.box(0xffffff,.34,2.15,.14,side*5.33,23,face*.96);
    }
  }
  frame.box(steel,2.2,.38,1.8,0,31.21,0);
  lamps.box(0xffffff,2.2,.34,.14,0,31.21,.96);
}

// Original five-column tube lettering. Merge horizontal runs into one bar.
const alphabet={
  F:[31,16,16,30,16,16,16], A:[14,17,17,31,17,17,17],
  R:[30,17,17,30,20,18,17], I:[31,4,4,4,4,4,31],
  N:[17,25,25,21,19,19,17], E:[31,16,16,30,16,16,31],
  V:[17,17,17,17,17,10,4], O:[14,17,17,17,17,17,14],
  S:[15,16,16,14,1,1,30]
};
function mill(frame,lamps,far) {
  frame.box(0x9c6e51,25,25,14,0,9.5,0);
  frame.box(0x544b44,25.4,.8,14.4,0,22,0);
  for(let i=-2;i<=2;i++) {
    frame.drum(0xbfa589,2.36,2.36,21,7.5,far?6:12,i*4.85,6.5);
    frame.box(0x342c31,.22,10,.3,i*5,27,5.5);
    if(!far)for(let j=0;j<3;j++)
      frame.box(0x393d45,1,2,.2,i*4.85+(j-1)*1.2,20,7.04);
  }
  for(const [line,y] of [['FARINE',30],['FIVE ROSES',25.6]]) {
    frame.box(0x312933,27,.24,.35,0,y-1.9,5.7);
    const unit=.45;
    [...line].forEach((letter,i)=>{
      alphabet[letter]?.forEach((row,j)=>{
        for(let k=0;k<5;k++) {
          if(!(row&(16>>k)))continue;
          const start=k;
          while(k<4 && (row&(16>>(k+1))))k++;
          const x=(6*(i-(line.length-1)/2)+(start+k)/2-2)*unit;
          lamps.box(0xffffff,(k-start+1)*unit,.46,.22,x,y+(3-j)*unit,6);
        }
      });
    });
  }
}

export function skyline(T,name,far) {
  const group=new T.Group(),frame=batch(T),lamps=batch(T);
  (name==='cross'?cross:mill)(frame,lamps,far);
  const body=frame.finish(),light=lamps.finish();
  group.add(body,light);
  const isCross=name==='cross';
  group.userData.illuminate=night=>{
    light.material.color.setHex(isCross?(night?0xffffff:0x354454):(night?0xff1510:0xaf1522));
    light.material.fog=!night;
    light.material.needsUpdate=true;
  };
  group.userData.illuminate(false);
  return group;
}
