# 14. Pasirinkimų katalogas G: baldai, dekoras, būklė ir amžius

### 14.1 Kilnojami baldai ir dekoras

Kilnojamų baldų katalogo nekuriame patys – jis integruojamas. Bet konfigūratorius turi pats turėti **bazinį rinkinį** (\~600 parametrinių ir modeliuotų objektų), kad būtų galima atkurti aruodo nuotraukas be išorinių partnerių, įskaitant senus interjerus.

| Grupė | Bazinis rinkinys (parametrinis: matmenys, medžiaga, spalva) |
| --- | --- |
| Svetainė | Sofos (tiesios, kampinės, modulinės, Chesterfield, sovietinė sofa-lova \[S\]), foteliai, kavos staliukai, TV spintelės, knygų lentynos, sovietinė sekcija „sienelė“ \[S\], kilimai |
| Valgomasis | Stalai (stačiakampiai, apvalūs, ovalai, išskleidžiami), kėdės (10 tipų + baro kėdės), indaujos, bufetai |
| Miegamasis | Lovos (su galvūgaliu: minkštu, mediniu, metaliniu kalvio \[S\]), naktiniai staliukai, komodos, tualetiniai staliukai, drabužinės spintos |
| Vaikų | Dviaukštės lovos, lūpsniai, žaislų lentynos, rašomieji stalai |
| Darbo | Rašomieji stalai, biuro kėdės, lentynos |
| Tekstilė | Užuolaidos (tiesios, Roman, „diena–naktis“ roletai, plisuotos, vertikalios žaliuziės, nėrinių \[S\], lambrekenai \[S, 2000-ųjų\], užuolaidų karnizai: strypas, bėgelis, įleistas lubose), staltiesių, lovatiesių, pagalvėlių spalvos |
| Dekoras | Paveikslai (rėmai, dydžiai), veidrodžiai, augalai vazonuose (10 rūšių × 3 dydžiai), knygos, žvakės, indų rinkiniai, kilimai ant sienų \[S\], ikonos / kryžiai \[S, LT\], sieniniai laikrodžiai |
| Technika | Televizoriai (dydis, ant sienos / spintelės), skalbimo mašinos, džiovyklės, vietos laisvai stovinčiai technikai |
| Lauko | Lauko baldų rinkiniai (rotangas, mediena, metalas), gultai, skėčiai, kepsninės, lauko šildytuvai, vazonai |

Išorinės integracijos: IKEA ir kitų gamintojų 3D katalogai (GLB / USDZ), HomeByMe / Coohom tipo katalogų API (jei bus partnerystė), arčiausio pakaitalo paieška pagal nuotrauką (vaizdo įterpiniai). Kilnojamiems baldams taikomas „Generic“ klasių modelis: klasė „fotelis“ su parametrais (plotis, rankturų forma, kojų tipas, apmušalas) leidžia atkurti 90 % fotelio vaizdų be konkretaus produkto.

### 14.2 Būklė ir amžius

Būklė – tai ne vienas slankiklis, o **sluoksnis**, kuris modifikuoja medžiagas, geometriją ir objektų buvimą. Jis taikomas globaliai ir gali būti perrašytas kiekvienai zonai ar elementui.

| Būklės parametras | Reikšmės | Ką keičia vaizde |
| --- | --- | --- |
| Amžius | Naujas, 1–5 m., 5–15 m., 15–40 m., 40+ m., istorinis (80+ m.) | Spalvų blukimas, patina (varis žaliuoja, mediena pilkėja, cinkas blankėja) |
| Priežiūra | Puikiai prižiūrėtas, prižiūrėtas, nusidėvėjęs, apleistas, griūvantis, griuvėsiai (be stogo, dalinai nugriautos sienos) | Nešvarumai, dėmės, nusilupę dažai, suskilinėjęs tinkas, įdubimai |
| Statybos baigtumas | Pamatai, karkasas (dėžutė), uždaras kontūras (stogas + langai), dalinė apdaila, įrengtas | Kurie sluoksniai matomi: pamatų plokštė, blokeliai be tinko, šiltinimas be apdailos, gląstos sienos, betono grindys, kabės laidai |
| Apaugimas | Samanos ant stogo, kerpės, žali apnaša, vijokliai, piktžolės takuose, apaugęs sklypas | Procedūrinis augmenijos pasklidimas pagal kryptis ir drėgmę |
| Pažeidimai | Skilimai, nuskilimai, išdaužti langai, užkaltos angos, trūkstamos lentos, įdubęs stogas, rūdys | Geometrijos ir medžiagų modifikatoriai |
| Sezoniškumas | Sniegas, lapai, ledas, drėgnas paviršius po lietaus | Aplinkos sluoksnis |
| „Gyventas“ vaizdas | Tuščias (statybinis), su baldais, su baldais ir dekoru, „paruoštas pardavimui“ (staging) | Baldų ir dekoro sluoksnių matomumas |

### 14.3 Renovacijos sluoksnis

Aruode 36 skelbimai nurodo renovacijos metus, o „šiltinimas“ minimas 22 % aprašymų. Renovacija modeliuojama kaip **variantas su paveldėjimu**: renovuotas variantas paveldi viską iš „esamos būklės“ ir pakeičia tik nurodytus sluoksnius (pvz., + 150 mm EPS ir tinkas ant senų silikatinių plytų, nauji PVC langai, metalo čerpių stogas vietoj šiferio). Tai suteikia nemokamą „prieš / po“ palyginimą ir sąmatą tik pakeitimams.
