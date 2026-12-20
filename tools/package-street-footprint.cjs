// Reuse the #33 exporter for one reviewed, clear MRNF massing reference in #35.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {build}=require('./geo/buildings.cjs');
async function generate(out) {
  const {groundAt}=await import('../ride-on-quest/play/montreal/streets.mjs');
  const {decode}=await import('../ride-on-quest/play/renderer/montreal-grid.mjs');
  const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p));
  const grid=decode(Uint8Array.from(read('ride-on-quest/play/montreal/terrain.bin')).buffer);
  const fixture=JSON.parse(read('tests/fixtures/montreal-buildings.json'));
  const source=fixture.buildings.find(b=>b.id===8575986);
  const [tile]=build({buildings:[source]},(x,z)=>groundAt(grid,x,z));
  const xs=source.rings[0].map(p=>p[0]),zs=source.rings[0].map(p=>p[1]);
  const bounds=[[Math.min(...xs),Math.min(...zs)],[Math.max(...xs),Math.min(...zs)],
    [Math.max(...xs),Math.max(...zs)],[Math.min(...xs),Math.max(...zs)]];
  const metadata={...fixture.attribution,licenceUrl:'https://creativecommons.org/licenses/by/4.0/',
    coordinates:'Local EPSG:2950 metres east/south from (296000.5 E, 5044000.5 N); Y metres CGVD28',
    terrainSha256:createHash('sha256').update(read('ride-on-quest/play/montreal/terrain.bin')).digest('hex'),
    sourceId:source.id,bounds,rings:source.rings,
    modifications:'Selected, projected and simplified MRNF footprint; #33 estimated-height extrusion; #35 bases resampled against the actual terrain triangles. Roof height remains estimated.',
    glb:'footprint.glb',sha256:createHash('sha256').update(tile.bytes).digest('hex'),bytes:tile.bytes.length,
    triangles:tile.triangles,buildings:tile.buildings};
  fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'footprint.glb'),tile.bytes);
  fs.writeFileSync(path.join(out,'footprint.json'),JSON.stringify(metadata,null,2)+'\n');
  return metadata;
}
if(require.main===module){if(!process.argv[2]){console.error('Usage: node tools/package-street-footprint.cjs OUTPUT');process.exitCode=1;}
else generate(process.argv[2]).then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e);process.exitCode=1;});}
module.exports={generate};
