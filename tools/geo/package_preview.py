"""Pack a verified terrain build for the standalone Montréal renderer."""
import argparse
import json
from pathlib import Path

from osgeo import gdal

if __package__:
    from . import import_map as geo
else:
    import import_map as geo


def package(source, destination):
    geo.check_versions()
    report = json.loads((source / "terrain.json").read_text())
    if (report["spacingMetres"] != [25, 100] or report["tileMetres"] != 1000
            or report["originCentreMetres"] != [296000.5, 5044000.5]
            or report["horizontal"] != "EPSG:2950" or report["verticalDatum"] != "EPSG:5713"):
        raise ValueError("Unexpected Montréal grid")
    payload = bytearray(b"MTL1")
    for step in report["spacingMetres"]:
        for row in range(6):
            for col in range(6):
                tile = source / f"{step}-{row}-{col}.bin"
                if geo.digest(tile) != report["tiles"][tile.name]:
                    raise ValueError(f"Changed tile {tile}")
                payload.extend(tile.read_bytes())
    mask = source / "water.tif"
    if geo.digest(mask) != report["nativeSha256"][mask.name] or len(payload) != 137920:
        raise ValueError("Unexpected mask or terrain payload")
    # Match sample centres at 0, 3, ... 6000 m. Remove the 12 m averaging halo.
    ds = gdal.Open(str(mask))
    if ds.GetGeoTransform() != (295988, 1, 0, 5044013, 0, -1):
        raise ValueError("Unexpected mask alignment")
    destination.mkdir(parents=True, exist_ok=True)
    with gdal.config_option("GDAL_PAM_ENABLED", "NO"):
        gdal.Translate(str(destination / "shore.png"), ds, format="PNG",
                       srcWin=[11, 11, 6003, 6003], width=2001, height=2001,
                       resampleAlg="near", creationOptions=["NBITS=1"]).Close()
    (destination / "terrain.bin").write_bytes(payload)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    package(args.source, geo.ROOT / "ride-on-quest/play/montreal")
