const assert = require('node:assert/strict');
const test = require('node:test');
const {extrude} = require('../tools/geo/block-review.cjs');

test('sample conversion keeps a courtyard and centres the mesh in metres', () => {
  const rings = [
    [[4560,3260],[4570,3260],[4570,3270],[4560,3270],[4560,3260]],
    [[4562,3262],[4562,3266],[4566,3266],[4566,3262],[4562,3262]]
  ];
  const bytes = extrude({rings, area:84});
  const xyz = new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
  for (const [axis,limit] of [10,12,10].entries()) {
    const values = xyz.filter((_,i) => i%3 === axis);
    assert.ok(Math.abs(Math.min(...values)) < 1e-6);
    assert.equal(Math.max(...values),limit);
  }
  assert.throws(() => extrude({rings:rings.slice(0,1),area:84}), /roof area/);
});
