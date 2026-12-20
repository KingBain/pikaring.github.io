import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decode, side, cell} from '../ride-on-quest/play/renderer/montreal-grid.mjs';
import {scenery} from '../ride-on-quest/play/renderer/ui/montreal-scenery.mjs';

const asset = name => readFileSync(new URL('../ride-on-quest/play/montreal/'+name, import.meta.url));
const graph = JSON.parse(asset('roads.json'));
const {water} = decode(Uint8Array.from(asset('terrain.bin')).buffer);
// Exercise the coarser pilot water mask without a browser PNG decoder.
const wet = (x,z) => !!water[Math.round(z/cell)*side + Math.round(x/cell)];

test('two pilot builds agree across park, river and street samples', () => {
  const items = scenery(graph, wet);
  assert.deepEqual(items, scenery(graph, wet));
  const summit = items.filter(p => Math.hypot(p.x-1800,p.z-3050)<200);
  for (const kind of ['birch','pine','maple']) assert.ok(summit.some(p => p.kind===kind));
  const port = items.filter(p => Math.hypot(p.x-4800,p.z-3450)<500);
  for (const kind of ['rocks','goose']) assert.ok(port.some(p => p.kind===kind));
  for (const {x,z,kind} of items) {
    assert.equal(wet(x,z), kind==='goose');
    for (const {pts} of graph.roads.edges) {
      for (let i=1; i<pts.length; i++) {
        const [r,c] = pts[i-1], [s,d] = pts[i];
        const dx=(d-c)*cell, dz=(s-r)*cell;
        const u=x-c*cell, v=z-r*cell;
        const t=Math.max(0,Math.min(1,(dx*u+dz*v)/(dx*dx+dz*dz || 1)));
        assert.ok(Math.hypot(u-t*dx,v-t*dz)>25);
      }
    }
  }
});
