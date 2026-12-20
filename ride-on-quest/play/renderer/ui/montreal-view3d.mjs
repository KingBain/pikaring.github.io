import {registry,shoreMask,mountLandmarks} from '../../montreal/landmarks.mjs';
import { routeOverlay } from './corridors.mjs';
import { loadGrid, cell, side, span, triangles, detail } from '../montreal-grid.mjs';

const vertexShader = `
  varying vec3 point, slope;
  void main() {
    point = position;
    slope = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const fragmentShader = `
  varying vec3 point, slope;
  uniform sampler2D shore, routes;
  uniform float relief;
  uniform bool night;
  void main() {
    vec2 p = point.xz;
    float h = point.y / relief;
    vec2 uv = (p / 3. + .5) / 2001.;
    float wet = texture2D(shore, uv).r;
    float sun = dot(normalize(slope), normalize(vec3(-.8, .85, -.55)));
    float grain = fract(sin(dot(floor(p / 8.), vec2(12.9898,78.233))) * 43758.5453);
    vec3 city = mix(vec3(.82,.74,.59), vec3(.94,.9,.79), smoothstep(8.,55.,h));
    vec3 woods = mix(vec3(.47,.63,.38), vec3(.12,.38,.29), smoothstep(80.,210.,h));
    float forest = smoothstep(60.,107.,h + 6.*grain);
    vec3 land = mix(city, woods, forest) * (.66 + .48 * sun + .06 * grain);
    float band = abs(fract(h / 10. + .5) - .5);
    float width = max(fwidth(h) / 10., .005);
    float contour = 1. - smoothstep(.0, width, band);
    land *= 1. - .16 * contour * (1. - smoothstep(.25,.7,width));
    float ripple = sin(.08*p.y + 2.*sin(.018*p.x + .03*p.y));
    vec3 river = vec3(.075,.46,.58) + .027 * ripple;
    vec4 ink = texture2D(routes, p / 6000.);
    vec3 ground = mix(land,river,wet);
    if (night) ground *= vec3(.22,.3,.46);
    gl_FragColor = vec4(mix(ground, ink.rgb, ink.a),1.);
  }`;

export async function loadTerrain(T) {
  const [grid, shore, graph] = await Promise.all([
    loadGrid(),
    new T.TextureLoader().loadAsync(new URL('../../montreal/shore.png', import.meta.url).href),
    fetch(new URL('../../montreal/roads.json', import.meta.url)).then(response => {
      if (!response.ok) throw new Error('Missing Montréal corridors');
      return response.json();
    })
  ]);
  if (shore.image.width !== 2001 || shore.image.height !== 2001)
    throw new Error('Unexpected shore dimensions');
  shore.flipY = false;
  shore.minFilter = T.LinearFilter;
  shore.generateMipmaps = false;
  return {grid,shore,graph};
}

export async function createTerrain(T, canvas) {
  const {grid,shore,graph}=await loadTerrain(T);
  const renderer = new T.WebGLRenderer({canvas, alpha: true, antialias: true});
  const overlay = routeOverlay(T, graph, shore.image);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 30000);
  const scene = new T.Scene();
  const relief = 2.5;
  const geometry = new T.BufferGeometry();
  const vertices = new Float32Array(side * side * 3);
  grid.heights.forEach((y, i) => {
    vertices[3*i] = (i % side) * cell;
    vertices[3*i+1] = y * relief;
    vertices[3*i+2] = Math.floor(i / side) * cell;
  });
  geometry.setAttribute('position', new T.BufferAttribute(vertices, 3));
  const material = new T.ShaderMaterial({
    vertexShader, fragmentShader, extensions: {derivatives: true},
    uniforms: {night:{value:false}, routes: {value: overlay.texture}, shore: {value: shore}, relief: {value: relief}}
  });
  scene.add(new T.Mesh(geometry, material));

  // A cut face follows the same boundary vertices as the active terrain.
  const walls = new T.BufferGeometry();
  scene.add(new T.Mesh(walls, new T.MeshBasicMaterial({color: 0x827e69, side: T.DoubleSide})));
  const wet = shoreMask(shore.image);
  const landmarks = registry(graph, grid, wet);
  const updateLandmarks = mountLandmarks(T, scene, landmarks, relief);

  function rebuild(levels) {
    const indices = triangles(levels);
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const faces = [];
    for (let t = 0; t < 36; t++) {
      const r = Math.floor(t / 6), c = t % 6, step = levels[t] ? 1 : 4;
      function wall(start, delta) {
        for (let k = 0; k < 40; k += step) {
          const i = (start + k * delta) * 3, j = i + step * delta * 3;
          const a = vertices.subarray(i, i+3), b = vertices.subarray(j, j+3);
          const lowA = [a[0], -95, a[2]], lowB = [b[0], -95, b[2]];
          faces.push(...a, ...lowA, ...b, ...b, ...lowA, ...lowB);
        }
      }
      const base = (r * side + c) * 40;
      if (!r) wall(base, 1);
      if (r === 5) wall(base + side * 40, 1);
      if (!c) wall(base, side);
      if (c === 5) wall(base + 40, side);
    }
    walls.dispose();
    walls.setAttribute('position', new T.Float32BufferAttribute(faces, 3));
    walls.computeBoundingSphere();
  }

  let previous = '';
  function draw({x, z, yaw, pitch, zoom, visible, night=false}) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const scale = Math.max(9600 / w, (h < 550 ? 9300 : 8500) / h) / zoom;
    overlay.paint(scale, visible);
    const levels = detail(x, z, scale);
    if (previous !== levels.join()) {
      geometry.dispose();
      rebuild(levels);
      previous = levels.join();
    }
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / (w * h)));
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))
      renderer.setSize(Math.floor(w * ratio), Math.floor(h * ratio), false);
    camera.left = -(camera.right = w * scale / 2);
    camera.bottom = -(camera.top = h * scale / 2);
    camera.updateProjectionMatrix();
    const y = grid.heights[Math.round(z / cell) * side + Math.round(x / cell)] * relief;
    const radius = 13000 * Math.cos(pitch);
    camera.position.set(x + radius * Math.sin(yaw), y + 13000 * Math.sin(pitch), z + radius * Math.cos(yaw));
    camera.lookAt(x, y, z);
    material.uniforms.night.value=night;
    updateLandmarks(x,z,undefined,night);
    renderer.render(scene, camera);
    return {
      scale, near: levels.filter(Boolean).length,
      project(east, south) {
        const height = grid.heights[Math.round(south / cell) * side + Math.round(east / cell)];
        const p = new T.Vector3(east, height * relief, south).project(camera);
        return [(1+p.x)*w/2, (1-p.y)*h/2];
      }
    };
  }
  return {draw, graph, grid, wet, shore:shore.image, courses: graph.courses};
}
