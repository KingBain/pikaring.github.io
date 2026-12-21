# 第三者のソフトウェアと素材

ゲームの中では、設定（⚙）の画面のいちばん下「出典・クレジット」に、ここと同じ中身を短くまとめて出している。

## tanken-ride（探犬∞ Ride）

https://github.com/matsuo-koya/tanken-ride

`renderer/trainer/` の接続（connect・gattOpen）、負荷の送信（sendGrade）、データの読み取り（parseIBD・parseFEC・fecFrame・parseCPM）、物理（physStep）、つながずに試すモードは、tanken-ride の `index.html` から移植した。

```
MIT License

Copyright (c) 2026 Koya Matsuo

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## fit-file-parser（FIT の書き出し）

https://github.com/jimmykane/fit-parser （npm の `fit-file-parser` 6.2.3）

旅の記録を FIT ファイルに書き出すのに、`FitEncoder`（`fit-file-parser/encoder`。プロファイルを持たず、決まった形でバイト列を書く部品）だけを使う（`main/fit.js`）。どのメッセージのどの欄に何を書くかは `main/fit.js` に自分で書いた。配るアプリには、この部品だけを入れる（読み込み側とプロファイルの表は入れない。`package.json` の `build.files`）。

```
The MIT License (MIT)

Copyright (c) 2015 Pierre Jacquier
http://pierrejacquier.com | @pierremtb

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Garmin の FIT SDK（`@garmin/fitsdk`）は、開発のときのテスト（書いた FIT を読み戻して確かめる）だけに使い、配るアプリには入れない（2026-10-21 ユーザー判断。SDK の規約が第三者への配布を制限しているため。`docs/release.md`）。

## three.js

https://threejs.org/ （MIT License、Copyright 2010-2023 Three.js Authors）

島の簡易3D に使う（`renderer/vendor/three.min.js`、版 0.149.0）。ライセンスの全文は `renderer/vendor/three.LICENSE`。

## 国土地理院 標高タイル

https://maps.gsi.go.jp/development/ichiran.html

島（渡島大島）の地形（`assets/map/island.json`・`map-data.js`）は、国土地理院の標高タイル（DEM10B）を加工して作成した。国土地理院コンテンツ利用規約に従い、出典は設定画面の「出典・クレジット」の欄に出す（2026-10-21 ユーザー判断。走る画面には出さない）。

## DotGothic16（SIL Open Font License 1.1）

画面の文字に使う（`renderer/fonts/DotGothic16-Regular.ttf`）。Copyright 2020 The DotGothic16 Project Authors (https://github.com/fontworks-fonts/DotGothic16)。ライセンスの全文は `renderer/fonts/OFL.txt`。

## 甘茶の音楽工房 / Music Atelier Amacha（音楽素材）

https://amachamusic.chagasi.com/ （作曲：甘茶 / Amacha）

BGM の録音の曲（`assets/audio/*.webm`。元の mp3 を Opus に変えたもの。元は `art_src/audio/*.mp3`。一覧は `tools/audio_tracks.json`）。利用規約（https://amachamusic.chagasi.com/terms.html）に従う：ゲームの BGM として無料で使える。テンポの変更・つなぎ目でのくり返しなどの加工はしてよい。音楽だけを販売・2次配布しない、作曲者を偽らない、JASRAC などの著作権管理団体や YouTube の Content ID に登録しない、直リンクしない。著作権は甘茶にある。クレジットは設定の画面に出している（2026-10-21 ユーザー判断：設定の画面だけ）。リポジトリを公開するときの扱いは `docs/impl-audio.md`。

## 絵（生成 AI）

絵（`assets/` のタイトルの島の地図・タイトルロゴ・会心の紋章、主人公・敵・NPC・装備・ランドマークのドット絵）は、生成 AI（Grok・Gemini）で作成した。トリスケリオン由来の絵で今も残るのは、タイトルロゴ（`assets/ui/logo.webp`）と会心の紋章（`assets/icon/ui_emblem.webp`）の2つだけで、どちらもいずれ差し替える（ほかの背景・アイコン・演出は 2026-10-23 に消した。`docs/trisk-audit.md`）。これも同じく生成 AI で作ったもの。Gemini はユーザーの有料プラン（Google AI Pro）で作り、商用でも使える。Grok（xAI）は、Grok で作ったことを表示すれば商用でも使える。どちらも設定の画面に表示している（2026-10-21 ユーザー確認。`docs/design.md` §7）。道の網（`assets/map/roads.json`）は、Gemini で作った架空の地図の道のつながり方を写したもの。地名（`trails.json`）はユーザーの地図から写した。

## Montréal terrain preview

Gouvernement du Québec, Ministère des Ressources naturelles et des Forêts, retrieved 19 December 2026 under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

- [Lidar – Modèles numériques (terrain, canopée, pente, courbe de niveau)](https://www.donneesquebec.ca/recherche/dataset/produits-derives-de-base-du-lidar), MNT 31H05NE and 31H12SE. Combined and clipped the bare-earth sheets, averaged elevations by surface class, resampled to 25 m and 100 m and encoded centimetres. Sampled the 1 m mosaic along roads, estimated crossing heights from approaches and smoothed ride profiles.
- [Géobase du réseau hydrographique du Québec (GRHQ)](https://www.donneesquebec.ca/recherche/dataset/grhq), regional archive 00, unit 00AB, RH_S. Reprojected and clipped surface polygons, rasterized the water mask and sampled it at 3 m for display.

The preview applies relief shading, contours, illustrative vegetation colours and 2.5× vertical exaggeration.

### Montréal pilot roads

Gouvernement du Québec, Ministère des Ressources naturelles et des Forêts. [Adresses Québec – AQréseau+](https://www.donneesquebec.ca/recherche/dataset/adresses-quebec), layers 85 and 97 (AQ20260701) and 16 (AQ20260501), retrieved 20 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selected and reprojected road and Route verte segments, shared common links, ordered game routes and styled the overlay. These game directions do not establish cycling access, legal travel direction or seasonal availability.

Avertissement : Le diffuseur ne peut garantir l’exactitude, la précision ou l’intégralité des données ni ne peut être tenu responsable des conclusions qui découlent de leur utilisation. Ces données n’ont aucune valeur légale.


## Original Montréal façade study (#34)

The procedural façade geometry and `montreal/facades/atlas.svg` are original
work authored for Ride on Quest in 2026. They contain no imported photography,
municipal building textures, architectural models or logos. The standalone
preview uses the bundled Three.js r149 under its existing
[MIT licence](renderer/vendor/three.LICENSE). These illustrative buildings do
not reconstruct real properties or represent surveyed building dimensions.


## Montréal pilot street population (#35)

The ordinary buildings are original procedural façades from the #34 kit. Stable
seeds, setbacks and open landmark/turn areas are authored game placement, not
surveyed streetscape or property boundaries. Existing AQréseau+ roads, MRNF
terrain and GRHQ water inputs retain their credits and notices above.

`montreal/buildings/footprint.glb` adapts Gouvernement du Québec, MRNF,
[Référentiel québécois sur les bâtiments](https://www.donneesquebec.ca/recherche/dataset/referentiel_bati),
feature 8575986, producer Ville de Montréal, edition BATI20260601, retrieved
20 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The footprint was selected, projected to EPSG:2950, simplified at 0.25 m,
extruded with a deterministic estimated height and flat roof, and its base
aligned to the packaged terrain triangles. A limestone colour is applied by
the renderer. Heights and rooflines are estimates, not surveyed measurements.
The adjoining `footprint.json` carries provenance, source rings and checksums.

### Old Montréal landmarks (#37)

Original Ride on Quest geometry and animation. Exterior references consulted on 20 December 2026 include [Notre-Dame Basilica](https://en.wikipedia.org/wiki/Notre-Dame_Basilica_(Montreal)), [Marché Bonsecours](https://www.marchebonsecours.qc.ca/en/), [Bonsecours Market](https://en.wikipedia.org/wiki/Bonsecours_Market), [Clock Tower](https://en.wikipedia.org/wiki/Montreal_Clock_Tower) and [La Grande Roue](https://lagranderouedemontreal.com/about-us/). Dimensions and placements are adapted for gameplay. No reference imagery or third-party models are bundled.

### Old Port land cover (#93)

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium

Zanaga et al. (2022), [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), tile N45W075, retrieved 20 December 2026 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Clipped, reprojected and resampled to the Montréal grid. Selected grass, built and tree classes and combined them with Québec GRHQ and AQréseau+ derivatives credited above and authored quay, pier and paving edits. The [derived grid](montreal/old-port.lc) is available under the same licence.
