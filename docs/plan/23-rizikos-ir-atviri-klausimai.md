# 23. Rizikos ir atviri klausimai

### 23.1 Rizikos

| Rizika | Tikimybė | Poveikis | Kaip valdyti |
| --- | --- | --- | --- |
| Stogų geometrija sudėtingiems planams klysta (straight skeleton kraštiniai atvejai) | Aukšta | Aukštas – stogas matomas visose nuotraukose | Ankstyvas golden testų rinkinys (200+ kontūrų), rankinio stogo redagavimo režimas kaip atsarginis |
| Medžiagų kokybė nepasiekia HomeByMe lygio | Vidutinė | Aukštas | 16.3 standartas, vaizdo regresija, aklas palyginimas 5 etape, biudžetas fotoskenavimui |
| Katalogo „sprogimas“ – per daug pasirinkimų, naudotojas pasiklysta | Aukšta | Vidutinis | Paprastas režimas su stiliaus paketais ir 5–8 populiariausiomis kortelėmis; išplėstinės reikšmės – „daugiau“ / paieška |
| Našumas naršyklėje dideliems namams su detalia geometrija | Vidutinė | Vidutinis | LOD, instancing, Web Worker geometrijai, Fragments formatas dideliems modeliams |
| Portalų duomenų naudojimo apribojimai (aruodas įjungia apsaugą nuo robotų, sąlygos) | Aukšta | Vidutinis | Oficiali partnerystė / duomenų srautas; importas naudotojo naršyklėje pavieniui; testams – licencijuotos imtys |
| AI atpažinimas klaidingas senoms ar prastos kokybės nuotraukoms | Aukšta | Žemas–vidutinis | Visada su patvirtinimu, top-5 pasiūlymai, mokymasis iš pataisymų |
| Spalvų sistemų ir gamintojų tekstūrų licencijavimas | Vidutinė | Vidutinis | Licencijos sutartys; kol nėra – aproksimuotos spalvos su žyma |
| Regioninių normų interpretacija (STR, DIN, IRC) | Vidutinė | Žemas | Normos tik įspėjimai, ne blokavimas; ekspertinė peržiūra kiekvienam regionui |
| Apimtis per didelė vienam etapui | Aukšta | Aukštas | Etapų priėmimo kriterijai; katalogas pildomas lygiagrečiai; nepradėti DE / US kol LT ≥ 95 % |

### 23.2 Atviri klausimai

- [ ] Kas yra pirmasis klientas: privatus statytojas, NT agentai ar gamintojai (B2B)? Tai lemia 4–6 etapų eiliškumą.
- [ ] Ar siėkti oficialios duomenų partnerystės su aruodas.lt (importas, padengimo testai)?
- [ ] Ar renderiai bus mokami (debesų GPU sąnaudos) ar įskaičiuoti?
- [ ] Kokia licencija projekto JSON formatui (atviras standartas ar uždaras)?
- [ ] Ar reikia mobiliojo (iOS / Android) redaktoriaus pirmoje versijoje, ar pakanka peržiūros?
- [ ] Ar kilnojamų baldų integracijai ieškoti partnerio (pvz., HomeByMe Enterprise API) ar kurti savo bazinį rinkinį didesnį nei 600 objektų?
- [ ] Biudžetas medžiagų fotoskenavimui ir licencijuotoms bibliotekoms.
