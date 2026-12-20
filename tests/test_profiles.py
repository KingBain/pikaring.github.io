import unittest

import numpy as np

from tools.geo import profiles


class Profiles(unittest.TestCase):
    def test_sample_along_bend_and_interpolate(self):
        points, s = profiles.sample_line([[0, 0], [0, 2.5], [7.5, 2.5]])
        np.testing.assert_allclose(s, [0, 5, 10])
        dem = np.fromfunction(lambda r, c: r + 2*c, (40, 40))
        np.testing.assert_allclose(profiles.sample_dem(dem, points), [36, 43.5, 48.5])
        dem[12, 12] = -9999
        with self.assertRaisesRegex(ValueError, 'Missing'):
            profiles.sample_dem(dem, points)

    def test_deck_and_underpass(self):
        for glitch in (-10, 10):
            z = np.array([15., 16., glitch, 17., 18.])
            profiles.bridge_deck(np.arange(5), z, 1, 3)
            np.testing.assert_allclose(z, [15, 16, 16.5, 17, 18])

    def test_shared_anchor_and_noise_removal(self):
        graph = dict(grid=dict(cell=1), roads=dict(edges=[
            dict(id='x', a='a', b='b', pts=[[0, 0], [0, 50]]),
            dict(id='y', a='b', b='c', pts=[[0, 50], [0, 100]])]))
        dem = np.full((30, 130), 15.)
        dem[12, 32] = 25
        dem[12, 52:73] = 3
        profiles.attach(graph, dem, [dict(edges=['x', 'y'], approachMetres=[35, 65])])
        for edge in graph['roads']['edges']:
            self.assertEqual(edge['profileCm'], [1500]*11)
        dem[:] = np.arange(130)
        with self.assertRaisesRegex(ValueError, 'Review grade'):
            profiles.attach(graph, dem)
