# ADR-0001: Projektas saugo tik sprendimus, geometrija išvedama

- Būsena: priimta
- Data: 2026-12-07
- Plano skyrius: 5.1, 6.1

## Kontekstas
Konfigūratorius turi palaikyti variantus, migracijas, AI importą ir deterministinius testus. Jei projekte būtų saugomi tinklai ar kiekiai, jie greitai išsiskirtų su parametrais.

## Sprendimas
`Project` JSON (packages/schema) saugo tik parametrus ir katalogo nuorodas su versijomis (`id@version`). `deriveModel(project, catalog)` (packages/geometry) kiekvieną kartą apskaičiuoja sienų sluoksnius, angas, perdangas, stogus ir neto kiekius. Projektas tikrinamas `validateProject` (zod + kryžminiai patikrinimai), versijuojamas `schemaVersion` ir migruojamas `migrateProject`.

## Alternatyvos
- Saugoti BIM/IFC kaip pagrindinį formatą – per sunkus redaguoti ir versijuoti, IFC lieka eksportu.
- Saugoti talpyklą (cache) projekte – atidėta; jei reikės, atskirai nuo projekto.

## Pasekmės
- Geometrijos branduolys turi būti greitas ir deterministinis (golden testai).
- Katalogo klasės ir sąrankos niekada netrinamos (lock failas), kad seni projektai liktų išvedami.
