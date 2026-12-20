import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {decode, detail, triangles, side} from '../ride-on-quest/play/renderer/montreal-grid.mjs';

const asset = readFileSync(new URL('../ride-on-quest/play/montreal/terrain.bin', import.meta.url));

test('Montréal grid preserves east/south axes, signed centimetres and water', () => {
  const {heights, water} = decode(Uint8Array.from(asset).buffer);
  assert.ok(heights.every(Number.isFinite));
  assert.ok(Math.abs(heights[142 * side + 80] - 195.5) < .001);
  assert.ok(Math.abs(heights[164 * side + 180] - 13.67) < .001);
  assert.equal(water[142 * side + 80], 0);
  assert.equal(water[137 * side + 226], 1);
});

test('Reject missing, incompatible and mismatched grid data', () => {
  const bytes = Uint8Array.from(asset);
  assert.throws(() => decode(bytes.slice(0, -1).buffer), /Invalid/);
  bytes[0] ^= 1;
  assert.throws(() => decode(bytes.buffer), /Invalid/);
  bytes[0] ^= 1;
  bytes[4] ^= 1;
  assert.throws(() => decode(bytes.buffer), /Inconsistent/);
});

test('Every interior edge has two faces even at mixed detail corners', () => {
  for (const levels of [detail(3000, 3000, 12), detail(5000, 3400, 3),
                         Array.from({length: 36}, (_, t) => (Math.floor(t/6) + t) % 2)]) {
    const mesh = triangles(levels);
    const edges = new Map();
    let area = 0;
    for (let i = 0; i < mesh.length; i += 3) {
      const [a,b,c] = mesh.slice(i, i+3);
      const x = p => p % side, z = p => Math.floor(p / side);
      const twice = (z(b)-z(a))*(x(c)-x(a)) - (x(b)-x(a))*(z(c)-z(a));
      assert.ok(twice > 0);
      area += twice;
      for (const [u,v] of [[a,b],[b,c],[c,a]]) {
        const key = Math.min(u,v) * 65536 + Math.max(u,v);
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    }
    assert.equal(area, 2 * (side-1)**2);
    for (const [key, count] of edges) {
      const a = Math.floor(key / 65536), b = key % 65536;
      const outer = [0, side-1].some(k => (a % side === k && b % side === k) ||
        (Math.floor(a / side) === k && Math.floor(b / side) === k));
      assert.equal(count, outer ? 1 : 2);
    }
  }
});
