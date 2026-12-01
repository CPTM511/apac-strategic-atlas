(() => {
  const palette = {
    apron: "#4d5e62", road: "#394b51", paint: "#cbbd89", paving: "#7c9690", active: "#98cbb3",
    wall: "#b7beb3", roof: "#738a8d", glass: "#4a737b", trim: "#365a5f", bay: "#32484a",
    trailer: "#b2bfb3", cab: "#ce8b54", load: "#cfad71", panel: "#354d5f", trees: "#58836c",
  };
  const {slab, box} = corridorTerminalGeometry(corridorTerminalSites["batam-industry"].center, 12, palette);
  const stages = {
    batamLocal: {x: -106, y: 46, width: 91, depth: 116},
    batamIntake: {x: 0, y: 46, width: 91, depth: 116},
    batamSupply: {x: 106, y: 46, width: 91, depth: 116},
  };
  const bays = [-27, -9, 9, 27];
  const road = [
    slab("factory-court", 0, 11, 318, 226, "apron"),
    slab("service-road", 0, -79, 318, 20, "road"),
    ...Array.from({length: 15}, (_, i) => slab("road-marking", 20 * (i - 7), -79, 8, 1, "paint")),
    ...[-143, 143].flatMap(x => [-49, -28, -7].map(y => box("tree-canopy", x, y, 9, 9, "trees", 8, 2))),
  ];
  const buildings = Object.values(stages).flatMap(({x, y, width}) => [
    box("factory-hall", x, y + 18, width - 12, 62, "wall", 18),
    box("factory-roof", x, y + 18, width - 14, 60, "roof", 22, 18),
    box("clerestory", x, y - 14, width - 18, 3, "glass", 16, 11),
    box("dock-canopy", x, y - 23, width - 12, 15, "trim", 12, 10),
    ...bays.flatMap(offset => [
      box("roof-solar", x + offset, y + 17, 12, 22, "panel", 23, 22),
      box("loading-door", x + offset, y - 14, 9, 3, "bay", 9),
      slab("bay-marking", x + offset - 9, y - 48, 1, 31, "paint"),
    ]),
  ]);
  const stageTraffic = Object.entries(stages).map(([stage, {x, y}]) => ({
    stage,
    slots: bays.map((offset) => {
      const center = x + offset;
      return stage === "batamLocal"
        ? [box("module-pallet", center, y - 34, 9, 12, "load", 3)]
        : [box(stage === "batamIntake" ? "inbound-trailer" : "outbound-trailer",
          center, y - 42, 5, 16, "trailer", 5), box("truck-cab", center, y - 53, 5, 5, "cab", 4)];
    }),
  }));

  let previous;
  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  scenes["batam-industry"] = (_, used, selected) => {
    const activity = stageTraffic.map(({stage, slots}) => Math.min(slots.length, Math.ceil((used[stage] ?? 0) / 3)));
    const key = [selected, ...activity].join("/");
    if (previous?.key === key) return previous.frame;
    const zones = Object.entries(stages).map(([stage, {x, y, width, depth}]) =>
      slab("working-zone", x, y - 5, width, depth, stage === selected ? "active" : "paving",
        {selectable: true, terminalStage: stage}));
    const traffic = stageTraffic.flatMap(({slots}, i) => slots.slice(0, activity[i]).flat());
    const frame = {type: "FeatureCollection", features: [...road, ...zones, ...buildings, ...traffic]};
    previous = {key, frame};
    return frame;
  };
})();
