# Priedas G. Sąsajos ekranai ir sąveika

### G.1 Ekranų sąrašas

| Ekranas | Paskirtis | Pagrindiniai elementai |
| --- | --- | --- |
| Pradžia | Pradėti projektą | „Iš šablono“, „Iš skelbimo“ (URL laukas), „Iš plano“, „Iš nulio“, „Atidaryti IFC“; naujausi projektai |
| Šablonų galerija | Archetipo pasirinkimas | Filtrai: regionas, laikotarpis, aukštai, stogo forma, plotas; kortelės su renderiu |
| Importo peržiūra | AI rezultato patvirtinimas | Kairėje – skelbimo nuotraukos, dešinėje – 3D modelis; sąrašas „AI nustatė“ su pasitikėjimu ir „tvirtinti / keisti“ mygtukais |
| Redaktorius | Pagrindinis darbo langas | Viršuje – žingsniai (4.3), kairėje – elementų medžis, centre – 2D / 3D / split vaizdas, dešinėje – parametrų skydas, apačioje – kaina ir įspėjimai |
| Medžiagų naršyklė | Reikšmės pasirinkimas | Vaizdinės kortelės, paieška, filtrai (laikotarpis, spalva, kaina, gamintojas), „panašūs“, „įkelk nuotrauką ir rask panašų“ |
| Fasado zonų redaktorius | Zonų braižymas | Fasado vaizdas iš priekio (ortografinis), zonų įrankiai (juosta, daugiakampis, frontonas), sluoksnių sąrašas su prioritetu |
| Patalpų apdaila | Vidaus apdaila | Patalpos sąrašas, „taikyti visų patalpų grindims“, zonos ant sienų, sienos išklotinė |
| Virtuvės / vonios planuoklis | Modulinis planavimas | Modulių biblioteka, tempimas prie sienų, automatinis užpildymas, technikos sąrašas |
| Sklypo redaktorius | Aplinka | Sklypo planas iš viršaus, tvoros braižymas linija, kelių braižymas, augalų „pieštukas“, reljefo įrankiai |
| Variantai | Palyginimas | A / B / C kortelės, „prieš / po“ slankiklis, kainų skirtumas |
| Sąmata | Kiekiai ir kaina | Grupavimas (LT darbai / DIN 276 / MasterFormat), eksportas XLSX |
| Renderiai | 4K kadrai, panoramos | Kameros išsaugojimas, paros metas, sezonas, „gyventas“ režimas, eilės būsena |
| Dalinimasis | Nuoroda, 3D turas | Teisės, nuorodos galiojimas, įterpimo kodas NT skelbimui |
| Gamintojo administravimas | B2B katalogas | Importas, atitikmenų žemėlapis į klases, taisyklės, kainos, peržiūra |

### G.2 Parametrų skydo logika

1. Skydas rodo pasirinkto elemento **komponentus** kaip skirtukus ar sekcijas (pvz., langas: Anga · Varstymas · Rėmas · Stiklas · Palangės · Angokraščiai · Apsauga nuo saulės · Furnitūra).
2. Kiekviena savybė – pagal tipą: enum → vaizdinės kortelės (iki 8 + „daugiau“), spalva → spalvų vėduoklė su sistemos pasirinkimu, mm → skaičius su slankikliu ir ribomis (Priedas E), bool → jungiklis, medžiaga → medžiagų naršyklė.
3. **Paveldėjimas matomas:** reikšmė, atkeliavusi iš stiliaus paketo ar archetipo, rodoma pilkai su ženkliuku; naudotojo pakeista – ryškiai su „grąžinti“ mygtuku.
4. **Grupinis redagavimas:** pažymėjus kelis elementus, rodomos tik bendros savybės; skirtingos reikšmės – „kelios“.
5. **Taisyklių įspėjimai** – šalia savybės (geltonas taškas) ir bendrame įspėjimų sąraše.
6. **AI ženkleliai:** importo reikšmės su pasitikėjimu, „tvirtinti“ paspaudimu.

### G.3 3D vaizdo sąveika

- Spustelėjimas → elementas; dvigubas → gilyn (zona → komponentas); Esc → atgal.
- Užvedus – kontūras ir pavadinimas.
- Kameros režimai: orbit, pirmo asmens (WASD), iš viršaus, fasadas (ortografinis), pjūvis (pjūvio plokštuma su sluoksniais).
- Sluoksnių matomumas: stogas, aukštai, baldai, aplinka, konstrukcijos sluoksniai („rentgeno“ režimas).
- Matavimas: atstumas, plotas, aukštis.
- Apšvietimas: paros metas pagal geografinę vietą ir datą (šešėlių tyrimas).

### G.4 Našumo tikslai

| Veiksmas | Tikslas |
| --- | --- |
| Parametro pakeitimas → atnaujintas vaizdas | ≤ 100 ms (vienas elementas), ≤ 500 ms (stogo perskaičiavimas) |
| Projekto atidarymas (vidutinis namas) | ≤ 3 s |
| Medžiagų naršyklės paieška | ≤ 200 ms |
| Importas iš skelbimo (10–20 nuotraukų) | ≤ 2 min |
| 4K renderis | ≤ 60 s |
