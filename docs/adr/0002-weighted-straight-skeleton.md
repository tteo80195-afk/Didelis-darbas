# ADR-0002: Stogai – nuosavas svertinis straight skeleton su nuolydžio profiliais

- Būsena: priimta
- Data: 2026-12-07
- Plano skyrius: 7.4, H.2

## Kontekstas
Reikia bet kokio daugiakampio pagrindo stogų: dvišlaičių, keturšlaičių, pusvalminių, laužtų (mansardinių), su skirtingais šlaitų nuolydžiais ir frontonais. Bibliotekos (pvz., CGAL) neveikia naršyklėje be didelio WASM ir nepalaiko keičiamo nuolydžio pagal aukštį.

## Sprendimas
`packages/geometry/src/roof/skeleton.ts` – bangos fronto simuliacija aukštyje: kiekviena kraštinė turi profilį `[{fromHeight, slopeDeg}]` (90° = vertikalus frontonas). Įvykiai: kraštinės išnykimas, skilimas (split), profilio lūžis. Po kiekvieno žingsnio topologija atstatoma iš pozicijų su tolerancija 1e-4 mm. Rezultatas – trapecijų fragmentai (kraštinė, žingsnis), kurie sujungiami į šlaitus; linijos klasifikuojamos (karnizas, kraigas, briauna, slėnis, vėjalentė, lūžis). Formų išankstiniai nustatymai (`roofEdgeProfiles`) paverčia `RoofSpec` į profilius.

## Alternatyvos
- CGAL straight skeleton per WASM – sunkus, be keičiamo nuolydžio.
- Rankiniai šablonai kiekvienai formai – neveikia L/T/U planams.

## Pasekmės
- 22 kontūrų × formų golden testai su analitiniais patikrinimais (plotas, plokštumos, kraigo aukštis).
- Itin smailūs ar išsigimę kontūrai gali reikalauti tolerancijų derinimo; tokie atvejai pridedami kaip nauji golden testai.
