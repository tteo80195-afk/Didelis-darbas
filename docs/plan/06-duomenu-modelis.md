# 6. Duomenų modelis

Visa sistema stovi ant vieno principo: **projektas = dokumentas (JSON)**, kuriame yra tik naudotojo sprendimai (parametrai ir nuorodos į katalogą). Geometrija, kiekiai, kaina ir vaizdas visada **išvedami** iš šio dokumento ir katalogo. Todėl projektas yra mažas (dešimtys–šimtai KB), versijuojamas ir lengvai lyginamas.

### 6.1 Keturi lygiai

Kiekvienas pasirinkimas priklauso vienam iš keturių lygių (pavyzdys – langas):

| Lygis | Kas tai | Pavyzdys (langas) | Pavyzdys (grindys) |
| --- | --- | --- | --- |
| 1. Sistema | Funkcinė grupė, atitinka DIN 276 / Uniclass Ss | Angos (išorės langai) | Grindų sistema |
| 2. Elementas | Konkretus objektas modelyje, turi vietą ir geometriją, atitinka IFC klasę | Svetainės langas W-03 (IfcWindow) | Svetainės grindys (IfcSlab + IfcCovering) |
| 3. Komponentas | Elemento dalis, kurią galima pasirinkti atskirai | Rėmas, stiklo paketas, varstymas, palangė viduje, palangė lauke, angokraščiai, žaliuziės, rankena | Pagrindas, hidroizoliacija, šiltinimas, grindinis šildymas, išlyginamasis sluoksnis, danga, grindjuostė |
| 4. Savybė | Komponento parametras su reikšmėmis | Rėmo medžiaga, profilis, kamerų sk., spalva lauke, spalva viduje, faktūra | Dangos tipas, medžio rūšis, raštas, lentos plotis, apdaila, atspalvis, fuga |

### 6.2 Pagrindinės esybės

| Esybė | Paskirtis | IFC atitikmuo |
| --- | --- | --- |
| Project | Šaknis: metaduomenys, regionas (LT/DE/US), vienetai, normų rinkinys, variantai | IfcProject |
| Site | Sklypas: ribos, reljefas, orientacija, kaimynai, aplinkos elementai | IfcSite |
| Building | Pastatas sklype (namas, garažas, pirtis, ūkinis); jo tūriai | IfcBuilding |
| Volume | Pastato tūris (pagrindinis, priestatas, erkeris), kuriam priskiriamas stogas | (IfcBuildingElementPart grupė) |
| Storey | Aukštas: lygis, aukštis, tipas (rūsys, cokolinis, įprastas, mansarda, pastogė) | IfcBuildingStorey |
| Space | Patalpa: kontūras, paskirtis, apdailos rinkinys | IfcSpace |
| Element | Sienos, perdangos, stogai, angos, laiptai, turėklai, įrenginiai, aplinkos objektai | IfcWall, IfcSlab, IfcRoof, IfcWindow… |
| Assembly | Sluoksnių rinkinys (sienos, grindų, stogo, lubų tipas) | IfcMaterialLayerSet |
| Zone | Paviršiaus dalis su atskira apdaila (fasado zona, sienos juosta, grindų zona) | IfcCovering + geometrija |
| Opening | Anga sienoje, stoge ar perdangoje, į kurią statomas užpildas | IfcOpeningElement |
| Material | PBR medžiaga su fizinėmis savybėmis | IfcMaterial |
| Product | Konkretus gamintojo produktas su variantais ir kaina | IfcTypeProduct |
| Rule | Suderinamumo, normos ar numatytosios reikšmės taisyklė | – |
| Condition | Būklės ir amžiaus parametrai (globalūs arba elemento) | – |

### 6.3 Katalogas atskirtas nuo projekto

- **Katalogas** (versijuojamas, bendras visiems): klasių aprašai, savybių schemos, leistinos reikšmės, medžiagos, produktai, taisyklės, šablonai.
- **Projektas** (naudotojo): elementai ir jų pasirinktos reikšmės su nuorodomis į katalogo ID ir versiją.
- Katalogo įrašas niekada neištrinamas, tik pažymimas pasenusiu (`deprecated`), kad senas projektas visada atsidarytų.
- Katalogas laikomas YAML failuose repozitorijoje (žmonėms skaityti ir Claude Code redaguoti), o į DB ir CDN kompiliuojamas į JSON.

### 6.4 TypeScript schema (branduolys)

```ts
// ===== Identifikatoriai ir bendri tipai =====
type Id = string;                 // ULID
type CatalogRef = `${string}@${number}`; // pvz. "window.frame.pvc@3"
type Region = 'LT' | 'DE' | 'US' | 'GENERIC';
type Mm = number;                 // visi ilgiai milimetrais viduje
type Deg = number;

interface Vec2 { x: Mm; y: Mm }
interface Vec3 { x: Mm; y: Mm; z: Mm }
type Polygon = Vec2[];

// ===== Projektas =====
interface Project {
  id: Id;
  schemaVersion: number;
  catalogVersion: string;
  region: Region;
  units: 'metric' | 'imperial';   // tik atvaizdavimui
  codeSet: string[];              // pvz. ['LT-STR-2026'] taisyklių rinkiniai
  variants: Variant[];            // A/B/C šakos
  activeVariantId: Id;
  meta: { title: string; sourceUrl?: string; createdAt: string };
}

interface Variant {
  id: Id; name: string; parentId?: Id;
  site: Site;
  buildings: Building[];
  condition: Condition;           // globali būklė
  stylePackIds: CatalogRef[];
}

// ===== Sklypas =====
interface Site {
  boundary: Polygon;              // sklypo ribos
  northAngle: Deg;
  geo?: { lat: number; lon: number };
  terrain: Terrain;
  context: SiteContext;           // gatvė, kaimynų tūriai, horizontas
  elements: SiteElement[];        // tvoros, keliai, želdiniai, statiniai
}

interface Terrain {
  kind: 'flat' | 'slope' | 'heightfield';
  slope?: { directionDeg: Deg; percent: number };
  heightfield?: { resolution: Mm; heights: number[]; cols: number };
  groundCover: ZoneFinish[];      // veja, žvyras, žemė, sniegas
}

// ===== Pastatas, tūriai, aukštai =====
interface Building {
  id: Id;
  use: CatalogRef;                // building.use.residential | garage | sauna | barn ...
  placement: { origin: Vec2; rotationDeg: Deg; baseElevation: Mm };
  volumes: Volume[];
  storeys: Storey[];
  elements: Element[];            // visi pastato elementai
  facade: FacadeLayout;           // fasado zonavimas (9 skyrius)
}

interface Volume {
  id: Id;
  role: 'main' | 'wing' | 'annex' | 'bay' | 'garage' | 'porch' | 'dormer-body';
  footprint: Polygon;
  storeyIds: Id[];
  roof: RoofSpec;                 // kiekvienas tūris turi savo stogą
}

interface Storey {
  id: Id;
  kind: 'basement' | 'semi-basement' | 'ground' | 'upper' | 'attic-habitable' | 'attic-cold';
  elevation: Mm;                  // apdailos grindų lygis
  height: Mm;                     // iki kito aukšto apdailos grindų
  kneeWall?: Mm;                  // mansardos statų sienelė
  spaces: Space[];
}

interface Space {
  id: Id;
  name: string;
  use: CatalogRef;                // space.use.living | kitchen | bath | sauna | boiler ...
  boundary: Polygon;              // apskaičiuojamas iš sien, bet galima perrašyti
  finishes: SpaceFinishes;        // grindys, sienos, lubos, grindjuostės
  ceilingShape?: CeilingSpec;     // plokščios, nuožulnios, kesoninis, skliautas
}

// ===== Elementai =====
type ElementKind =
  | 'wall' | 'slab' | 'roof' | 'footing' | 'column' | 'beam'
  | 'window' | 'door' | 'garage-door' | 'skylight' | 'dormer'
  | 'stair' | 'railing' | 'balcony' | 'terrace' | 'porch' | 'canopy'
  | 'chimney' | 'fireplace' | 'gutter' | 'downpipe'
  | 'kitchen' | 'bathroom-fixture' | 'builtin' | 'mep-device'
  | 'site-fence' | 'site-gate' | 'site-paving' | 'site-plant' | 'site-structure' | 'site-water';

interface Element {
  id: Id;
  kind: ElementKind;
  classRef: CatalogRef;           // katalogo klasė, nusako leistinas savybes
  host?: Id;                      // pvz. langas -> siena
  geometry: GeometryParams;       // parametrai, ne tinklelis
  assembly?: AssemblyRef;         // sluoksniai (sienoms, perdangoms, stogams)
  components: Record<string, ComponentValue>; // 'frame', 'glazing', 'sillInside'...
  zones?: Zone[];                 // paviršiaus zonos su skirtinga apdaila
  condition?: Condition;          // vietinė būklė
  productRef?: CatalogRef;        // jei pasirinktas konkretus gamintojo produktas
  tags?: string[];
}

interface ComponentValue {
  classRef: CatalogRef;           // pvz. window.frame.wood-alu
  props: Record<string, PropValue>; // pvz. { colorOutside: 'RAL7016', colorInside: 'RAL9016' }
  productRef?: CatalogRef;
  enabled?: boolean;              // pvz. žaliuziės yra / nėra
}

type PropValue = string | number | boolean | MaterialRef | ColorValue | Mm;

interface ColorValue {
  system: 'RAL' | 'NCS' | 'RGB' | 'MANUFACTURER' | 'WOOD_STAIN';
  code: string;
  finish?: 'matte' | 'satin' | 'gloss' | 'textured';
}

interface MaterialRef { materialId: CatalogRef; transform?: TextureTransform; variantSeed?: number }
interface TextureTransform { rotationDeg?: Deg; offset?: Vec2; scale?: number }

// ===== Sluoksniai =====
interface AssemblyRef { assemblyId: CatalogRef; overrides?: LayerOverride[] }
interface Assembly {
  id: CatalogRef;
  appliesTo: ('wall-ext' | 'wall-int' | 'slab-ground' | 'slab-floor' | 'roof-pitched' | 'roof-flat' | 'ceiling')[];
  layers: Layer[];                // iš lauko į vidų arba iš apačios į viršų
  uValue?: number;                // apskaičiuojamas
}
interface Layer {
  role: 'finish-ext' | 'cladding' | 'ventilation-gap' | 'wind-barrier' | 'insulation'
      | 'structure' | 'vapor-barrier' | 'service-cavity' | 'board' | 'finish-int'
      | 'screed' | 'underfloor-heating' | 'damp-proof' | 'base' | 'covering' | 'membrane';
  materialId: CatalogRef;
  thickness: Mm;
  isCore?: boolean;               // pagal jį matuojamos ašys
}
interface LayerOverride { index: number; materialId?: CatalogRef; thickness?: Mm }

// ===== Zonos (fasadai, sienos, grindys, lubos) =====
interface Zone {
  id: Id;
  shape: ZoneShape;
  finish: ZoneFinish;
  priority: number;               // kuri zona viršuje persidengiant
}
type ZoneShape =
  | { kind: 'whole' }
  | { kind: 'storey-band'; storeyId: Id }
  | { kind: 'height-band'; from: Mm; to: Mm }          // pvz. cokolis 0–600
  | { kind: 'gable' }                                   // frontono trikampis
  | { kind: 'polygon'; points: Vec2[] }                // laisva forma fasado plokštumoje
  | { kind: 'around-openings'; margin: Mm }            // apvadai
  | { kind: 'element-face'; elementId: Id; face: string };

interface ZoneFinish {
  finishClass: CatalogRef;        // facade.finish.brick | facade.finish.board | interior.floor.parquet ...
  props: Record<string, PropValue>;
  pattern?: PatternSpec;          // plytų rišimas, parketo raštas, plytelių išdėstymas
  trim?: TrimSpec[];              // kampai, juostos, apvadai
}

interface PatternSpec {
  patternId: CatalogRef;          // pvz. pattern.brick.flemish | pattern.parquet.herringbone
  unitSize: { w: Mm; h: Mm; d?: Mm };
  joint?: { width: Mm; colorRef: ColorValue; profile: CatalogRef };
  origin?: Vec2; rotationDeg?: Deg;
  mixRatio?: Record<string, number>; // kelios spalvos ar rūšys mišinyje
}

// ===== Būklė =====
interface Condition {
  age: 'new' | '1-5y' | '5-15y' | '15-40y' | '40y+' | 'historic';
  maintenance: 'pristine' | 'maintained' | 'worn' | 'neglected' | 'ruin';
  completion: 'shell' | 'partial-finish' | 'finished';  // aruodo įrengimo laukas
  effects?: { dirt?: number; moss?: number; peelingPaint?: number; fading?: number; cracks?: number; rust?: number }; // 0..1
}
```

### 6.5 Kodėl parametrai, o ne tinkleliai

- Pakeitus sienos storio sluoksnį, automatiškai persiskaičiuoja angos, palangės, angokraščiai ir grindų plotas.
- Sąmata ir IFC visada atitinka vaizdą.
- Projekto JSON yra keliasdešimt KB, todėl jį galima versijuoti, lyginti ir siuntinėti.
- AI importas (19 skyrius) generuoja tą patį JSON, todėl jo rezultatą naudotojas redaguoja tais pačiais įrankiais.

### 6.6 Katalogo klasės aprašas (YAML pavyzdys)

```yaml
id: window.frame
version: 3
level: component
parentClass: window
ifc: IfcWindow/FRAME
label: { lt: Rėmas, en: Frame, de: Rahmen }
props:
  material:
    type: enum
    values: [pvc, wood, wood-alu, alu, steel, composite]
    default: pvc
    regionDefaults: { LT: pvc, DE: pvc, US: vinyl }
  profileDepth: { type: mm, min: 58, max: 120, default: 82 }
  chambers: { type: int, min: 3, max: 8, default: 6, visibleIf: "material in [pvc]" }
  colorOutside: { type: color, default: RAL9016 }
  colorInside:  { type: color, default: RAL9016 }
  surface: { type: enum, values: [smooth, woodgrain-foil, brushed, painted, oiled], default: smooth }
  profileStyle: { type: enum, values: [square, chamfered, rounded, historic-ogee, slim-steel], default: square }
rules:
  - when: "material == 'wood'"
    set: { surface: [painted, oiled, stained] }
sources: [aruodas, din276:334, masterformat:08 50 00, uniclass:Pr_30_59_98]
```

Kiekviena katalogo klasė nurodo **šaltinius**: kur ji rasta (aruodo nuotraukos, DIN 276 grupė, MasterFormat skyrius, Uniclass kodas). Tai leidžia automatiškai patikrinti, ar katalogas padengia standartus (21 skyrius).
