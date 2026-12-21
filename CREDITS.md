# Ride on Quest

Original game by pikaring. The original terms of use and third-party credits are included with the game.

## Montréal geographic sources

These are candidate sources reviewed on 19 December 2026 for the Old Montréal pilot. The current game still uses the original map. The standalone [3D preview](ride-on-quest/play/montreal/index.html) and [screenshot](docs/montreal-preview.jpg) use the two MRNF datasets described below. The [published credits](ride-on-quest/play/THIRD_PARTY_NOTICES.md) describe the adaptations.

The [source manifest](data/montreal-sources.json) records the sample queries, editions, coverage limits and fallback options. The catalogues list [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/), which permits adaptation and redistribution, including commercial use, with attribution.

### Ville de Montréal

- [Géobase - réseau routier](https://www.donneesquebec.ca/recherche/dataset/vmtl-geobase) — Street centre lines
- [Réseau cyclable](https://www.donneesquebec.ca/recherche/dataset/vmtl-pistes-cyclables) — Cycle facilities and seasonal attributes
- [Hydrographie de l'agglomération de Montréal](https://www.donneesquebec.ca/recherche/dataset/vmtl-hydrographie) — Shoreline and canal detail
- [Bâtiment 3D 2009 (Maquette CityGML LOD2 avec textures)](https://www.donneesquebec.ca/recherche/dataset/vmtl-maquette-numerique-batiments-citygml-lod2-avec-textures) — Historic building forms

### Gouvernement du Québec, Ministère des Ressources naturelles et des Forêts

- [Lidar - Modèles numériques (terrain, canopée, pente, courbe de niveau)](https://www.donneesquebec.ca/recherche/dataset/produits-derives-de-base-du-lidar) — Bare-earth elevation
- [Adresses Québec](https://www.donneesquebec.ca/recherche/dataset/adresses-quebec) — Temporary street and cycling geometry fallback
- [Référentiel québécois du transport terrestre](https://www.donneesquebec.ca/recherche/dataset/referentiel-quebecois-du-transport-terrestre) — Successor to AQréseau+
- [Géobase du réseau hydrographique du Québec (GRHQ)](https://www.donneesquebec.ca/recherche/dataset/grhq) — Shoreline and water masks
- [Référentiel québécois sur les bâtiments](https://www.donneesquebec.ca/recherche/dataset/referentiel_bati) — Building footprint fallback

The [Montréal](docs/montreal-water.png) and [Old Port](docs/old-port-water.png) previews adapt GRHQ regional archive 00, unit 00AB, layer RH_S, retrieved 19 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We reprojected and clipped the surface polygons, rasterized them at 5 m and 1 m respectively, then reduced and coloured the masks for display.

The offline terrain generator combines the two MRNF 1 m MNT sheets (31H05NE and 31H12SE, reviewed 19 December 2026) with the GRHQ water polygons above. It mosaics and clips heights, interpolates local gaps where needed, averages by surface class and encodes 25 m and 100 m grids in centimetres. The road builder samples the 1 m mosaic, corrects crossing heights and filters road profiles. Both sources use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The [block survey](docs/montreal-buildings.md) uses seven Ville de Montréal footprints from the MRNF register (BATI20260601, accessed 20 December 2026) and the AQréseau+ pilot road overlay. Reprojected and simplified outlines, illustrated with 12 m placeholder heights under CC BY 4.0. Preserve the producer information for the features actually used. The 2009 building textures remain unverified. The [seven-building regression fixture](tests/fixtures/montreal-buildings.json) retains these projected and simplified MRNF outlines for #33. The tiled mesh exporter applies repeatable estimated heights and flat rooflines, aligns bases to the packaged MRNF terrain, and batches indexed GLB geometry. These estimates are not surveyed building dimensions.

### When publishing derived data

Include credits for each source used in the published game, since this root file is outside GitHub Pages. Give the creator and designated attribution parties, dataset title and link, edition or retrieval date, and licence link. Describe actual changes such as clipping, reprojection, resampling or mesh simplification. Retain supplied copyright, licence, disclaimer and prior modification notices. Do not imply endorsement or restrict reuse of the licensed material.

The pilot [routes and overlay](docs/montreal-corridors.jpg) adapt AQréseau+ layers 16, 85 and 97. See the [pinned route selection](data/montreal-corridors.json) and [published attribution and changes](ride-on-quest/play/THIRD_PARTY_NOTICES.md). The AQréseau+ data carries this notice.

> Avertissement : Le diffuseur ne peut garantir l’exactitude, la précision ou l’intégralité des données ni ne peut être tenu responsable des conclusions qui découlent de leur utilisation. Ces données n’ont aucune valeur légale.


### Original Montréal façade study (#34)

The [façade kit](docs/montreal-facade-kit.md), its procedural limestone/brick
buildings, shopfronts, dormers, copper roofs, exterior stairs and editable SVG
atlas are original work authored for Ride on Quest in 2026. No photographs,
municipal textures or third-party architectural models were imported. The study
uses the existing bundled Three.js; its MIT notice remains in the published
renderer/vendor/three.LICENSE file.


### Pilot street population (#35)

The procedural blocks along the Old Port circuit reuse the original #34 façade
kit with stable road-derived seeds, authored setbacks and sightline reserves.
Their placement is an artistic interpretation, not a cadastral reconstruction.
The street view uses the existing AQréseau+ corridors, MRNF terrain and GRHQ
shoreline under their notices above. One reviewed MRNF building footprint,
8575986 from BATI20260601 (Ville de Montréal, retrieved 20 December 2026), is
packaged through the #33 exporter with estimated height and a flat roof. Its
base is resampled on the actual terrain triangles; a limestone colour is applied
at runtime. The [population guide](docs/montreal-street-population.md) records
source separation, reproduction and validation.

### Old Montréal landmarks (#37)

Original Ride on Quest geometry and animation. Exterior references consulted on 20 December 2026 include [Notre-Dame Basilica](https://en.wikipedia.org/wiki/Notre-Dame_Basilica_(Montreal)), [Marché Bonsecours](https://www.marchebonsecours.qc.ca/en/), [Bonsecours Market](https://en.wikipedia.org/wiki/Bonsecours_Market), [Clock Tower](https://en.wikipedia.org/wiki/Montreal_Clock_Tower) and [La Grande Roue](https://lagranderouedemontreal.com/about-us/). Dimensions and placements are adapted for gameplay. No reference imagery or third-party models are bundled.

### Old Port land cover (#93)

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium

Zanaga et al. (2022), [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), tile N45W075, retrieved 20 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Clipped, reprojected and resampled to the Montréal grid. Selected grass, built and tree classes and combined them with Québec GRHQ and AQréseau+ derivatives credited above and authored quay, pier and paving edits. The [derived grid](ride-on-quest/play/montreal/old-port.lc) is available under the same licence.
