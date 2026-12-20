"""Rebuild the Montréal preview twice and emit only versioned static assets."""
import argparse
from pathlib import Path
import shutil
import tempfile

from . import import_map as geo, package_preview, roads, terrain, water


def build(work, offline=False):
    work = work.resolve()
    if work.is_relative_to(geo.ROOT):
        raise ValueError("Build outside the repository")
    previous = None
    for run in range(2):
        cached = offline or run == 1
        pilot = geo.build(work, terrain=True, offline=cached)
        shoreline = water.build(work, offline=cached)
        surface = terrain.build(work, offline=cached)
        with tempfile.TemporaryDirectory(dir=work) as tmp:
            stage = Path(tmp)
            package_preview.package(surface, stage)
            shutil.copyfile(roads.build(work, offline=cached, surface=surface), stage / "roads.json")
            shutil.copyfile(geo.ROOT / 'ride-on-quest/play/THIRD_PARTY_NOTICES.md',
                            stage / 'THIRD_PARTY_NOTICES.md')
            report = dict(format='MTL1', pilot=pilot.name, shoreline=shoreline.name,
                          terrain=surface.name, sources=geo.digest(geo.MANIFEST),
                          sha256={p.name: geo.digest(p) for p in stage.iterdir()})
            if previous is not None:
                if report != previous:
                    raise ValueError("Map builds differ")
                return geo.publish(stage, work, report, 'build.json')
            previous = report


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    print(build(args.work, args.offline))
