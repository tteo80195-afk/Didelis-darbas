# ADR-0005: Fasado zonos kaip apvalkalas ir procedūriniai raštai

- Būsena: priimta
- Data: 2026-12-07
- Plano skyrius: 9.1, 9.2, 16, H.3

## Kontekstas
2 etapas reikalauja laisvai zonuojamo fasado (visas fasadas, pusė, aukšto ar aukščio juosta, frontonas, aplink angas, daugiakampis, tūris) su prioritetais ir realaus dydžio raštais (plytų rišimai, lentos, siūlės).

## Sprendimas
- `packages/geometry/src/facade.ts`: kiekvienos išorinės sienos (tikrinama, ar taškas už išorinio paviršiaus yra už visų tūrių ribų) fasadas aprašomas sienos „elevacijos“ koordinatėmis (u išilgai ašies, z absoliutus aukštis). Iš jo išimamos angos, jis apkerpamas ties žeme, o žemiausio aukšto sienoms pratęsiamas iki žemės (cokolio juosta). Zonos taikomos mažėjančio prioriteto tvarka su poligonų operacijomis (`polygon-clipping`, MIT). Neužimta dalis lieka sienos išorinio sluoksnio apdaila.
- Kiekviena zonos dalis tampa plonu apvalkalu 2 mm (plius zonos `relief`) prieš sienos paviršių su (u, z) tekstūros koordinatėmis milimetrais. Plotai patenka į kiekius (`source: facade`).
- Raštai piešiami naršyklėje ant drobės iš katalogo rašto langelių (vieneto koordinatėmis, pasukimas prieš mastelį), su siūlėmis ir sėklinta spalvų sklaida; kitiems paviršiams tekstūros koordinatės gaunamos plokštumine projekcija.

## Alternatyvos
- Pakeisti sienos išorinį sluoksnį pagal zonas – tiksliau kiekiams (storiai), bet sudėtinga sankirtoms; bus LOD 300 žingsnis.
- Tekstūrų failai (PBR) – reikalingi fotorealizmui, bet ne konfigūravimui; procedūriniai raštai visada atitinka parinktą formatą ir siūlę.

## Pasekmės
- Zonų sandūros (`joint`) dar tik išsaugomos, geometriškai nepiešiamos; `element-face` zonos – vėliau (balkonai, kaminai).
- Reljefas (iškili / įleista zona) kol kas tik pastumia apvalkalą, šoninių kraštų nėra.
