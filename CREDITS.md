# Ride on Quest

Original game by pikaring. The original terms of use and third-party credits are included with the game.

## Montréal geographic sources

These are candidate sources reviewed on 19 December 2026 for the Old Montréal pilot. The current game still uses the original map. No Montréal data or textures are distributed in this revision.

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
- [Géobase du réseau hydrographique du Québec (GRHQ)](https://www.donneesquebec.ca/recherche/dataset/grhq) — Water polygon fallback
- [Référentiel québécois sur les bâtiments](https://www.donneesquebec.ca/recherche/dataset/referentiel_bati) — Building footprint fallback

The sampled provincial building footprints also credit Ville de Montréal as producer. Preserve the producer information for the features actually used. The 2009 building textures remain unverified.

### When publishing derived data

Include credits for each source used in the published game, since this root file is outside GitHub Pages. Give the creator and designated attribution parties, dataset title and link, edition or retrieval date, and licence link. Describe actual changes such as clipping, reprojection, resampling or mesh simplification. Retain supplied copyright, licence, disclaimer and prior modification notices. Do not imply endorsement or restrict reuse of the licensed material.

The AQréseau+ road sample carries this notice.

> Avertissement : Le diffuseur ne peut garantir l’exactitude, la précision ou l’intégralité des données ni ne peut être tenu responsable des conclusions qui découlent de leur utilisation. Ces données n’ont aucune valeur légale.
