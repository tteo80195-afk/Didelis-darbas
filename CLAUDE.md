# House Configurator – taisyklės Claude Code

## Tikslas
Statybų konfigūratorius: bet kuris realus LT / DE / US namas turi būti atkuriamas
(žr. docs/plan/01-tikslas-apimtis-ir-sekmes-kriterijai.md). Jokių fantazijų, bet ir jokių „pakaitalų“ vietoj realių sprendimų.

## Architektūros taisyklės
- Projektas = JSON su parametrais. Geometrija, kiekiai ir vaizdas VISADA išvedami, niekada nesaugomi projekte.
- packages/geometry neturi priklausomybės nuo React, Three.js ar naršyklės API (tikrina ESLint).
- Visi ilgiai viduje – milimetrais (number), z ašis – aukštyn. Imperiniai vienetai – tik UI sluoksnyje.
- Katalogo įrašai niekada netrinami, tik `deprecated: true` (tikrina `catalog.lock.json`).
- Kiekviena katalogo klasė turi `sources` (aruodas / din276 / masterformat / uniclass).
- Taisyklės – tik deklaratyvios YAML, joks JS katalogo failuose.

## Darbo eiga
1. Prieš keisdamas kodą perskaityk atitinkamą docs/plan/ skyrių.
2. Kiekvienas PR: testai (vitest), tipai (tsc --noEmit), lint, katalogo validacija.
3. Geometrijos pakeitimai – atnaujink golden testus tik tada, kai pakeitimas tyčinis; aprašyk PR.
4. Naujas katalogo įrašas – su bent vienu šaltiniu ir laikotarpio žyma.
5. Paleisk `pnpm coverage:standards` po katalogo pakeitimų.

## Komandos
- pnpm dev              # web lokaliai (http://localhost:5173)
- pnpm test             # visi testai
- pnpm typecheck        # tsc visuose paketuose
- pnpm lint             # eslint
- pnpm catalog:build    # YAML -> JSON + validacija (dist/catalog.json)
- pnpm catalog:validate # tik validacija, be išvesties
- pnpm schema:json      # perrašyti packages/schema/json/project.v1.schema.json
- pnpm coverage         # padengimo testai A lygis (tools/standards)
- pnpm golden:update    # atnaujinti geometrijos ir archetipų snapshot'us (tik tyčia)

## Kalba
UI tekstai – i18n raktai (lt, en, de). Kodo komentarai ir commit'ai – angliškai.

## Repozitorijos žemėlapis
- `packages/schema` – projekto JSON tipai (zod) + JSON Schema + migracijos (plan 6.4).
- `packages/rules-engine` – saugi išraiškų kalba ir taisyklių vertinimas (plan 17).
- `packages/catalog` – YAML katalogas, kompiliatorius, validatorius; formatas aprašytas `docs/catalog-guide.md`.
  Naršyklėje importuok `@hc/catalog/browser` (be `node:fs`).
- `packages/geometry` – sienų sluoksniai ir sankirtos, angos, perdangos, stogai (svertinis straight skeleton), tinklai, išvestas modelis.
- `packages/archetypes` – archetipų generatoriai (LT-07, LT-08, LT-16, LT-17, bendri `helpers.ts`) + patikrintas JSON `data/*.json`.
- `tools/standards` – Uniclass / DIN 276 / MasterFormat sąrašai ir A lygio padengimo ataskaita (`reports/`).
- `apps/web` – React + R3F: 2D plano redaktorius (`editing.ts` – grynos operacijos), 3D vaizdas (`scene.ts` – paketai pagal medžiagą), parametrų skydelis, archetipų galerija, variantai ir versijos; katalogas kompiliuojamas Vite įskiepiu (`virtual:catalog`).
- `docs/adr` – architektūriniai sprendimai.

## Pastabos
- Paketai vartojami kaip TS šaltinis (`main: src/index.ts`), importai su `.ts` plėtiniu; tik „ištrinama“ TS sintaksė (`erasableSyntaxOnly`), kad Node galėtų vykdyti tiesiogiai.
- Golden failai: `packages/geometry/test/golden/*.json`, `packages/archetypes/test/__snapshots__/*.json`. CI (`CI=1`) neleidžia jų kurti automatiškai.
