# 21. Padengimo testas: kaip pamatuoti 99 %

Padengimo testas yra pagrindinis projekto kokybės matas ir „galutinis teisėjas“, ar katalogas pakankamas. Jis paleidžiamas kiekvieno etapo pabaigoje ir yra CI dalis (automatinė dalis – kiekvieną naktį).

### 21.1 Trys testo lygiai

| Lygis | Ką tikrina | Kaip | Kada |
| --- | --- | --- | --- |
| A. Standartų padengimas | Ar kiekviena gyvenamajam namui aktuali Uniclass Ss / Pr klasė, DIN 276 trečio lygio KG 300/400/500 grupė ir MasterFormat skyrius turi atitikmenį kataloge | Skriptas lygina klasifikatorių sąrašus su katalogo `sources` laukais; ataskaita – trūkstami kodai | Kiekvieną naktį (CI) |
| B. Nuotraukų padengimas | Ar kiekvienas nuotraukoje matomas elementas turi katalogo reikšmę | 1000 aruodo + 200 DE + 200 US namų imtis; anotacija (AI + žmogaus patikra) → elementų sąrašas → automatinis atitikmenų ieškojimas kataloge → „trūkumai“ | Kiekvieno etapo pabaigoje |
| C. Atkūrimo testas | Ar namas tikrai atkuriamas | 50 atsitiktinių namų: modeliuotojas (žmogus arba AI importas + žmogus) atkuria namą, ekspertas palygina tuo pačiu kampu (1–5 balų) | Kiekvieno etapo pabaigoje |

### 21.2 Anotacijos formatas

```json
{
  "listingId": "aruodas-2-1800286",
  "source": "https://www.aruodas.lt/...",
  "photos": 16,
  "elements": [
    { "photo": 0, "element": "roof.covering", "observed": "metalo čerpių imitacija, ruda", "match": "roof.covering.steel-tile-classic", "props": { "color": "RAL8017" }, "status": "exact" },
    { "photo": 0, "element": "facade.zone", "observed": "vertikalios termomedienos lentos frontone", "match": "facade.finish.board.vertical-gap", "status": "exact" },
    { "photo": 5, "element": "interior.wall.panel", "observed": "3D akmens imitacijos plokštė", "match": null, "status": "missing", "critical": false }
  ]
}
```

Statusai: `exact` (yra katalogo reikšmė), `approx` (yra panaši, bet ne ta pati), `missing` (nėra). Elementų padengimas EP = exact / (exact + approx + missing). Namas atkurtas (NP), jei EP ≥ 98 % ir nėra kritinių `missing` (1.3 sk.).

### 21.3 Trūkumų ciklas

1. Ataskaitoje trūkumai grupuojami ir rūšiuojami pagal dažnį (kiek namų paveikia).
2. Kiekvienas trūkumas tampa užduotimi: nauja reikšmė, nauja savybė ar nauja klasė (su šaltiniu – nuotraukos nuoroda).
3. Po pataisymų testas pakartojamas; tikslas – trūkumų kreivė artima nuliui („prisotinimas“): kas 100 naujų namų randama < 1 nauja reikšmė.

### 21.4 Imties sudarymas

- **LT:** visi aruodo „Namai pardavimui“ skelbimai (6803 2026-12-06), sluoksniuota imtis pagal statybos laikotarpį, pastato tipą, namų tipą ir apskritį; 1000 namų + 200 kontrolinių (nenaudojami kataloge kurti).
- **DE:** Immoscout24 / Immowelt skelbimai (pagal sąlygas) arba licencijuotas nuotraukų rinkinys; sluoksniai pagal Bundesland ir laikotarpį.
- **US:** Zillow / Realtor (pagal sąlygas) arba licencijuotas rinkinys; sluoksniai pagal Census regionus (Northeast, Midwest, South, West) ir archetipus.
- Duomenys renkami tik leidžiamais būdais (oficialūs API, sutartys arba naudotojo naršyklėje su apribotu greičiu), anotacijos saugomos be asmens duomenų.

### 21.5 Pirmasis taikymas (šio tyrimo imtis)

Šiame plane aprašytas katalogas jau patikrintas nuotraukomis iš 14 sluoksniuotos imties namų (2.4 sk.): kiekvienas juose matytas elementas turi katalogo įrašą. Tai pirmoji iteracija, ne įrodymas – visas B ir C lygio testas atliekamas 1 etapo pabaigoje (22 sk.).
