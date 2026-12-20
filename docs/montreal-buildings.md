# Old Montréal building survey

20 December 2026 · [#32](https://github.com/KingBain/ride-on-quest/issues/32)

Use the [Québec building register](https://www.donneesquebec.ca/recherche/dataset/referentiel_bati) for pilot footprints in #33. Keep a source ID per polygon. Use original façades in #34. The municipal catalogue identifies the available files, but the tile boundaries and contents are still unverified.

![North-up plan and illustrative massing at Saint-Paul Est and Saint-Laurent](montreal-block.svg)

## Ville-Marie inventory

| Ville de Montréal edition | CityGML resources listed by Données Québec | Access check |
| --- | --- | --- |
| [2009](https://www.donneesquebec.ca/recherche/dataset/vmtl-maquette-numerique-batiments-citygml-lod2-avec-textures) | VM01_2009 through VM18_2009, individual ZIPs | DGN, DWG, [DXF index](https://donnees.montreal.ca/fr/dataset/68f256ec-6dac-4921-98f9-9826db1a15fa/resource/a86a296f-21c9-425e-a9b3-4b43ee61b24e/download/indexbatiments3d.dxf) and test archive VM08 returned 403 |
| [2013 archive](https://www.donneesquebec.ca/recherche/dataset/vmtl-maquette-numerique-plateau-mont-royal-batiments-lod2-avec-textures) | VM01_2013 through VM18_2013 | DXF index returned 403 |
| [2016](https://www.donneesquebec.ca/recherche/dataset/vmtl-batiment-3d-2016-maquette-citygml-lod2-avec-textures2) | VM_2016_GML_01_09 and VM_2016_GML_10_18 | DWG index returned 403 |
| [2020](https://www.donneesquebec.ca/recherche/dataset/vmtl-batiments-3d-2020-maquette-lod2-avec-textures) | VM_2020_GML_01_06, VM_2020_GML_07_12 and VM_2020_GML_13_18 | All three archives returned 403 |

All four editions list 18 tile numbers. The [federal catalogue](https://open.canada.ca/data/en/dataset/68f256ec-6dac-4921-98f9-9826db1a15fa) points to the same municipal DXF. VM08 was an access probe. No spatial assignment can be made from the numbering alone. Once the index is accessible, check its CRS, intersect its labelled polygons with the ride and sample block, and compare the matching 2009 and 2020 building envelopes. Check the Sud-Ouest boundary separately on the canal approach. CityGML parsing, texture extraction and repair costs remain unmeasured.

The catalogues list [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Preserve the creator, dataset, source, licence and modifications. The archives could not be checked for separate image credits, third-party rights or notices. No municipal photography, logos or textures were imported.

## Gaps and currency

The initial 458-feature screen stopped at 45.497° N. Clipping the Old Port path in EPSG:2950 against that window left 1,205 m outside, including Rue Wellington, Rue Smith and the Lachine Canal path. Extending the southern edge to 45.490° N retained every ID and added 221 features. Use the extended query for this circuit only. The mountain and island need separate coverage checks.

The extended WFS response returned all 679 matches for BATI20260601. Source dates were 2015 (2), 2016 (644), 2018 (4) and 2022 (29). Producers were Ville de Montréal (641), Gouvernement du Québec (34) and Ressources naturelles Canada en partenariat avec le gouvernement du Québec (4). Retain those credits when expanding the sample.

- **Saint-Paul Est at Saint-Laurent** — all seven selected shapes use 2016 aerial photography. Review changes since 2016 before modelling individual façades.
- **Eastern waterfront** — IDs 8238021, 8238022 and 8238023 use April 2022 imagery, newer than the latest listed municipal model. Compare these footprints before using older solids. A newer image alone does not prove a building changed.
- **Canal approach** — expansion resolves the query boundary gap. Feature counts alone cannot establish building completeness. Keep open spaces clear until their use is verified.

## Scale and conversion cost

The [survey](../tools/geo/block_survey.py) selects seven IDs, projects longitude and latitude into EPSG:2950, and uses the same east/south origin as the ride. It checks projected area against the register within 1%, simplifies at 0.25 m and checks area again. The plan shows route centrelines in orange. All seven footprints clear the lines, with the closest at 4.63 m. This measures horizontal registration only. Check the actual road width and pavement before placement.

The [mesh probe](../tools/geo/block-review.cjs) uses bundled Three.js to extrude each polygon on a flat base. Two courtyards remain open. Every roof area agrees with the simplified polygon within 1 m². The oblique diagram illustrates the outlines at a uniform 12 m test height. The register altitude fields do not provide verified roof heights.

The seven shapes produced 468 triangles and 16,848 bytes of unindexed float32 positions before normals, materials or compression. One local run took about 0.4 s for the initial screen and 0.2 s for mesh generation including process startup. These figures do not predict mobile frame time. The buffer uses XYZ metres with east, up and south axes relative to pilot (4560, 3260). Keep it outside Pages. #33 still needs terrain alignment, a height policy and runtime packaging.

## Reproduce

Use the [pinned GIS environment](../tools/geo/README.md) and Node 24. The survey checks a digest of sorted geometry and properties, excluding volatile service IDs and request times. A changed edition requires review.

```sh
set -eu
work=$(mktemp -d)
url=$(node -p "require('./data/montreal-sources.json').sources.find(s=>s.id==='footprints').surveyUrl")
curl -fsSL "$url" -o "$work/footprints.json"
python -B -m tools.geo.block_survey "$work/footprints.json" > "$work/block.json"
node tools/geo/block-review.cjs "$work"
cmp "$work/block.svg" docs/montreal-block.svg
sha256sum "$work/sample.f32"
```

Two independent downloads yielded the same mesh SHA-256, `13cfc7f74dce0ffb5f055ccd078b8fe798e0d9231de4803ecfe3931026962823`.

Derived from Gouvernement du Québec, MRNF, Référentiel québécois sur les bâtiments (Ville de Montréal), and [AQréseau+](https://www.donneesquebec.ca/recherche/dataset/adresses-quebec), accessed 20 December 2026 under CC BY 4.0. Selected, projected, simplified, extruded and illustrated for review. See [credits](../CREDITS.md).
