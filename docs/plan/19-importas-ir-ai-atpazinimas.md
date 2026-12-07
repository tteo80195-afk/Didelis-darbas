# 19. Importas ir AI atpažinimas

Importas paverčia skelbimą, nuotraukas, planą ar IFC į tą patį projekto JSON, kurį naudotojas toliau redaguoja. AI niekada nekuria „juodos dėžės“ geometrijos – jis tik užpildo katalogo parametrus, todėl rezultatas visada redaguojamas ir patikrinamas.

### 19.1 Importo šaltiniai

| Šaltinis | Ką ištraukiame | Kaip |
| --- | --- | --- |
| Skelbimo nuoroda (aruodas, Immoscout24, Zillow, Realtor) | Struktūriniai laukai, aprašymas, nuotraukos, planai | Jungtys pagal portalą (tik su portalo leidimu / oficialiu API ar naudotojo naršyklėje per plėtinį); laukai → parametrai pagal atitikmenų lentelę (19.4) |
| Nuotraukos (naudotojo) | Fasado medžiagos, stogo forma ir danga, langai, interjero apdailos | Vaizdo modelis (19.2) |
| Planas (PDF, nuotrauka, DXF) | Sienos, angos, patalpų pavadinimai ir plotai, matmenys | Plano vektorizacija + OCR; naudotojas patvirtina mastelį pagal vieną žinomą matmenį |
| IFC | Visa geometrija ir savybės | web-ifc; IFC klasės → mūsų klasės; medžiagos → artimiausios katalogo medžiagos |
| Kadastras (LT RC, DE ALKIS, US parcel data) | Sklypo ribos, pastatų kontūrai, aukštų sk., metai | Viešos / licencijuotos paslaugos |
| Ortofoto ir LiDAR | Stogo forma, aukštis, medžiai, reljefas | LT georeferencinio pagrindo duomenys, DE Laserscan, US 3DEP |
| Telefono LiDAR / skenavimas | Patalpų geometrija | RoomPlan (iOS) ir panašūs |

### 19.2 Nuotraukų atpažinimo grandinė

1. **Nuotraukos klasifikavimas:** išorė / vidus / planas / žemėlapis / dronas / vizualizacija; patalpos tipas (virtuvė, vonia, svetainė…).
2. **Elementų aptikimas ir segmentavimas:** stogas, fasado zonos, langai, durys, balkonai, tvora; vidaus – grindys, sienos, lubos, virtuvės fasadai, stalviršis, santechnika.
3. **Klasifikavimas į katalogo reikšmes:** kiekvienam segmentui – top-5 katalogo reikšmės su tikimybe (pvz., „metalo čerpių imitacija RAL 8019: 0,71; betoninės čerpės rudos: 0,18“). Pradinis modelis – bendrinis daugiamodalinis modelis (vision-language) su katalogo aprašymais užklausoje; vėliau – apmokytas specializuotas klasifikatorius ant savo duomenų.
4. **Geometrijos įvertinimas:** aukštų skaičius, stogo forma ir nuolydis (iš kelių kampų ir drono), langų išdėstymas fasade, apytiksliai matmenys pagal standartinius objektus (durys 2,1 m, plytos aukštis).
5. **Archetipo parinkimas** (18 sk.) + parametrų užpildymas.
6. **Naudotojo patvirtinimas:** kiekviena AI reikšmė pažymėta „AI“ ženkleliu ir pasitikėjimo lygiu; naudotojas patvirtina ar pakeičia vienu paspaudimu.
7. **Mokymasis:** naudotojo pataisymai (su sutikimu) tampa mokymo duomenimis.

### 19.3 Saugikliai

- Vizualizacijos atpažįstamos ir pažymimos (dalis naujų projektų skelbimų – renderiai).
- Nuotraukos neperpublikuojamos; saugomi tik išgauti parametrai, nebent naudotojas pats įkėlė savo nuotraukas.
- Portalų duomenys naudojami tik pagal jų sąlygas; masiniam duomenų rinkimui reikalinga sutartis ar oficialus duomenų srautas.
- Asmens duomenys (telefonai, vardai skelbimuose) neišsaugomi.

### 19.4 Aruodo laukų atitikmenys

| Aruodo laukas | Konfigūratoriaus parametras |
| --- | --- |
| Plotas, Kambarių sk., Aukštų sk. | Building.totalArea (tikslinis), Space skaičius, Storey skaičius |
| Sklypo plotas | Site.boundary plotas (tikslinis, kai nėra kadastro) |
| Statybos metai, Renovacijos metai | Condition.age, era-defaults taisyklės, renovacijos variantas |
| Pastato tipas: Mūrinis / Blokinis / Medinis / Rąstinis / Karkasinis / Skydinis / Kita | Wall assembly šeima |
| Namo tipas: Gyvenamasis / Sublokuotas / Sodo namas / Sodyba / Namo dalis | Archetipo grupė, sublokuota siena, papildomi pastatai |
| Įrengimas: Įrengtas / Dalinė apdaila / Neįrengtas / Nebaigtas statyti / Pamatai | Condition.completion |
| Šildymas (keli) | Heating.sources\[\] |
| Vanduo | Water.source + aplinkos objektas (šulinys / gręžinys) |
| Energijos klasė | Tikslinė klasė; sluoksnių numatytosios reikšmės parenkamos, kad atitiktų |
| Artimiausias vandens telkinys, atstumas | Site.context.water |
| Aprašymas (tekstas) | Raktinių žodžių ir LLM ištraukimas: terasa, garažas, pirtis, židinys, rekuperacija, grindinis šildymas, trinkelės, tvora, baseinas ir t.t. (2.3 sk.) |
