"""Build reproducible, offline-capable pilot inputs outside the Pages tree."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import platform
import shutil
import struct
import tempfile
from urllib.request import urlopen

from osgeo import gdal, ogr, osr

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "data/montreal-sources.json"
gdal.UseExceptions()
ogr.UseExceptions()
osr.UseExceptions()
osr.SetPROJEnableNetwork(False)


def check_versions():
    versions = {
        "python": platform.python_version(),
        "gdal": gdal.VersionInfo("RELEASE_NAME"),
        "proj": ".".join(map(str, [osr.GetPROJVersionMajor(), osr.GetPROJVersionMinor(),
                                   osr.GetPROJVersionMicro()])),
        "geos": ".".join(map(str, [ogr.GetGEOSVersionMajor(), ogr.GetGEOSVersionMinor(),
                                   ogr.GetGEOSVersionMicro()])),
    }
    pins = Path(__file__).with_name("environment.yml").read_text().splitlines()
    for name, version in versions.items():
        if f"  - {name}={version}" not in pins:
            raise ValueError(f"Unexpected {name} {version}. Install tools/geo/environment.yml")
    return versions


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def fetch(url, expected, path, offline=False):
    """Never promote an unverified response or silently accept a modified cache."""
    if path.exists():
        if digest(path) != expected:
            raise ValueError(f"Bad cached SHA-256 for {path}. Move it aside and retry.")
        return path
    if offline:
        raise FileNotFoundError(f"Not cached: {path}")
    if not url.startswith("https://"):
        raise ValueError("HTTPS required")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        partial = Path(tmp) / "download"
        with urlopen(url, timeout=90) as response, partial.open("wb") as stream:
            if response.status != 200 or not response.geturl().startswith("https://"):
                raise ValueError(f"Unexpected response for {url}")
            shutil.copyfileobj(response, stream, 1024 * 1024)
        actual = digest(partial)
        if actual != expected:
            raise ValueError(f"Unexpected SHA-256 {actual} for {url}. Review the source.")
        partial.replace(path)
    return path


def crs(code):
    ref = osr.SpatialReference()
    ref.ImportFromEPSG(code)
    ref.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return ref


class Grid:
    """NW origin at the first sample centre. East = +column, south = +row."""

    def __init__(self, bounds, cell=1, *, projected=False):
        if not math.isfinite(cell) or cell <= 0:
            raise ValueError("Cell size must be positive")
        self.forward = osr.CoordinateTransformation(crs(4326), crs(2950))
        self.inverse = osr.CoordinateTransformation(crs(2950), crs(4326))
        if projected:
            west, south, east, north = bounds
        else:
            west, south, east, north = self.forward.TransformBounds(*bounds, 21)
        self.left, self.top = math.floor(west), math.ceil(north)
        self.cell = cell
        self.cols = math.ceil((east - self.left) / cell)
        self.rows = math.ceil((self.top - south) / cell)
        self.x0, self.y0 = self.left + cell / 2, self.top - cell / 2

    def to_grid(self, lon, lat):
        x, y, _ = self.forward.TransformPoint(lon, lat)
        return (self.y0 - y) / self.cell, (x - self.x0) / self.cell

    def lonlat(self, row, col):
        x, y = self.x0 + col * self.cell, self.y0 - row * self.cell
        return self.inverse.TransformPoint(x, y)[:2]

    def metadata(self):
        lon0, lat0 = self.lonlat(0, 0)
        lon1, lat1 = self.lonlat(self.rows - 1, self.cols - 1)
        return dict(rows=self.rows, cols=self.cols, cell=self.cell,
                    originCentreMetres=[self.x0, self.y0],
                    lat0=lat0, lon0=lon0, lat1=lat1, lon1=lon1,
                    horizontal="EPSG:2950", verticalDatum="EPSG:5713")


def clip_index(path, bounds, grid):
    """Intersect in longitude/latitude, then project each cutline into MTM."""
    dataset = gdal.OpenEx(str(path), gdal.OF_VECTOR, allowed_drivers=["GeoJSON"])
    layer = dataset.GetLayer()
    if not layer.GetSpatialRef().IsSame(crs(4326)):
        raise ValueError("Expected geographic WGS84 sheet index")
    layer.SetSpatialFilterRect(*bounds)
    cutline = layer.GetSpatialFilter().Clone()
    sheets = {}
    for feature in layer:
        shape = feature.GetGeometryRef().Intersection(cutline)
        if shape.IsEmpty() or shape.GetDimension() != 2:
            continue
        shape.Segmentize(0.001)
        shape.Transform(grid.forward)
        key = feature["Feuillet20K"]
        if key in sheets:
            raise ValueError(f"Duplicate sheet {key}")
        sheets[key] = dict(url=feature["MNT"], footprintMetres=json.loads(shape.ExportToJson()))
    return sheets


def clip_raster(path, output, grid, footprint):
    """Keep the native 1 m heights. Mask outside the pilot and sheet boundary."""
    src = gdal.Open(str(path))
    if not src.GetSpatialRef().IsSame(crs(2950)) or src.RasterCount != 1:
        raise ValueError(f"Unexpected terrain CRS or band count in {path}")
    _, dx, skew_x, _, skew_y, dy = src.GetGeoTransform()
    if (dx, skew_x, skew_y, dy) != (1, 0, 0, -1):
        raise ValueError(f"Expected north-up 1 m terrain in {path}")
    missing = src.GetRasterBand(1).GetNoDataValue()
    if missing is None:
        raise ValueError(f"Missing NoData metadata in {path}")
    extent = (grid.left, grid.top - grid.rows, grid.left + grid.cols, grid.top)
    cutline = ogr.CreateGeometryFromJson(json.dumps(footprint)).ExportToWkt()
    dst = gdal.Warp(str(output), src, format="GTiff", dstSRS="EPSG:2950",
                    outputBounds=extent, width=grid.cols, height=grid.rows,
                    cutlineWKT=cutline, cutlineSRS="EPSG:2950", resampleAlg="near",
                    srcNodata=missing, dstNodata=-9999, outputType=gdal.GDT_Float32,
                    creationOptions=["TILED=YES", "COMPRESS=DEFLATE", "NUM_THREADS=1"])
    dst.GetRasterBand(1).ComputeRasterMinMax(False)
    dst.Close()
    return missing


def check_samples(path, grid, samples):
    """Compare pixel values at the control points in this pilot clip."""
    dataset = gdal.Open(str(path))
    band = dataset.GetRasterBand(1)
    checked = 0
    for lon, lat, expected in samples:
        row, col = grid.to_grid(lon, lat)
        i, j = math.floor(col + 0.5), math.floor(row + 0.5)
        if not (0 <= i < grid.cols and 0 <= j < grid.rows):
            continue
        value, = struct.unpack("f", band.ReadRaster(i, j, 1, 1, buf_type=gdal.GDT_Float32))
        if not math.isclose(value, expected, abs_tol=0.01):
            raise ValueError(f"Elevation mismatch at {lon}, {lat}: {value} vs {expected}")
        checked += 1
    return checked


def build(work, terrain=False, offline=False):
    versions = check_versions()
    work = work.resolve()
    if work.is_relative_to(ROOT) or (work / "raw").resolve().is_relative_to(ROOT):
        raise ValueError("Choose a work directory outside the repository")
    cache = work / "raw"
    manifest = json.loads(MANIFEST.read_text())
    source = next(s for s in manifest["sources"] if s["id"] == "terrain")
    if manifest["pilot"]["crs"] != "OGC:CRS84":
        raise ValueError("Expected longitude/latitude pilot bounds")
    bounds = manifest["pilot"]["westSouthEastNorth"]
    grid = Grid(bounds)
    index = fetch(source["resources"][0], source["indexSha256"], cache / "index.geojson", offline)
    sheets = clip_index(index, bounds, grid)
    tiles = {t["sheet"]: t for t in source["tiles"]}
    if not sheets or tiles.keys() != sheets.keys():
        raise ValueError("Pilot sheet selection changed. Review the manifest.")
    report = dict(versions=versions, grid=grid.metadata(), sheets=sheets,
                  boundsLonLat=bounds, indexSha256=source["indexSha256"],
                  catalogue=source["catalogue"], license=source["license"], publisher=source["publisher"])
    with tempfile.TemporaryDirectory(dir=work) as tmp:
        stage = Path(tmp)
        for key, tile in sorted(tiles.items()):
            sheet = sheets[key]
            if sheet["url"] != tile["url"]:
                raise ValueError(f"Unexpected download URL for {key}")
            if terrain:
                raw = fetch(tile["url"], tile["sha256"], cache / f"{key}.tif", offline)
                output = stage / f"{key}.tif"
                sheet["sourceNoData"] = clip_raster(raw, output, grid, sheet["footprintMetres"])
                sheet["checkedSamples"] = check_samples(output, grid, tile["samplesLonLatMetres"])
                sheet.update(sourceSha256=tile["sha256"], file=output.name,
                             sha256=digest(output), noData=-9999)
        return publish(stage, work, report, "import.json")


def publish(stage, work, report, filename):
    """Reuse identical builds and reject modified artifacts."""
    metadata = stage / filename
    metadata.write_text(json.dumps(report, sort_keys=True, indent=2, allow_nan=False) + "\n")
    target = work / digest(metadata)
    if target.exists():
        for file in stage.iterdir():
            if digest(file) != digest(target / file.name):
                raise ValueError(f"Corrupt existing output: {target / file.name}")
    else:
        stage.rename(target)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--terrain", action="store_true", help="Also fetch and clip the two DEMs")
    parser.add_argument("--offline", action="store_true", help="Use only verified cached inputs")
    args = parser.parse_args()
    try:
        print(build(args.work, args.terrain, args.offline))
    except (OSError, RuntimeError, ValueError) as exc:
        parser.exit(1, f"Import failed: {exc}\n")
