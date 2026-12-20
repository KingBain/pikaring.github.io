"""Rasterize Québec hydrography to an island overview and the terrain pilot grid."""
import argparse
import json
import math
from pathlib import Path
import tempfile

from osgeo import gdal, ogr, osr

if __package__:
    from . import import_map as geo
else:
    import import_map as geo


def polygons(shape):
    """Discard zero-area remnants of repairs, never polygon interior rings."""
    if shape.IsEmpty() or shape.GetDimension() < 2:
        return
    if ogr.GT_Flatten(shape.GetGeometryType()) == ogr.wkbPolygon:
        if not shape.IsValid():
            raise ValueError("Invalid polygon after repair")
        yield shape
    else:
        for part in shape:
            yield from polygons(part)


def prepare(layer, grid):
    """Return valid 2D water polygons clipped to the projected grid extent."""
    ref = layer.GetSpatialRef().Clone()
    ref.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    target = geo.crs(2950)
    forward = osr.CoordinateTransformation(ref, target)
    inverse = osr.CoordinateTransformation(target, ref)
    w, n = grid.left, grid.top
    e, s = w + grid.cols * grid.cell, n - grid.rows * grid.cell
    clip = ogr.CreateGeometryFromWkt(f"POLYGON (({w} {s},{e} {s},{e} {n},{w} {n},{w} {s}))")
    layer.SetSpatialFilterRect(*inverse.TransformBounds(w, s, e, n, 21))
    ds = ogr.GetDriverByName("Memory").CreateDataSource("")
    output = ds.CreateLayer("water", target, ogr.wkbPolygon)
    repairs = 0
    for feature in layer:
        geom = feature.GetGeometryRef()
        if geom is None or geom.IsEmpty():
            continue
        shape = geom.Clone()
        shape.FlattenTo2D()
        shape.Transform(forward)
        if not shape.IsValid():
            shape = shape.MakeValid()
            repairs += 1
        for polygon in polygons(shape):
            clipped = polygon.Intersection(clip)
            if not clipped.IsValid():
                clipped = clipped.MakeValid()
                repairs += 1
            for part in polygons(clipped):
                item = ogr.Feature(output.GetLayerDefn())
                item.SetGeometry(part)
                output.CreateFeature(item)
    if not output.GetFeatureCount():
        raise ValueError("No water polygons intersect the requested grid")
    return ds, repairs


def rasterize(layer, grid, path):
    driver = gdal.GetDriverByName("GTiff")
    dst = driver.Create(str(path), grid.cols, grid.rows, 1, gdal.GDT_Byte,
                        options=["TILED=YES", "COMPRESS=DEFLATE", "NBITS=1"])
    dst.SetSpatialRef(geo.crs(2950))
    dst.SetGeoTransform((grid.left, grid.cell, 0, grid.top, 0, -grid.cell))
    dst.GetRasterBand(1).Fill(0)
    layer.ResetReading()
    # Burn even sub-cell channels. Never sieve, buffer or fill the island holes.
    gdal.RasterizeLayer(dst, [1], layer, burn_values=[1], options=["ALL_TOUCHED=TRUE"])
    dst.Close()


def preview(mask, path):
    """Area-average the binary classes for display only, keeping fine blue lines."""
    source = gdal.Open(str(mask))
    width, height = source.RasterXSize, source.RasterYSize
    intensity = gdal.GetDriverByName("MEM").Create("", width, height, 1)
    # Expand 1-bit values before averaging so fractions survive byte rounding.
    lut = bytes([0] + [255] * 255)
    for y in range(0, height, 256):
        rows = min(256, height - y)
        block = source.ReadRaster(0, y, width, rows)
        intensity.WriteRaster(0, y, width, rows, block.translate(lut))
    scaled = gdal.Translate("", intensity, format="MEM", width=min(1100, source.RasterXSize),
                            height=0, resampleAlg="average", outputType=gdal.GDT_Byte)
    palette = gdal.ColorTable()
    for i in range(256):
        fraction = math.sqrt(i / 255)
        palette.SetColorEntry(i, tuple(round(a + fraction * (b - a))
                                       for a, b in zip((245, 240, 219), (19, 95, 137))))
    scaled.GetRasterBand(1).SetColorTable(palette)
    gdal.Translate(str(path), scaled, format="PNG", creationOptions=["NBITS=8"]).Close()


def check_points(path, grid, controls):
    ds = gdal.Open(str(path))
    band = ds.GetRasterBand(1)
    for name, lon, lat, expected in controls:
        row, col = grid.to_grid(lon, lat)
        i, j = math.floor(col + 0.5), math.floor(row + 0.5)
        if not (0 <= i < grid.cols and 0 <= j < grid.rows):
            raise ValueError(f"Control outside grid: {name}")
        if band.ReadRaster(i, j, 1, 1)[0] != expected:
            raise ValueError(f"Incorrect mask at {name} ({lon}, {lat})")


def check_islands(path, grid, controls):
    """Require each overview land control to occupy a separate 4-connected region."""
    ds = gdal.Open(str(path))
    regions = ogr.GetDriverByName("Memory").CreateDataSource("")
    layer = regions.CreateLayer("regions", geo.crs(2950), ogr.wkbPolygon)
    gdal.Polygonize(ds.GetRasterBand(1), None, layer, -1)
    seen = {}
    for name, lon, lat, expected in controls:
        if expected != 0:
            continue
        row, col = grid.to_grid(lon, lat)
        point = ogr.Geometry(ogr.wkbPoint)
        point.AddPoint_2D(grid.x0 + round(col) * grid.cell, grid.y0 - round(row) * grid.cell)
        layer.SetSpatialFilter(point)
        region = layer.GetNextFeature()
        if region is None:
            raise ValueError(f"No region for {name}")
        fid = region.GetFID()
        if fid in seen:
            raise ValueError(f"Land connection between {name} and {seen[fid]}")
        seen[fid] = name
    return list(seen.values())


PILOT = [
    ("Old Montréal", -73.556, 45.505, 0),
    ("St. Lawrence", -73.546, 45.505, 1),
    ("Lachine Canal east entrance", -73.5521258, 45.497475, 1),
]
OVERVIEW = PILOT + [
    ("Rivière des Prairies", -73.60713344, 45.64466, 1),
    ("Lachine Canal west", -73.625014, 45.45171, 1),
    ("Lachine Canal Griffintown", -73.5561193, 45.4906705, 1),
    ("Île Sainte-Hélène", -73.532, 45.522, 0),
    ("Île Notre-Dame", -73.5255, 45.5054, 0),
    ("Île des Sœurs", -73.548, 45.462, 0),
    ("Île Notre-Dame basin", -73.534, 45.509, 1),
    ("Sainte-Hélène west channel", -73.544, 45.51, 1),
    ("Laval", -73.73, 45.58, 0),
]


def open_surfaces(source, work, offline):
    archive = geo.fetch(source["archiveUrl"], source["archiveSha256"], work / "raw/00.zip", offline)
    db = gdal.OpenEx(f"/vsizip/{archive}/{source['database']}", gdal.OF_VECTOR,
                     allowed_drivers=["OpenFileGDB"])
    layer = db.GetLayerByName(source["layer"])
    if layer is None:
        raise ValueError("Missing GRHQ surface layer")
    return db, layer


def build(work, offline=False):
    versions = geo.check_versions()
    work = work.resolve()
    if work.is_relative_to(geo.ROOT) or (work / "raw").resolve().is_relative_to(geo.ROOT):
        raise ValueError("Choose a work directory outside the repository")
    manifest = json.loads(geo.MANIFEST.read_text())
    source = next(s for s in manifest["sources"] if s["id"] == "grhq")
    if manifest["pilot"]["crs"] != "OGC:CRS84":
        raise ValueError("Expected longitude/latitude pilot bounds")
    db, layer = open_surfaces(source, work, offline)
    report = dict(versions=versions, source=source, classes={"land": 0, "water": 1}, masks={})
    with tempfile.TemporaryDirectory(dir=work) as tmp:
        stage = Path(tmp)
        for name, bounds, cell, controls in [
            ("montreal", source["overviewWestSouthEastNorth"], 5, OVERVIEW),
            ("old-port", manifest["pilot"]["westSouthEastNorth"], 1, PILOT),
        ]:
            grid = geo.Grid(bounds, cell)
            shapes, repairs = prepare(layer, grid)
            mask, png = stage / f"{name}.tif", stage / f"{name}.png"
            rasterize(shapes.GetLayer(), grid, mask)
            check_points(mask, grid, controls)
            if name == "montreal":
                report["distinctLandRegions"] = check_islands(mask, grid, controls)
            with gdal.config_option("GDAL_PAM_ENABLED", "NO"):
                preview(mask, png)
            metadata = grid.metadata()
            del metadata["verticalDatum"]
            report["masks"][name] = dict(grid=metadata, boundsLonLat=bounds,
                                         validPolygons=shapes.GetLayer().GetFeatureCount(),
                                         repairs=repairs, checkedPoints=controls,
                                         sha256=geo.digest(mask), previewSha256=geo.digest(png))
        return geo.publish(stage, work, report, "water.json")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--offline", action="store_true", help="Use only verified cached inputs")
    args = parser.parse_args()
    try:
        print(build(args.work, args.offline))
    except (OSError, RuntimeError, ValueError) as exc:
        parser.exit(1, f"Water import failed: {exc}\n")
