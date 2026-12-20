"""Synthetic, offline coverage of shoreline topology and grid alignment."""
from pathlib import Path
import tempfile
import unittest

from osgeo import gdal, ogr

from tools.geo import water


class WaterTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.mask = Path(tmp.name) / "mask.tif"
        self.grid = water.geo.Grid([-73.56, 45.50, -73.558, 45.502], 5)
        self.ds = ogr.GetDriverByName("Memory").CreateDataSource("")
        self.layer = self.ds.CreateLayer("test", water.geo.crs(2950), ogr.wkbPolygon)

    def add_polygon(self, *rings):
        polygon = ogr.Geometry(ogr.wkbPolygon)
        for points in rings:
            ring = ogr.Geometry(ogr.wkbLinearRing)
            for x, y in points:
                ring.AddPoint_2D(self.grid.left + x, self.grid.top - y)
            ring.CloseRings()
            polygon.AddGeometry(ring)
        feature = ogr.Feature(self.layer.GetLayerDefn())
        feature.SetGeometry(polygon)
        self.layer.CreateFeature(feature)

    def test_island_and_one_metre_canal(self):
        self.add_polygon([(-10, -10), (120, -10), (120, 300), (-10, 300)],
                         [(10, 10), (10, 100), (100, 100), (100, 10)])
        self.add_polygon([(51, 0), (52, 0), (52, 110), (51, 110)])
        shapes, repairs = water.prepare(self.layer, self.grid)
        self.assertEqual(repairs, 0)
        water.rasterize(shapes.GetLayer(), self.grid, self.mask)
        controls = [(str(col), *self.grid.lonlat(8, col), expected)
                    for col, expected in [(1, 1), (5, 0), (10, 1), (15, 0), (28, 0)]]
        water.check_points(self.mask, self.grid, controls)
        self.assertEqual(len(water.check_islands(self.mask, self.grid, controls)), 3)
        with self.assertRaisesRegex(ValueError, "Land connection"):
            water.check_islands(self.mask, self.grid, controls + [("same", *self.grid.lonlat(8, 6), 0)])
        with self.assertRaisesRegex(ValueError, "Incorrect mask"):
            water.check_points(self.mask, self.grid, [("canal", *self.grid.lonlat(8, 10), 0)])
        png = self.mask.with_suffix(".png")
        water.preview(self.mask, png)
        ds = gdal.Open(str(png))
        self.assertEqual(ds.GetRasterBand(1).ComputeRasterMinMax(), (0, 255))

    def test_repair_self_intersection(self):
        self.add_polygon([(10, 10), (90, 90), (90, 10), (10, 90)])
        with gdal.quiet_errors():
            shapes, repairs = water.prepare(self.layer, self.grid)
        self.assertEqual(repairs, 1)
        self.assertEqual(shapes.GetLayer().GetFeatureCount(), 2)
        self.assertTrue(all(f.geometry().IsValid() for f in shapes.GetLayer()))

    def test_no_water_fails(self):
        with self.assertRaisesRegex(ValueError, "No water"):
            water.prepare(self.layer, self.grid)
