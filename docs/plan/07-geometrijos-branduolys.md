# 7. Geometrijos branduolys

Geometrijos branduolys – tai grynos TypeScript funkcijos, kurios iš projekto parametrų deterministiškai sugeneruoja kietųjų kūnų ir tinklelio geometriją. Jis veikia Web Worker'yje (naršyklėje) ir Node (serveryje), turi šimtus vienetų testų ir „auksinių“ pavyzdžių (snapshot) testus. Sunkiausi uždaviniai – stogai, sienų sankirtos ir angos sluoksniuotose sienose.

### 7.1 Technologinis pagrindas

- **CSG ir B-Rep:** `manifold-3d` (WASM) – patikimos Boolean operacijos tinkleliams (angos, stogų kirpimas, reljefo iškasos). Sudėtingesnėms kreivėms (arkos, apvalūs langai, lenktos sienos) – parametrinės kreivės diskretizuojamos kontroliuojamu tikslumu.
- **2D poligonai:** `clipper2` (WASM) – poligonų sankirtos, poslinkiai (offset), zonų kirpimas.
- **Trianguliacija:** `earcut` arba `cdt2d`.
- **Visos operacijos milimetrais, sveikais skaičiais ten, kur įmanoma** – kad išvengtume plaukiojančio kablelio klaidų sankirtose.

### 7.2 Sienos

- Siena = ašis (tiesi atkarpa arba lankas) + sluoksnių rinkinys + aukštis (pastovus, nuožulnus pagal stogą, kintamas pagal frontono kontūrą).
- **Sankirtos (joins):** L, T, X ir kampinis jungimas su sluoksnių prioritetais – laikančioji dalis jungiasi su laikančiąja, šiltinimas su šiltinimu, apdaila apgaubia kampą. Tai būtina, kad fasado zonų medžiagos (pvz., lentos) gražiai užsiimtų ant kampų (kampinės lentos, kampiniai profiliai, plytų rišimas kampe).
- **Sienų viršus:** pagal stogo apačios paviršių (mansardos, frontonai), su atskiru statų sienelės aukščiu.
- **Cokolis ir pamatų išsikisšimas:** atskira zona arba atskiras elementas su savo sluoksniais.
- **Lenktos ir pasvirusios sienos:** palaikomos (aruode pasitaiko apvalūs erkeriai, lenkti stiklo fasadai).

### 7.3 Angos sluoksniuotose sienose

Anga – tai ne tik skylė. Kiekvienai angai generuojama:

1. Kiaurymė su sluoksnių apdorojimu (šiltinimas užlenkiamas iki rėmo, apdaila suka į angokraštį).
2. Lango ar durų padėtis sienos storyje (šiltinimo plokštumoje, išorėje, viduje) – tai lemia gylius iš lauko ir vidaus.
3. Angokraščiai viduje ir lauke (tinkas, plokštė, mediena, plytos – įstrižiniai ar stačio kampo).
4. Sturas / sija (gelžbetonis, plieninis kampuotis, mediena, plytų arka – matomas senuose namuose).
5. Palangės (vidinė ir išorinė) su išsikisšimu ir šoniniais užbaigimais.
6. Fasado apvadai (dekoratyviniai rėmeliai, mediniai drožinėti apvadai, tinko profiliai).
7. Saulės apsaugos dėžutės (ritininės užuolaidos) – virš lango, potinkinės arba užtinkinės.

Angos forma: stačiakampis, lankinė arka, pusapvalis, gotikinis, apvalus, trikampis, trapecija, laisvas poligonas.

### 7.4 Stogai (sunkiausia dalis)

Stogai generuojami **tiesiojo skeleto (straight skeleton)** algoritmu su atskirais nuolydžiais kiekvienai briaunai. Tai leidžia iš vieno parametrų rinkinio gauti beveik visas formas:

| Forma | Kaip gaunama |
| --- | --- |
| Plokščias, vienšlaitis | Visos briaunos 0° arba viena briauna su nuolydžiu |
| Dvišlaitis | Dvi priešingos briaunos su nuolydžiu, kitos dvi – frontonai (90°) |
| Keturšlaitis, palapinės | Visos briaunos su nuolydžiu |
| Pusiau keturšlaitis („vokiškas“, Krüppelwalm) | Frontono briauna su nuolydžiu nuo tam tikro aukščio |
| Mansardinis (laužtas, „olandiškas“, gambrel) | Dvi nuolydžio pakopos kiekvienai briaunai |
| Sudėtiniai (L, T, U, kryžminiai planai) | Skeletas visam kontūrui, sankirtos (slėniai, kraigai) automatiškai |
| Lenktas, skliautinis, kupolas | Atskiras parametrinis generatorius |
| Žalias, eksploatuojamas plokščias | Plokščias + atskira sluoksnių sistema ir parapetai |

Papildomai: karnizų ir vėjalentės išsikisšimas (atskirai šonuose ir frontonuose), karnizo detalė (atviros gegnės, apkalta pakala, dėžutė), stogo sankirtos su sienomis ir aukštesniais tūriais, stoglangiai (frontoniniai, plokšti, šlaitiniai, „vokiški akys“, apvalūs), kaminai ir ventiliacijos išėjimai, stogo langai, sniego gaudyklės, kraigo ir vėjalentės detalės.

### 7.5 Perdangos, grindys ir lubos

- Perdanga = kontūras + sluoksniai + angos (laiptinė, antras šviesos aukštis, kaminas).
- Lubų forma: plokščios, nuožulnios pagal stogą, pakeltos (dvišlaitės), kesoninės, su sijomis, skliautinės, su nužemintomis zonomis (gipso kartono karnizai, LED juostos nišos).
- Grindų lygio skirtumai (laipteliai tarp zonų), podėliai, pakylos.

### 7.6 Laiptai

Parametriniai laiptai: tiesūs, L (su aikštele ar sukamaisiais laipteliais), U, sraigtiniai, kabantys (vienpusiai), ant centrinės sijos (stygos), „žąsies žingsnio“ (alternatyvių pakopų), išorinis prieangis. Laiptų geometrija tikrinama pagal normas (pakopos aukštis ir gylis, 2h+b formulė, laisvas aukštis virš galvos).

### 7.7 Reljefas ir sklypas

- Reljefas: plokščias, nuolydis, aukščių tinklas (DEM) arba iš kontūrų.
- Pastatas įkasamas į reljefą: automatiškai sukuriami cokolio aukščiai, atraminės sienutės, nuogrindos, šlaitai.
- Keliai ir takai sekasi reljefu, su bortais.

### 7.8 Detalumo lygiai (LOD)

| Lygis | Kam | Kas generuojama |
| --- | --- | --- |
| LOD 100 | Sklypo ir masyvo planavimas | Tūriai, stogo forma |
| LOD 200 | Konfigūravimas realiu laiku | Sienos su sluoksniais, angos, supaprastinti langai |
| LOD 300 | Fotorealistiniai kadrai | Profiliuoti rėmai, plytos su sluoksniu (displacement), lentų profiliai, karnizų detalės |
| LOD 350 | IFC eksportas, sąmata | Visi sluoksniai, tvirtinimai kaip kiekiai, ne geometrija |

### 7.9 Determinizmas ir testai

- Ta pati įvestis visada duoda tą pačią geometriją (būtina snapshot testams ir debesų atvaizdavimui).
- Kiekvienam stogų tipui – bent 20 „auksinių“ kontūrų (L, T, U, Z, su erkeriais, su įdubimais) testų rinkinyje.
- Geometrijos klaidų tikrinimas: uždaras tinklelis (manifold), jokių susikertančių paviršių, normalių kryptis.
