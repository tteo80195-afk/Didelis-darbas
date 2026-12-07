# 17. Taisyklių variklis

Taisyklės užtikrina tris dalykus: **nesuderinami pasirinkimai nesimato arba įspėja**, **priklausomos reikšmės persiskaičiuoja automatiškai**, **normos tikrinamos** (bet niekada neblokuoja – senas namas gali ne atitikti dabartinių normų, ir jis vis tiek turi būti atkuriamas).

### 17.1 Taisyklių tipai

| Tipas | Paskirtis | Pavyzdys |
| --- | --- | --- |
| Matomumo (visibleIf) | Rodyti savybę tik kai prasminga | „Kamerų skaičius“ rodomas tik PVC rėmams |
| Leistinų reikšmių (allowedIf) | Susiaurinti reikšmes | Šiaudų stogui leidžiamas tik nuolydis ≥ 40° |
| Numatytosios (defaultIf) | Protingos pradinės reikšmės | 1975 m. mūrinis namas → silikatinės plytos, šiferis, dvigubi mediniai langai |
| Išvestinės (derive) | Apskaičiuojamos reikšmės | Palangės gylis = sienos storis − lango padėtis + išsikišimas |
| Priklausomybės (requires) | Vienas pasirinkimas reikalauja kito | Grindinis šildymas → išlyginamasis sluoksnis ≥ 45 mm |
| Normos (codeCheck) | Įspėjimas, ne draudimas | Laiptų pakopa 2h + b = 600–650 mm; turėklų aukštis ≥ 900 mm (LT), egress window (US IRC) |
| Fizikos (physics) | Statybinės logikos patikra | Garažo anga 5 m be sąramos → įspėjimas; perdangos tarpatramis > 7 m su medinėmis sijomis → įspėjimas |
| Stiliaus (styleHint) | Patarimai, ne taisyklės | Skandinaviškam paketui siūlomi šviesios medienos ir matiniai juodi akcentai |

### 17.2 Taisyklių kalba

Taisyklės rašomos deklaratyviai YAML faile prie klasės, išraiškos – saugi išraiškų kalba (pvz., JSONLogic arba nuosavas mažas DSL su TypeScript interpretatoriumi). Jokio laisvo JavaScript katalogo failuose.

```yaml
rules:
  - id: roof.thatch.min-pitch
    scope: roof
    when: "covering.class == 'roof.covering.thatch'"
    assert: "slopeDeg >= 40"
    severity: warning            # error | warning | info
    message: { lt: "Šiaudų / nendrių stogui reikia ≥ 40° nuolydžio", en: "Thatch needs ≥ 40° pitch" }
  - id: window.sill.depth
    scope: window
    derive:
      sillInside.depth: "host.wall.thickness - position.offsetFromExterior - frame.depth + sillInside.overhang"
  - id: era.1960-1992.lt.defaults
    scope: project
    when: "region == 'LT' and building.yearBuilt between 1960 and 1992 and building.structure == 'masonry'"
    defaults:
      wall.ext.finish: facade.finish.brick.silicate-white
      roof.covering: roof.covering.asbestos-corrugated
      window.frame.material: wood
      window.glazing: double-separate-sash
```

### 17.3 Konfliktų sprendimas

- Naudotojo tiesioginis pasirinkimas visada nugali numatytąją reikšmę.
- Jei naujas pasirinkimas pažeidžia leistinumą, sistema pasiūlo: (a) pakeisti priklausomą reikšmę automatiškai, (b) palikti su įspėjimu, (c) atšaukti.
- Kiekviena taisyklė turi ID ir testus (17.4). Taisyklių grandinės tikrinamos dėl ciklų kompiliavimo metu.

### 17.4 Taisyklių testai

Kiekvienai taisyklei – mažiausiai vienas teigiamas ir vienas neigiamas testas YAML formatu (įvestis → laukiamas rezultatas). CI nepraleidžia katalogo pakeitimų be testų.
