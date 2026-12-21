// Samples share the shoreline lattice, measured east and south from the
// terrain's NW sample centre. Keep canopy independent of the low surface bits.
export const grid=Object.freeze({x:3750,z:2400,cell:3,width:501,height:901});
export const surface=Object.freeze({
  unknown:0,water:1,grass:2,hardscape:3,road:4,quay:5,cobbles:6,timber:7,gravel:8
});
export const canopy=128;
export const surfaceMask=127;
export const length=grid.width*grid.height;

export function sample(data,x,z) {
  if(!data || !Number.isFinite(x) || !Number.isFinite(z))return 0;
  const c=Math.round((x-grid.x)/grid.cell),r=Math.round((z-grid.z)/grid.cell);
  if(c<0 || c>=grid.width || r<0 || r>=grid.height)return 0;
  return data[r*grid.width+c];
}

// LC01 followed by (nonzero count, packed value) byte pairs.
export function decodeCover(bytes) {
  if(bytes.length%2 || bytes[0]!==76 || bytes[1]!==67 || bytes[2]!==48 || bytes[3]!==49)
    throw Error('Invalid land-cover header');
  const data=new Uint8Array(length);
  let offset=0;
  for(let i=4;i<bytes.length;i+=2) {
    const count=bytes[i],value=bytes[i+1];
    if(!count || offset+count>length || (value&surfaceMask)>surface.gravel)
      throw Error('Invalid land-cover run');
    data.fill(value,offset,offset+count);
    offset+=count;
  }
  if(offset!==length)throw Error('Incomplete land-cover grid');
  return data;
}

export async function loadCover() {
  const response=await fetch(new URL('./old-port.lc',import.meta.url));
  if(!response.ok)throw Error('Missing Old Port land cover');
  return decodeCover(new Uint8Array(await response.arrayBuffer()));
}
