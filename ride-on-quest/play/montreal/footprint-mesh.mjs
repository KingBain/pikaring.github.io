// Strict reader for the single, untextured indexed primitive emitted by #33.
// This intentionally does not implement general glTF, extensions or remote buffers.
export function readFootprint(T,buffer) {
  const view=new DataView(buffer),fail=()=>{throw Error('Invalid pilot footprint mesh');};
  if(buffer.byteLength<28 || view.getUint32(0,true)!==0x46546c67 || view.getUint32(4,true)!==2 ||
    view.getUint32(8,true)!==buffer.byteLength || view.getUint32(16,true)!==0x4e4f534a)fail();
  const length=view.getUint32(12,true),offset=28+length;
  if(offset>buffer.byteLength || view.getUint32(24+length,true)!==0x004e4942 || view.getUint32(20+length,true)!==buffer.byteLength-offset)fail();
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
  if(json.asset.version!=='2.0'||json.meshes.length!==1 ||json.meshes[0].primitives.length!==1 ||json.buffers.length!==1 ||json.buffers[0].uri)fail();
  const primitive=json.meshes[0].primitives[0];
  function values(index,type,component) {
    const a=json.accessors[index],b=json.bufferViews[a.bufferView],size=type==='VEC3'?3:1;
    if(a.type!==type||a.componentType!==component||b.byteStride||a.byteOffset||b.buffer!==0||!Number.isSafeInteger(a.count)||a.count<=0 ||a.count*size*4!==b.byteLength||
      !Number.isSafeInteger(b.byteOffset)||b.byteOffset<0||b.byteOffset%4||offset+b.byteOffset+b.byteLength>buffer.byteLength)fail();
    const array=component===5126?new Float32Array(buffer,offset+b.byteOffset,a.count*size):new Uint32Array(buffer,offset+b.byteOffset,a.count*size);
    if(!array.every(Number.isFinite))fail();return array;
  }
  const p=values(primitive.attributes.POSITION,'VEC3',5126),n=values(primitive.attributes.NORMAL,'VEC3',5126),index=values(primitive.indices,'SCALAR',5125);
  if(p.length!==n.length ||index.length%3 ||!index.every(i=>i<p.length/3))fail();
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(n,3));g.setIndex(new T.BufferAttribute(index,1));g.computeBoundingSphere();
  const translation=json.nodes[0].translation;if(translation.length!==3||!translation.every(Number.isFinite))fail();
  return {geometry:g,translation};
}
