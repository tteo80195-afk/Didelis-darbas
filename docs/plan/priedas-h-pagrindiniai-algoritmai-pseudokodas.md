# Priedas H. Pagrindiniai algoritmai (pseudokodas)

### H.1 Sienų sankirtos su sluoksniais

```ts
// Įvestis: sienos (ašis, sluoksniai), sankirtų grafas
// Išvestis: kiekvieno sluoksnio 2D kontūras plane
function resolveWallJoins(walls: Wall[]): LayerOutline[] {
  const graph = buildJoinGraph(walls, toleranceMm = 2);     // mazgai = ašių galai ir sankirtos
  for (const node of graph.nodes) {
    const incident = sortByAngle(node.walls);               // pagal laikrodžio rodyklę
    for (const [w1, w2] of consecutivePairs(incident)) {
      for (const role of LAYER_PRIORITY) {                  // structure > insulation > cladding > finish
        const l1 = w1.layer(role), l2 = w2.layer(role);
        if (l1 && l2 && compatible(l1, l2)) miterJoin(l1, l2, node);   // to paties tipo sluoksniai susijungia
        else if (l1 && l2) butJoin(higherPriority(l1, l2), lower(l1, l2), node);
      }
    }
    if (incident.length === 1) capEnd(incident[0], node);   // laisvas galas
  }
  return graph.walls.flatMap(w => w.layers.map(l => l.outline));
}
```

Svarbu: fasado apdailos sluoksniai (lentos, plytos) apgaubia kampą kaip „finish wraps“, kad kampinės lentos ir plytų rišimas kampe būtų teisingi; vidaus apdaila nutrūksta ties pertvara.

### H.2 Stogas: svertinis tiesusis skeletas

```ts
// Įvestis: tūrio kontūras (CCW), kiekvienai briaunai – nuolydis (0..90°, 90 = frontonas), karnizo išsikišimas
// Išvestis: stogo plokštumos (šlaitai), kraigai, slėniai, frontonai
function generateRoof(outline: Polygon, edges: EdgeSpec[]): RoofSurfaces {
  const eaveOutline = offsetPolygon(outline, edges.map(e => e.overhang));
  const weights = edges.map(e => e.slopeDeg >= 90 ? 0 : Math.tan(rad(e.slopeDeg)));
  const skeleton = weightedStraightSkeleton(eaveOutline, weights);   // įvykių eilė: edge & split events
  const faces = skeleton.faces.map(f => liftFace(f, weights));       // kiekviena briauna → šlaito plokštuma
  const gables = edges.filter(e => e.slopeDeg >= 90).map(e => gableWall(e, faces));
  if (spec.halfHip) clipHipAtHeight(faces, spec.halfHip.height);
  if (spec.mansard) splitByBreakLine(faces, spec.mansard.breakHeight, spec.mansard.upperSlope);
  return classify(faces, gables);   // ridge / hip / valley / eave / verge briaunų žymės detalėms
}
```

Stogai kelių tūrių sankirtose: kiekvienam tūriui generuojamas atskiras stogas, tada CSG sankirta su aukštesniais tūriais ir automatinis slėnių / sankirtų su sienomis apskardinimo kūrimas. Kraštiniai atvejai (lygiagrečios briaunos su vienodu svoriu, labai trumpos briaunos) sprendžiami tolerancijomis ir testų rinkiniu.

### H.3 Zonų išdėstymas fasade

```ts
function layoutFacadeZones(face: WallFace, zones: Zone[]): ZoneRegion[] {
  const base = face.polygon2D;                        // fasadas išskleistas į plokštumą (u,v)
  const holes = face.openings.map(o => o.outline2D);
  let remaining = difference(base, holes);
  const regions = [];
  for (const z of sortBy(zones, z => -z.priority)) {
    const shape = intersect(zoneShapeToPolygon(z.shape, face), remaining);
    regions.push({ zone: z, polygon: shape });
    remaining = difference(remaining, shape);         // aukštesnio prioriteto zona „iškerpa“
  }
  return addJoints(regions, face.jointSpec);          // sandūrų profiliai tarp zonų
}
```

### H.4 Raštų (PatternSpec) generavimas

- Plytos, lentos, plytelės, parketas: raštas aprašomas kaip pasikartojantis vienetas („tile“) su vienetų stačiakampiais / daugiakampiais ir siūlių tinklu.
- Realiu laiku: šaderis skaičiuoja vieneto ID iš (u,v), pagal ID parenka spalvos variaciją iš `mixPalette`, tekstūros pasukimą ir poslinkį (be pasikartojimo).
- Fotorealistiniam renderiui ir LOD 300: geometrinis išspaudimas (displacement) arba tikrų vienetų instancijos (plytų kampai, lentų profiliai).
- Kampai ir angos: rašto fazei kiekviena fasado plokštuma pradėta nuo kampo, kad plytų rišimas kampuose sutaptų (kampo taisyklė pagal rišimo tipą).

### H.5 Būklės efektai

- Nešvarumai ir dėmės: procedūriniai žemėlapiai pagal geometriją (po palangėmis, ties latakų nuotėkiais, cokolio zonoje), stiprumas = `effects.dirt`.
- Samanos ir kerpės: šiaurės ir pavėsių pusės, horizontalūs paviršiai, stogo apatinė dalis.
- Nusilupę dažai: dviejų medžiagų maišymas pagal triukšmo kaukę (dažai → pagrindo mediena).
- Trūkstamos lentos / išdaužti langai: deterministinis atsitiktinumas pagal `variantSeed`, kad renderis kartotųsi.

### H.6 Kiekiai

```ts
function quantities(model: DerivedModel, region: Region): QuantityLine[] {
  return model.elements.flatMap(el => el.layers.map(layer => ({
    classRef: layer.materialId,
    unit: unitFor(layer.materialId),                 // m2 / m3 / m / pcs
    net: measure(layer, unitFor(layer.materialId)),  // iš geometrijos, be angų
    gross: applyWaste(net, wasteFor(layer.materialId)),
    group: costGroup(el, region)                     // LT darbai | DIN 276 KG | MasterFormat
  })));
}
```
