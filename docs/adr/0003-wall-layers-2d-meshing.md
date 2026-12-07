# ADR-0003: Sienos LOD 200 – sluoksnių 2D planas + ekstruzija vietoj 3D Boolean

- Būsena: priimta
- Data: 2026-12-07
- Plano skyrius: 7.2, 7.3

## Kontekstas
Planas numato manifold-3d (WASM) Boolean operacijas. LOD 200 lygiui sienos yra vertikalios prizmės su stačiakampėmis angomis ir viršumi pagal stogą.

## Sprendimas
`layoutWalls` skaičiuoja kiekvieno sluoksnio plano daugiakampį su L (sluoksnių įstrižainė), T (konstrukcija iki pagrindinės sienos konstrukcijos, apdaila sustoja), X ir daugiašakėmis sankirtomis. `wallPieceMesh` sluoksnį ekstruduoja tarp `zBase` ir viršaus profilio (skaičius arba `heightAt` pagal stogą), išpjauna angas ir sukuria angokraščius – visada uždaras (watertight) tinklas su earcut trianguliacija.

## Alternatyvos
- manifold-3d nuo pirmos dienos – brangiau ir lėčiau UI; bus įtrauktas LOD 300 (profiliai, nišos, lenktos angos).

## Pasekmės
- Tūriai ir plotai tikslūs analitiškai (golden testai tikrina uždarumą ir persidengimų nebuvimą).
- Netiesios sienos ir lenktos angos – vėlesniame etape per manifold-3d.
