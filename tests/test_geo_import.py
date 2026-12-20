"""Offline tests. Run from the repository root with python -m unittest discover -s tests."""
import hashlib
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from osgeo import gdal

from tools.geo import import_map as geo


BOUNDS = [-73.565, 45.497, -73.545, 45.515]


class GeoImportTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)

    def test_control_points_and_axes(self):
        grid = geo.Grid(BOUNDS)
        self.assertEqual((grid.rows, grid.cols), (2002, 1565))
        for lon, lat in [(-73.555, 45.499), (-73.553, 45.507), (-73.556, 45.504)]:
            row, col = grid.to_grid(lon, lat)
            lon2, lat2 = grid.lonlat(row, col)
            self.assertAlmostEqual(lon, lon2, places=7)
            self.assertAlmostEqual(lat, lat2, places=7)
        self.assertAlmostEqual(grid.x0 + col, 300424.01, delta=0.1)
        self.assertAlmostEqual(grid.y0 - row, 5040453.69, delta=0.1)
        self.assertLess(grid.to_grid(-73.556, 45.505)[0], row)
        self.assertGreater(grid.to_grid(-73.555, 45.504)[1], col)

    def test_repository_is_not_a_work_directory(self):
        with self.assertRaisesRegex(ValueError, "outside"):
            geo.build(geo.ROOT / "ride-on-quest", offline=True)

    def test_download_verification_and_offline_cache(self):
        url = "https://example.invalid/tile"
        path = self.work / "tile"
        checksum = hashlib.sha256(b"complete").hexdigest()
        with self.assertRaises(FileNotFoundError):
            geo.fetch(url, checksum, path, offline=True)
        with patch.object(geo, "urlopen") as request:
            for content in (b"partial", b"complete"):
                stream = BytesIO(content)
                stream.status = 200
                stream.geturl = lambda: url
                request.return_value = stream
                if content == b"partial":
                    with self.assertRaisesRegex(ValueError, "SHA-256"):
                        geo.fetch(url, checksum, path)
                    self.assertFalse(path.exists())
                else:
                    geo.fetch(url, checksum, path)
            self.assertEqual(geo.fetch(url, checksum, path, offline=True), path)
            path.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "cached"):
                geo.fetch(url, checksum, path)
            self.assertEqual(request.call_count, 2)

    def test_raster_mask_and_repeatable_build(self):
        bounds = [-73.556, 45.504, -73.5558, 45.5042]
        grid = geo.Grid(bounds)
        url = "https://example.invalid/s.tif"
        index = dict(type="FeatureCollection", features=[dict(
            type="Feature", properties=dict(Feuillet20K="s", MNT=url),
            geometry=dict(type="Polygon", coordinates=[[[-74, 45], [-73.5559, 45],
                [-73.5559, 46], [-74, 46], [-74, 45]]]))])
        cache = self.work / "raw"
        cache.mkdir()
        raster = cache / "s.tif"
        ds = gdal.GetDriverByName("GTiff").Create(str(raster), grid.cols, grid.rows, 1, gdal.GDT_Float32)
        ds.SetSpatialRef(geo.crs(2950))
        ds.SetGeoTransform((grid.left, 1, 0, grid.top, 0, -1))
        band = ds.GetRasterBand(1)
        band.SetNoDataValue(-5000)
        band.Fill(18)
        ds.Close()
        idx = cache / "index.geojson"
        idx.write_text(json.dumps(index))
        source = dict(id="terrain", publisher="test", catalogue="test", license="test",
                      resources=["https://example.invalid/index"], indexSha256=geo.digest(idx),
                      tiles=[dict(sheet="s", url=url, sha256=geo.digest(raster),
                                  samplesLonLatMetres=[[-73.55595, 45.5041, 18]])])
        manifest = self.work / "manifest.json"
        manifest.write_text(json.dumps(dict(sources=[source],
            pilot=dict(crs="OGC:CRS84", westSouthEastNorth=bounds))))
        with patch.object(geo, "MANIFEST", manifest):
            first = geo.build(self.work, terrain=True, offline=True)
            second = geo.build(self.work, terrain=True, offline=True)
            self.assertEqual(first, second)
            report = json.loads((first / "import.json").read_text())
            self.assertEqual(report["sheets"]["s"]["sha256"], geo.digest(first / "s.tif"))
            self.assertEqual(report["sheets"]["s"]["checkedSamples"], 1)
            with self.assertRaisesRegex(ValueError, "Elevation mismatch"):
                geo.check_samples(first / "s.tif", grid, [[-73.55595, 45.5041, 500]])
            ds = gdal.Open(str(first / "s.tif"))
            band = ds.GetRasterBand(1)
            self.assertEqual(band.GetNoDataValue(), -9999)
            self.assertEqual(band.ComputeRasterMinMax(False), (18, 18))
            self.assertEqual(band.GetMaskBand().ComputeRasterMinMax(False), (0, 255))
            ds.Close()
            (first / "s.tif").write_bytes(b"damaged")
            with self.assertRaisesRegex(ValueError, "Corrupt existing output"):
                geo.build(self.work, terrain=True, offline=True)
