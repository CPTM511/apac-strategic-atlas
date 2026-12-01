// A representative section of the Westports quay on Pulau Indah.
(() => {
  const palette = {
    pavement: "#727c75", apron: "#85867b", active: "#a9b29b", road: "#45575a", line: "#d6c69b",
    quay: "#bdb6a1", steel: "#315d73", crane: "#6993a4", hoist: "#d3b367", roof: "#b6c6bc",
    hull: "#294858", deck: "#587582", white: "#e2ddc6", blue: "#527f94", green: "#618d72",
    red: "#aa6454", gold: "#d6a658",
  };
  const {part, slab, box} = corridorTerminalGeometry([101.308115, 2.9557], 61, palette);
  const cargo = ["blue", "red", "green", "gold"];
  const series = (count, first, step, draw) => Array.from({length: count}, (_, i) => draw(first + i * step, i));
  const stages = [
    {id: "klang", center: -220, width: 600, cranes: [-455, -340, -226, -112, 2]},
    {id: "klangBatam", center: 282, width: 388, cranes: [151, 270, 389]},
  ];
  const yard = [
    slab("quay-apron", -24, -90, 995, 106, "pavement"),
    slab("quay-marking", -24, -39, 993, 2.6, "line"),
    ...series(2, -49, -29, y => slab("crane-rail", -24, y, 984, 2, "steel")),
    slab("container-yard", -24, -251, 995, 225, "pavement"),
    slab("haul-road", -24, -149, 987, 20, "road"),
    slab("yard-loop", -24, -339, 987, 18, "road"),
    ...[-501, -176, 145, 448].map(x => slab("yard-crossing", x, -245, 12, 185, "road")),
    ...series(24, -488, 40, x => slab("lane-dash", x, -149, 13, 1.6, "line")),
    ...[-181, -211, -243, -274, -304].flatMap((y, row) =>
      [-469, -149, 172].flatMap((start, section) => series(7, start, 36, (x, column) =>
        box("container-stack", x, y, 26, 8.5, cargo[(row + section + column) % cargo.length],
          4.3 + (row + column * 2) % 3 * 2.6)))),
    box("control-tower", -422, -394, 26, 22, "roof", 33),
    box("control-room", -422, -394, 34, 29, "steel", 41, 33),
    box("freight-shed", 305, -397, 190, 53, "quay", 12),
    ...series(5, 233, 36, x => box("freight-shed-roof", x, -397, 33, 51, "roof", 16, 12)),
    ...series(8, -460, 121, x => box("yard-light", x, -326, 2, 2, "steel", 19)),
  ];
  const cranes = stages.flatMap(({cranes}) => cranes.flatMap(x => [
    ...[-9, 9].flatMap(dx => [-78, -49].map(y => box("crane-leg", x + dx, y, 5, 5, "steel", 48))),
    box("crane-gantry", x, -64, 25, 37, "crane", 52, 46),
    box("crane-boom", x, 35, 7, 213, "crane", 54, 50, "span"),
    box("crane-mast", x, -65, 9, 10, "steel", 70, 52),
    box("crane-trolley", x, 124, 7, 9, "hoist", 50, 45, "span"),
  ]));
  const trucks = series(8, -432, 113, (x, i) => [
    box("terminal-tractor", x, -149 + (i % 2 ? 5 : -5), 9, 4.1, "white", 4.2),
    box("loaded-chassis", x + 11, -149 + (i % 2 ? 5 : -5), 13.4, 3.8, cargo[i % cargo.length], 4),
  ]);

  function ship(x, length, beam, stage, offset) {
    const y = 173, stern = x - length / 2, bow = x + length / 2;
    const water = "water";
    return [
      part("container-ship", [[stern, y - beam * .34], [stern + 13, y - beam / 2], [bow - 31, y - beam / 2],
        [bow, y], [bow - 31, y + beam / 2], [stern + 13, y + beam / 2], [stern, y + beam * .34]],
      "hull", water, {height: 7.5, selectable: true, terminalStage: stage}),
      box("container-deck", x - 5, y, length - 44, beam - 7, "deck", 9.6, 7.5, water),
      box("ship-bridge", stern + 31, y, 20, beam - 9, "white", 23, 8, water),
      box("ship-funnel", stern + 17, y + 4.5, 5, 7, "steel", 26, 15, water),
      ...series(Math.floor((length - 85) / 23), stern + 58, 23, (bay, i) =>
        [-8, 0, 8].map((row, lane) => box("ship-containers", bay, y + row, 18, 6.6, cargo[(i + lane + offset) % cargo.length],
          13 + (i + lane) % 3 * 2, 9.6, water))).flat(),
    ];
  }

  const mainline = ship(-357, 251, 33, "klang", 0);
  const additional = ship(-65, 216, 30, "klang", 2);
  const feeder = ship(271, 183, 28, "klangBatam", 1);
  const cache = new Map();
  (window.ATLAS_TERMINAL_SCENES ??= {}).klang = (handled, used = {}, selected) => {
    const shortHaul = !!used.klangBatam;
    const mainlineLots = handled - (used.klangBatam ?? 0);
    const working = Math.min(trucks.length, Math.ceil(handled / 3));
    const vessels = mainlineLots >= 18 ? 2 : mainlineLots > 0 ? 1 : 0;
    const key = [working, vessels, shortHaul, selected].join("/");
    if (!cache.has(key)) {
      const stagePaint = id => id === selected ? "active" : "apron";
      const features = [
        ...yard,
        ...stages.map(({id, center, width}) => slab("berth-zone", center, -104, width, 65, stagePaint(id),
          {terminalStage: id, selectable: true})),
        slab("working-zone", 305, -401, 208, 71, stagePaint("klangModules"),
          {terminalStage: "klangModules", selectable: true}),
        ...cranes, ...trucks.slice(0, working).flat(),
        ...(vessels ? mainline : []), ...(vessels === 2 ? additional : []), ...(shortHaul ? feeder : []),
      ];
      cache.set(key, {type: "FeatureCollection", features});
    }
    return cache.get(key);
  };
})();

