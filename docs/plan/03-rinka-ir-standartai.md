# 3. Rinka ir standartai

Nė vienas esamas įrankis nesujungia trijų dalykų: vartotojiško paprastumo (HomeByMe lygio), statybinio tikslumo (Revit ar Archicad lygio) ir regioninio katalogo, kuris padengtų tikrus senus ir naujus namus. Tai ir yra šio projekto vieta rinkoje. Duomenų karkasu imami atviri standartai, kad katalogas nebūtų išgalvotas nuo nulio ir būtų galima eksportuoti į profesionalius įrankius.

### 3.1 Konkurentai ir ką iš jų perimti

| Įrankis | Stiprybė | Silpnybė mūsų tikslui | Ką perimame |
| --- | --- | --- | --- |
| [HomeByMe](https://apps.apple.com/app/id1465715066) (Dassault Systèmes) | Daugiau nei 30 000 prekės ženklų produktų katalogas, HD/4K atvaizdai, LiDAR skenavimas | Interjeras; konstrukcijos, stogai, fasadai ir aplinka – minimalūs | Realių produktų katalogas, 4K atvaizdai, paprasta 2D→3D eiga |
| Homestyler, Coohom | Didelės baldų bibliotekos, greitas debesų atvaizdavimas | Tas pats – interjero fokusas | Debesų atvaizdavimo konvejeris, šablonų galerija |
| Planner 5D, Sweet Home 3D | Paprastumas, nemokamumas | Žemas realizmas, mažai statybinių parametrų | Įvedimo paprastumas pradedantiesiems |
| Chief Architect / Home Designer | JAV gyvenamųjų namų statyba: karkasas, stogai, sąmatos | Sudėtingas, desktop, JAV orientuotas, vidutinis realizmas | Automatinis stogų generavimas, sienų tipai, medžiagų sąrašas |
| Revit, Archicad | Pilnas BIM, sluoksniuotos sienos, IFC | Profesionalams, ne vartotojams, brangu | Sienų/perdangų sluoksnių modelis, šeimos ir tipai |
| Gamintojų konfigūratoriai (langų, durų, Fertighaus firmų) | Gilūs vieno produkto parametrai | Tik vienas produktas ar viena firma | Parametrų gylis (pvz., lango rėmo spalva atskirai iš vidaus ir lauko) |

### 3.2 Standartai, kuriais remiamės

- **IFC (Industry Foundation Classes).** Atviras BIM duomenų standartas, dabartinė versija – [ISO 16739-1:2024](https://www.iso.org/standard/84123.html) (IFC 4.3). Iš jo imame erdvinę hierarchiją (sklypas → pastatas → aukštas → patalpa), elementų klases (IfcWall, IfcSlab, IfcRoof, IfcWindow, IfcDoor, IfcStair, IfcRailing, IfcCovering, IfcFooting…) ir medžiagų sluoksnių sąvoką. Kiekvienas mūsų elementas turi IFC klasę, todėl eksportas į IFC yra natūralus. [Bendrųjų pastato elementų schema](https://ifc43-docs.standards.buildingsmart.org/IFC/RELEASE/IFC4x3/HTML/ifcsharedbldgelements/content.html).
- **DIN 276 (Vokietija).** Statybos kaštų grupės, galiojanti redakcija – DIN 276:2018-12 su aštuoniomis pagrindinėmis grupėmis (100 Sklypas … 800 Finansavimas) ir trimis lygiais, pvz., KG 300 → KG 330 Išorinės sienos → KG 331 Laikančios išorinės sienos ([Baunetz Wissen](https://www.baunetzwissen.de/controlling-und-management/fachwissen/kosten-und-vertraege/din-276--kosten-im-bauwesen-8441183), [WEKA](https://www.weka.de/architekten-ingenieure/synopse-zum-normentwurf-din-276-dl/)). Mums tai – patikrinimo sąrašas: kiekviena KG 300, 400 ir 500 trečio lygio grupė turi turėti atitikmenį kataloge, o sąmata DE rinkai generuojama pagal DIN 276.
- **CSI MasterFormat (JAV).** 50 skyrių struktūra, naujausia – [MasterFormat 2026](https://www.csiresources.org/standards/masterformat2026). Naudojama JAV sąmatoms ir patikrai (pvz., 07 Thermal and Moisture Protection, 08 Openings, 09 Finishes, 32 Exterior Improvements).
- **Uniclass 2015 (JK, ISO 12006-2).** Lentelės Ss (sistemos), Pr (produktai), EF (elementai/funkcijos), SL (patalpos). Jos turi mašininio skaitymo CSV versiją ([buildig/uniclass-2015](https://github.com/buildig/uniclass-2015)), todėl ją naudojame kaip **automatinio pilnumo testą**: skriptas peržiūri visas gyvenamiesiems namams aktualias Ss ir Pr klases ir parodo, kurių neturi mūsų katalogas.
- **bSDD (buildingSMART Data Dictionary).** Savybių ir klasifikacijų žodynas; naudojamas savybių pavadinimams suvienodinti.
- **Lietuvos normos.** Statybos techniniai reglamentai (STR), energinio naudingumo klasės (aruode matyti A++ … G), sklypo naudojimo reikalavimai. Taisyklių variklis (17 skyrius) leidžia įjungti LT, DE ar US normų rinkinį.

### 3.3 Atviro kodo pagrindas

- **That Open Engine** (buvęs IFC.js): [web-ifc](https://github.com/ThatOpen/engine_web-ifc) – IFC skaitymas ir rašymas naršyklėje per WebAssembly; [@thatopen/components](https://github.com/ThatOpen/engine_components) – BIM įrankiai ant Three.js (matmenys, pjūviai, aukštų planai, DXF eksportas); [Fragments](https://github.com/ThatOpen/engine_fragment/wiki) – kompaktiškas formatas dideliems modeliams. Juos naudojame IFC importui ir eksportui, o savo geometrijos branduolį rašome patys (7 skyrius), nes parametriniam konfigūravimui reikia kitokio modelio nei IFC peržiūrai.
- **Three.js + WebGPU** – realaus laiko atvaizdavimas; **path tracing** (pvz., three-gpu-pathtracer) – fotorealistiniams 4K kadrams.

### 3.4 Kodėl tai svarbu DE ir US rinkoms

- **Vokietijoje** 2025 m. surenkami (Fertighaus) namai sudarė rekordinius 26,5 % visų leidimų vienbučiams ir dvibučiams namams ([fertighaus.de](https://www.fertighaus.de/ratgeber/news/fertighausanteil-rund-27-prozent/)). Tai reiškia: medinio karkaso sienų sluoksniai ir surenkamų namų gamintojų katalogai yra privalomi DE paketui.
- **JAV** 2025 m. pradėtų statyti namų pagrindinė fasado medžiaga: vinilinė dailylentė 27,7 %, tinkas (stucco) 24,1 %, fibrocemento dailylentė 22,6 %, plyta 16,8 %, mediena 5,9 % ([NAHB Eye on Housing](https://eyeonhousing.org/2026/07/exterior-material-trends-in-single-family-homes/)). Beveik trys ketvirtadaliai naujų namų statomi ant plokštės pamatų ([NAHB](https://eyeonhousing.org/tag/soc/)). Šios penkios fasado medžiagos ir plokštės / rūsio / crawl space pamatai yra US paketo minimumas.
