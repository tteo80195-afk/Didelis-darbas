# 5. Sistemos architektūra

&#91;embedded content: Sistemos architektūra · naršyklė, katalogas, serveris\]

Katalogas ir geometrijos branduolys yra bendri naršyklei ir serveriui, todėl naršyklėje matomas namas, serverio renderis, sąmata ir IFC visada sutampa. Tarp naršyklės ir serverio keliauja tik projekto JSON (parametrai) ir, renderiams, scenos aprašas.

### 5.1 Pagrindiniai sprendimai

- **Vienas šaltinis:** projekto JSON + katalogo versija. Viskas kita – išvestinė.
- **Geometrija ir taisyklės – grynas TypeScript be UI priklausomybių**, veikia Web Worker'yje ir Node, todėl serveris gali generuoti tuos pačius modelius renderiams, sąmatai ir IFC.
- **Katalogas versijuojamas kaip kodas** (YAML repozitorijoje, peržiūros per PR, CI validacija), o į klientą atkeliauja kaip kompiliuotas JSON per CDN su tekstūromis KTX2 formatu.
- **Offline pirmumas redaktoriuje:** konfigūravimas veikia be serverio (IndexedDB saugojimas, sinchronizacija prisijungus).
- **Bendradarbiavimas:** projekto JSON keičiamas operacijomis (CRDT arba operacijų žurnalas), kad keli naudotojai (pvz., klientas ir architektas) galėtų dirbti kartu.
- **Saugumas ir privatumas:** projektai privatūs pagal nutylėjimą, nuorodos dalinimui su teisėmis, nuotraukos AI importui saugomos tik su sutikimu.
