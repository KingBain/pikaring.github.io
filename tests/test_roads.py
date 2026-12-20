"""Offline graph tests for the Montréal corridor importer."""
import unittest

from tools.geo.roads import assemble, grid_point


class RoadsTests(unittest.TestCase):
    def test_dedup_and_separated_crossing(self):
        a, b, c, d = (0, 0), (10, 10), (10, 0), (0, 10)
        features = [(1, 97, 'Bridge', [a, b]), (2, 97, 'Side', [b, c]),
                    (3, 97, 'Return', [c, a]), (4, 97, 'Under', [c, d]),
                    (5, 97, 'Bridge', [b, a])]
        plan = dict(start=a, courses={'old-port': [1, 2, 3], 'mount-royal': [5, 2, 4]})
        graph = assemble(plan, features)
        self.assertEqual(graph, assemble(plan, reversed(features)))
        self.assertEqual(len(graph['roads']['edges']), 4)
        self.assertEqual(len(graph['roads']['nodes']), 4)
        self.assertEqual(graph['crossings'], [['aq-97-1', 'aq-97-4']])
        self.assertEqual(graph['courses'][1]['directions'], [1, 1, 1])
        plan['courses']['mount-royal'] = [1, 4]
        with self.assertRaisesRegex(ValueError, 'Disconnected'):
            assemble(plan, features)

    def test_bounds_and_orientation(self):
        self.assertEqual(grid_point((50, 25)), [1, 2])
        with self.assertRaisesRegex(ValueError, 'outside'):
            grid_point((6001, 1))
