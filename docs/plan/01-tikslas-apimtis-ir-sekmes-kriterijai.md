# 1. Tikslas, apimtis ir sėkmės kriterijai

Tikslas – sukurti **visų statybų konfigūratorių**: naršyklėje veikiančią sistemą, kurioje namas aprašomas kaip skaitmeninis dvynys nuo grunto iki rozetės dangtelio, o kiekvienas matomas ar statybinis sprendimas yra atskiras pasirinkimas. Interjero konfigūratoriai (HomeByMe, Homestyler, Planner 5D) jau sprendžia baldus ir apdailą; šio projekto skirtumas – jis sprendžia ir **pačią statybą**: pamatus, sienų sluoksnius, stogo konstrukciją, fasadą, inžineriją ir sklypą.

### 1.1 Pagrindinis principas: viskas, kas realu, turi būti atkuriama

Auksinė taisyklė, pagal kurią vertinamas kiekvienas katalogo skyrius:

> Jei Lietuvoje (ir tipiniame Vokietijos ar JAV name) galima pamatyti realų sprendimą, konfigūratorius privalo leisti jį atkurti. Nerealios fantazijos (auksinės plytos, stiklinis stogas ant rąstinio namo be konstrukcijos) nereikalingos.

Praktinės pasekmės:

- **Zonavimas visur.** Fasadas, grindys, sienos ir lubos niekada nėra „viena medžiaga“. Bet kuri plokštuma dalijama į zonas (aukštas, juosta, laisvas daugiakampis, elementas), o kiekviena zona turi savo medžiagą. Taip pasiekiamas pusiau medinis, pusiau tinkuotas fasadas, cokolis iš akmens, frontonas iš lentų, dekoratyvinės juostos.
- **Senos ir naujos medžiagos lygiavertės.** Senovinės rankų darbo plytos, perdirbtos plytos, sovietinės silikatinės plytos, asbestinis banguotas šiferis, skiedrų ar šiaudų stogas, dažytos lentos su nusilupusiais dažais – tai pirmos klasės katalogo įrašai, ne „egzotika“.
- **Būklė yra parametras.** Tas pats fasadas gali būti naujas, pasenęs, apaugęs samanomis, su dėmėmis. Be to neatkursime pusės aruodo namų.
- **Sluoksniai, ne paviršiai.** Siena yra sluoksnių rinkinys (konstrukcija → šiltinimas → vėjo izoliacija → apdaila), todėl matomas paviršius ir statybinis sprendimas visada sutampa.

### 1.2 Apimtis ir prioritetai

| Sritis | Prioritetas | Detalumo lygis |
| --- | --- | --- |
| Išorė: forma, stogas, fasadas, langai, durys, balkonai, terasos | P0 (aukščiausias) | Iki komponento ir apdailos (rėmo profilis, siūlės tipas, lentos profilis) |
| Vidus: sienos, grindys, lubos, durys, laiptai, virtuvė, vonios, įmontuoti baldai | P0 | Iki dangos rašto, plytelių išdėstymo, rankenos |
| Konstrukcijos ir sluoksniai: pamatai, sienos, perdangos, stogo konstrukcija | P1 | Sluoksnių storis ir medžiaga |
| Inžinerija: šildymas, vėdinimas, vanduo, elektra, išmanus namas, AEI | P1 | Matomi įrenginiai visada; trasos – supaprastintos |
| Aplinka: sklypas, reljefas, tvoros, keliai, želdiniai, statiniai | P1 | Iki tvoros tipo, trinkelių rašto, augalo rūšies |
| Kilnojami baldai ir dekoras | P2 | Integracija su esamais katalogais, ne nuosavas modeliavimas |

### 1.3 Ką reiškia „99 %“ ir kaip tai matuoti

„Atkartoti namą“ apibrėžiama matuojamai, kad Claude Code galėtų tai testuoti:

1. **Elementų padengimas (EP).** Kiekvienam testiniam namui išvardijami matomi elementai (pvz., 120–300 elementų: stogo danga, kraigas, lietvamzdžiai, kiekvienas langas, palangės, cokolis, tvora…). EP = elementų, kuriuos galima sukonfigūruoti be „artimiausio pakaitalo“, dalis.
2. **Namo padengimas (NP).** Namas laikomas atkurtu, jei EP ≥ 98 % ir nėra nė vieno „kritinio“ trūkumo (stogo forma, fasado medžiaga, langų tipas, aukštų skaičius, pagrindinė grindų danga).
3. **Tikslas:** NP ≥ 99 % atsitiktinėje 1000 aruodo namų imtyje ir NP ≥ 95 % atsitiktinėje 200 Vokietijos ir 200 JAV namų imtyje (pirmame leidime), vėliau ≥ 99 %.
4. **Vizualinis panašumas.** Ekspertas, matantis skelbimo nuotrauką ir konfigūratoriaus atvaizdą tuo pačiu kampu, turi atpažinti tą patį namą (vertinama 1–5 balais, tikslas ≥ 4).

Padengimo testo metodika detaliai aprašyta 21 skyriuje.

### 1.4 Ne tikslai (pirmoje versijoje)

- Tikslūs statybiniai skaičiavimai (konstrukcijų stiprumas, šilumos tiltelių modeliavimas) – tik orientaciniai.
- Daugiabučiai ir komerciniai pastatai – duomenų modelis juos palaiko, bet katalogas kuriamas gyvenamiesiems namams (vienbučiai, dvibučiai, sublokuoti, sodo namai, sodybos).
- Nuosavas baldų katalogas – naudojama integracija (14 ir 16 skyriai).
