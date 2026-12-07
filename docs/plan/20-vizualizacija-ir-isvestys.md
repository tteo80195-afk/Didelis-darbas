# 20. Vizualizacija ir išvestys

### 20.1 Atvaizdavimas

| Režimas | Technologija | Tikslas |
| --- | --- | --- |
| Konfigūravimas realiu laiku | Three.js WebGPU (atsarginis WebGL2), PBR, kaskadiniai šešėliai, SSAO, IBL su HDRI dangumi, instancing (plytos, lentos, čerpės – per šaderį ar instancijas) | ≥ 60 FPS vidutiniame nešiojamame; ≥ 30 FPS planetėje |
| Peržiūra ir 3D turas | Tas pats variklis + aukso valandos apšvietimas, pirmo asmens vaikščiojimas, 360° panoramos | Nuoroda, kurią galima siųsti |
| Fotorealistiniai kadrai | Path tracing debesyje (GPU serveriai; Blender Cycles arba naršyklės path tracer) iš to paties scenos aprašo | 4K kadras ≤ 60 s; HomeByMe lygio kokybė |
| Video | Kameros trajektorija + debesų renderis | 30–60 s apskridimas, interjero turas |
| AR | USDZ / GLB eksportas, WebXR | Namas sklype per telefoną |

Scena eksportuojama į **USD / glTF** tarpinį formatą, todėl real-time ir path tracing variklis naudoja tą pačią geometriją ir medžiagas.

### 20.2 Brėžiniai

- Aukštų planai su matmenimis, patalpų pavadinimais ir plotais (pagal LT, DE DIN 277, US ANSI Z765 skaičiavimo taisykles).
- Fasadai (4 pusės), pjūviai, stogo planas, sklypo planas.
- Eksportas: PDF, SVG, DXF / DWG (per ODA arba libredwg konvertavimą serveryje).

### 20.3 Sąmata ir medžiagų kiekiai

- **Kiekiai** skaičiuojami iš geometrijos ir sluoksnių: m² (apdaila, šiltinimas), m³ (betonas, mūras), m (grindjuostės, latakai), vnt. (langai, rozetės), su atliekomis (%) pagal medžiagą.
- **Kainos**: regiono kainų bazė (vienetinės kainos: medžiaga + darbas) arba gamintojo kainynas.
- **Struktūra**: LT – pagal darbų rūšis; DE – DIN 276 KG 300/400/500; US – CSI MasterFormat.
- **Tikslumas**: orientacinė sąmata ±20 % (pažymima), ne komercinis pasiūlymas.

### 20.4 IFC ir kiti eksportai

- IFC 4.3 (ISO 16739-1:2024) per web-ifc: IfcSite / IfcBuilding / IfcBuildingStorey / IfcSpace, elementai su IfcMaterialLayerSet, savybės (Pset\_\*), klasifikacija (Uniclass, DIN 276, MasterFormat kodai).
- glTF / GLB, USDZ, OBJ, FBX – 3D modeliui.
- JSON – projekto failas (atviras formatas, dokumentuotas).
- CSV / XLSX – medžiagų sąrašas ir sąmata.

### 20.5 Energinis vertinimas

Supaprastintas šilumos balansas (sezoninis metodas) iš U reikšmių, plotų, orientacijos, vėdinimo ir šildymo sistemos efektyvumo. Rezultatas: orientacinė klasė (LT A++…G, DE Effizienzklasse A+…H, US HERS indekso apytikris), šildymo poreikis kWh/m² per metus ir sezoninės sąnaudos. Pažymima kaip orientacinė (ne sertifikatas).
