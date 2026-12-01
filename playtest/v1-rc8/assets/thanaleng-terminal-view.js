// Schematic yards follow the two mapped rail alignments beside Thanaleng.
(() => {
  const palette = {
    asphalt: "#4e6363", concrete: "#8d9a92", selected: "#a6a48b",
    paint: "#d3c49a", ballast: "#778079", sleeper: "#33484b", rail: "#c2ccc1",
    canopy: "#557983", wall: "#bfc3aa", glass: "#34545c", steel: "#aebeb5",
    copper: "#ae614d", blue: "#427d91", green: "#618a75", gold: "#d5a258",
  };
  const west = corridorTerminalGeometry([102.706, 17.91415], 108, palette);
  const east = corridorTerminalGeometry([102.71505, 17.91756], 85, palette);
  const link = corridorTerminalGeometry([102.711, 17.91565], 22, palette);
  const cargo = ["copper", "blue", "green", "gold"];
  const zone = (frame, stage, x, y, length, width) => ({frame, stage, x, y, length, width});
  const zones = [
    zone(west, "laoHandling", 43, -107, 405, 104),
    zone(west, "laoThaiFreight", -30, 3, 538, 88),
    zone(east, "laoChinaRail", 12, 10, 618, 137),
    zone(west, "laoIndustry", 110, -221, 180, 100),
  ];

  function track(frame, y, length) {
    const {slab} = frame;
    return [
      slab("rail-ballast", 0, y, length, 10, "ballast"),
      ...Array.from({length: Math.floor(length / 22)}, (_, i) =>
        slab("rail-sleeper", 11 + i * 22 - length / 2, y, 2.65, 7, "sleeper")),
      ...[-1.4, 1.4].map(offset => slab("running-rail", 0, y + offset, length - 2, .82, "rail")),
    ];
  }

  function freightTrain(frame, y, x, wagons, color) {
    const {box} = frame;
    return [
      box("locomotive", x, y, 28, 7, color, 6.6, .8),
      box("locomotive-cab", x + 7, y, 9, 6.5, "glass", 7.9, 5.8),
      box("locomotive-stripe", x, y, 26, 7.15, "steel", 3.8, 3.25),
      ...Array.from({length: wagons}, (_, i) => {
        const wagon = x - 30 - i * 26;
        return [
          box("flat-wagon", wagon, y, 23, 6.4, "sleeper", 2.3, .7),
          box("rail-container", wagon, y, 20, 5.8, cargo[i % cargo.length], 6.5, 2.3),
        ];
      }).flat(),
    ];
  }

  const buildings = [
    west.box("sorting-hall", 58, -126, 117, 27, "wall", 12),
    west.box("sorting-canopy", 58, -126, 123, 33, "canopy", 16, 12),
    ...[12, 36, 60, 84, 108].map(x => west.box("loading-door", x, -111, 14, 3.8, "glass", 5)),
    west.box("processing-works", 94, -224, 93, 51, "wall", 18),
    ...[66, 94, 122].map(x => west.box("vented-roof", x, -224, 26, 56, "canopy", 23, 18)),
    west.box("switchyard-base", 172, -215, 22, 38, "concrete", 1.5),
    ...[-227, -215, -203].map(y => west.box("industrial-transformer", 172, y, 15, 8, "steel", 6, 1.5)),
    east.box("north-dispatch", -113, 58, 82, 22, "wall", 11),
    east.box("north-dispatch-roof", -113, 58, 88, 26, "canopy", 14, 11),
  ];

  const cranes = [-168, 12, 171].flatMap((x) => [
    ...[-21, 37].map(y => east.box("gantry-leg", x, y, 5, 5, "gold", 21)),
    east.box("gantry-beam", x, 8, 6, 64, "gold", 25, 21),
    east.box("gantry-trolley", x, 7, 13, 11, "sleeper", 23, 17),
  ]);
  const ground = [
    ...[-26, 0, 26].flatMap(y => track(west, y, 488)),
    ...[-32, -9, 14, 37].flatMap(y => track(east, y, 596 - 2 * Math.abs(y))),
    link.slab("transfer-road", -6, 0, 768, 19, "asphalt"),
    west.slab("yard-access", 43, -164, 405, 15, "asphalt"),
    east.slab("yard-access", 12, 73, 414, 14, "asphalt"),
    ...Array.from({length: 18}, (_, i) => link.slab("road-dash", -331 + i * 39, 0, 16, 1.5, "paint")),
    ...[-57, -153].map(y => west.slab("yard-marking", 44, y, 389, 1.5, "paint")),
    ...[63, 161].map(x => west.slab("yard-gate-lane", x, -177, 1.8, 30, "paint")),
    ...[-190, -160, 180, 210].flatMap((x, i) => [-80, -96].map((y, row) =>
      west.box("container-stack", x, y, 23, 9, cargo[(i + row) % cargo.length], 4 + ((i + row) % 3) * 2.4))),
  ];

  const southTrains = [[0, 177, 6], [26, 116, 4]].map(([y, x, wagons]) => freightTrain(west, y, x, wagons, "copper"));
  const northTrains = [[-9, 238, 7], [14, 182, 7], [-32, 121, 5]].map(([y, x, wagons]) => freightTrain(east, y, x, wagons, "blue"));
  const trucks = Array.from({length: 4}, (_, i) => {
    const x = -124 + i * 23;
    return [west.box("yard-truck", x, -145, 17, 6, cargo[i], 5.6),
      west.box("truck-cab", x + 8.4, -145, 5.5, 6.1, "wall", 4.7)];
  });
  const frames = new Map();
  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  scenes.thanaleng = (handled, used = {}, selected = "laoHandling") => {
    const south = Math.min(southTrains.length, Math.ceil((used.laoThaiFreight ?? 0) / 4));
    const north = Math.min(northTrains.length, Math.ceil((used.laoChinaRail ?? 0) / 3));
    const traffic = Math.min(trucks.length, Math.ceil(handled / 3));
    const key = [south, north, traffic, selected].join("/");
    if (!frames.has(key)) frames.set(key, {type: "FeatureCollection", features: [
      ...zones.map(({frame, stage, x, y, length, width}) => frame.slab("working-zone", x, y, length, width,
        stage === selected ? "selected" : "concrete", {selectable: true, terminalStage: stage})),
      ...ground, ...buildings, ...cranes,
      ...southTrains.slice(0, south).flat(), ...northTrains.slice(0, north).flat(), ...trucks.slice(0, traffic).flat(),
    ]});
    return frames.get(key);
  };
})();
