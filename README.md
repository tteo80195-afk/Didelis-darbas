# Didelis darbas – namo konfigūratorius

Naršyklinis statybų konfigūratorius: namas aprašomas parametrais (projekto JSON), o geometrija, kiekiai ir 3D vaizdas visada išvedami. Pilnas planas – [docs/plan](docs/plan/README.md), taisyklės Claude Code – [CLAUDE.md](CLAUDE.md).

## Paleidimas

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm check      # lint + tipai + katalogas + testai + padengimas
```

Reikia Node 22+ ir pnpm 10.

## Kas jau padaryta (0 etapas + pirmosios 10 užduočių)

| Užduotis | Kur |
| --- | --- |
| Monorepo, TS strict, Vitest, ESLint, CI | šaknis, `.github/workflows/ci.yml` |
| CLAUDE.md, planas skyriais, ADR | `CLAUDE.md`, `docs/plan`, `docs/adr` |
| Projekto schema + JSON Schema + migracijos | `packages/schema` |
| Katalogo YAML validatorius ir kompiliatorius (klaidos su eilute) | `packages/catalog`, `docs/catalog-guide.md` |
| Uniclass / DIN 276 / MasterFormat ir A lygio padengimas | `tools/standards`, `reports/` |
| Katalogo klasės (stogai 8.6, 8.8 ir kt.), medžiagos, sąrankos | `packages/catalog/{classes,materials,assemblies}` |
| Sienų ašys + sluoksniai, L/T/X sankirtos, 50+ golden testų | `packages/geometry/src/wall`, `test/wall.golden.test.ts` |
| Stogų generatorius (svertinis straight skeleton), 22 kontūrai | `packages/geometry/src/roof`, `test/roof.golden.test.ts` |
| Web: 2D planas + 3D + parametrų skydelis | `apps/web` |
| Archetipas LT-08 + snapshot testas | `packages/archetypes` |

## 1 etapas – „Dėžutė su stogu“

| Punktas | Būsena |
| --- | --- |
| Sienos su sluoksniais, L/T/X sankirtos, aukštai, perdangos | ✔ |
| Angos sluoksniuotose sienose, parametriniai langai ir durys (LOD 200) | ✔ |
| Stogai: plokščias, vienšlaitis, dvišlaitis, keturšlaitis, pusvalminis, mansardinis; sudėtiniai planai; karnizai | ✔ (sudėtiniai – `roof/composite.ts`) |
| 2D plano redaktorius + 3D peržiūra + parametrų skydas pasirinkus modelyje | ✔ |
| Projekto saugojimas, versijos, variantai | ✔ (naršyklėje + JSON) |
| Pirmos 100 medžiagų | ✔ (213) |
| Priėmimas: LT-07, LT-08, LT-16, LT-17 iš galerijos | ✔ |
| Priėmimas: 200 geometrijos golden testų | ✔ (204) |
| Priėmimas: 60 FPS | ~30 piešimo kvietimų, < 8 tūkst. trikampių; tikrinti su GPU |

## 2 etapas – „Fasadas ir išorė“ (pradėta)

| Punktas | Būsena |
| --- | --- |
| Fasado zonavimas (9.1): visas, siena, tūris, aukšto ir aukščio juostos, frontonas, aplink angas, daugiakampis; prioritetai; cokolis iki žemės; sandūros (L/Z profilis, lentjuostė, šešėlinė siūlė) | ✔ geometrija, kiekiai, redaktorius |
| Procedūrinės medžiagos su raštais (plytų rišimai, lentos, siūlės, spalvų sklaida) | ✔ 3D vaizde |
| Apvadai (lentos, tinko, plytų, akmens, drožinėti), langinės; vėjalentės, pakalimai | ✔ (ornamentai – vėliau) |
| Langai pilnai (9 komponentai), lauko durys, garažo vartai | ✔ rėmas, stiklas, išdėstymas ir orlaidė, grotelės, žaliuzių dėžė, rankenos, palangės, apvadai, langinės; durų rankena; sekciniai vartai |
| Balkonai, terasos, verandos, prieangiai, turėklai; stoglangiai, kaminai, lietvamzdžiai | ✔ turėklai, kaminai, latakai ir lietvamzdžiai, stoglangiai (anga stogo plokštėje); balkono konsolės – vėliau |
| Būklės sluoksnis išorėje (14.2) | ✔ fasado zonoms (išblukęs, dėmėtas, nusidėvėjęs, pažeistas) |
