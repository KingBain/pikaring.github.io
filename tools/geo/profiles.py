"""Build one physical elevation profile per undirected Montréal road."""
from collections import defaultdict
import hashlib
import heapq
import json
import math
from statistics import median

import numpy as np
from osgeo import gdal

from . import import_map as geo


def sample_line(points, spacing=5):
    """Even horizontal spacing plus both endpoints, in metres south/east."""
    vertices = np.asarray(points, dtype=float)
    distances = np.r_[0, np.cumsum(np.linalg.norm(np.diff(vertices, axis=0), axis=1))]
    if not np.all(np.diff(distances) > 0):
        raise ValueError('Degenerate road geometry')
    segments = max(1, math.floor(distances[-1] / spacing + .5))
    offsets = np.linspace(0, distances[-1], segments + 1)
    return np.stack([np.interp(offsets, distances, axis) for axis in vertices.T], axis=1), offsets


def sample_dem(dem, points):
    """Bilinear interpolation from the 1 m mosaic with a 12 m halo."""
    r, c = (points + 12).T
    i, j = np.floor([r, c]).astype(int)
    if i.min() < 0 or j.min() < 0 or i.max()+1 >= dem.shape[0] or j.max()+1 >= dem.shape[1]:
        raise ValueError('Road outside DEM')
    z = np.zeros(len(points))
    for di, wr in enumerate((1-(r-i), r-i)):
        for dj, wc in enumerate((1-(c-j), c-j)):
            values = dem[i+di, j+dj]
            if not np.isfinite(values).all() or (values == -9999).any():
                raise ValueError('Missing road height')
            z += values * wr * wc
    return z


def bridge_deck(offsets, heights, start, end):
    """Replace bare earth between reviewed approach anchors with a linear deck."""
    if not 0 <= start < end <= offsets[-1]:
        raise ValueError('Invalid bridge approaches')
    deck = (offsets >= start) & (offsets <= end)
    anchors = np.interp([start, end], offsets, heights)
    heights[deck] = np.interp(offsets[deck], [start, end], anchors)


def smooth(elevations, links):
    """Filter along the graph, without jumping to nearby roads at crossings."""
    clean = {k: median([z] + [elevations[n] for n in links[k]]) for k, z in elevations.items()}
    for key in elevations:
        if len(links[key]) == 1:
            yield key, elevations[key]
            continue
        queue, seen = [(0., key)], set()
        weight = total = 0.
        while queue:
            dist, node = heapq.heappop(queue)
            if node in seen:
                continue
            seen.add(node)
            w = math.exp(-.5 * (dist / 12)**2)
            total += w * clean[node]
            weight += w
            for other, length in links[node].items():
                if other not in seen and dist + length <= 36:
                    heapq.heappush(queue, (dist + length, other))
        yield key, total / weight


def attach(graph, dem, spans=()):
    elevations, links, samples = {}, defaultdict(dict), {}
    for edge in graph['roads']['edges']:
        points, offsets = sample_line(np.array(edge['pts']) * graph['grid']['cell'])
        z = sample_dem(dem, points)
        keys = [edge['a']] + [f"{edge['id']}:{i}" for i in range(1, len(z)-1)] + [edge['b']]
        samples[edge['id']] = keys
        for key, value in zip(keys, z):
            elevations[key] = value
        for a, b, ds in zip(keys, keys[1:], np.diff(offsets)):
            links[a][b] = links[b][a] = ds
    # A bridge or underpass may straddle an edge boundary. Apply the correction
    # once in the shared node table before smoothing either travel direction.
    for span in spans:
        chain = []
        for road in span['edges']:
            part = samples[road]
            if chain and chain[-1] != part[0]:
                raise ValueError('Disconnected bridge span')
            chain.extend(part[1:] if chain else part)
        lengths = [links[a][b] for a, b in zip(chain, chain[1:])]
        offsets = np.r_[0, np.cumsum(lengths)]
        heights = np.array([elevations[k] for k in chain])
        bridge_deck(offsets, heights, *span['approachMetres'])
        elevations.update(zip(chain, heights))
    filtered = dict(smooth(elevations, links))
    for edge in graph['roads']['edges']:
        edge['profileCm'] = [round(float(filtered[k])*100) for k in samples[edge['id']]]
        for a, b, dz in zip(samples[edge['id']], samples[edge['id']][1:], np.diff(edge['profileCm'])):
            if abs(dz) > 15 * links[a][b]:
                raise ValueError(f"Review grade above 15% on {edge['id']}")
    graph['roads']['profile'] = dict(spacingMetres=5, verticalDatum='EPSG:5713', scale=1.0)
    digest = hashlib.sha256(json.dumps(graph, sort_keys=True).encode()).hexdigest()
    graph['revision'] = 'aq-' + digest[:16]


def add_profiles(graph, surface, spans):
    path = surface / 'profiles.tif'
    report = json.loads((surface / 'terrain.json').read_text())
    if geo.digest(path) != report['nativeSha256'][path.name]:
        raise ValueError('Unverified native terrain')
    ds = gdal.Open(str(path))
    if (not ds.GetSpatialRef().IsSame(geo.crs(2950))
            or ds.GetGeoTransform() != (295988, 1, 0, 5044013, 0, -1)
            or graph['grid']['originCentreMetres'] != [296000.5, 5044000.5]):
        raise ValueError('Unexpected DEM alignment')
    attach(graph, ds.ReadAsArray(), spans)
