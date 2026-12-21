// Shared low-poly street fixtures. Nameplates and flag faces use one local atlas.
import {batch} from '../assets/landmark/architecture.mjs';
import {mountInstances} from './street-instances.mjs';

function model(T,kind) {
  const {part,drum,box,finish}=batch(T);
  const iron=0x223344,white=0xfff7df,red=0xe73b26,blue=0x1060a7,gold=0xffb32a;
  const hoop=(color,r,t,x,y,z)=>part(new T.TorusGeometry(r,t,4,10),color,x,y,z);
  if(kind==='lamp') {
    drum(iron,.19,.31,.98,.31,6);
    drum(iron,.075,.12,3.65,2.45,6);
    drum(gold,.16,.16,.13,3.98,6);
    drum(iron,.33,.13,.25,4.17,6);
    drum(0xffe5a0,.35,.26,.76,4.66,6);
    drum(iron,.075,.46,.36,5.2,6);
    drum(gold,.05,.1,.17,5.42,6);
    for(const x of [-.27,.27])box(iron,.044,.78,.044,x,4.65,0);
  } else if(kind==='cone') {
    box(iron,.58,.17,.58,0,.01,0);
    drum(0xff5a0b,.19,.265,.28,.23,8);
    drum(white,.137,.19,.2,.47,8);
    drum(0xff5a0b,.05,.137,.33,.735,8);
  } else if(kind==='plate') {
    drum(iron,.095,.12,3.85,1.78,6);
    box(iron,3.42,1.55,.14,0,3.12,0);
    box(white,.26,.12,.24,0,3.96,0);
  } else if(kind==='flag') {
    drum(iron,.065,.12,4.85,2.225,6);
    box(iron,2.4,.085,.085,0,4.54,0);
    drum(gold,.055,.105,.17,4.72,6);
  } else if(kind==='sign') {
    box(iron,.11,3.35,.11,0,1.5,0);
    box(white,1.19,1.02,.12,0,2.75,0);
    box(blue,1.09,.92,.14,0,2.75,0);
    for(const side of [-1,1]) {
      const z=side*.084;
      for(const x of [-.27,.27])hoop(white,.15,.027,x,2.62,z);
      box(white,.58,.05,.04,0,2.72,z);
      box(white,.05,.32,.04,-.18,2.78,z,.45);
      box(white,.05,.4,.04,.19,2.8,z,.4);
      box(white,.17,.045,.04,.13,2.98,z);
    }
  } else if(kind==='hydrant') {
    drum(iron,.27,.29,.3,0,8);
    drum(red,.19,.21,.82,.54,8);
    drum(gold,.26,.26,.11,.92,8);
    drum(red,.08,.25,.19,1.07,8);
    box(red,.7,.21,.21,0,.65,0);
    for(const x of [-.34,.34])box(iron,.08,.24,.24,x,.65,0);
  } else if(kind==='ring') {
    box(iron,.13,1.98,.13,0,.81,0);
    hoop(0xff5218,.42,.105,0,1.32,0);
    for(const s of [-1,1]) {
      box(white,.17,.22,.22,s*.42,1.32,0);
      box(white,.22,.17,.22,0,1.32+s*.42,0);
    }
  } else if(kind==='patio') {
    drum(iron,.08,.12,1,.36,6);
    drum(0xbf7344,.66,.66,.11,.83,8);
    box(white,.065,1.75,.065,0,1.74,0);
    drum(red,.23,1.78,.56,2.63,8);
    drum(white,1.78,1.78,.12,2.3,8);
    drum(red,1.79,1.79,.12,2.18,8);
    for(const x of [-1,1]) {
      box(iron,.17,.6,.17,x,.2,0);
      box(gold,.55,.1,.58,x,.54,0);
      box(gold,.09,.57,.58,x*1.25,.82,0);
    }
  } else if(kind==='dock') {
    box(iron,3.8,.27,.46,0,.02,0);
    box(iron,.46,1.95,.4,-1.63,.9,0);
    box(blue,.49,.5,.44,-1.63,1.58,0);
    for(const x of [-.93,-.03,.87,1.68]) {
      box(iron,.23,.83,.32,x,.46,0);
      box(red,.25,.16,.35,x,.86,0);
      if(x===.87)continue;
      for(const z of [-.55,.55])part(new T.TorusGeometry(.31,.044,4,10),iron,x,.37,z,0,Math.PI/2);
      box(red,.12,.16,1.12,x,.61,0);
      box(iron,.09,.76,.09,x,.77,-.52);
      box(iron,.6,.08,.08,x,1.15,-.52);
      box(iron,.23,.12,.29,x,.89,.27);
    }
  }
  return finish();
}

export function mountFurniture(T,scene,items) {
  const update=mountInstances(T,scene,items,'furniture',model);
  const lamps=scene.getObjectByName('furniture-lamp');
  return (x,z,night)=>{
    update(x,z,night);
    // Keep the amber lanterns bright without a point light per post.
    if(night && lamps)lamps.material.color.setScalar(1.35);
  };
}
