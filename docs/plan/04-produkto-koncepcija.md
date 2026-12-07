# 4. Produkto koncepcija

Konfigūratorius turi du veidus ant to paties duomenų modelio: **paprastą** (pasirink, pamatyk) ir **ekspertinį** (kiekvienas sluoksnis ir parametras). Abu redaguoja tą patį projekto failą, todėl naudotojas gali pradėti iš šablono per 2 minutes ir pereiti iki parketo lentos pločio, nekeisdamas įrankio.

### 4.1 Naudotojų tipai

| Naudotojas | Ko nori | Ką jam rodome pirmiausia |
| --- | --- | --- |
| Būsimas statytojas | Suprojektuoti ir pamatyti savo namą, sužinoti kainą | Šablonai, stilių paketai, kainos sąmata |
| Pirkėjas ar renovuotojas | Atkurti esamą (pvz., aruodo) namą ir išbandyti pakeitimus | Importas iš skelbimo ar nuotraukų, „prieš / po“ |
| NT agentas | Sukurti 3D turą parduodamam namui | Greitas modeliavimas iš plano, 3D turas, nuoroda |
| Statybos įmonė ar surenkamų namų gamintojas | Savo produktų linija kaip konfigūruojamas katalogas su kainomis | Gamintojo režimas: savo katalogas, taisyklės, kainynai |
| Architektas ar projektuotojas | Greita koncepcija ir IFC eksportas | Ekspertinis režimas, sluoksniai, IFC, brėžiniai |

### 4.2 Pagrindiniai naudotojo keliai

1. **Iš šablono.** Pasirenkamas archetipas (pvz., „1975 m. silikatinių plytų namas su mansarda“, „2026 m. A++ vieno aukšto namas su šlaitiniu stogu“, „vokiškas Stadtvilla“, „JAV Colonial“) → keičiami matmenys, stogas, fasado zonos → interjeras → aplinka.
2. **Iš skelbimo.** Įklijuojama aruodo (ar Immoscout24, Zillow) nuoroda → sistema ištraukia struktūrinius laukus (plotas, aukštai, metai, pastato tipas, šildymas, įrengimas) ir nuotraukas → AI pasiūlo pradinę konfigūraciją → naudotojas patikslina (19 skyrius).
3. **Iš plano.** Įkeliamas planas (PDF, nuotrauka, DXF) → sienos atpažįstamos ir patvirtinamos → aukščiai, stogas → apdaila.
4. **Iš nulio.** Laisvas braižymas 2D ir 3D vaizde.
5. **Iš IFC.** Profesionalų modelio importas ir „apvilkimas“ katalogo medžiagomis.

### 4.3 Konfigūravimo eiga (paprastas režimas)

Konfigūravimas vyksta šia tvarka, bet į bet kurį žingsnį galima grįžti:

1. Sklypas: dydis, forma, reljefas, orientacija, kaimynai ir gatvė.
2. Namo forma: tūriai (pagrindinis, priestatai, garažas), aukštai, planas.
3. Stogas: forma, nuolydžiai, karnizai, stoglangiai ir frontonai, danga.
4. Fasadas: zonos ir medžiagos, cokolis, dekoras.
5. Angos: langai, lauko durys, garažo vartai.
6. Priestatai: balkonai, terasos, verandos, prieangiai, stoginės.
7. Vidaus planas: patalpos, pertvaros, laiptai.
8. Vidaus apdaila: grindys, sienos, lubos, durys (patalpa po patalpos arba stiliaus paketu).
9. Virtuvė, vonios, įmontuoti baldai.
10. Inžinerija: šildymas, vėdinimas, elektra (matomi įrenginiai).
11. Aplinka: tvora, vartai, keliai, želdiniai, statiniai.
12. Būklė: nauja, prižiūrėta, sena, apleista (globaliai ir pagal zoną).
13. Rezultatas: 3D turas, 4K kadrai, brėžiniai, sąmata, IFC.

### 4.4 Sąsajos principai

- **Pasirink ant modelio.** Spustelėjus bet kurią vietą 3D vaizde atsiveria to elemento parametrų skydas. Spustelėjus dar kartą gilėjama: fasadas → zona → apdailos medžiaga → plytos tipas → siūlės spalva.
- **Kiekvienas parametras rodo vaizdą.** Pasirinkimai rodomi kaip vaizdinės kortelės (miniatiūros iš to paties atvaizdavimo variklio), ne kaip tekstiniai sąrašai.
- **Stiliaus paketai.** Vienu paspaudimu pritaikomas suderintas rinkinys (pvz., „Skandinaviškas“, „Lietuviška sodyba“, „Sovietinis originalas“, „Industrinis loftas“), o paskui keičiami atskiri elementai.
- **Kopijuok ir taikyk.** Medžiagą ar elemento nustatymus galima nukopijuoti ir pritaikyti kitur (kaip „Format Painter“).
- **Prieš / po ir variantai.** Projektas turi variantų šakas (A/B/C), kad renovacijos pasiūlymus būtų galima palyginti su esama būkle.
- **Kaina visada matoma.** Kiekvienas pakeitimas akimirksniu atnaujina orientacinę sąmatą (20 skyrius).
