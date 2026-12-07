# 16. Medžiagos, tekstūros, spalvos ir gamintojų katalogai

HomeByMe lygio kokybė pirmiausia priklauso nuo medžiagų. Tikslas: **\~2500 aukštos kokybės PBR medžiagų pirmoje versijoje**, kiekviena su variacijomis (spalva, sendinimas), kad iš jų būtų galima sukurti dešimtis tūkstančių reikšmių.

### 16.1 Medžiagos struktūra

```yaml
id: material.brick.handmade-reclaimed-red
version: 2
category: masonry/brick
periodTags: [pre1940, 1940-1959]
regions: [LT, DE, GENERIC]
pbr:
  albedo: textures/brick_reclaimed_red_albedo.ktx2     # 4K, kartojasi be siūlių
  normal: textures/brick_reclaimed_red_normal.ktx2
  roughness: textures/brick_reclaimed_red_rough.ktx2
  ao: textures/brick_reclaimed_red_ao.ktx2
  height: textures/brick_reclaimed_red_height.ktx2     # displacement LOD300
  tileSizeMm: { w: 1000, h: 1000 }
proceduralParams:            # plytų išdėstymas generuojamas procedūriškai
  unit: { w: 250, h: 65, d: 120 }
  colorVariation: 0.35
  edgeWear: 0.6
  mixPalette: [ '#8a3b2a', '#6f2f22', '#a14b33', '#3c2a24' ]
physical:
  densityKgM3: 1800
  lambdaWmK: 0.72
  fireClass: A1
sources: [photo-scan, aruodas-sample-1938-kaunas]
```

### 16.2 Medžiagų gamybos būdai

| Būdas | Kam | Įrankiai |
| --- | --- | --- |
| Procedūrinės medžiagos | Plytos, plytelės, lentos, parketas, trinkelės, čerpės – visa, kas turi pasikartojantį raštą su variacija | Substance 3D Designer grafai arba nuosavas šaderų generatorius (WebGPU), kuris iš PatternSpec + vieneto tekstūrų surenka raštą |
| Fotoskenavimas | Akmenys, senos plytos, mediena, tinkai, žemė, žolė | Fotogrametrija, krypčios šviesos skenavimas, „be siūlių“ apdorojimas |
| Licencijuotos bibliotekos | Greitam startui | Poly Haven ir ambientCG (CC0), komercinės bibliotekos su perpardavimo teisėmis |
| Gamintojų tekstūros | Konkretūs produktai (plytelės, laminatas, klinkeris) | Gamintojų pateikti skenai; tikrinami pagal kokybės standartą |
| AI generavimas | Trūkstamiems variantams ir sendinimui | Tik kaip pagalbinis įrankis, su žmogaus peržiūra |

### 16.3 Kokybės standartas (privalomas kiekvienai medžiagai)

1. Tikras fizinis dydis (mm) – plyta yra 250 mm, ne „koks išėjo“.
2. Kartojasi be matomų siūlių ir be pastebimo pasikartojimo 3 m atstumu (naudojamas anti-tiling / stochastinis sampling).
3. Albedo be šešėlių ir atspindžių; spalvos kalibruotos pagal ColorChecker.
4. Normal ir roughness žemėlapiai patikrinti standartinėje testinėje scenoje (3 apšvietimai).
5. KTX2 (Basis Universal) suspaudimas, 4 LOD lygiai (512 – 4K).
6. Medžiaga turi fizines savybes (lambda, tankis) sąmatai ir energijos skaičiavimui.

### 16.4 Spalvų sistemos

| Sistema | Naudojimas |
| --- | --- |
| RAL Classic (\~216) ir RAL Design | Langai, durys, skarda, stogai, tvoros, radiatoriai |
| NCS (\~1950) | Sienos, tinkai, fasadai (Skandinavija, LT) |
| Gamintojų vėduoklės | Tikkurila, Sadolin, Caparol, Farrow & Ball, Sherwin-Williams, Benjamin Moore, Dulux – licencijuojamos arba aproksimuojamos sRGB |
| Medienos beicai ir lazūros | Atskira sistema: tonas + permatomumas (medienos raštas lieka matomas) |
| Metalai | Anoduotas aliuminis, žalėvis, varis, cinkas, Corten – PBR metalai su patinos parametru |
| Laisva spalva | HEX / RGB su įspėjimu, kad ji nesusieta su produktu |

### 16.5 Gamintojų produktų katalogai

Gamintojo produktas = katalogo klasės egzempliorius su fiksuotomis ar ribotomis reikšmėmis, kaina ir prieinamumu.

| Duomenų šaltinis | Formatas | Kas importuojama |
| --- | --- | --- |
| BMEcat ir ETIM klasifikacija | XML | Produktų savybės, ETIM klasės → mūsų klasės atitikmuo |
| GS1 / gamintojų PIM | CSV / API | Kodai, kainos, prieinamumas |
| IFC produktų tipai (IfcTypeProduct) | IFC | Geometrija ir savybės |
| 3D modeliai | GLB / USDZ / FBX | Durų, langų, šviestuvų, santechnikos, baldų modeliai (su LOD) |
| Kainynai | CSV, API | Vienetinės kainos regionuose |

Gamintojo režimas (B2B): gamintojas įkelia savo katalogą, nustato taisykles (pvz., „šis langas galimas tik su šiomis spalvomis“) ir kainyną, o jo produktai rodomi kaip konkretūs pasirinkimai generinės klasės viduje. Prioritetiniai LT gamintojų tipai: langai ir durys, stogo dangos, trinkelės, tvoros, plytelės, grindų dangos, virtuvės, surenkami namai.
