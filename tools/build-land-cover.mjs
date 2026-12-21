// Node 24 + GDAL CLI. All paths are local. Run from the repository root.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {grid,length,canopy,surface as S,decodeCover} from '../ride-on-quest/play/montreal/land-cover.mjs';
import {basins,berths,inBasin} from '../ride-on-quest/play/montreal/harbour.mjs';
import {inside,pointDistance,roadSegments} from '../ride-on-quest/play/montreal/streets.mjs';

const root='ride-on-quest/play/montreal/';
const digest=b=>createHash('sha256').update(b).digest('hex');
const sourceHash='1fb8fb26baf8a33d6b61c793b44f151ba9bf75a75d7a9f40e320944e6428e2cb';
const {width,height,cell}=grid;

// Art direction in local metres. Keep edits independent of the raw sources.
export const patches=[
  [S.cobbles,[[4603,3334],[4625,3296],[4639,3304],[4617,3345]]],
  [S.gravel,[[4641,3704],[4668,3704],[4668,3722],[4641,3722]]],
  [S.grass,[[4635,3732],[4689,3732],[4689,3757],[4635,3757]]]
];

function visit(x0,z0,x1,z1,fn) {
  const left=Math.max(0,Math.ceil((x0-grid.x)/cell));
  const top=Math.max(0,Math.ceil((z0-grid.z)/cell));
  const right=Math.min(width-1,Math.floor((x1-grid.x)/cell));
  const bottom=Math.min(height-1,Math.floor((z1-grid.z)/cell));
  for(let r=top;r<=bottom;r++)for(let c=left;c<=right;c++)
    fn(r*width+c,grid.x+c*cell,grid.z+r*cell);
}

export function classify(graph,shore,cover,overrides=patches) {
  if(shore.length!==length || cover.length!==length)throw Error('Invalid input dimensions');
  const data=new Uint8Array(length);
  visit(0,0,6000,6000,(i,x,z)=>{
    if(shore[i] || inBasin(x,z))data[i]=S.water;
    else if(cover[i]===10)data[i]=canopy;
    else if(cover[i]===30)data[i]=S.grass;
    else if(cover[i]===50)data[i]=S.hardscape;
  });
  // Stone apron on the landward side of each authored inlet.
  for(const rows of basins)for(let j=1;j<rows.length;j++) {
    const [a,left]=rows[j-1],[b,right]=rows[j];
    visit(Math.min(left,right)-18,a,Math.max(left,right),b,(i,x,z)=>{
      if(data[i]!==S.water && x<=left+(right-left)*(z-a)/(b-a))data[i]=S.quay;
    });
  }
  for(const [id,poly] of overrides) {
    if(![S.grass,S.gravel,S.cobbles,S.timber,S.hardscape,S.quay].includes(id))
      throw Error('Unsupported material override');
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]);
    visit(Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs),(i,x,z)=>{
      if(data[i]!==S.water && inside([x,z],poly))data[i]=id|(data[i]&canopy);
    });
  }
  // Visible deck only. The underlying shore and basin tests still describe water.
  for(const [x,z,,,beam,start] of berths)if(start)
    visit(start,z-1.5,x-beam/2-.6,z+1.5,i=>{data[i]=S.timber;});
  for(const {a,b} of roadSegments(graph)) {
    const pad=3.6; // 7.2 m pavement in street-scene.mjs
    visit(Math.min(a[0],b[0])-pad,Math.min(a[1],b[1])-pad,
          Math.max(a[0],b[0])+pad,Math.max(a[1],b[1])+pad,(i,x,z)=>{
      if(pointDistance([x,z],a,b)<=pad)data[i]=S.road|(data[i]&canopy);
    });
  }
  return data;
}

export function encodeCover(data) {
  const out=[76,67,48,49];
  for(let i=0;i<data.length;) {
    let n=1;
    while(n<255 && data[i+n]===data[i])n++;
    out.push(n,data[i]);
    i+=n;
  }
  return Buffer.from(out);
}

function build(source,out) {
  const graph=JSON.parse(readFileSync(root+'roads.json'));
  const [east,north]=graph.grid.originCentreMetres;
  if(graph.grid.horizontal!=='EPSG:2950'||east!==296000.5||north!==5044000.5)
    throw Error('Unexpected Montréal grid');
  const tmp=mkdtempSync(join(tmpdir(),'old-port-'));
  try {
    const shore=join(tmp,'shore.bin'),world=join(tmp,'world.bin');
    execFileSync('gdal_translate',['-q','-of','ENVI','-srcwin',grid.x/cell,grid.z/cell,width,height,root+'shore.png',shore].map(String));
    const fallback=source==='--local-only';
    if(!fallback) {
      if(digest(readFileSync(source))!==sourceHash)throw Error('Unexpected WorldCover tile');
      const west=east+grid.x-cell/2,top=north-grid.z+cell/2;
      execFileSync('gdalwarp',['-q','-of','ENVI','-ot','Byte','-t_srs','EPSG:2950',
        '-te',west,top-height*cell,west+width*cell,top,'-ts',width,height,
        '-r','near','-et',0,source,world].map(String),{env:{...process.env,PROJ_NETWORK:'OFF'}});
    }
    const data=classify(graph,readFileSync(shore),fallback?new Uint8Array(length):readFileSync(world));
    const bytes=encodeCover(data);
    if(!bytes.equals(encodeCover(decodeCover(bytes))))throw Error('Round trip failed');
    writeFileSync(out,bytes);
    console.log({fallback,bytes:bytes.length,decoded:data.length,sha256:digest(bytes)});
  } finally {rmSync(tmp,{recursive:true,force:true});}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(process.argv.length!==4)throw Error('Expected <WorldCover.tif|--local-only> <output.lc>');
  build(process.argv[2],process.argv[3]);
}
