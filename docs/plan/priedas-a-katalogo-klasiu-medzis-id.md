# Priedas A. Katalogo klasių medžis (ID)

Šis medžis – pradinis `packages/catalog/classes/` turinys. Kiekvienas lapas tampa YAML failu su savybėmis iš 8–14 skyrių lentelių. ID formatas: `sritis.elementas.komponentas[.variantas]`. Claude Code pirmiausia sukuria šiuos failus su tuščiais `props`, tada pildo partijomis.

```yaml
site:
  boundary; orientation; terrain: [flat, slope, hill, hollow, heightfield]
  ground-cover: [soil, sand, clay, gravel, stony, leaf-litter]
  context: [street.asphalt, street.gravel, street.dirt, street.pavers, neighbors.massing, forest, field, allotment, urban]
  water-nearby: [lake, river, stream, pond, sea, lagoon, canal, ditch]
  utilities: [power.overhead, power.underground, meter-cabinet, water.mains, water.well, water.borehole, sewer.mains, sewer.treatment-plant, sewer.holding-tank, gas, fiber]
  landmarks: [power-pole, stork-nest, wayside-cross, flagpole, satellite-dish]
  season: [spring-bloom, summer, autumn, winter-snow]
  time-of-day: [day, golden-hour, evening, night]
foundation:
  type: [strip.monolithic, strip.blocks, slab.insulated, slab.on-grade, piles.bored, piles.screw, pier.concrete, pier.brick, pier.stone, basement.full, basement.partial, semi-basement, crawlspace.vented, crawlspace.conditioned, basement.walkout, keller.wu-concrete, keller.masonry]
  material-visible: [concrete, fbs-blocks, expanded-clay-blocks, fieldstone, split-stone, red-brick, icf]
  insulation; waterproofing; drainage; plinth; apron: [concrete, pavers, gravel, slabs, none]
  basement-window; light-well; basement-entry
wall:
  system: [masonry.brick.ceramic, masonry.brick.silicate, masonry.brick.handmade, masonry.block.ceramic, masonry.block.aac, masonry.block.expanded-clay, masonry.block.silicate, masonry.block.cinder, masonry.cavity-wall, log.round.hand-hewn, log.round.cylindrical, log.squared, log.glulam, log.double, timber-frame.platform, timber-frame.holzrahmen, timber-frame.double, mass-timber.clt, panel.prefab, panel.soviet, panel.sip, concrete.monolithic, concrete.icf, concrete.precast, steel.lsf, half-timber.fachwerk, stone.fieldstone, stone.limestone, earth.straw-clay, earth.straw-bale]
  layer-roles: [finish-ext, cladding, ventilation-gap, wind-barrier, insulation, structure, vapor-barrier, service-cavity, board, finish-int]
  insulation-material: [eps.white, eps.graphite, xps, stone-wool, glass-wool, cellulose, wood-fibre, pir, pur, spray-foam, hemp, flax, expanded-clay, sawdust, none]
structure:
  column: [rc, steel.tube, steel.ibeam, timber.solid, timber.glulam, timber.round, masonry, decorative.classical, pilaster]
  beam: [timber.hewn, timber.sawn, timber.glulam, steel, rc, decorative.pu]
  lintel: [rc, steel-angle, timber, brick-arch.segmental, brick-arch.flat, stone]
  retaining-wall: [concrete, gabion, stone, l-element, timber]
slab:
  floor-structure: [precast-hollowcore, rc-monolithic, timber-joists, clt, steel-deck, ceramic-block, brick-vault]
  ground-floor; timber-floor-on-joists; acoustic; openings: [stairwell, double-height, chimney, attic-hatch]
roof:
  shape: [flat.parapet, flat.no-parapet, mono-pitch, gable, hip, pyramid, half-hip, mansard.gambrel, gable.kick-eave, saltbox, sawtooth, barrel, dome, butterfly, green, combined]
  pitch; ridge; eave.overhang; eave.detail: [rafter-tails, rafter-tails.carved, boxed, soffit.boards, soffit.vented, concrete, parapet, none]
  verge: [plain-board, profiled-board, carved-board, carved-board.horse-heads, metal, hidden, brick-to-edge]
  dormer: [gable, shed, hip, eyebrow, round, triangle, wall-dormer, continuous]
  roof-window: [pivot, top-hung, balcony, flat-roof-dome, sun-tunnel]
  chimney: [brick.red, brick.clinker, rendered, metal-clad, stainless-pipe, ceramic-system]
  penetrations: [vent-pipe, soil-stack, hrv-terminal, antenna-mast]
  structure: [rafters, trusses, glulam, exposed-interior, rc-slab]
  underlay: [diffusion-membrane, sarking-boards, bitumen-underlay, roofing-felt]
  flat-build-up: [bitumen, pvc, tpo, epdm, tapered-insulation, green.extensive, green.intensive, gravel, pedestal-tiles]
  covering: [tile.clay.flat, tile.clay.s, tile.clay.double-wave, tile.clay.beaver-tail, tile.clay.roman, tile.concrete, steel-tile.classic, steel-tile.modular, standing-seam.steel, standing-seam.zinc, standing-seam.copper, standing-seam.aluminium, trapezoid, asbestos-corrugated, fibre-cement.slate, bitumen-shingle, asphalt-shingle.3tab, asphalt-shingle.architectural, bitumen-corrugated, natural-slate, wood-shingle, wood-shake, thatch.reed, thatch.straw, roofing-felt, polycarbonate, glass, green, solar-tile]
  gutter: [pvc, steel-coated, zinc, copper, aluminium, k-style, hidden]
  downpipe-end: [barrel, drain, splash-channel, rain-chain]
  snow-guard; ridge-finish; roof-walkway; flashing; lightning-rod
  ornament: [weathervane, horse-heads, cross, spire, sun-motif]
facade:
  zone: [whole, side, storey-band, height-band, gable, polygon, volume, around-openings, element-face]
  joint: [butt, metal-profile.l, metal-profile.z, board-strip, recessed, projecting, shadow-gap]
  finish.brick: [face, clinker, handform, handmade-antique, reclaimed, silicate, soviet-red-common, glazed, long-format, brick-slips, brick-panel, thin-brick-us]
  brick.bond: [stretcher, stack, flemish, english, cross, gothic, herringbone, basket, perforated, projecting-3d]
  brick.joint-profile: [recessed, flush, convex, concave, struck, weathered, glued-no-joint, eroded]
  finish.render: [mineral, silicate, silicone, acrylic, lime, cement, venetian-ext, etics, eifs, stucco-us]
  render.texture: [scraped-1.5, scraped-3, grained, smooth, rough-swept, spritzputz, felted, pebbledash, worm-vertical, worm-horizontal]
  render.decor: [rustication, band, window-surround, cornice, pilaster, pediment, quoin, ornament]
  finish.wood: [shiplap, lap-clapboard, board-and-batten, board-on-board, open-slat, log-imitation, glulam-visible, round-log.corner-notch, round-log.no-overhang, shingle, half-timber]
  wood.species: [pine, spruce, larch.siberian, larch.european, thermo-pine, thermo-ash, cedar, oak, charred-shou-sugi-ban, accoya, kebony, wpc]
  wood.finish: [opaque-paint, stain-transparent, stain-semi, oil, natural-grey, primer, falu-red]
  finish.fibre-cement: [panel.visible-fix, panel.hidden-fix, lap.woodgrain, lap.smooth]
  finish.vinyl: [d4, d5, dutch-lap, board-and-batten]
  finish.metal: [standing-seam, perforated, cassette, corten, trapezoid, acm, slats]
  finish.stone: [granite, limestone, sandstone, slate, fieldstone, manufactured-stone, gabion]
  finish.tile; finish.hpl; finish.glass; finish.green-wall
  finish.unfinished: [eps-exposed, wool-exposed, mesh, housewrap, osb, bare-blocks]
  plinth: [mosaic-render, clinker, stone, stone-imitation, concrete.smooth, concrete.rough, painted-concrete, metal, fieldstone]
  trim: [window-surround.render, window-surround.brick, window-surround.wood-flat, window-surround.carved-crown, window-surround.pu, window-surround.stone]
  shutter: [board-ledged, panel, louvered, decorative-fixed, cut-out-ornament]
  ornament: [band, cornice, dentil, quoin, pilaster, column.doric, column.ionic, column.tuscan, porch-column, sandrik, pediment, bracket, rosette, date-plaque, relief]
  fixtures: [house-number, mailbox, ac-unit, heat-pump-unit, meter-box, hose-holder, flag-holder, planter, birdhouse, satellite-dish]
window:
  opening.shape: [rectangle, square, segmental-arch, semicircle, round, oval, triangle, trapezoid, gothic, free]
  operation: [fixed, side-hung, tilt-turn, bottom-hung, lift-slide, slide, folding, double-hung, single-hung, casement-us, awning, hopper, pivot, french-no-mullion]
  layout: [sections-1..6, transom, bottom-fixed, corner-glass, balcony-door, curtain-wall]
  frame.material: [pvc, wood.pine, wood.spruce, wood.larch, wood.oak, wood.meranti, wood-alu, alu.thermal, alu.cold, steel.slim, composite, vinyl-us, fiberglass-us]
  frame.profile: [square, chamfered, rounded, historic-ogee, minimal-hidden-sash, slim-alu]
  glazing: [single, double-separate-sash, ig-1, ig-2, ig-3]
  glass: [clear, frosted, patterned.rain, patterned.wave, tinted, mirrored, solar-control, laminated, tempered, heated, integral-blinds, stained-glass]
  grilles: [none, true-divided, applied, between-glass]
  grille-pattern: [6-lite, 8-lite, 9-lite, georgian, cross, t, sunburst, prairie]
  sill-inside: [pvc, mdf, wood, granite, marble, quartz, tile, render, terrazzo, none]
  sill-outside: [steel, aluminium, concrete, clinker, stone, wood]
  reveal: [render, plasterboard, pvc, wood, tile]
  shading: [roller.recessed, roller.surface, roller.top-box, raffstore, awning, screen, shutter]
  hardware; insect-screen: [frame, roller, pleated]; security-grille: [wrought, bars, folding]
exterior-door:
  type: [entrance, side, terrace, technical, outbuilding.ledged-braced, barn-slider, double, sidelights-transom, lift-slide-glass, folding-glass]
  leaf.material: [steel, aluminium, wood.solid, wood.panel, pvc, fiberglass, security]
  leaf.design: [flush, grooved, panel-2, panel-4, panel-6, boards.vertical, boards.diagonal, boards.herringbone, glass-strip, glass-round, glass-full, stained-glass, carved-historic]
  handle: [lever-plate, pull-bar, knob, historic-wrought]
  lock: [mechanical, electronic-code, fingerprint]
  accessories: [peephole, knocker, bell, video-intercom]
  threshold: [aluminium, oak, stone, none]
  canopy: [none, glass, polycarbonate, gable-timber, rc-flat, recessed-entry]
garage-door:
  type: [sectional, roller, swing.wood, swing.metal, side-sliding, up-and-over, folding]
  surface: [smooth, ribbed.m, ribbed.l, cassette, woodgrain, windows, glass, clad-flush]
  wicket-door; operator: [electric, manual]
outdoor-space:
  balcony: [rc-cantilever, timber-brackets, timber-posts, steel-hung]
  loggia: [open, glazed.framed, glazed.frameless]
  french-balcony; terrace.base: [on-grade, raised, roof, stepped]
  decking: [pine, thermo, larch, bangkirai, ipe, composite, pavers, stone, porcelain-20mm, concrete, gravel]
  decking.pattern: [lengthwise, crosswise, diagonal, herringbone, picture-frame]
  cover: [none, extended-roof, canopy.glass, canopy.polycarbonate, canopy.timber, pergola.timber, pergola.louvered-alu, awning, side-walls, glass-room]
  veranda: [open, glazed.small-panes, winter-garden, screened-porch]
  porch: [stoop, entrance-platform, front-porch, wrap-around, with-bench]
  railing: [glass.handrail, glass.channel, vertical-bars, cable-rail, wrought, wood-balusters, panels.perforated, panels.hpl, masonry-parapet, carved-boards]
interior:
  partition: [plasterboard.metal, plasterboard.timber, masonry, silicate-panel, timber-boards, log, glass.frameless, glass.loft, shelving, sliding-wall]
  wall-finish: [paint, decorative-plaster, wallpaper, wood-panelling, wainscot, acoustic-slats, mouldings, tiles, exposed-brick, stone, cork, fabric, mirror, pvc-panel, mdf-panel, upholstered, wall-rug, unfinished]
  floor-layer: [base, heating, screed, waterproofing, underlay]
  floor-covering: [parquet, floorboards, laminate, vinyl, linoleum, tile, stone, terrazzo, concrete, microcement, resin, carpet, cork, rubber, osb]
  parquet.pattern: [plank-1strip, plank-2strip, plank-3strip, herringbone-90, herringbone-45, chevron, square, versailles, chantilly, mosaic-soviet, end-grain, frieze]
  tile.pattern: [straight, offset-half, offset-third, herringbone, diagonal, checker, carpet-border, border-frieze]
  skirting: [none-shadow-gap, mdf, wood, pvc-cable, aluminium, tile, plaster]
  transition: [none, metal, threshold.wood, threshold.stone, cork]
  ceiling.shape: [flat, sloped, cathedral, tray, coffered, vaulted, stepped, dropped-zone]
  ceiling.finish: [plaster, plasterboard, stretch.matte, stretch.gloss, stretch.printed, stretch.backlit, suspended-tiles, wood-boards, pvc-boards, eps-tiles, acoustic, exposed-concrete, boards-with-battens]
  ceiling.beams; cornice: [none, gypsum, pu, shadow-gap, led-cove]; rosette
  door.type: [swing.single, swing.double, pocket, barn-slider, folding, swing-both, flush-hidden, opening-only]
  door.leaf: [flush, grooved, panel-1..6, glass-partial, glass-wave-90s, stained, glass-frameless, glass-loft, boards, soviet-top-glass, printed, mirror]
  door.frame: [classic-architrave, hidden, steel-soviet, portal]
  stair.shape: [straight, l-landing, l-winder, u, spiral, curved, alternating-tread, ladder, attic-folding]
  stair.structure: [double-stringer, mono-stringer, cantilever, rc, wall-and-stringer, suspended]
  stair.tread: [oak, ash, pine, beech, stone, terrazzo, concrete, tile, microcement, carpet, glass, metal]
  stair.riser: [open, closed.same, closed.white, contrast, led]
kitchen:
  layout: [single-wall, galley, l, u, g, island, island-l, niche, hidden, pantry]
  front.style: [handleless-gola, flat-handles, shaker, classic-panel, fluted, slatted, glass, groove-grip, soviet-flat, nineties-wood-edge]
  front.material: [lmdp, mdf-painted, mdf-foil, acrylic, veneer, solid, hpl, fenix, ceramic, steel, concrete]
  worktop: [laminate, compact-hpl, wood, quartz, granite, marble, quartzite, sintered-stone, concrete, steel, solid-surface, tile]
  backsplash; sink; tap; hob; hood; oven; appliances
bathroom:
  bathtub: [built-in, freestanding.modern, freestanding.clawfoot, corner, asymmetric, whirlpool, cast-iron]
  shower: [cabin.quadrant, cabin.pentagon, cabin.square, tray, walk-in, curtain, over-bath]
  wc: [wall-hung, close-coupled, shower-toilet, soviet-high-tank, outhouse]
  basin: [on-vanity, countertop, inset, wall-hung, pedestal, double]
  vanity; mirror; towel-rail; fixtures-finish: [chrome, matte-black, brushed-nickel, brass, gold, copper, white]
sauna:
  type: [finnish, steam, infrared, smoke, barrel, hot-tub]
  lining: [aspen, alder, linden, cedar, abachi, thermo-aspen, salt-bricks, log, stone-wall]
  stove: [electric, wood, mass-stove]
builtins: [wardrobe.hinged, wardrobe.sliding, walk-in, hallway, bookcase, tv-wall, window-seat, laundry, utility, eaves-storage]
fireplace:
  type: [wood-insert, open, gas, bioethanol, electric, stove.freestanding, pellet-stove]
  form: [front, corner, double-sided, three-sided, island, tunnel]
  tiled-stove: [rectangular, with-bench, round-dutch, with-cooktop, with-bread-oven]
mep:
  heat-source; emitter; radiator: [steel-panel, cast-iron-soviet, aluminium, designer-vertical, column, low-floor]
  ventilation; cooling; water; hot-water; sewage; rainwater; irrigation
  electrical: [socket-series, switch-series, lighting.downlight, lighting.track, lighting.strip, lighting.pendant, lighting.chandelier, lighting.ceiling, lighting.wall, lighting.mirror, exterior-light, security, smart-home, ev-charger]
  renewables: [pv.roof, pv.integrated, pv.ground, pv.carport, solar-thermal, battery, wind-small, inverter]
site-element:
  fence: [picket, horizontal-boards, double-sided-boards, louvered, lattice, wattle, rail-rustic, palisade, picket-us, split-rail-us, welded-panel, chain-link, wrought, metal-slats, trapezoid, euro-picket, perforated, corten, masonry.brick, masonry.fieldstone, split-block, gabion, rc-panel-soviet, combined]
  hedge: [thuja, spruce, hornbeam, privet, box, informal]
  gate: [swing.double, swing.single, sliding.rail, sliding.cantilever, rustic-ledged, rustic-poles]
  paving: [pavers.concrete, pavers.clinker, setts.granite, cobbles, asphalt, gravel, concrete.smooth, concrete.exposed, grass-grid, wheel-tracks, soil]
  paving.pattern: [herringbone, stretcher, basket, circles, framed]
  curb; path: [stepping-stones, soviet-slabs, boardwalk, gravel, mulch]
  lawn; tree; shrub; bed; vegetable-garden; climber
  water: [pond.natural, pond.liner, pond.decorative, swimming-pond, pool.inground, pool.above-ground, pool.enclosure, hot-tub.wood, hot-tub.acrylic, well.dug, well.sweep, well.windlass, well.hand-pump]
  outbuilding: [garage, carport, shed, barn, granary, cellar.earth, woodshed, sauna, greenhouse, gazebo, bbq-hut, outdoor-kitchen, fire-pit, playground, sports-court, kennel, coop, beehive, compost, bin-store, outhouse, clothesline]
condition:
  age; maintenance; completion: [foundation, shell, closed, partial-finish, finished]; overgrowth; damage; season; staging
```
