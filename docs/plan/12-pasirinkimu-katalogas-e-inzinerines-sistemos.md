# 12. Pasirinkimų katalogas E: inžinerinės sistemos

Inžinerija konfigūruojama dviem lygiais: **sistema** (kas šildo, kas vėdina, iš kur vanduo) ir **matomi įrenginiai** (radiatoriai, katilas, išorinis šilumos siurblio blokas, saulės moduliai, rozetės). Trasos (vamzdžiai, ortakiai, kabeliai) modeliuojamos supaprastintai: kaip kiekiai sąmatai ir kaip matomos dalys ten, kur jos matomos (atviri vamzdžiai rūsyje, ortakiai loft stiliuje).

### 12.1 Šildymas

| Komponentas | Reikšmės |
| --- | --- |
| Šilumos šaltinis (galima keli) | Oras-vanduo šilumos siurblys (aeroterminis), žemė-vanduo (geoterminis: gręžiniai / horizontalus kolektorius), oras-oras (kondicionierius-šildytuvas), dujinis kondensacinis katilas, kieto kuro katilas (malkos, briketai, granulės; su akumuliacine talpa), granulių katilas su bunkeriu, skysto kuro katilas, elektrinis katilas, centrinis (miesto) šildymas, krosnys ir židiniai (11.8), saulės kolektoriai (šiltam vandeniui), US forced air furnace (dujinis / elektrinis), heat pump split \[US\] |
| Šilumos perdavimas | Vandeninis grindinis (zonos), radiatoriai, konvektoriai grindų kanaluose, oro šildymas per ortakius \[US\], elektriniai radiatoriai / konvektoriai, infraraudonųjų plokštės, sienų / lubų šildymas |
| Radiatoriai (matomi) | Plieniniai plokteliniai (11, 21, 22, 33 tipai), ketaus sekciniai \[S – sovietiniai „MS-140“\], aliuminio sekciniai, vertikalūs dizaino, vamzdiniai (koloninės), žemi grindiniai; spalva (balta, antracitas, bet kuri RAL); vieta (po langu / ant sienos); termostatinės galvutės |
| Katilinė | Atskira patalpa / spinta / rūsys; matomi įrenginiai: katilas, boileris, akumuliacinė talpa, kolektoriai, išsiplėtimo indas |
| Kaminas ir dūmtraukis | Žr. 8.6 ir 11.8 |
| Šilumos siurblio lauko blokas | Vieta (prie sienos ant konsolių, ant grunto ant atramų), dekoratyvinis gaubtas (lamelės, gabionas) |
| Kuro saugojimas | Malkinė (13 sk.), granulių bunkeris, dujų talpa (žemėje / ant žemės), dyzelino talpa |

### 12.2 Vėdinimas ir vėsinimas

| Komponentas | Reikšmės |
| --- | --- |
| Vėdinimas | Natūralus (kanalai, ventiliacijos grotelės), mechaninis ištraukiamasis (vonios ventiliatoriai), rekuperacinis centralizuotas (įrenginys katilinėje / pastogėje, ortakiai), decentralizuoti rekuperatoriai sienose, langų mikrovėdinimo vožtuvai |
| Matomos dalys | Difuzoriai lubose / sienose (apvalūs, linijiniai, plyšiniai), grotelės, ortakiai (paslėpti / matomi spiraliniai), lauko įsiurbimo / išmetimo grotelės, stogo pralaidos |
| Vėsinimas | Split kondicionieriai (sieninis vidaus blokas, kanalinis, kasetinis lubose), multi-split, šilumos siurblio vėsinimas per grindis / fankoilus, US central AC |
| Drėgmės valdymas | Sausintuvai (rūsiai), drėkintuvai |

### 12.3 Vandentiekis ir nuotekos

| Komponentas | Reikšmės |
| --- | --- |
| Vandens šaltinis | Miesto vandentiekis, vietinis (gyvenvietės) vandentiekis, artezinis / gręžtinis šulinys (su siurbline, hidroforu), kastinis šulinys su ręstu (žr. 13 sk.), lietaus vandens surinkimas |
| Vandens paruošimas | Filtrai, nugeležinimo stotelė, minkštinimas, atvirkštinis osmosas |
| Karšto vandens ruošimas | Boileris (talpa), šilumos siurblio boileris, momentinis dujinis / elektrinis, saulės kolektoriai, cirkuliacija |
| Nuotekos | Miesto kanalizacija, biologinis valymo įrenginys (su infiltracija / išleidimu į griovį), sandari išgriebimo talpa, septikas, sausasis tualetas \[S\]; matomi dangteliai sklype |
| Lietaus vanduo | Surinkimas į talpą (antrinė – laistymui), infiltracijos blokai, išleidimas į lietaus kanalizaciją, lietaus statinė po lietvamzdžiu |
| Laistymas | Automatinis laistymas (purkštukai vejoje), lauko čiaupai |

### 12.4 Elektra, apšvietimas ir silpnosios srovės

| Komponentas | Reikšmės |
| --- | --- |
| Įvadas ir skydas | Oro / požeminis įvadas, skaitiklio spinta ant sklypo ribos (vaizdas), vidaus skydas (potinkinis / virštinkinis) |
| Rozetės ir jungikliai | Serija / stilius (Schneider, Legrand, ABB, Gira, Jung tipo; sovietinės apvalūs \[S\]), spalva (balta, kreminė, juoda, antracitas, aliuminis, aukso, stiklo, medienos), rėmelių tipas, padėtis (aukštis), kiekis – automatinis pagal patalpos paskirtį; US Decora tipo, NEMA rozetės; DE Schuko |
| Vidaus apšvietimas | Įleidžiami taškiniai (apvalūs, kvadratiniai, juodi / balti), magnetiniai bėgeliai su moduliais, LED juostos (nišose, po spintelėmis, laiptuose), pakabinami šviestuvai (virš stalo, salos: kiekis, aukštis), sietynai (klasikiniai krištoliniai, sovietiniai „lemputių žiedai“ \[S\]), lubiniai plokšti, sieniniai (bra), stalinės / toršerai (14 sk.), veidrodžių šviestuvai; šviesos temperatūra 2700–4000 K |
| Lauko apšvietimas | Fasado šviestuvai (aukštyn / žemyn / abipus, žibintai-lempos klasikiniai), stulpeliniai, įleidžiami į grindį / terasos lentas / laiptus, medžių apšvietimas, girliandos, kelių žibintai, sensoriniai prožektoriai |
| Silpnosios srovės | Internetas (šviesolaidis, Wi-Fi taškai), TV / palydovinė, garso sistema (lubiniai garsiakalbiai), vaizdo telefonspynis |
| Apsauga | Signalizacija (klaviatūra, judesio davikliai, sirena ant fasado), vaizdo kameros (fasade, ant stulpų), dūmų / CO detektoriai, įsilaužimo apsaugos stiklai, seifai |
| Išmanusis namas | KNX, Loxone, Zigbee / Matter sistemos; valdymo ekranai sienoje; automatinės užuolaidos, šildymo zonos, apšvietimo scenarijai (vaizdiniame atvaizdavime – „diena / vakaras / naktis“ scenos) |
| Elektromobilio įkrovimas | Sieninė įkrovimo stotelė garaže / stoginėje / ant stulpelio |

### 12.5 Atsinaujinanti energija

| Komponentas | Reikšmės |
| --- | --- |
| Saulės elektrinė (PV) | Ant stogo (šlaito pagal kryptis, kiekis, išdėstymas eilėmis), integruota į stogą, ant žemės ant rėmų, ant stoginės / pergolos, fasado moduliai; modulio spalva (juoda, mėlyna, su baltų / juodų rėmų), galia (kW) |
| Saulės kolektoriai | Plokšti, vakuuminiai vamzdeliai – ant stogo / fasado |
| Akumuliatoriai | Sieninė baterija katilinėje / garaže |
| Vėjo jėgainė | Maža ant stiebo \[retai\] |
| Inverteris | Matoma dėžutė ant sienos |

### 12.6 Energinis naudingumas (apskaičiuojamas)

Energinė klasė nerenkama – ji **apskaičiuojama** iš sienų, stogo, grindų ir langų sluoksnių (U reikšmių), sandarumo prielaidos, vėdinimo ir šildymo šaltinio. Naudotojas gali nurodyti ir „pažymėjimo“ klasę (pvz., iš skelbimo), o sistema parodo, kurie sluoksniai su ja nesutampa (20 skyrius).
