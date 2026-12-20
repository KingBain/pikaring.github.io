import {prepareScenery, paintScenery} from './montreal-scenery.mjs';

// Draw in the same east/south frame as the mesh. Sampling in the shader keeps
// the lines on the terrain through detail transitions and relief exaggeration.
export function routeOverlay(T, graph, shore) {
  const items = prepareScenery(graph, shore);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / 240, canvas.height / 240);
  ctx.lineCap = ctx.lineJoin = 'round';
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  const edges = new Map(graph.roads.edges.map(edge => [edge.id, edge]));
  const colors = {'old-port': '#da4120', 'mount-royal': '#542bba'};
  const paths = graph.courses.map(course => {
    const path = new Path2D();
    course.roads.forEach((id, i) => {
      const pts = edges.get(id).pts;
      const points = course.directions[i] === 1 ? pts : pts.slice().reverse();
      points.forEach(([row, col], j) => {
        if (!i && !j) path.moveTo(col, row);
        else path.lineTo(col, row);
      });
    });
    return {path, color: colors[course.id]};
  });
  let last = '';
  function paint(scale, visible) {
    const key = scale + ':' + visible;
    if (last === key) return;
    last = key;
    ctx.clearRect(0, 0, 240, 240);
    paintScenery(ctx, items);
    const width = Math.max(.48, scale * .16);
    for (const outline of [true, false]) {
      paths.forEach(({path, color}, i) => {
        if (!visible[i]) return;
        ctx.strokeStyle = outline ? '#fffbed' : color;
        ctx.lineWidth = width * (outline ? 1.65 : 1);
        ctx.stroke(path);
      });
    }
    texture.needsUpdate = true;
  }
  return {texture, paint};
}
