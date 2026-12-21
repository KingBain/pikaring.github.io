// Pilot coordinates in metres east/south. These ellipses are an artistic
// mask for the wooded summit and flanks, not surveyed park boundaries.
export function park(x, z) {
  return ((x-1800)/740)**2 + ((z-2980)/590)**2 < 1 ||
         ((x-2080)/470)**2 + ((z-2460)/460)**2 < 1;
}

function roadMask(graph) {
  // Sample every segment, including both ends, into 5 m buckets.
  const mask = new Set();
  for (const {pts} of graph.roads.edges) {
    for (let i = 1; i < pts.length; i++) {
      const [r,c] = pts[i-1], [s,d] = pts[i];
      const unit = graph.grid.cell / 5;
      const steps = Math.max(1, Math.ceil(Math.hypot(s-r,d-c)*unit));
      for (let j = 0; j <= steps; j++) {
        const x = Math.round((c+(d-c)*j/steps)*unit);
        const z = Math.round((r+(s-r)*j/steps)*unit);
        mask.add(z*2048+x);
      }
    }
  }
  return (x,z) => {
    const key = Math.round(z/5)*2048 + Math.round(x/5);
    for (let i=-6; i<=6; i++) for (let j=-6; j<=6; j++)
      if (mask.has(key+i*2048+j)) return true;
    return false;
  };
}

export function scenery(graph, wet) {
  const road = roadMask(graph);
  let seed = 42;
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
  const items = [];
  // Jitter inside each cell with a margin so adjacent crowns cannot overlap.
  for (let row=0; row<200; row++) for (let col=0; col<200; col++) {
    const x = col*30 + 9 + random()*12, z = row*30 + 9 + random()*12;
    const water = wet(x,z);
    const bank = wet(x+33,z)!==water || wet(x-33,z)!==water ||
                 wet(x,z+33)!==water || wet(x,z-33)!==water;
    let kind;
    if (bank) {
      if (random() > (water ? .09 : .54)) continue;
      kind = water ? 'goose' : 'rocks';
    } else if (!water && park(x,z) && random()<.65) {
      kind = ['maple','birch','pine'][Math.floor(random()*3)];
    } else continue;
    if (road(x,z)) continue;
    // Check the full symbol footprint against the 3 m shoreline raster.
    let clear = true;
    for (let dx=-9; dx<=9; dx+=3) for (let dz=-9; dz<=9; dz+=3)
      if (wet(x+dx,z+dz)!==water) clear = false;
    if (clear) items.push({x,z,kind,size:.72+random()*.28,angle:random()*Math.PI*2});
  }
  return items;
}

export function prepareScenery(graph, image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = image.width;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,0,0);
  const pixels = ctx.getImageData(0,0,image.width,image.height).data;
  const items = scenery(graph, (x,z) => {
    const i = Math.round(z/3)*image.width + Math.round(x/3);
    return pixels[4*i] > 127;
  });
  canvas.width = canvas.height = 0;
  return items;
}

// Paint cartographic symbols into the existing terrain ink before the roads.
// No additional WebGL textures or per-frame scene objects.
export function paintScenery(ctx, items) {
  function oval(color,x,y,a,b) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x,y,a,b,0,0,Math.PI*2);
    ctx.fill();
  }
  for (const {x,z,kind,size,angle} of items) {
    ctx.save();
    ctx.translate(x/25,z/25);
    ctx.scale(size/25,size/25);
    ctx.rotate(angle);
    if (kind === 'goose') {
      oval('#eee8d6',-1,0,5,3.6);
      oval('#785d49',-2,0,3.5,2);
      oval('#19252b',4,0,3.5,1.6);
      oval('#faf6e9',5,-.6,1,.8);
    } else if (kind === 'rocks') {
      oval('#605951',0,1,7,4);
      oval('#ac9e84',-2,-1,4,3);
      oval('#ded0ad',4,0,2,2);
    } else if (kind === 'pine') {
      ctx.fillStyle = '#123f37';
      ctx.beginPath();
      for (let i=0; i<12; i++) {
        const r = i%2 ? 4 : 8;
        ctx.lineTo(r*Math.cos(i*Math.PI/6),r*Math.sin(i*Math.PI/6));
      }
      ctx.fill();
      oval('#39765b',0,0,3,3);
    } else {
      oval('#254d36',0,1,7,7);
      if (kind === 'maple') {
        for (const [u,v] of [[-3,0],[3,0],[0,-3]]) oval('#699841',u,v,4,4);
      } else oval('#b3c96d',0,-1,5,6);
    }
    ctx.restore();
  }
}
