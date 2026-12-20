"""Offline #32 screening sample. Keep WFS responses and meshes outside the site."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys

from osgeo import ogr, osr

from . import import_map as geo

SAMPLE = (8184898, 8575986, 8558868, 8572780, 8576656, 8569395, 8559592)
PIN = '226d81067d443707f85389dc41e37051e38cc610ba719988c893b7d6463f03a5'


def check(data):
    features = data['features']
    if not features or data['numberMatched'] != len(features) or data['numberReturned'] != len(features):
        raise ValueError('Incomplete WFS result')
    if data['crs']['properties']['name'] != 'urn:ogc:def:crs:EPSG::4326':
        raise ValueError('Expected WFS longitude/latitude')
    # Ignore GeoServer request timestamps, generated feature IDs and order.
    rows = {f['properties']['IDENTIFIANT']: (f['geometry'], f['properties']) for f in features}
    if len(rows) != len(features):
        raise ValueError('Duplicate footprint')
    digest = hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
    if digest != PIN:
        raise ValueError(f'Review changed footprints before use: {digest}')
    return rows


def survey(source):
    rows = check(json.loads(source.read_text()))
    graph = json.loads((geo.ROOT / 'ride-on-quest/play/montreal/roads.json').read_text())
    grid = graph['grid']
    east, north = grid['originCentreMetres']
    project = osr.CoordinateTransformation(geo.crs(4326), geo.crs(2950))
    loop = next(c for c in graph['courses'] if c['id'] == 'old-port')
    lines = {}
    for edge in graph['roads']['edges']:
        if edge['id'] in loop['roads']:
            line = ogr.Geometry(ogr.wkbLineString)
            for r, c in edge['pts']:
                line.AddPoint_2D(east + c*grid['cell'], north - r*grid['cell'])
            lines[edge['id']] = line

    def local(ring):
        return [[round(x-east, 2), round(north-y, 2)] for x, y in ring.GetPoints()]

    blocks, roads = [], {}
    for key in SAMPLE:
        shape, props = rows[key]
        if props['PRODUCTEUR'] != 'Ville de Montréal' or props['VERSION'] != 'BATI20260601':
            raise ValueError('Review producer or edition')
        geom = ogr.CreateGeometryFromJson(json.dumps(shape))
        geom.Transform(project)
        if not geom.IsValid() or geom.IsEmpty() or geom.GetGeometryName() != 'MULTIPOLYGON':
            raise ValueError(f'Invalid footprint {key}')
        # Compare with the published area independently of the road overlay.
        if abs(geom.Area()/props['SUPERFICIE'] - 1) > .01:
            raise ValueError(f'Check projection for {key}')
        distances = {k: geom.Distance(line) for k, line in lines.items()}
        if min(distances.values()) <= 0:
            raise ValueError(f'Centreline conflict {key}')
        roads.update({k: local(lines[k]) for k, d in distances.items() if d < 32})
        simplified = geom.SimplifyPreserveTopology(.25)
        if not simplified.IsValid() or abs(geom.Area()-simplified.Area()) > .01*geom.Area():
            raise ValueError(f'Check simplified geometry {key}')
        for part in ogr.ForceToMultiPolygon(simplified):
            blocks.append(dict(id=key, rings=[local(r) for r in part],
                               area=round(part.Area(), 2), clearance=round(min(distances.values()), 2)))
    return dict(revision=graph['revision'], buildings=blocks, roads=roads,
                dates=dict(sorted(Counter(p['DATE_SOURCE'] for _, p in rows.values()).items())))


if __name__ == '__main__':
    geo.check_versions()
    print(json.dumps(survey(Path(sys.argv[1])), separators=(',', ':')))
