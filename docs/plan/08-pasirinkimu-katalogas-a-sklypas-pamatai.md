# 8. Pasirinkimų katalogas A: sklypas, pamatai, konstrukcijos, perdangos, stogas

Katalogo skyriai 8–14 yra šio plano šerdis. Kiekvienoje lentelėje: **komponentas** (ką naudotojas renkasi atskirai), **savybės** ir **reikšmės**. Žymos: \[LT\] – būtina Lietuvai, \[DE\] – Vokietijai, \[US\] – JAV, \[S\] – sena / istorinė statyba (iki 1993 m.). Be žymos – bendra. Kiekviena reikšmė kataloge turi PBR medžiagą ar parametrinį modelį, laikotarpio žymą ir šaltinį.

### 8.1 Sklypas ir reljefas

| Komponentas | Savybės | Reikšmės |
| --- | --- | --- |
| Sklypo ribos | Forma, plotas, kampai | Laisvas daugiakampis; importas iš RC / kadastro žemėlapio, GeoJSON, DXF; „aruodo“ ploto laukas (a, ha) |
| Orientacija | Šiaurės kryptis, geografinė vieta | Kampas; koordinatės saulės ir šešėlių skaičiavimui |
| Reljefas | Tipas, nuolydis, kryptis | Plokščias; vienkryptis nuolydis (%); kalva; dauba; šlaitas į vandens telkinį; aukščių tinklas iš LiDAR / DEM |
| Gruntas (vaizdinis) | Danga po vejos | Žemė, smėlis, molis, žvyras, akmenuotas, šlapynė |
| Vandens telkinys šalia | Tipas, atstumas, kryptis | Ežeras, upė, upelis, tvenkinys, jūra, marios, kanalas, griovys \[LT: aruodo laukai\] |
| Kaimynystė | Kontekstas | Gatvė (asfaltas, žvyrkelis, gruntkelis, trinkelės), kaimyniniai namai (masyvai su stiliaus parinkimu), miškas, laukas, sodų bendrija, miesto kvartalas, gatvės įranga (žibintai, gaisriniai hidrantai, autobusų stotelės, ženklai) |
| Inžineriniai tinklai | Prisijungimai | Elektros įvadas (oro linija ant stulpo / požeminis; skirstomoji spinta), vanduo (miesto / šulinys / gręžinys), nuotekos (miesto / valymo įrenginys / išgriebimo rezervuaras), dujos, optinis ryšys |
| Sklypo statiniai, kurie nėra pastatai | Elektros stulpai, gandralizdis, kryžius / koplytstulpis \[LT\], vėliavos stiebas, palydovinė antena | Parametriniai objektai, ypač kaimo kontekstui |
| Metų laikas ir paros metas | Vizualizacijai | Pavasaris (žydi sodai), vasara, ruduo, žiema (sniegas ant stogo, nuogi medžiai); diena, auksinė valanda, vakaras, naktis su apšvietimu |

### 8.2 Žemės darbai ir pamatai

| Komponentas | Savybės | Reikšmės |
| --- | --- | --- |
| Pamatų tipas | Konstrukcija | Juostiniai (monolitiniai, iš blokų); plokštė (polistireninė „šilta“ plokštė, apšiltinta plokštė, US slab-on-grade); poliniai (gręžtiniai, sraigtiniai poliai); stulpeliniai (betono, plytų, akmens \[S\]); rūsys pilnas / dalinis; pusrūsis \[LT\]; US crawl space (vented / conditioned); US walkout basement; DE Keller (WU-Beton balta vonia, mūrytas) |
| Pamatų medžiaga | Matoma dalis | Monolitinis betonas, FBS blokai \[S\], keramzitbetonio blokai, laukakmeniai ir skaldyti akmenys \[S\], raudonos plytos \[S\], ICF blokai (polistireno klojiniai) |
| Pamatų šiltinimas | Medžiaga, storis | XPS, EPS, putų poliuretanas, putstiklio granulės, be šiltinimo \[S\]; 0–300 mm |
| Hidroizoliacija | Tipas | Bitumininė mastika, rulonai, membrana su iškilimais (drenažo membrana), skystoji guma, kristalizuojanti |
| Drenažas | Yra / nėra; tipas | Žiedinis drenažas su šuliniais, lietaus vandens sistema, infiltracijos blokai |
| Cokolis (matoma pamatų dalis) | Aukštis, išsikišimas, apdaila | 0–1500 mm; įlenktas / lygiai su siena / išsikišęs; apdaila – žr. 9.2 cokolio zoną |
| Nuogrinda | Plotis, medžiaga | Betonas, trinkelės, akmenukai (skalda), plokštės, nėra |
| Rūsio langai ir duobės | Tipas | Rūsio langeliai, langų duobės (betoninės, plastikinės su grotelėmis), įėjimas į rūsį iš lauko su laiptais ir stogeliu |
| Rūsio sienų ir grindų apdaila | Matoma rūsio vidaus apdaila | Nedažytas betonas, kalkių dažai \[S\], plytos, tinkas, plytelės, grindų danga – žr. 10 sk. |

### 8.3 Laikančiosios sienos (sienų sistemos)

Sienų sistema renkama iš sluoksniuotų rinkinių (Assembly). Naudotojas pasirenka sistemą, o tada keičia sluoksnius. Žemiau – sistemos ir jų sluoksnių reikšmės.

| Sistema | Konstrukcinis sluoksnis | Tipiškas sluoksnių rinkinys (iš lauko į vidų) |
| --- | --- | --- |
| Mūras, plytos \[LT, S, DE\] | Keraminės raudonos plytos (pilnavidurės, tuščiavidurės), silikatinės plytos \[S\], molio plytos rankų darbo \[S\] | Apdaila → (šiltinimas) → plytų mūras 250–510 mm → tinkas |
| Mūras, blokeliai | Keraminiai blokeliai (Porotherm, Wienerberger tipo), akyto betono (dujų silikato), keramzitbetonio, silikatiniai blokai (Silka tipo), skaldyti betono blokai, pelenų betono blokai \[S\], tuščiaviduriai betono blokai (US CMU) | Tinkas / apdaila → šiltinimas EPS / akmens vata 150–300 → blokeliai 200–440 → tinkas / gipso kartonas |
| Trisluoksnė mūro siena \[LT, DE\] | Laikantis mūras + šiltinimas + apdailinis mūras | Apdailinės plytos / klinkeris 90–120 → oro tarpas → šiltinimas → blokelių mūras → tinkas |
| Rąstai \[LT, S\] | Apvalūs rąstai (rankinio kirtimo, cilindruoti), tašyti rąstai (sienojai), klijuoti tašai, dvigubos rąstų sienos | Rąstas 150–300 matomas abiejose pusėse arba apkaltas iš lauko lentomis (dažnas sodybose) |
| Medinis karkasas \[LT, DE, US\] | Statramsčiai 45×145–45×245; US 2×4 / 2×6 platform framing; DE Holzrahmenbau; dvigubas karkasas | Apdaila → vėdinamas tarpas → vėjo izoliacija / plokštė (OSB, MDF, gipso-pluošto) → šiltinimas karkase → garo izoliacija → instaliacinis tarpas → gipso kartonas |
| Masyvi mediena | CLT, BSP, medinių blokų sistemos | CLT 100–200 + šiltinimas + apdaila |
| Skydinis / surenkamas \[LT, DE\] | Gamykliniai karkaso skydai, sovietiniai surenkami skydai \[S\], SIP plokštės | Pagal gamintoją |
| Monolitas / betonas | Monolitinis gelžbetonis, ICF klojiniai, surenkamos gelžbetonio plokštės | Apdaila → šiltinimas → betonas 150–250 → tinkas |
| Metalo karkasas | Lengvasis plieninis karkasas (LSF) | Panašiai kaip medinis karkasas |
| Fachwerk / puskarkasis \[DE, S\] | Medinis karkasas su užpildu (plytos, molio-šiaudų užpildas) | Matomas karkasas + tinkuotas užpildas (žr. 9.2) |
| Akmens mūras \[S\] | Laukakmeniai, skaldyti akmenys su plytų intarpais (tvartai, klojimai), kalkakmenis | Matomas mūras 400–700 mm |
| Molis, šiaudai | Molio-šiaudų sienos, presuotų šiaudų blokai | Retai, bet egzistuoja ekologiniuose namuose |

Bendros sienų savybės: aukštis, storis (iš sluoksnių), šiltinimo medžiaga (EPS baltas / grafitinis, XPS, akmens vata, stiklo vata, ekovata / celiuliozė, medienos plaušų plokštės, PIR / PUR, putų poliuretanas purškiamas, kanapių / linų vata, keramzitas \[S\], pjuvenos \[S\]), šiltinimo storis 0–400 mm, vėjo izoliacija (plėvelė, plokštė), garo izoliacija, vidinė apdaila.

### 8.4 Kolonos, sijos, kiti laikantieji elementai

| Komponentas | Savybės | Reikšmės |
| --- | --- | --- |
| Kolona | Medžiaga, skerspjūvis, apdaila | Gelžbetonis, plienas (vamzdis, dvitėjis), mediena (tašas, klijuotas, apvalus rąstas), mūro stulpas; apvali / kvadratinė; dažyta, apkalta, matoma; dekoratyvinė (klasikinė kolona su kapiteliu, pilastras) |
| Sija | Medžiaga, matoma / paslėpta | Medinė (tašyta \[S\], klijuota), plieninė, gelžbetoninė; dekoratyvinės sijos lubose (tikros, imitacinės iš poliuretano) |
| Sąramos | Virš angų | Gelžbetonio, plieninis kampuotis, mediena, plytų arka (lankinė, plokščioji), akmeninė \[S\] |
| Atraminės sienelės | Sklype ir rūsyje | Betonas, gabionai, akmenų mūras, L elementai, mediniai pylimai |

### 8.5 Perdangos

| Komponentas | Savybės | Reikšmės |
| --- | --- | --- |
| Perdangos konstrukcija | Tipas | Surenkamos gelžbetonio kiaurymėtosios plokštės, monolitinė gelžbetonio, medinės sijos su pakala \[S\], klijuotos medienos plokštės (CLT), plieninės sijos su skardiniu klojiniu, keramikinė blokelių perdanga, skliautinė plytų \[S\] |
| Grindys ant grunto | Sluoksniai | Gruntas → smėlis / skalda → hidroizoliacija → šiltinimas → betonas → (grindinis šildymas) → išlyginamasis sluoksnis → danga |
| Medinės grindys ant sijų / lagų \[S, LT\] | Sluoksniai | Lagai ant stulpelių → pakalimas → šiltinimas (pjuvenos \[S\], keramzitas, vata) → grindlentės |
| Garso izoliacija tarp aukštų | Tipas | Plaukiojančios grindys, akmens vata, nėra |
| Angos perdangose | Paskirtis | Laiptinė, antrasis šviesos aukštis, kaminas, liukas į pastogę (sulankstomi laiptai), šaltojo pastogės liukas |

### 8.6 Stogas: forma ir geometrija

Stogas yra dažniausiai matomas namo bruožas nuotraukose, todėl formų katalogas turi būti išsamus. Kiekvienas pastato tūris (Volume) turi savo stogą, o sankirtos skaičiuojamos automatiškai (7.4 sk.).

| Komponentas | Savybės | Reikšmės |
| --- | --- | --- |
| Stogo forma | Tipas | Plokščias (su parapetu / be), vienšlaitis, dvišlaitis, keturšlaitis, palapinės, pusiau keturšlaitis (Krüppelwalm) \[DE, LT\], mansardinis laužtas (lenkiškas / olandiškas, gambrel \[US\]), dvišlaitis su nuolydžio lūžiu ties karnizu (Aufschiebling) \[DE\], asimetrinis dvišlaitis (saltbox), pjūklo, sulenktas (lenktas, skliautinis), kupolas / bokštelis \[S\], butterfly (V formos), žalias / eksploatuojamas, kombinuoti |
| Nuolydis | Kiekvienam šlaitui atskirai | 0–75°; arba santykiu (US pitch 4/12…12/12) |
| Kraigo aukštis ir kryptis | Parametrai | Automatinis iš nuolydžio arba fiksuotas; kraigo kryptis išilgai / skersai |
| Karnizo išsikišimas | Atskirai šlaituose ir frontonuose | 0 (be išsikišimo, „barnhouse“) – 1200 mm |
| Karnizo detalė | Tipas | Atviros gegnės (dažyti galai, drožinėti galai \[S\]), apkalta pakala (lentomis, soffit plokštėmis, perforuotu PVC / aliuminiu \[US\]), uždaras dėžinis karnizas, betoninis karnizas \[S\], parapetas |
| Vėjalentės / frontono kraštas | Tipas, apdaila | Plokščia lenta, profiliuota lenta, drožinėta vėjalentė \[LT, S\] su „žirgeliais“ / „sparnais“ kraigo gale \[LT\], skardinė vėjalentė, nematomas kraštas (minimalistinis), „klinkeris iki krašto“ |
| Frontonas | Apdaila, langai | Ta pati kaip siena / kitokia (lentos, skalos, plokštės) – žr. 9.2 frontono zoną |
| Stoglangiai (dormers) | Tipas, plotis, stogelio forma, apdaila | Dvišlaitis, vienšlaitis (plokščias), keturšlaitis, lankinis („jaučio akis“, Fledermausgaube) \[DE\], apvalus „akis“, trikampis, lukarna su frontonu iki karnizo, ištisinis per visą stogą; šonų apdaila: skarda, lentos, tinkas, čerpės |
| Stogo langai (roof windows) | Tipas, dydis, padėtis | Vartomi, pakeliami, su balkonu (Cabrio tipo), plokščio stogo kupolai, šviesos tuneliai; rėmo spalva, žaliuzės / markizės |
| Kaminai | Medžiaga, forma, kiekis, stogelis | Raudonų plytų, klinkerio, tinkuotas, skardos apskardintas, nerūdijančio plieno vamzdis, keraminis sistemos; su skardiniu stogeliu, deflektoriumi, be stogelio; vienas / keli kanalai |
| Stogo pralaidos | Kiekis, tipas | Ventiliacijos kaminėliai, kanalizacijos stovų išvadai, rekuperatoriaus pralaidos, antenų stovai |

### 8.7 Stogo konstrukcija ir sluoksniai

| Komponentas | Savybės | Reikšmės |
| --- | --- | --- |
| Laikančioji konstrukcija | Tipas | Gegnės ant murlato, santvaros (gamyklinės), klijuotos sijos, atvira stogo konstrukcija viduje (matomos gegnės, statramsčiai, sąvaržos), gelžbetonio plokštės (plokščias stogas) |
| Šiltinimas | Vieta, medžiaga | Tarp gegnių, ant gegnių (PIR plokštės), šaltoji pastogė (šiltinta perdanga), nešiltinta \[S\]; medžiagos – kaip 8.3 |
| Paklotas | Tipas | Difuzinė plėvelė, ištisinis paklotas (OSB / lentos), bituminis paklotas, ruberoidas \[S\] |
| Plokščio stogo sluoksniai | Sistema | Bitumo membrana, PVC / TPO membrana, EPDM, nuolydžio šiltinimas, žalio stogo sluoksniai (ekstensyvus sedum / intensyvus), žvyro užpilas, terasos plytelės ant atramų |

### 8.8 Stogo danga

| Danga | Savybės | Reikšmės |
| --- | --- | --- |
| Keraminės čerpės | Profilis, spalva, paviršius | Plokščios, S formos (olandiškos), dvigubo bangos, bebrauodegės (Biberschwanz) \[DE, S\], romanas; natūrali raudona, angobuota (ruda, juoda, grafitinė), glazūruota; dengimo raštas (bebrauodegių – dvigubas, žvynų) |
| Betoninės čerpės | Profilis, spalva | Bangos, plokščios; matinės, su granuliatu |
| Metalo čerpių imitacija (plieninė skarda) \[LT\] | Bangos žingsnis, danga, spalva | Klasikinė, modulinė; poliesteris, matinis poliesteris, PURAL; RAL 3009 / 3011 / 8017 / 8019 / 7024 / 9005 / 6020 ir kt. |
| Stačiųjų siūlių skarda | Siūlės aukštis, plotis, medžiaga | Plienas, cinkuotas titanas, varis (nauja / patinuota žalia), aliuminis; antracitas, juoda, pilka, ruda, žalia |
| Profiliuota (trapecinė) skarda | Profilis, spalva | Ūkiniams pastatams, garažams; cinkuota, dažyta |
| Asbestinis banguotas šiferis \[LT, S\] | Būklė, spalva | Pilkas natūralus, su samanomis ir kerpėmis, dažytas (raudonai, žaliai), lūžę lapai; 7 ir 8 bangų |
| Nebanguotas fibrocementis | Plokštelės | Rombinės, stačiakampės (fibrocemento skalos) |
| Bituminės čerpės (gontai) | Forma, spalva | Stačiakampės, šešiakampės, „bebrauodegės“, mozaika, dragon; US 3-tab ir architektūrinės asfalto čerpės |
| Bitumo banguoti lakštai | Spalva | Ondulino tipo |
| Natūralus šiferis (skalūnas) \[DE\] | Klojimo raštas | Altdeutsche Deckung, stačiakampis, žvynų |
| Medinės skalos / gontai \[LT, S, US\] | Tipas | Skiedros (malksnos), skaldyti gontai, pjauti gontai (cedar shakes \[US\]) |
| Šiaudų ir nendrių stogas \[LT, S, DE\] | Storis, kraigo tipas | Nendrės, šiaudai; kraigas – velėna, mediniai „balnai“, varinė / keraminė kepurė |
| Ruberoidas, bitumas \[S\] | Būklė | Sovietiniai ūkiniai, garažai |
| Polikarbonatas, stiklas | Stogeliai, verandos, šiltnamiai | Skaidrus, opalinis, bronzinis |
| Žalias stogas | Augalija | Sedum, žolė, velėna (tradicinė) |
| Saulės čerpės / integruoti PV | Tipas | Integruoti saulės moduliai vietoj dangos |

### 8.9 Stogo detalės ir skardinimas

| Komponentas | Savybės | Reikšmės |
| --- | --- | --- |
| Lietvamzdžių sistema | Medžiaga, profilis, spalva | PVC, plienas su danga, cinkuotas titanas, varis, aliuminis; pusapvalis, stačiakampis, K formos \[US\]; latakai paslėpti (įmontuoti į karnizą) |
| Lietvamzdžiai | Vieta, užbaigimas | Kampuose / ties langais; į lietaus surinkimo talpą, į drenažą, į latakėlį ant grindinio, grandinės (rain chain) |
| Sniego gaudyklės | Tipas | Vamzdinės, grotelinės, plokštelinės, nėra |
| Kraigo apdaila | Tipas | Pusapvalis, kampinis, ventiliuojamas kraigas, keraminis su užbaigimais |
| Stogo tiltai, kopėčios | Yra / nėra | Kaminų priežiūrai |
| Apskardinimai | Spalva, medžiaga | Kaminų, sienų sankirtų, parapetų, palangių skarda; ta pati spalva kaip stogo / kontrastinė |
| Žaibolaidis | Yra / nėra | Matomi strypai ir lynai |
| Stogo dekoras \[LT, S\] | Tipas | Vėtrungė, „žirgeliai“, kryželiai, bokštelio smaigalys, saulutės, ornamentuotos vėjalentės |
