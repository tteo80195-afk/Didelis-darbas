# 22. Įgyvendinimas su Claude Code

Šis skyrius – darbo instrukcija Claude Code. Darbas skaidomas į 8 etapus, kiekvienas baigiasi veikiančiu produktu ir padengimo testu. Etapai eina nuosekliai, bet katalogo pildymas (YAML + medžiagos) vyksta lygiagrečiai nuo 1 etapo.

### 22.1 Technologijų rinkinys

| Sritis | Pasirinkimas | Kodėl |
| --- | --- | --- |
| Kalba | TypeScript (strict) visur; Python tik ML ir duomenų skriptams | Vienas tipų modelis klientui ir serveriui |
| Monorepo | pnpm workspaces + Turborepo | Paketai su aiškiomis ribomis |
| Frontend | React 19 + Vite, Zustand (būsena), TanStack Query, Radix UI + Tailwind | Greitas, paprastas, gerų komponentų |
| 3D | Three.js (WebGPU renderer, WebGL2 atsarginis), @react-three/fiber, drei | Brandus ekosistema |
| Geometrija | manifold-3d (WASM), clipper2-wasm, earcut, nuosavas straight skeleton | Patikimos Boolean ir poligonų operacijos |
| BIM | web-ifc, @thatopen/components | IFC importas / eksportas |
| Backend | Node.js (Fastify) + tRPC arba REST su OpenAPI, PostgreSQL + PostGIS, Redis, S3 suderinamas saugojimas | Patikrinti sprendimai, geo duomenys |
| Katalogas | YAML šaltiniai repo → JSON Schema validacija → kompiliuojamas JSON + CDN | Žmonės ir Claude Code redaguoja tekstą |
| Renderiai | Blender Cycles (headless) GPU darbuotojai eilėje (BullMQ) | Fotorealizmas |
| ML | Python, PyTorch; vision-language modelis per API pradiniam atpažinimui | Greitas startas, vėliau savas modelis |
| Testai | Vitest, Playwright (E2E ir vaizdo regresija), snapshot geometrijai | Determinizmas |
| CI | GitHub Actions: lint, tipai, testai, katalogo validacija, padengimo A lygis, vaizdo regresija | Kokybės vartai |

### 22.2 Repozitorijos struktūra

```
house-configurator/
├─ CLAUDE.md                     # taisyklės Claude Code (22.3)
├─ docs/
│  ├─ plan/                      # šis planas (eksportas į Markdown), skyriai atskirais failais
│  ├─ adr/                       # architektūriniai sprendimai (ADR-0001 ...)
│  └─ catalog-guide.md           # kaip pridėti klasę, savybę, medžiagą, taisyklę
├─ packages/
│  ├─ schema/                    # TypeScript tipai + JSON Schema (6 sk.)
│  ├─ catalog/                   # YAML katalogas + kompiliatorius + validatorius
│  │  ├─ classes/                 # site/, foundation/, wall/, roof/, facade/, window/ ...
│  │  ├─ materials/               # PBR medžiagų aprašai (tekstūros – assets saugykloje)
│  │  ├─ assemblies/              # sluoksnių rinkiniai
│  │  ├─ patterns/                # plytų, parketo, plytelių, trinkelių raštai
│  │  ├─ rules/                   # taisyklės + jų testai
│  │  ├─ regions/                 # LT.yaml, DE.yaml, US.yaml
│  │  └─ archetypes/              # šablonų projektų JSON
│  ├─ geometry/                  # geometrijos branduolys (7 sk.), be UI priklausomybių
│  ├─ rules-engine/              # taisyklių interpretatorius (17 sk.)
│  ├─ quantities/                # kiekiai, sąmata, energija (20 sk.)
│  ├─ ifc/                       # IFC importas / eksportas
│  ├─ renderer/                  # Three.js scenos sudarymas, medžiagų šaderiai
│  └─ importers/                 # skelbimų, planų, nuotraukų importas (19 sk.)
├─ apps/
│  ├─ web/                       # konfigūratoriaus UI
│  ├─ api/                       # backend
│  ├─ render-worker/             # Blender / path tracing darbuotojas
│  └─ admin/                     # katalogo ir gamintojų administravimas
├─ tools/
│  ├─ coverage/                  # padengimo testas (21 sk.)
│  ├─ standards/                 # Uniclass, DIN 276, MasterFormat sąrašai
│  └─ material-pipeline/         # tekstūrų apdorojimas, KTX2, LOD
└─ tests/
   ├─ golden/                    # geometrijos „auksiniai“ pavyzdžiai
   └─ visual/                    # vaizdo regresijos kadrai
```

### 22.3 CLAUDE.md turinys (įdėti į repo šaknį)

```markdown
# House Configurator – taisyklės Claude Code

## Tikslas
Statybų konfigūratorius: bet kuris realus LT / DE / US namas turi būti atkuriamas
(žr. docs/plan/01-tikslas.md). Jokių fantazijų, bet ir jokių „pakaitalų“ vietoj realų sprendimų.

## Architektūros taisyklės
- Projektas = JSON su parametrais. Geometrija, kiekiai ir vaizdas VISADA išvedami, niekada nesaugomi projekte.
- packages/geometry neturi priklausomybės nuo React, Three.js ar naršyklės API.
- Visi ilgiai viduje – milimetrais (number). Imperiniai vienetai – tik UI sluoksnyje.
- Katalogo įrašai niekada netrinami, tik `deprecated: true`.
- Kiekviena katalogo klasė turi `sources` (aruodas / din276 / masterformat / uniclass).
- Taisyklės – tik deklaratyvios YAML, joks JS katalogo failuose.

## Darbo eiga
1. Prieš keisdamas kodą perskaityk atitinkamą docs/plan/ skyrių.
2. Kiekvienas PR: testai (vitest), tipai (tsc --noEmit), lint, katalogo validacija.
3. Geometrijos pakeitimai – atnaujink golden testus tik tada, kai pakeitimas tyčinis; aprašyk PR.
4. Naujas katalogo įrašas – su bent vienu šaltiniu ir laikotarpio žyma.
5. Paleisk `pnpm coverage:standards` po katalogo pakeitimų.

## Komandos
- pnpm dev            # web + api lokaliai
- pnpm test           # visi testai
- pnpm catalog:build  # YAML -> JSON + validacija
- pnpm coverage       # padengimo testai A lygis
- pnpm golden:update  # atnaujinti geometrijos snapshot'us (tik tyčia)

## Kalba
UI tekstai – i18n raktai (lt, en, de). Kodo komentarai ir commit'ai – angliškai.
```

### 22.4 Etapai

#### 0 etapas – Pamatas (2 savaitės)

- [ ] Monorepo, CI, lint, tipai, testai, CLAUDE.md, ADR šablonas.
- [ ] `packages/schema`: 6.4 sk. tipai + JSON Schema generavimas + versijavimas.
- [ ] `packages/catalog`: YAML formatas, kompiliatorius, validatorius, pirmos 20 klasių.
- [ ] `tools/standards`: Uniclass CSV, DIN 276 ir MasterFormat skyrių sąrašai; A lygio padengimo ataskaita.

* **Priėmimas:** `pnpm catalog:build` ir `pnpm coverage` veikia CI; ataskaita rodo trūkstamus standartų kodus.

#### 1 etapas – Dėžutė su stogu (6 savaitės)

- [ ] Sienos su sluoksniais, L / T / X sankirtos, aukštai, perdangos.
- [ ] Angos sluoksniuotose sienose (7.3), parametriniai langai ir durys (LOD 200).
- [ ] Stogų generatorius (straight skeleton): plokščias, vienšlaitis, dvišlaitis, keturšlaitis, pusiau keturšlaitis, mansardinis; sudėtiniai planai; karnizai.
- [ ] 2D plano redaktorius + 3D peržiūra; pasirink-ant-modelio parametrų skydas.
- [ ] Projekto saugojimas, versijos, variantai.
- [ ] Pirmos 100 medžiagų (plytos, tinkai, lentos, čerpės, skarda, šiferis).

* **Priėmimas:** archetipai LT-07, LT-08, LT-16, LT-17 sukuriami < 10 min; 60 FPS; 200 geometrijos golden testų žali.

#### 2 etapas – Fasadas ir išorė (6 savaitės)

- [ ] Fasado zonavimas (9.1) su visų tipų zonomis ir sandūromis.
- [ ] Procedūrinės medžiagos su PatternSpec: plytų rišimai, lentų profiliai, siūlės, spalvų mišiniai.
- [ ] Apvadai, langinės, drožinėti ornamentai (SVG → išspaudimas), karnizai, cokolis.
- [ ] Langai pilnai (9.4): visi 9 komponentai; lauko durys, garažo vartai.
- [ ] Balkonai, terasos, verandos, prieangiai, turėklai; stoglangiai, kaminai, lietvamzdžiai.
- [ ] Būklės sluoksnis išorėje (14.2).

* **Priėmimas:** B lygio padengimo testas 300 aruodo namų išorės nuotraukų ≥ 95 % NP.

#### 3 etapas – Vidus (6 savaitės)

- [ ] Patalpos, pertvaros, sienų / grindų / lubų apdaila su zonomis.
- [ ] Grindų raštai (parketas, plytelės), grindjuostės, perėjimai.
- [ ] Vidaus durys, laiptai, lubų formos ir sijos.
- [ ] Virtuvės modulinė sistema, vonios, pirtis, įmontuoti baldai, židiniai ir krosnys.
- [ ] Bazinis baldų rinkinys (14.1) ir stiliaus paketai.

* **Priėmimas:** B lygio testas 300 namų vidaus nuotraukų ≥ 95 % NP.

#### 4 etapas – Aplinka ir inžinerija (5 savaitės)

- [ ] Sklypas, reljefas, kontekstas; tvoros, vartai, keliai, želdiniai, vanduo, pagalbiniai pastatai.
- [ ] Inžinerijos sistemos ir matomi įrenginiai; elektros taškai; AEI.
- [ ] Kiekiai, sąmata (LT, DIN 276, MasterFormat), energinis vertinimas.

* **Priėmimas:** C lygio testas 50 LT namų ≥ 4 balai vidutiniškai; sąmata sugeneruojama visiems archetipams.

#### 5 etapas – Fotorealizmas ir išvestys (4 savaitės)

- [ ] USD / glTF scenos eksportas; Blender Cycles darbuotojai; 4K kadrai, panoramos, video.
- [ ] Brėžiniai (PDF, SVG, DXF), IFC eksportas su klasifikacijomis.
- [ ] 2500 medžiagų bibliotekos užbaigimas pagal 16.3 standartą.

* **Priėmimas:** akla 20 kadrų palyginimo su HomeByMe apžvalga – ne blogiau 4/5.

#### 6 etapas – Importas ir AI (6 savaitės)

- [ ] Skelbimų importas (leidžiamais būdais), plano vektorizacija, IFC importas.
- [ ] Nuotraukų atpažinimo grandinė (19.2) su „AI“ ženkleliais ir patvirtinimu.

* **Priėmimas:** iš 10 nuotraukų skelbimo per 5 min gaunama konfigūracija su ≥ 80 % teisingų pagrindinių parametrų (stogas, fasadas, langai, aukštai).

#### 7 etapas – DE ir US paketai (6 savaitės)

- [ ] Regioninių įrašų, archetipų, normų ir kainų bazės.
- [ ] Imperiniai vienetai UI, IRC ir DIN taisyklės.

* **Priėmimas:** B lygio testas 200 DE ir 200 US namų ≥ 95 % NP.

#### 8 etapas – Gamintojai ir B2B (4 savaitės)

- [ ] Gamintojo režimas: katalogo įkėlimas (BMEcat / ETIM / CSV), taisyklės, kainynai.
- [ ] Administravimo aplinka, analitika.

* **Priėmimas:** vienas langų ir vienas trinkelių gamintojas įkelia katalogą be programuotojo pagalbos.

### 22.5 Kaip dirbti su Claude Code kasdien

1. **Viena užduotis – viena šaka – vienas PR.** Užduotis formuluojama su nuoroda į plano skyrių ir priėmimo kriterijais.
2. **Planavimas prieš kodą.** Didesnėms užduotims Claude Code pirmiausia parašo trumpą planą (ADR ar PR aprašymą), tada kodą.
3. **Katalogo darbai – partijomis.** Pvz., „pridek 40 stogo dangos medžiagų iš 8.8 lentelės“: Claude Code sukuria YAML įrašus, šaltinius, testus; žmogus patikrina tekstūras.
4. **Subagentai** – lygiagrečiai nepriklausomoms dalims (pvz., viena šaka stogams, kita fasadams), kiekvienas su savo git worktree.
5. **Padengimo ataskaita – darbų šaltinis.** Trūkumai iš 21.3 automatiškai tampa GitHub issues su žyma `catalog-gap`.
6. **Vaizdo regresija.** Kiekvienas renderio ar medžiagų pakeitimas lyginamas su etaloniniais kadrais (Playwright screenshots).

### 22.6 Pirmosios 10 užduočių Claude Code

1. Sukurk monorepo su 22.2 struktūra, pnpm, Turborepo, TypeScript strict, Vitest, ESLint, CI.
2. Įdėk CLAUDE.md iš 22.3 ir docs/plan/ iš šio dokumento (Markdown eksportas, skyriai atskirais failais).
3. Įgyvendink `packages/schema` pagal 6.4 su JSON Schema generavimu ir 30 testų.
4. Įgyvendink katalogo YAML formato validatorių ir kompiliatorių (6.6 pavyzdys), su klaidų pranešimais eilutės tikslumu.
5. Sukurk `tools/standards` su Uniclass Ss / Pr CSV importu ir A lygio padengimo ataskaita.
6. Perkelk 8–14 skyrių lenteles į YAML klases (pirmoji partija: 8.6 ir 8.8 – stogai).
7. Įgyvendink sienos ašies ir sluoksnių geometriją su L / T sankirtomis ir 40 golden testų.
8. Įgyvendink straight skeleton stogų generatorių su skirtingais nuolydžiais ir 20 golden kontūrų.
9. Sukurk minimalų web: 2D planas + 3D vaizdas + parametrų skydas vienam elementui.
10. Sukurk pirmą archetipą LT-08 kaip projekto JSON ir jo snapshot testą.
