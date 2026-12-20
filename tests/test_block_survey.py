import unittest
from unittest.mock import patch

from tools.geo import block_survey as block


class Survey(unittest.TestCase):
    def setUp(self):
        self.features = [dict(id='transient', properties=dict(IDENTIFIANT=i), geometry={})
                         for i in (1, 2)]
        self.data = dict(features=self.features, numberMatched=2, numberReturned=2,
                         crs=dict(properties=dict(name='urn:ogc:def:crs:EPSG::4326')))

    def test_truncated_duplicate_or_wrong_axis_metadata(self):
        with self.assertRaisesRegex(ValueError, 'Incomplete'):
            block.check(dict(self.data, numberMatched=3))
        with self.assertRaisesRegex(ValueError, 'Expected'):
            block.check(dict(self.data, crs=dict(properties=dict(name='EPSG:2950'))))
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            block.check(dict(self.data, features=self.features[:1]*2))

    def test_pin_ignores_request_metadata_but_catches_changed_geometry(self):
        with self.assertRaisesRegex(ValueError, 'changed footprints') as error:
            block.check(self.data)
        digest = str(error.exception).split()[-1]
        with patch.object(block, 'PIN', digest):
            self.features.reverse()
            self.features[0]['id'] = 'new request'
            self.assertEqual(set(block.check(self.data)), {1, 2})
            self.features[0]['geometry'] = dict(type='Point')
            with self.assertRaisesRegex(ValueError, 'changed footprints'):
                block.check(self.data)
