"""Build compact Old Port to Mount Royal terrain tiles from pinned MRNF inputs."""
import argparse
import json
from pathlib import Path
import tempfile

import numpy as np
from osgeo import gdal

if __package__:
    from . import import_map as geo, water
else:
    import import_map as geo
    import water


# Projected pixel edges. Leave a 12 m halo around each outer 25 m vertex.
EXTENT = (295988, 5037988, 302013, 5044013)
NEAR = 25
TILE = 1000
MISSING = -9999


def fill_gaps(band):
    """Interpolate only local voids, never extrapolate across a missing sheet."""
    data = band.ReadAsArray()
    invalid = ~np.isfinite(data) | (data == MISSING)
    count = int(invalid.sum())
    if count:
        data[invalid] = MISSING
        band.WriteArray(data)
        gdal.FillNodata(band, None, 10, 0)
        data = band.ReadAsArray()
        if not np.isfinite(data).all() or (data == MISSING).any():
            raise ValueError("Unresolved terrain gaps beyond 10 m")
    return count


def mosaic(paths, output):
    for path in paths:
        src = gdal.Open(str(path))
        _, dx, rx, _, ry, dy = src.GetGeoTransform()
        if (src.RasterCount != 1 or not src.GetSpatialRef().IsSame(geo.crs(2950))
                or (dx, rx, ry, dy) != (1, 0, 0, -1)
                or src.GetRasterBand(1).GetNoDataValue() is None):
            raise ValueError(f"Expected a 1 m MTM DEM with NoData in {path}")
    # Warp reads each sheet's own NoData. The last valid sheet wins overlaps.
    ds = gdal.Warp(str(output), list(map(str, paths)), outputBounds=EXTENT,
                   xRes=1, yRes=1, resampleAlg="near", dstNodata=MISSING,
                   outputType=gdal.GDT_Float32, creationOptions=["TILED=YES", "COMPRESS=DEFLATE"])
    count = fill_gaps(ds.GetRasterBand(1))
    ds.Close()
    return count


def reduce_surface(height, wet):
    """Average same-class pixels around each vertex, with no land/river blending."""
    if height.shape != wet.shape or any(n % NEAR for n in height.shape):
        raise ValueError("Expected aligned 25 m blocks")
    rows, cols = (n // NEAR for n in height.shape)
    centre = wet[NEAR // 2::NEAR, NEAR // 2::NEAR]
    result = np.empty((rows, cols), dtype=np.float64)
    for i in range(rows):
        strip = slice(i * NEAR, (i + 1) * NEAR)
        match = wet[strip].reshape(NEAR, cols, NEAR) == centre[i, :, None]
        result[i] = height[strip].reshape(NEAR, cols, NEAR).mean(
            axis=(0, 2), dtype=np.float64, where=match)
    cm = np.rint(result * 100)
    if not np.isfinite(cm).all() or cm.min() < -32768 or cm.max() > 32767:
        raise ValueError("Height outside signed centimetre range")
    return cm.astype("<i2"), centre


def encode(height, wet):
    return height.tobytes() + np.packbits(wet, bitorder="little").tobytes()


def export_tiles(stage, height, wet):
    """Slice shared grids, then read back every vertex including duplicate borders."""
    files = {}
    seams = 0
    if any((size - 1) * NEAR % TILE for size in height.shape):
        raise ValueError("Incomplete edge tile")
    for step in (NEAR, 100):
        stride, intervals = step // NEAR, TILE // step
        z, mask = height[::stride, ::stride], wet[::stride, ::stride]
        n = intervals + 1
        for r in range(0, z.shape[0] - 1, intervals):
            for c in range(0, z.shape[1] - 1, intervals):
                window = np.s_[r:r+n, c:c+n]
                path = stage / f"{step}-{r // intervals}-{c // intervals}.bin"
                path.write_bytes(encode(z[window], mask[window]))
                raw = path.read_bytes()
                decoded = np.frombuffer(raw, "<i2", n*n).reshape(n, n)
                bits = np.unpackbits(np.frombuffer(raw, "u1", offset=2*n*n),
                                     count=n*n, bitorder="little").reshape(n, n)
                if not np.array_equal(decoded, z[window]) or not np.array_equal(bits, mask[window]):
                    raise ValueError(f"Tile mismatch in {path.name}")
                seams += int(r > 0) + int(c > 0)
                files[path.name] = geo.digest(path)
    return files, seams


def samples(source, grid, raw, height):
    results = []
    for sheet in source["tiles"]:
        for lon, lat, expected in sheet["samplesLonLatMetres"]:
            y, x = grid.to_grid(lon, lat)
            if not (0 <= y < raw.shape[0] - 1 and 0 <= x < raw.shape[1] - 1):
                raise ValueError("Terrain control outside mosaic")
            actual = float(raw[round(y), round(x)])
            if abs(actual - expected) > 0.01:
                raise ValueError(f"Source height mismatch at {lon}, {lat}")
            sample = dict(lon=lon, lat=lat, sourceMetres=round(actual, 3))
            for step in (NEAR, 100):
                stride = step // NEAR
                r, c = (round((v - NEAR // 2) / step) * stride for v in (y, x))
                value = int(height[r, c]) / 100
                sample[f"nearest{step}m"] = value
                if abs(value - actual) > (2 if step == NEAR else 5):
                    raise ValueError(f"Unexpected {step} m height at {lon}, {lat}")
            results.append(sample)
    return results


def build(work, offline=False):
    versions = geo.check_versions()
    versions["numpy"] = np.__version__
    if f"  - numpy={np.__version__}" not in Path(__file__).with_name("environment.yml").read_text().splitlines():
        raise ValueError("Install the pinned NumPy version in tools/geo/environment.yml")
    work = work.resolve()
    if work.is_relative_to(geo.ROOT) or (work / "raw").resolve().is_relative_to(geo.ROOT):
        raise ValueError("Choose a work directory outside the repository")
    manifest = json.loads(geo.MANIFEST.read_text())
    sources = {s["id"]: s for s in manifest["sources"]}
    terrain, hydro = sources["terrain"], sources["grhq"]
    paths = [geo.fetch(t["url"], t["sha256"], work / "raw" / (t["sheet"] + ".tif"), offline)
             for t in terrain["tiles"]]
    db, layer = water.open_surfaces(hydro, work, offline)
    grid = geo.Grid(EXTENT, projected=True)
    with tempfile.TemporaryDirectory(dir=work) as tmp:
        stage = Path(tmp)
        native, mask = stage / "profiles.tif", stage / "water.tif"
        filled = mosaic(paths, native)
        shapes, _ = water.prepare(layer, grid)
        water.rasterize(shapes.GetLayer(), grid, mask)
        water.check_points(mask, grid, water.PILOT)
        raw = gdal.Open(str(native)).ReadAsArray()
        wet = gdal.Open(str(mask)).ReadAsArray()
        height, classes = reduce_surface(raw, wet)
        checks = samples(terrain, grid, raw, height)
        files, seams = export_tiles(stage, height, classes)
        report = dict(versions=versions, sources=[terrain, hydro], nativeGrid=grid.metadata(),
                      filledCells=filled, samples=checks, verifiedEdges=seams,
                      tileMetres=TILE, spacingMetres=[NEAR, 100], axes=["south", "east"],
                      originCentreMetres=[grid.x0 + NEAR // 2, grid.y0 - NEAR // 2],
                      horizontal="EPSG:2950", verticalDatum="EPSG:5713",
                      encoding="row-major int16 LE centimetres then water bits LSB first",
                      tiles=files, nativeSha256={p.name: geo.digest(p) for p in (native, mask)})
        return geo.publish(stage, work, report, "terrain.json")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    try:
        print(build(args.work, args.offline))
    except (OSError, RuntimeError, ValueError) as exc:
        parser.exit(1, f"Terrain import failed: {exc}\n")
