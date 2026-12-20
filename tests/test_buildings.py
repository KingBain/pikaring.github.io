"""Independent OGR check of the #33 GLB roof surfaces against pinned MRNF rings."""
import json
from pathlib import Path
import struct
import subprocess
import tempfile
import unittest
from osgeo import ogr

ROOT = Path(__file__).resolve().parents[1]


class BuildingMeshes(unittest.TestCase):
    def test_real_sample_keeps_both_courtyards_and_rebuilds_identically(self):
        fixture = ROOT / 'tests/fixtures/montreal-buildings.json'
        buildings = {b['id']: b for b in json.loads(fixture.read_text())['buildings']}
        with tempfile.TemporaryDirectory() as work:
            outputs = [Path(work) / name for name in ('first', 'second')]
            for output in outputs:
                subprocess.run(['node', str(ROOT / 'tools/geo/buildings.cjs'), str(fixture),
                                str(ROOT / 'ride-on-quest/play/montreal/terrain.bin'), str(output)],
                               cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
            files = sorted(p.name for p in outputs[0].iterdir())
            self.assertEqual(files, sorted(p.name for p in outputs[1].iterdir()))
            for name in files:
                self.assertEqual((outputs[0] / name).read_bytes(), (outputs[1] / name).read_bytes())
            manifest = json.loads((outputs[0] / 'buildings.json').read_text())
            holes = 0
            checked = set()
            for tile in manifest['tiles']:
                raw = (outputs[0] / tile['name']).read_bytes()
                length = struct.unpack_from('<I', raw, 12)[0]
                gltf, binary = json.loads(raw[20:20+length]), raw[28+length:]

                def data(index):
                    a = gltf['accessors'][index]
                    view = gltf['bufferViews'][a['bufferView']]
                    count = a['count'] * (3 if a['type'] == 'VEC3' else 1)
                    return struct.unpack_from('<' + ('f' if a['componentType'] == 5126 else 'I') * count,
                                              binary, view['byteOffset'])

                xyz, indices = data(0), data(2)
                ox, _, oz = gltf['nodes'][0]['translation']
                for b in tile['buildings']:
                    checked.add(b['id'])
                    holes += b['courtyardCount']
                    shape = ogr.CreateGeometryFromJson(json.dumps(
                        {'type': 'Polygon', 'coordinates': buildings[b['id']]['rings']}))
                    roof = ogr.Geometry(ogr.wkbMultiPolygon)
                    for i in range(b['firstIndex'], b['firstIndex'] + b['indexCount'], 3):
                        vertices = [xyz[k*3:k*3+3] for k in indices[i:i+3]]
                        if all(abs(v[1]-b['roofMetres']) < 1e-4 for v in vertices):
                            coords = [[v[0]+ox, v[2]+oz] for v in vertices]
                            coords.append(coords[0])
                            roof.AddGeometry(ogr.CreateGeometryFromJson(json.dumps(
                                {'type': 'Polygon', 'coordinates': [coords]})))
                    union = roof.UnionCascaded()
                    self.assertLess(union.Difference(shape).Area(), .01, b['id'])
                    self.assertLess(shape.Difference(union).Area(), .01, b['id'])
            self.assertEqual(checked, set(buildings))
            self.assertEqual(holes, 2)
