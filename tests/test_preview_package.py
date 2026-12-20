"""Validate the shipped grid against the registration of the finer shoreline."""
from pathlib import Path
import unittest

from osgeo import gdal


class PreviewPackageTests(unittest.TestCase):
    def test_shore_registration(self):
        root = Path(__file__).resolve().parents[1] / 'ride-on-quest/play/montreal'
        ds = gdal.Open(str(root / 'shore.png'))
        self.assertEqual((ds.RasterXSize, ds.RasterYSize), (2001, 2001))
        water = ds.ReadAsArray()
        raw = (root / 'terrain.bin').read_bytes()
        # Every 75 m both the 25 m grid and 3 m mask sample the same native pixel.
        for row in range(0, 241, 3):
            for col in range(0, 241, 3):
                tr, tc = min(row // 40, 5), min(col // 40, 5)
                vertex = (row - tr * 40) * 41 + col - tc * 40
                start = 4 + (tr * 6 + tc) * 3573 + 2 * 41**2
                bit = (raw[start + vertex // 8] >> (vertex % 8)) & 1
                self.assertEqual(water[row * 25 // 3, col * 25 // 3], bit, (row, col))
