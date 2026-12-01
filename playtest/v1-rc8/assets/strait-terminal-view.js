// Authored game scenery in local metres. Placement follows the atlas shoreline.
(() => {
  const terminalColors = {
    apron: "#647274", pavement: "#505e61", road: "#35464d", rail: "#273b43", edge: "#9da7a0",
    line: "#b3bfb3", safety: "#e9bc70", gantry: "#d4ad72", mast: "#466474",
    roof: "#7696a0", wall: "#4a6772", hull: "#28495b", deck: "#465e64", bridge: "#dedfd0",
    copper: "#b86c54", blue: "#6a9cac", ivory: "#c3ad80", green: "#6e9c88",
    water: "#244e5b", shadow: "#193a43", concrete: "#92988f", divider: "#819397",
  };
  const rows = (count, first, space, build) => Array.from({length: count}, (_, index) => build(first + index * space, index));
  const containers = ["copper", "blue", "green", "ivory", "wall"];

  function terminalModel(origin, heading = 0, colors = {}) {
    const {part, rectangle, slab, box, offset} = corridorTerminalGeometry(origin, heading, {...terminalColors, ...colors});
    function road(from, to, width) {
      const east = to[0] - from[0], north = to[1] - from[1];
      const scale = width / (2 * Math.hypot(east, north));
      const dx = north * scale, dy = -east * scale;
      return part("service-road", [
        [from[0] + dx, from[1] + dy], [to[0] + dx, to[1] + dy],
        [to[0] - dx, to[1] - dy], [from[0] - dx, from[1] - dy],
      ], "road", "land");
    }

    function crane(x, y, orientation = 1, reach = 99) {
      return [
        ...[-9, 9].flatMap(dx => [0, 32].map(dy =>
          box("quay-crane-leg", x + dx, y + dy * orientation, 4, 5, "gantry", 52))),
        box("quay-crane-portal", x, y + 16 * orientation, 25, 37, "gantry", 56, 51),
        box("quay-crane-boom", x, y + (reach / 2 - 5.5) * orientation, 5, reach, "safety", 59, 55, "span"),
        box("quay-crane-mast", x, y + 9 * orientation, 6, 9, "mast", 71, 55),
        box("quay-crane-trolley", x, y + 32 * orientation, 8, 9, "rail", 55, 45),
      ];
    }

    function ship(x, y, length, beam, berth) {
      const from = x - length / 2, to = x + length / 2, halfBeam = beam / 2;
      const hull = part("container-ship", [
        [from, y - halfBeam * .64], [from + 12, y - halfBeam], [to - 28, y - halfBeam],
        [to, y - 4], [to, y + 4], [to - 28, y + halfBeam], [from + 12, y + halfBeam], [from, y + halfBeam * .64],
      ], "hull", "water", {height: 9});
      const bays = Math.floor((length - 80) / 22);
      return [
        hull,
        box("ship-deck", x - 10, y, length - 51, beam - 8, "deck", 9.5, 9, "water"),
        ...rows(bays, from + 58, 22, (bay, column) => [-.27, 0, .27].map((lane, stack) =>
          box("deck-containers", bay, y + lane * beam, 17, beam * .22, containers[(column * 3 + stack + berth) % containers.length],
            13 + ((column + stack + berth) % 3) * 2.6, 9.5, "water"))).flat(),
        box("bridge", from + 29, y, 19, beam - 13, "bridge", 23, 9, "water"),
        box("bridge-glazing", from + 36, y, 2.5, beam - 15, "mast", 21.3, 18.7, "water"),
        box("ship-funnel", from + 19, y + 3, 6, 7, "copper", 29, 23, "water"),
      ].map(feature => ({...feature, properties: {...feature.properties, berth}}));
    }

    function transferVehicle(x, y, index, travel = 70) {
      const [motionLng, motionLat] = offset(travel, 0);
      const departure = index % 3 * 230;
      return [
        box("guided-vehicle", x, y, 15, 5.5, "rail", 2.6),
        box("vehicle-container", x - 1.6 * Math.sign(travel), y, 9.8, 4.1, containers[index % containers.length], 5.9, 2.6),
      ].map(feature => ({...feature, properties: {...feature.properties, motionLng, motionLat, departure}}));
    }
    return {part, rectangle, slab, box, road, crane, ship, transferVehicle};
  }

  function terminalFrames(terminal, ships, vehicles, lotsPerVehicle, shipsAtLoad) {
    const frames = new Map();
    return (handled) => {
      const working = Math.min(vehicles.length, Math.ceil(handled / lotsPerVehicle));
      if (!frames.has(working)) {
        frames.set(working, {type: "FeatureCollection", features: [
          ...terminal, ...ships.slice(0, shipsAtLoad(working)).flat(), ...vehicles.slice(0, working).flat(),
        ]});
      }
      return frames.get(working);
    };
  }

  function tuas() {
    const {part, rectangle, slab, box, road, crane, ship, transferVehicle} = terminalModel([103.6229, 1.235], 0, {
      apron: "#788681", pavement: "#536669", gantry: "#d5c6a5", safety: "#f1c068", roof: "#86a2a7",
    });
    const fender = (x, y) => box("quay-fender", x, y, 6, 4, "rail", 4);
    const quayShadow = (x, y, width, depth, opacity) =>
      part("quay-shadow", rectangle(x, y, width, depth), "shadow", "water", {opacity});
    // The north quay runs slightly diagonally along the surveyed shore.
    const northStart = -466, northEnd = 726;
    const northEdge = x => 1139 - .012 * x;
    const northShade = (offset, depth, opacity) => part("quay-shadow", [
      [northStart, northEdge(northStart) - offset], [northEnd, northEdge(northEnd) - offset],
      [northEnd, northEdge(northEnd) - offset - depth], [northStart, northEdge(northStart) - offset - depth],
    ], "shadow", "water", {opacity});
    const yard = [
      slab("transfer-yard", -870, -124, 306, 284, "pavement"),
      slab("yard-apron", -870, -124, 282, 264, "apron"),
      road([-1025, -277], [-481, -270], 19),
      road([-1025, -277], [-1025, 66], 18),
      road([-1025, 66], [-735, 66], 18),
      road([-735, 66], [-604, 102], 18),
      ...[-226, -179, -132, -85, -38].flatMap((lane, index) => [
        slab("guide-lane", -868, lane + 19, 256, 6, "divider"),
        slab("yard-rail", -872, lane - 17, 260, 2.2, "rail"),
        ...rows(7, -980, 37, x => slab("bay-marker", x, lane + 23, 1.6, 6.5, "safety")),
        ...yardStacks(box, -981, [lane], index === 1 ? 5 : 7),
      ]),
      ...[-199, -105].flatMap((y) => [
        slab("yard-crane-shadow", -929, y - 13, 81, 8, "shadow", {opacity: .42}),
        ...[-963, -894].map(x => box("yard-gantry-leg", x, y, 5, 6, "gantry", 18)),
        box("yard-gantry-beam", -928.5, y, 80, 7, "safety", 20, 17),
        box("yard-gantry-trolley", -930, y, 9, 9, "wall", 16, 12),
      ]),
      slab("charging-court", -852, 22, 242, 42, "concrete"),
      box("charging-substation", -953, 22, 22, 30, "wall", 9),
      ...rows(7, -904, 25, x => [
        slab("charging-bay", x, 17, 16, 25, "divider"),
        box("charger", x, 32, 5, 4, "safety", 4),
      ]).flat(),
      ...[-390, 284].flatMap(x => [
        slab("swing-yard", x, 1669, 464, 58, "pavement"),
        slab("yard-service-lane", x, 1650, 459, 14, "road"),
        ...yardStacks(box, x - 186, [1676, 1689], 10),
        ...[-148, 154].map(offset => box("yard-service-cabinet", x + offset, 1656, 14, 9, "roof", 6)),
      ]),
      slab("service-court", -365, -331, 252, 61, "pavement"),
      box("terminal-gate", -414, -330, 53, 26, "wall", 10),
      box("terminal-gate-roof", -414, -330, 59, 32, "roof", 12, 10),
      ...rows(7, -356, 16, x => slab("marshalling-strip", x, -330, 1.6, 44, "line")),
      slab("service-court", 116, -327, 572, 53, "concrete"),
      ...rows(16, -152, 34, x => slab("marshalling-strip", x, -327, 2, 42, "line")),
      ...yardStacks(box, -148, [-323], 7),
    ];
    const terminal = [
      quayShadow(-32, 359, 1043, 8, .62),
      quayShadow(-32, 370, 1044, 14, .38),
      quayShadow(-32, 384, 1040, 14, .22),
      northShade(6, 8, .6),
      northShade(14, 12, .35),
      northShade(26, 14, .2),
      road([-486, 282], [-646, 282], 25),
      road([-646, 278], [-646, 1018], 25),
      road([-646, 1015], [-706, 1197], 25),
      road([-706, 1194], [-706, 1746], 29),
      road([-708, 1213], [-455, 1213], 23),
      slab("quay-apron", -32, 292, 1045, 108, "apron", {selectable: true}),
      slab("quay-edge", -32, 343, 1045, 5, "edge"),
      slab("quay-safety-edge", -32, 335, 1034, 2.5, "safety"),
      ...rows(26, -532, 40, x => slab("apron-joint", x, 305, 1.7, 56, "divider", {opacity: .61})),
      slab("quay-service-lane", -32, 261, 1041, 24, "road"),
      slab("crane-rail", -32, 289, 1028, 2.4, "rail"),
      slab("crane-rail", -32, 321, 1028, 2.4, "rail"),
      ...rows(26, -535, 40, x => slab("lane-divider", x, 261, 14, 1.6, "line")),
      ...rows(23, -530, 45, x => slab("bollard-pad", x, 340, 5, 4, "rail")),
      ...rows(22, -522, 47, x => fender(x, 343)),
      ...[-328, -134, 57, 235, 403].flatMap(x => crane(x, 289)),
      slab("service-road", 472, -8, 35, 536, "road"),
      slab("service-road", -486, -8, 37, 536, "road"),
      slab("access-road", -8, -270, 995, 36, "road"),
      ...rows(14, -248, 37, y => slab("road-centreline", 472, y, 1.8, 15, "line")),
      ...rows(14, -248, 37, y => slab("road-centreline", -486, y, 1.8, 15, "line")),
      ...rows(24, -468, 39, x => slab("road-centreline", x, -270, 16, 1.8, "line")),
      slab("service-court", -660, 160, 240, 217, "pavement"),
      box("operations-building", -685, 186, 129, 83, "wall", 17),
      ...rows(6, -730, 18, x => box("operations-roof-bay", x, 186, 10.5, 70, "roof", 19, 17)),
      box("workshop", -639, 102, 103, 46, "wall", 12),
      ...rows(7, -749, 23, x => slab("workshop-bay", x, 69, 1.4, 19, "line")),
      slab("opposite-quay", 130, 1190, 1195, 80, "apron", {selectable: true}),
      part("opposite-apron", [
        [northStart, northEdge(northStart)], [northEnd, northEdge(northEnd)],
        [northEnd, 1152], [northStart, 1152],
      ], "edge", "land", {selectable: true}),
      slab("opposite-edge", 130, 1152, 1195, 4, "edge"),
      slab("opposite-service-lane", 130, 1213, 1195, 23, "road"),
      ...rows(26, -445, 45, x => fender(x, northEdge(x) + 3)),
      ...rows(28, -439, 42, x => slab("lane-divider", x, 1213, 15, 1.6, "line")),
      ...[-244, -64, 140, 347, 554].flatMap(x => crane(x, 1190, -1)),
      slab("upper-service-road", -149, 1732, 2067, 33, "road"),
      ...rows(34, -1130, 59, x => slab("road-centreline", x, 1732, 18, 1.8, "line")),
      ...yard,
    ];
    const moored = [
      ship(-283, 390, 302, 42, 1),
      ship(238, 385, 218, 32, 3),
      ship(-33, 1103, 258, 37, 0),
    ];
    const vehicles = [[-451, 261], [-289, 261], [-159, 261], [16, 261], [-220, 1213], [354, 261], [-381, -270], [290, 1213]]
      .map(([x, y], index) => transferVehicle(x, y, index));
    return terminalFrames(terminal, moored, vehicles, 4, working => Math.min(moored.length, Math.ceil(working / 2)));
  }

  function yardStacks(box, first, lanes, columns) {
    return lanes.flatMap((lane, row) => rows(columns, first, 38, (x, column) =>
      [-5, 5].map((offset, index) => box("yard-containers", x, lane + offset, 30, 7,
        containers[(row * 2 + column + index) % containers.length], 4 + ((column + row + index) % 3) * 3))).flat());
  }

  function pelepas() {
    // The modeled strip follows the west-facing linear quay and yard behind it.
    const {slab, box, road, crane, ship, transferVehicle} = terminalModel([103.54729, 1.35665], 107,
      {gantry: "#cc806d", safety: "#f4bf84", roof: "#8cada8", hull: "#31586e"});
    const lanes = [-229, -273, -317, -361];
    const quay = [
      slab("quay-apron", 0, -100, 1010, 118, "apron", {selectable: true}),
      slab("quay-edge", 0, -44, 1010, 5, "edge"),
      slab("quay-safety-edge", 0, -53, 996, 2.5, "safety"),
      ...[-91, -59].map(y => slab("crane-rail", 0, y, 984, 2.5, "rail")),
      ...[-437, -284, -114, 57, 230, 401].flatMap(x => crane(x, -91, 1, 147)),
      ...rows(25, -480, 40, x => slab("bollard-pad", x, -48, 6, 5, "rail")),
      slab("service-road", 0, -153, 1020, 29, "road"),
      ...rows(25, -480, 40, x => slab("lane-divider", x, -153, 16, 1.8, "line")),
      slab("container-yard", 0, -286, 888, 243, "pavement"),
      ...[-463, 0, 464].map(x => road([x, -158], [x, -426], 21)),
      ...lanes.map(y => slab("yard-marking", 0, y - 19, 880, 1.7, "line")),
      ...yardStacks(box, -409, lanes, 10),
      ...yardStacks(box, 46, lanes, 10),
      slab("gate-lane", 0, -403, 952, 27, "road"),
      box("gate-house", -285, -447, 78, 24, "roof", 9),
      box("service-shed", 291, -455, 180, 46, "wall", 15),
      ...rows(5, 227, 32, x => box("shed-roof-bay", x, -455, 23, 44, "roof", 17, 15)),
    ];
    const ships = [ship(-250, 57, 325, 46, 2), ship(254, 55, 278, 39, 1)];
    const vehicles = [-435, -318, -112, 76, 260, 416].map((x, index) => transferVehicle(x, -153, index));
    return terminalFrames(quay, ships, vehicles, 2, working => Math.min(2, Math.ceil(working / 2)));
  }

  function batuAmpar() {
    // A compact stretch of the north quay, its container yard, and truck courts.
    const {slab, box, crane, ship, transferVehicle} = terminalModel([104.01810, 1.19245], 0,
      {gantry: "#739fb8", safety: "#f0c777", roof: "#9cac9b", hull: "#35586a", pavement: "#606d63"});
    const lanes = [-211, -246, -281, -316];
    const quay = [
      slab("quay-apron", 0, -119, 318, 91, "apron", {selectable: true}),
      slab("quay-edge", 0, -76, 315, 4, "edge"),
      slab("quay-safety-edge", 0, -82, 310, 2.4, "safety"),
      ...[-118, -86].map(y => slab("crane-rail", 0, y, 304, 2.4, "rail")),
      ...[-100, 0, 99].flatMap(x => crane(x, -118, 1, 161)),
      ...rows(12, -145, 26, x => slab("bollard-pad", x, -78, 4, 4, "rail")),
      slab("quay-service-lane", 0, -159, 316, 24, "road"),
      ...rows(11, -140, 28, x => slab("lane-divider", x, -159, 11, 1.5, "line")),
      slab("container-yard", 1, -269, 272, 176, "pavement"),
      ...[-142, 140].map(x => slab("service-road", x, -266, 17, 230, "road")),
      ...lanes.map(y => slab("yard-marking", 1, y - 15, 254, 1.5, "line")),
      ...yardStacks(box, -105, lanes, 6),
      slab("truck-court", 0, -362, 274, 39, "road"),
      ...rows(8, -101, 27, x => slab("truck-bay", x, -362, 1.6, 23, "line")),
      box("customs-shed", -61, -437, 129, 55, "wall", 15),
      ...rows(5, -107, 22, x => box("customs-roof-bay", x, -437, 15, 46, "roof", 17, 15)),
      box("dispatch-office", 88, -418, 65, 31, "roof", 12),
    ];
    const ships = [ship(-32, 22, 208, 32, 0)];
    const vehicles = [-131, -84, -34, 18, 71, 122].map((x, index) =>
      transferVehicle(x, index % 2 ? -153 : -165, index, index % 2 ? -43 : 43));
    return terminalFrames(quay, ships, vehicles, 2, working => Number(working > 0));
  }

  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  for (const [id, create] of Object.entries({tuas, ptp: pelepas, "batu-ampar": batuAmpar})) {
    let frame;
    scenes[id] = (handled) => (frame ??= create())(handled);
  }
})();

const atlasTerminalActivityDuration = 7200;

function atlasTerminalActivityFrame(vehicles, elapsed) {
  return collection(vehicles.features.map(feature => {
    const {motionLng, motionLat, departure} = feature.properties;
    const cycle = Math.max(0, Math.min(1, (elapsed - departure) / (atlasTerminalActivityDuration - departure)));
    const fraction = Math.sin(cycle * Math.PI) ** 2;
    const ring = feature.geometry.coordinates[0].map(([lng, lat]) =>
      [lng + motionLng * fraction, lat + motionLat * fraction]);
    return {...feature, geometry: {type: "Polygon", coordinates: [ring]}};
  }));
}
