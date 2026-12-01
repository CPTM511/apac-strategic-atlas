// Game scenery follows the TC-HICT quay axis on the Cat Hai shoreline.
(() => {
  const palette = {
    quay: "#737f77", selected: "#8c9380", closed: "#715650", concrete: "#9d9b83", marking: "#ddc8a2",
    pavement: "#596965", road: "#3e5355", wall: "#c0b9a3", roof: "#607f87", steel: "#284951",
    crane: "#ddb572", stowed: "#ad9381", stop: "#f18b72", yellow: "#e6be78", green: "#7da799",
    red: "#ac6253", blue: "#557f97", tan: "#c2a271", hull: "#2a5165", deck: "#55737d", ivory: "#ebdfc9",
  };
  const {part, slab, box} = corridorTerminalGeometry([106.908, 20.7997222], -60, palette);
  const cargo = ["green", "blue", "red", "tan"];
  const series = (length, first, step, draw) =>
    Array.from({length}, (_, index) => draw(first + index * step, index));
  const direct = "haiPhongDirect";
  const feeder = "haiPhongTuas";
  const handling = "lachHuyen";
  const berths = [
    {stage: direct, x: -174, cranes: [-287, -174, -61], vessel: 273},
    {stage: feeder, x: 174, cranes: [61, 174, 287], vessel: 208},
  ];

  const yard = [
    slab("container-yard", 0, -242, 654, 216, "pavement", {terminalStage: handling, selectable: true}),
    slab("yard-loop", 0, -135, 655, 19, "road"),
    slab("yard-loop", 0, -335, 655, 22, "road"),
    ...[-320, -102, 102, 320].map(x => slab("yard-road", x, -237, 13, 212, "road")),
    ...series(19, -306, 34, x => slab("lane-dash", x, -137, 11, 1.5, "marking")),
    ...series(18, -307, 36, x => slab("lane-dash", x, -336, 10, 1.5, "marking")),
    ...[-165, -196, -228, -259, -289, -315].flatMap((y, row) =>
      [-294, -70, 142].flatMap((start, section) => series(5, start, 34, (x, column) => [
        slab("yard-bay-mark", x, y + 8, 28, 1.25, "marking"),
        box("yard-containers", x, y, 26, 7.5, cargo[(row + column + section) % cargo.length],
          4 + (row * 2 + column + section) % 3 * 2.8),
      ]).flat())),
    box("inspection-shed", -216, -381, 102, 43, "wall", 13),
    ...series(5, -250, 17, x => box("shed-roof-span", x, -381, 15, 38, "roof", 16, 13)),
    box("maintenance-shed", 188, -380, 83, 36, "wall", 13),
    box("maintenance-roof", 188, -380, 82, 35, "roof", 16, 12),
    slab("truck-court", 2, -374, 184, 64, "concrete"),
    ...series(9, -68, 16, x => slab("truck-space", x, -375, 1.4, 21, "marking")),
    ...[-206, -42, 145, 258].map(x => box("yard-light", x, -327, 2.5, 2.5, "steel", 18)),
  ];
  const protection = [
    slab("power-protection-pad", 109, -385, 43, 38, "concrete"),
    ...[-13, 0, 13].map(dx => box("storm-protection-unit", 109 + dx, -386, 7, 12, "green", 7, 2)),
    box("wind-screen", 109, -370, 39, 2, "steel", 11),
    box("wind-screen", 130, -385, 2, 28, "steel", 11),
  ];

  function crane(x, closed) {
    const material = closed ? "stowed" : "crane";
    return [
      ...[-10, 10].flatMap(dx => [-112, -79].map(y =>
        box("quay-crane-leg", x + dx, y, 5, 5, material, 46))),
      box("quay-crane-portal", x, -96, 25, 43, material, 51, 46),
      box("quay-crane-mast", x, -105, 9, 9, material, 69, 46),
      closed ? box("stowed-crane-boom", x, -83, 8, 13, "stowed", 82, 51)
        : box("working-crane-boom", x, -33, 7, 146, "crane", 56, 50, "span"),
      ...(!closed ? [box("crane-trolley", x, 4, 8, 8, "steel", 50, 43, "span")] : []),
    ];
  }

  function ship({x, stage, vessel: length}, index) {
    const y = 43, start = x - length / 2, end = x + length / 2;
    const hull = part("container-ship", [[start, y - 10], [start + 15, y - 19], [end - 36, y - 19],
      [end, y - 4], [end, y + 4], [end - 36, y + 19], [start + 15, y + 19], [start, y + 10]],
    "hull", "water", {height: 9, selectable: true, terminalStage: stage});
    return [hull, box("ship-deck", x - 9, y, length - 57, 31, "deck", 10, 8, "water"),
      ...series(Math.floor((length - 83) / 23), start + 57, 23, (bay, i) =>
        [-9, 0, 9].map((lane, row) => box("ship-containers", bay, y + lane, 18, 6.8,
          cargo[(index + row + i) % cargo.length], 14 + (i + row) % 3 * 2.5, 10, "water"))).flat(),
      box("bridge", start + 31, y, 20, 25, "ivory", 24, 9, "water"),
      box("bridge-glazing", start + 36, y, 5, 23, "steel", 23, 18, "water"),
      box("funnel", start + 19, y + 3, 7, 7, "red", 28, 20, "water")];
  }

  const ships = berths.map(ship);
  const trucks = [-285, -192, -98, 12, 111, 207].map((x, i) => [
    box("yard-tractor", x, -139, 17, 5, "steel", 3.2),
    box("yard-trailer", x - 2, -139, 11, 4.7, cargo[i % cargo.length], 6.3, 3.1),
  ]);
  const frames = new Map();
  (window.ATLAS_TERMINAL_SCENES ??= {})["lach-huyen"] = (handled, used, stage, stock, status = {}) => {
    const closed = berths.map(({stage}) => status.capacity?.[stage] === 0);
    const alongside = berths.map(({stage}, i) => !closed[i] && used[stage] > 0);
    const working = Math.min(trucks.length, Math.ceil(handled / 3));
    const key = [stage, ...closed, ...alongside, working, !!status.protected, !!status.repair].join("/");
    if (!frames.has(key)) frames.set(key, {type: "FeatureCollection", features: [
      ...yard,
      ...(status.protected ? protection : []),
      ...(status.repair ? [
        box("repair-vehicle", -53, -123, 19, 6, "yellow", 5),
        box("repair-vehicle", -89, -123, 16, 6, "yellow", 4),
      ] : []),
      ...berths.flatMap(({stage: id, x, cranes}, i) => [
        slab("berth-zone", x, -93, 345, 58, closed[i] ? "closed" : stage === id ? "selected" : "quay",
          {terminalStage: id, selectable: true}),
        slab("quay-edge", x, -65, 344, 4, closed[i] ? "stop" : "ivory"),
        slab("crane-rail", x, -79, 325, 2, "steel"),
        slab("crane-rail", x, -112, 325, 2, "steel"),
        ...series(9, x - 148, 37, px => closed[i]
          ? box("berth-barricade", px, -71, 16, 4, "stop", 3)
          : slab("bollard", px, -69, 3.6, 4, "steel")),
        ...cranes.flatMap(px => crane(px, closed[i])),
        ...(alongside[i] ? ships[i] : []),
      ]),
      ...trucks.slice(0, working).flat(),
    ]});
    return frames.get(key);
  };
})();
