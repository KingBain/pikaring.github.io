// MTM 8 origin (296000.5 E, 5044000.5 N). x east, z south, y metres CGVD28.
export const span = 6000, cell = 25, side = 241;

export function decode(buffer) {
  const data = new DataView(buffer);
  if (buffer.byteLength !== 137920 || data.getUint32(0) !== 0x4d544c31)
    throw new Error('Invalid Montréal terrain package');
  const heights = new Float32Array(side * side).fill(NaN);
  const water = new Uint8Array(side * side);
  let offset = 4;
  for (const stride of [1, 4]) {
    const n = 40 / stride + 1;
    for (let row = 0; row < 6; row++) for (let col = 0; col < 6; col++) {
      for (let i = 0; i < n * n; i++) {
        const r = row * 40 + Math.floor(i / n) * stride;
        const c = col * 40 + (i % n) * stride;
        const index = r * side + c;
        const y = Math.fround(data.getInt16(offset + i * 2, true) / 100);
        const bit = data.getUint8(offset + 2 * n * n + (i >> 3)) >> (i % 8) & 1;
        if (Number.isFinite(heights[index]) && (heights[index] !== y || water[index] !== bit))
          throw new Error('Inconsistent Montréal tile boundary or detail level');
        heights[index] = y;
        water[index] = bit;
      }
      offset += n * n * 2 + Math.ceil(n * n / 8);
    }
  }
  return { heights, water };
}

export async function loadGrid() {
  const response = await fetch(new URL('../montreal/terrain.bin', import.meta.url));
  if (!response.ok) throw new Error('Terrain download failed');
  return decode(await response.arrayBuffer());
}

// In an orthographic view screen scale controls detail. Always refine the focus area.
export function detail(x, z, metresPerPixel) {
  const radius = metresPerPixel < 4 ? Infinity : metresPerPixel < 10 ? 2600 : 1300;
  return Array.from({length: 36}, (_, i) =>
    Math.hypot((i % 6) * 1000 + 500 - x, Math.floor(i / 6) * 1000 + 500 - z) < radius);
}

export function triangles(fine) {
  const indices = [];
  for (let t = 0; t < 36; t++) {
    const row = Math.floor(t / 6), col = t % 6;
    const step = fine[t] ? 1 : 4;
    for (let r = 0; r < 40; r += step) for (let c = 0; c < 40; c += step) {
      const a = (row * 40 + r) * side + col * 40 + c;
      const b = a + side * step, d = a + step, e = b + step;
      const west = step === 4 && !c && col > 0 && fine[t - 1];
      const south = step === 4 && r === 36 && fine[t + 6];
      const east = step === 4 && c === 36 && col < 5 && fine[t + 1];
      const north = step === 4 && !r && fine[t - 6];
      if (!(west || south || east || north)) {
        indices.push(a, b, d, b, e, d);
        continue;
      }
      // Fan the coarse cell around its centre through every adjacent fine vertex.
      const centre = a + 2 * side + 2;
      function edge(start, delta, split) {
        for (let k = 0; k < 4; k += split ? 1 : 4)
          indices.push(centre, start + k * delta, start + (k + (split ? 1 : 4)) * delta);
      }
      edge(a, side, west);
      edge(b, 1, south);
      edge(e, -side, east);
      edge(d, -1, north);
    }
  }
  return indices;
}
