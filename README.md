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
