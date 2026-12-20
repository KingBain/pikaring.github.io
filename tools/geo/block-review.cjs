// Review only. Keep the unindexed triangle buffer in the external work directory.
const fs = require('node:fs');
const path = require('node:path');
const T = require('../../ride-on-quest/play/renderer/vendor/three.min.js');

function extrude({rings, area}) {
  const paths = rings.map(ring => ring.slice(0,-1).map(([x,z]) => new T.Vector2(x-4560,3260-z)));
  const shape = new T.Shape(paths[0]);
  shape.holes = paths.slice(1).map(points => new T.Path(points));
  const mesh = new T.ExtrudeGeometry(shape, {depth:12, bevelEnabled:false});
  mesh.rotateX(-Math.PI/2);
  const p = mesh.attributes.position;
  let roof = 0;
  for (let i=0; i<p.count; i+=3) {
    const [a,b,c] = [0,1,2].map(j => new T.Vector3().fromBufferAttribute(p,i+j));
    const normal = b.sub(a).cross(c.sub(a));
    if (normal.y > 0) roof += normal.y/2;
  }
  if (!Number.isFinite(roof) || Math.abs(roof-area) > 1) throw Error('Check roof area and holes');
  return Buffer.from(p.array.buffer);
}

function diagram({buildings, roads}, triangles) {
  const line = points => 'M'+points.map(([x,z]) => [(x-4430).toFixed(2),(z-3130).toFixed(2)].join(' ')).join('L');
  const paths = buildings.map(b => b.rings.map(r => line(r)+'Z').join(''));
  const route = Object.values(roads).map(line).join('');
  const layers = Array.from({length:24}, (_,i) =>
    `<use xlink:href="#block" y="${-i*.75}" fill="#376762"/>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1100 610" width="1100" height="610" font-family="sans-serif" fill="#173d39">
<title>Old Montréal · Footprints at Saint-Paul Est and Saint-Laurent</title>
<defs>
<clipPath id="plan"><rect x="0" y="0" width="260" height="270"/></clipPath>
<path id="block" fill-rule="evenodd" d="${paths.join('')}"/>
<path id="road" fill="none" stroke="#c14b29" stroke-width="2.6" d="${route}"/>
</defs>
<rect width="1100" height="610" fill="#f8f6ee"/>
<text x="38" y="42" font-size="24" font-weight="bold">Old Montréal · Saint-Paul Est and Saint-Laurent</text>
<text x="38" y="70" font-size="15">Seven footprints · two courtyards · ${triangles} triangles</text>
<g transform="translate(38 92) scale(1.73)" clip-path="url(#plan)">
<rect width="260" height="270" fill="#e4eae1"/>
<use xlink:href="#block" fill="#458075"/>
<use xlink:href="#road"/>
<g font-size="8" font-weight="bold">
<text transform="translate(39 201) rotate(26.5)">Boulevard Saint-Laurent</text>
<text transform="translate(211 186) rotate(-61)">Rue Saint-Paul Est</text>
<text x="12" y="18">N ↑</text>
<text x="14" y="251">50 m</text>
<path d="M14 255v4h50v-4" fill="none" stroke="#173d39" stroke-width="2"/>
</g></g>
<text x="538" y="130" font-size="18" font-weight="bold">Height study · 12 m placeholder</text>
<g transform="translate(523 181) scale(2.05 1.21)" clip-path="url(#plan)">
<use xlink:href="#road"/>
${layers}
<use xlink:href="#block" y="-18" fill="#84b4a0" stroke="#285853" stroke-width=".5"/>
</g>
<text x="538" y="530" font-size="16" fill="#a33b1e">Old Port route · nearest centreline ${Math.min(...buildings.map(b=>b.clearance))} m away</text>
<text x="38" y="590" font-size="13">Adapted from Québec MRNF, Référentiel québécois sur les bâtiments (Ville de Montréal) and AQréseau+ · CC BY 4.0 · 20 Dec 2026</text>
</svg>\n`;
}

if (require.main === module) {
  const work = process.argv[2];
  const block = JSON.parse(fs.readFileSync(path.join(work,'block.json')));
  const mesh = Buffer.concat(block.buildings.map(extrude));
  fs.writeFileSync(path.join(work,'sample.f32'),mesh);
  fs.writeFileSync(path.join(work,'block.svg'),diagram(block,mesh.length/36));
  console.log(mesh.length/36, 'triangles,', mesh.length, 'bytes');
}
module.exports = {extrude};
