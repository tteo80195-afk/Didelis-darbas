# ADR-0004: Sudėtiniai stogai ir 3D vaizdo sujungimas pagal medžiagą

- Būsena: priimta
- Data: 2026-12-07
- Plano skyrius: 7.4, 20, 22.4 (1 etapas)

## Kontekstas
1 etapas reikalauja sudėtinių planų stogų (pagrindinis tūris + priestatas, prieangis, kryžminis frontonas) ir 60 FPS peržiūros redaguojant.

## Sprendimas
- **Sudėtiniai stogai** (`roof/composite.ts`): tūriai dengiami atskirai, pradedant aukščiausiu kraigu. Žemesnio tūrio kraštinė, sutampanti su aukštesnio tūrio siena, tampa vertikali. Jei žemesnis kraigas iškyla virš aukštesnio stogo toje linijoje, stogas pratęsiamas į aukštesnįjį, kol pasislepia po juo (slėniai susidaro kaip matoma plokštumų sankirta); kitaip jis baigiasi ties siena.
- **Stogo plokštės** sujungiamos įstrižai (mitre) ties kraigu, briaunomis ir slėniais: bendra viršutinė viršūnė yra visų poslinkio plokštumų sankirtoje.
- **3D vaizdas** (`apps/web/src/scene.ts`): išvestas modelis sujungiamas į keliolika paketų pagal medžiagą (~30 piešimo kvietimų vietoj ~200), pasirinkimas randamas pagal trikampio indeksą, pažymėtas elementas piešiamas papildomu sluoksniu. Geometrijos atlaisvinamos, piešiama tik pasikeitus vaizdui (`frameloop="demand"`).

## Matavimai (2026-12-07)
- `deriveModel`: 4–7 ms archetipui (LT-07/08/16/17).
- Vaizdas: 26–32 piešimo kvietimai, 4,7–7,6 tūkst. trikampių; po 20 atšaukimų/grąžinimų geometrijų skaičius nesikeičia.

## Alternatyvos
- Tikros stogų Boolean sąjungos (manifold-3d) – tikslesni slėniai ir kraigų sankirtos su kiekiais; atidėta LOD 300.
- Instancing – nereikalingas, kol elementų nedaug.

## Pasekmės
- Slėnių ilgiai kiekiams sudėtiniuose stoguose dar neskaičiuojami (tik vieno tūrio stogui).
- Tikras 60 FPS patikrinimas reikalauja GPU; CI tikrina piešimo kvietimų ribą (< 30 paketų) testuose.
