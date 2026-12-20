const { readFileSync } = require('node:fs');

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function object(value, path) {
  check(value !== null && typeof value === 'object' && !Array.isArray(value), path + ' must be an object');
}

function list(value, path, min = 0) {
  check(Array.isArray(value) && value.length >= min, path + ' must be an array of length >= ' + min);
}

function id(value, path) {
  check(typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value), path + ' must be a stable ID');
}

function index(items, path, min = 0) {
  list(items, path, min);
  const result = new Map();
  for (const item of items) {
    object(item, path + ' entry');
    id(item.id, path + '.id');
    check(!result.has(item.id), path + ' duplicate ID ' + item.id);
    result.set(item.id, item);
  }
  return result;
}

function validateMap(map) {
  object(map, 'map');
  check(map.schemaVersion === 1, 'unsupported schemaVersion');
  check(map.worldId === 'montreal', 'worldId must be montreal');
  id(map.revision, 'revision');
  object(map.island, 'island');
  const { rows, cols, cell, lat0, lon0, lat1, lon1, verticalDatum } = map.island;
  check([rows, cols].every(n => Number.isSafeInteger(n) && n >= 2), 'invalid grid dimensions');
  check(Number.isFinite(cell) && cell > 0, 'invalid cell size');
  check([lat0, lon0, lat1, lon1].every(Number.isFinite) &&
    90 >= lat0 && lat0 > lat1 && lat1 >= -90 &&
    -180 <= lon0 && lon0 < lon1 && lon1 <= 180, 'invalid geographic bounds');
  check(typeof verticalDatum === 'string' && verticalDatum.trim(), 'missing verticalDatum');
  for (const key of ['elev', 'water']) {
    const grid = map.island[key];
    list(grid, key);
    check(grid.length === rows, key + ' row count');
    grid.forEach((line, r) => {
      check(Array.isArray(line) && line.length === cols, key + '[' + r + '] column count');
      line.forEach((v, c) => check(key === 'elev' ? Number.isFinite(v) : typeof v === 'boolean',
        'invalid ' + key + '[' + r + '][' + c + ']'));
    });
  }

  function point(p, path) {
    check(Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
      p[0] >= 0 && p[0] <= rows - 1 && p[1] >= 0 && p[1] <= cols - 1, path + ' outside grid');
  }
  object(map.roads, 'roads');
  const { nodes, edges } = map.roads;
  for (const [path, entries] of [['nodes', nodes], ['places', map.places]]) {
    object(entries, path);
    for (const [key, p] of Object.entries(entries)) {
      id(key, path);
      point(p, path + '.' + key);
    }
  }
  for (const layer of ['landmarks', 'features']) {
    for (const item of index(map[layer], layer).values()) {
      id(item.kind, layer + '.kind');
      point(item.at, layer + '.' + item.id);
    }
  }

  const same = (p, q) => p[0] === q[0] && p[1] === q[1];
  const byRoad = index(edges, 'roads.edges', 1);
  for (const edge of byRoad.values()) {
    const path = 'road ' + edge.id;
    for (const key of ['a', 'b']) {
      id(edge[key], path + '.' + key);
      check(Object.hasOwn(nodes, edge[key]), path + '.' + key + ' unknown node ' + edge[key]);
    }
    check(edge.a !== edge.b, path + ' needs distinct endpoints');
    list(edge.pts, path + '.pts', 2);
    edge.pts.forEach((p, i) => {
      point(p, path + '.pts[' + i + ']');
      if (i) check(!same(p, edge.pts[i - 1]), path + ' zero-length segment');
    });
    check(same(edge.pts[0], nodes[edge.a]) && same(edge.pts.at(-1), nodes[edge.b]),
      path + ' geometry does not match endpoints');
  }

  const courses = index(map.courses, 'courses', 1);
  const visited = new Map();
  for (const c of courses.values()) {
    const path = 'course ' + c.id;
    list(c.roads, path + '.roads', 1);
    id(c.start, path + '.start');
    id(c.end, path + '.end');
    let here = c.start;
    const stops = new Set([here]);
    const used = new Set();
    for (const key of c.roads) {
      const road = byRoad.get(key);
      check(road, path + ' unknown road ' + key);
      check(!used.has(key), path + ' repeated road ' + key);
      used.add(key);
      check(here === road.a || here === road.b, path + ' disconnected at ' + key);
      here = here === road.a ? road.b : road.a;
      stops.add(here);
    }
    check(here === c.end && c.loop === (here === c.start), path + ' incorrect end or loop');
    visited.set(c.id, stops);
  }
  object(map.roles, 'roles');
  for (const role of ['default', 'race', 'trial']) {
    const c = courses.get(map.roles[role]);
    check(c, 'roles.' + role + ' must reference a course');
    if (role !== 'default') check(c.loop, 'roles.' + role + ' must be a loop');
  }
  list(map.trialStarts, 'trialStarts', 1);
  for (const start of map.trialStarts) {
    check(visited.get(map.roles.trial).has(start), 'trialStarts node outside trial course: ' + start);
  }
}

module.exports = { validateMap };

if (require.main === module) {
  try {
    check(process.argv.length === 3, 'Usage: node tools/validate-map.cjs MAP.json');
    validateMap(JSON.parse(readFileSync(process.argv[2], 'utf8')));
    console.log('Valid Montréal map v1');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
