"""Offline tests for the terrain export format and missing data handling."""
from pathlib import Path
import tempfile
import unittest

import numpy as np
from osgeo import gdal

from tools.geo import terrain


class TerrainTests(unittest.TestCase):
    def test_void_policy(self):
        ds = gdal.GetDriverByName("MEM").Create("", 31, 31, 1, gdal.GDT_Float32)
        band = ds.GetRasterBand(1)
        band.SetNoDataValue(terrain.MISSING)
        values = np.full((31, 31), 17.5, dtype="f4")
        values[9, 10] = terrain.MISSING
        values[15, 15] = np.nan
        band.WriteArray(values)
        self.assertEqual(terrain.fill_gaps(band), 2)
        self.assertTrue(np.allclose(band.ReadAsArray(), 17.5))
        band.Fill(terrain.MISSING)
        with self.assertRaisesRegex(ValueError, "Unresolved"):
            terrain.fill_gaps(band)

    def test_coast_and_signed_units(self):
        wet = np.zeros((25, 50), dtype="u1")
        wet[:, 13:] = 1
        values = np.where(wet, -1.25, 13.5)
        height, classes = terrain.reduce_surface(values, wet)
        self.assertEqual(height.tolist(), [[1350, -125]])
        self.assertEqual(classes.tolist(), [[0, 1]])
        self.assertEqual(terrain.encode(height, classes), bytes.fromhex("46 05 83 ff 02"))
        with self.assertRaisesRegex(ValueError, "range"):
            terrain.reduce_surface(values + 400, wet)

    def test_tile_edges_and_levels(self):
        z = np.arange(81 * 81, dtype="<i2").reshape(81, 81)
        wet = (z % 7 == 0).astype("u1")
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp)
            files, seams = terrain.export_tiles(stage, z, wet)
            self.assertEqual((len(files), seams), (8, 8))
            for name in files:
                step, row, col = map(int, Path(name).stem.split("-"))
                stride = step // 25
                side = 1000 // step + 1
                raw = (stage / name).read_bytes()
                self.assertEqual(len(raw), side**2 * 2 + (side**2 + 7) // 8)
                for j in range(side):
                    for i in range(side):
                        index = j * side + i
                        y, x = row * 40 + j * stride, col * 40 + i * stride
                        value = int.from_bytes(raw[2*index:2*index+2], "little", signed=True)
                        bit = raw[side**2 * 2 + index // 8] >> (index % 8) & 1
                        self.assertEqual((value, bit), (z[y, x], wet[y, x]))
            with self.assertRaisesRegex(ValueError, "Incomplete"):
                terrain.export_tiles(stage, z[:-1], wet[:-1])
