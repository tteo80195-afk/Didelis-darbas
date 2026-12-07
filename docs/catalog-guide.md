# Catalog guide

The catalog (`packages/catalog`) is the single source of every choice a user can make.
It is YAML, reviewed through pull requests and compiled to `dist/catalog.json` by `pnpm catalog:build`.
The compiler validates everything and reports errors as `file:line:col: error: message`.

## Golden rules

1. **Never delete.** Mark an entry `deprecated: true` (optionally `replacedBy:`). `catalog.lock.json`
   remembers every id and version; the build fails if one disappears or its version goes down.
2. **Every class cites sources.** At least one of `aruodas`, `din276:<KG>`, `masterformat:<NN NN NN>`,
   `uniclass:<code>`. Optional extras: `ifc:<Class>`, `plan:<section>`, `nahb`, `irc`, `str`.
   Uniclass codes must exist in `tools/standards/data/uniclass/*.csv` (checked by `pnpm coverage`).
3. **Every entry has period tags** (`periods`): `pre1940`, `1940-1959`, `1960-1992`, `1993-2009`, `2010+` or `all`.
4. **Rules are declarative.** Expressions use the safe language of `@hc/rules-engine`; no JavaScript.
5. **Real things only.** If it exists on a real LT / DE / US house it belongs here; fantasies do not.

## Directory layout

```
packages/catalog/
  classes/<domain>/<id>.yaml   one class per file (several allowed with ---)
  materials/*.yaml             `materials:` list
  assemblies/*.yaml            `assemblies:` list (layer sets)
  patterns/*.yaml              `patterns:` list (brick bonds, parquet, tiles, pavers)
  rules/*.yaml                 `rules:` list; rules/*.test.yaml holds their tests
  regions/LT.yaml DE.yaml US.yaml
  archetypes/*.yaml            archetype metadata (projects live in packages/archetypes)
```

## Class

```yaml
id: roof.covering.steel-tile        # lowercase, dotted: domain.element.component[.variant]
version: 1                          # bump when props change meaning; never decrease
level: component                    # system | element | component | property | variant
parentClass: roof.covering          # must exist
ifc: IfcCovering/ROOFING
label: { lt: Metalo čerpių imitacija, en: Steel tile sheet, de: Stahlpfanne }
priority: P0                        # plan 1.2
periods: [1993-2009, 2010+]
regions: [LT]                       # omit = all regions
props:
  profile:
    type: enum
    values:
      - classic
      - { id: modular, periods: [2010+] }        # object form: id, label, periods, regions, material, sources, deprecated
    default: classic
    regionDefaults: { LT: classic }
  waveStep: { type: mm, min: 300, max: 400, default: 350 }
  color: { type: color, default: RAL8017, systems: [RAL] }
  coating: { type: enum, values: [polyester, matt-polyester, pural], default: polyester, visibleIf: "profile != 'modular'" }
rules:
  - when: "profile == 'modular'"
    set: { coating: [matt-polyester, pural] }     # allowedIf short form (plan 6.6)
sources: [aruodas, din276:363, masterformat:07 41 00, uniclass:Pr_25_71_51]
planSection: "8.8"
```

Prop types: `enum` (values, default, multi), `mm` / `deg` / `int` / `number` (min, max, default, step),
`bool`, `color` (default code such as `RAL7016`, systems), `material` (category, default material id),
`ref` (classPrefix — the value is a class id under that prefix), `string`.
Every prop may have `label`, `visibleIf`, `regionDefaults`, `periodDefaults`, `unit`, `deprecated`.

## Material

```yaml
materials:
  - id: material.brick.silicate-white
    version: 1
    label: { lt: Silikatinė plyta, balta, en: Sand-lime brick, white }
    category: masonry/brick
    periods: [1960-1992]
    regions: [LT, DE]
    pbr: { baseColor: "#e4e1d8", roughness: 0.85, metalness: 0 }   # textures (albedo/normal/...) come later
    proceduralParams: { pattern: pattern.brick.stretcher, unit: { w: 250, h: 65, d: 120 }, jointMm: 10, jointColor: "#bdb8ac", mixPalette: ["#e8e5dc", "#dcd8cc"] }
    physical: { densityKgM3: 1800, lambdaWmK: 0.87, fireClass: A1, unit: m3, wastePct: 5 }
    sources: [aruodas]
```

Physical values (density, λ) must be realistic: they drive quantities and U-values.

## Assembly (layer set)

Layers are listed **from outside to inside** (walls) or **from top to bottom** (floors, roofs).
Exactly zero or one layer is `isCore`; it is the layer the wall axis refers to.

```yaml
assemblies:
  - id: assembly.wall.silicate-brick-510
    version: 1
    label: { lt: ..., en: ... }
    appliesTo: [wall-ext]
    system: wall.system
    periods: [1960-1992]
    layers:
      - { role: structure, material: material.brick.silicate-white, thickness: 510, isCore: true }
      - { role: finish-int, material: material.render.lime-plaster, thickness: 20 }
    sources: [aruodas, din276:331]
```

## Rules and rule tests (plan 17)

```yaml
# rules/roof.yaml
rules:
  - id: roof.thatch.min-pitch
    scope: roof
    kind: codeCheck
    when: "startsWith(covering, 'roof.covering.thatch')"
    assert: "slopeDeg >= 40"
    severity: warning              # rules never block; old houses must stay reproducible
    message: { lt: "...", en: "..." }
```

Every rule in `rules/` needs tests in a sibling `*.test.yaml`: assert rules need at least one
passing and one failing case; derive / defaults rules at least one case.

Expression language: `== != < <= > >= + - * / %`, `and or not`, `x in [a, b]`, `x not in [...]`,
`x between 1960 and 1992`, member access `building.yearBuilt`, functions
`min max abs round floor ceil sqrt tan atan len exists startsWith coalesce`.
Inside a list a bare word is a string literal (`[pvc, wood-alu]`). Write subtraction with spaces
(`a - b`): `wood-alu` is one identifier.

## Commands

```
pnpm catalog:build      # validate + compile to dist/catalog.json, append new ids to the lock
pnpm catalog:validate   # validate only
pnpm coverage           # level A standards coverage report -> tools/standards/reports/coverage-a.md
```
