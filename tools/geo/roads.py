"""Build the two Montréal pilot corridors, using the verified AQréseau+ fallback."""
import argparse
from itertools import combinations, groupby
import json
from pathlib import Path

from osgeo import ogr

from . import import_map as geo, profiles, terrain

PLAN = geo.ROOT / 'data/montreal-corridors.json'
GRID = geo.Grid((296000, 5038000, 302001, 5044001), projected=True)


def project(lonlat):
    row, col = GRID.to_grid(*lonlat)
    return round(col, 1), round(row, 1)


def key(point):
    x, z = point
    return f'n-{round(x * 10)}-{round(z * 10)}'


def grid_point(point):
    x, z = point
    if not (0 <= x <= 6000 and 0 <= z <= 6000):
        raise ValueError('Road outside pilot')
    return [round(z / 25, 3), round(x / 25, 3)]


def read_layers(work, plan, offline):
    for layer in plan['layers']:
        number = layer['layer']
        path = geo.fetch(layer['url'], layer['sha256'], work / 'raw' / f'{number}.geojson', offline)
        data = json.loads(path.read_text())
        if data.get('exceededTransferLimit') or not data['features']:
            raise ValueError('Incomplete road layer')
        for feature in data['features']:
            attrs = feature['properties']
            if attrs['Version'] != layer['version'] or feature['geometry']['type'] != 'LineString':
                raise ValueError('Unexpected road edition or geometry')
            name = attrs['TpnmResCyc'] if number == 16 else attrs['NomRte']
            points = [p for p, _ in groupby(map(project, feature['geometry']['coordinates']))]
            yield feature['id'], number, name, points


def crossings(lines):
    # Never split at planar intersections. Only matching endpoints create turns.
    for (a, first), (b, second) in combinations(lines.items(), 2):
        if first.Crosses(second) or first.Overlaps(second):
            yield [a, b]


def assemble(plan, features):
    nodes, edges, lines, source_ids, by_shape = {}, {}, {}, {}, {}
    for oid, layer, name, points in sorted(features):
        if len(points) < 2 or points[0] == points[-1] or not name or oid in source_ids:
            raise ValueError(f'Invalid or ambiguous segment {oid}')
        shape = min(tuple(points), tuple(reversed(points)))
        if shape in by_shape:
            source_ids[oid] = by_shape[shape]
            continue
        road = f'aq-{layer}-{oid}'
        by_shape[shape] = source_ids[oid] = road
        a, b = key(points[0]), key(points[-1])
        pts = list(map(grid_point, points))
        nodes[a], nodes[b] = pts[0], pts[-1]
        lines[road] = line = ogr.Geometry(ogr.wkbLineString)
        for x, z in points:
            line.AddPoint_2D(x, z)
        if not line.IsSimple():
            raise ValueError(f'Self-crossing segment {road}')
        edges[road] = dict(id=road, a=a, b=b, name=name, pts=pts, layer=layer,
                           direction='both', access='unknown')
    courses, used = [], set()
    start = key(plan['start'])
    for course, ids in plan['courses'].items():
        here, path, directions = start, [], []
        for oid in ids:
            edge = edges[source_ids[oid]]
            if here not in (edge['a'], edge['b']) or edge['id'] in path:
                raise ValueError(f'Disconnected or repeated edge {oid} in {course}')
            forward = here == edge['a']
            here = edge['b'] if forward else edge['a']
            directions.append(1 if forward else -1)
            path.append(edge['id'])
        if not path or (start == here) != (course == 'old-port'):
            raise ValueError(f'Incorrect course closure for {course}')
        used.update(path)
        distance = sum(lines[road].Length() for road in path)
        courses.append(dict(id=course, start=start, end=here, loop=start == here,
                            roads=path, directions=directions, metres=round(distance, 1)))
    if set(edges) != used:
        raise ValueError(f'Unused segments: {sorted(set(edges) - used)}')
    return dict(roads=dict(nodes=nodes, edges=list(edges.values())), courses=courses,
                roles=dict(default='old-port', race='old-port', trial='old-port'),
                trialStarts=[start], crossings=list(crossings(lines)))


def build(work, offline=False, surface=None):
    geo.check_versions()
    work = work.resolve()
    if work.is_relative_to(geo.ROOT) or (work / 'raw').resolve().is_relative_to(geo.ROOT):
        raise ValueError('Choose a work directory outside the repository')
    plan = json.loads(PLAN.read_text())
    result = assemble(plan, read_layers(work, plan, offline))
    result.update(schemaVersion=1, worldId='montreal', revision='aq-' + geo.digest(PLAN)[:16],
                  grid=dict(cell=25, rows=241, cols=241, horizontal='EPSG:2950',
                            originCentreMetres=[GRID.x0, GRID.y0],
                            **dict(zip(('lon0', 'lat0'), GRID.lonlat(0, 0))),
                            **dict(zip(('lon1', 'lat1'), GRID.lonlat(6000, 6000)))))
    if surface is None:
        surface = terrain.build(work, offline=offline)
    profiles.add_profiles(result, surface, plan['gradeSeparations'])
    output = work / 'roads.json'
    output.write_text(json.dumps(result, separators=(',', ':'), ensure_ascii=False, allow_nan=False) + '\n')
    return output


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    print(build(args.work, args.offline))
