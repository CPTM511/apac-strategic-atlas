// Game geometry follows one quay on the south shore of the Lianyungang harbor.
(() => {
  const colors = {
    apron: "#758783", railYard: "#626d6b", selected: "#8e9881", road: "#43575b", marking: "#bfb991",
    track: "#adb7af", dark: "#2e434a", crane: "#dfaf64", wall: "#b5b5a1", roof: "#608187",
    hull: "#284858", deck: "#4f6872", cream: "#ddd8c7", green: "#5f8d83", copper: "#bd7052",
    blue: "#487e96", gold: "#c6a467", water: "#3d7588",
  };
  const {part, rectangle, slab, box} = corridorTerminalGeometry([119.484236, 34.7325379], -22, colors);
  const cargo = ["green", "copper", "blue", "gold"];
  const series = (count, first, step, build) => Array.from({length: count}, (_, index) => build(first + step * index, index));

  const ground = [
    slab("quay-edge", 0, 6, 645, 5, "cream"),
    slab("transfer-apron", 0, -127, 598, 52, "road"),
    ...[-108, -144].map(y => slab("loading-bay-line", 0, y, 567, 1.5, "marking")),
    slab("court", 14, -307, 542, 43, "road"),
    ...series(12, -222, 39, x => slab("truck-space", x, -303, 1.4, 23, "marking")),
    ...series(6, -210, 23, x => box("inspection-roof-bay", x, -330, 18, 29, "roof", 18, 15)),
    box("dispatch-building", 164, -319, 89, 35, "roof", 12),
  ];
  const rails = [-268, -245, -222, -199].flatMap(y => [
    slab("ballast", 0, y, 614, 13, "road"),
    ...series(24, -284, 24, x => slab("rail-sleeper", x, y, 2.3, 8, "dark")),
    ...[-1.45, 1.45].map(side => slab("running-rail", 0, y + side, 608, .8, "track")),
  ]);
  const quayCranes = [-239, -88, 95, 239].flatMap(x => [
    ...[-10, 10].flatMap(dx => [-48, -15].map(y => box("quay-crane-leg", x + dx, y, 5, 5, "crane", 38))),
    box("quay-crane-bridge", x, -32, 27, 40, "crane", 43, 38),
    box("quay-crane-boom", x, 4, 7, 112, "crane", 47, 43, "span"),
    box("quay-crane-mast", x, -39, 8, 9, "dark", 61, 45),
  ]);
  const railCranes = [-150, 10, 156].flatMap(x => [
    ...[-185, -261].map(y => box("rail-crane-leg", x, y, 5, 5, "crane", 17)),
    box("rail-crane-bridge", x, -223, 6, 84, "crane", 21, 17),
  ]);
  const stacks = [-96, -115, -136, -157].flatMap((y, row) => series(13, -250, 38, (x, i) =>
    box("container-stack", x, y, 26, 7, cargo[(row + i) % cargo.length], 4 + (row * 3 + i) % 3 * 2.8)));

  const vessels = [-158, 159].map((x, index) => {
    const y = 64 + index * 6;
    const from = x - 103, to = x + 103;
    return [part("container-ship", [[from, y - 8], [from + 12, y - 15], [to - 29, y - 15], [to, y],
      [to - 29, y + 15], [from + 12, y + 15], [from, y + 8]], "hull", "water", {height: 9}),
    box("ship-deck", x, y, 169, 23, "deck", 10, 8, "water"),
    ...series(6, from + 52, 21, (bay, i) => [-6, 6].map((lane, row) =>
      box("ship-cargo", bay, y + lane, 17, 9, cargo[(i + index + row) % cargo.length], 14 + i % 3 * 2.6, 10, "water"))).flat(),
    box("ship-bridge", from + 29, y, 23, 18, "cream", 23, 9, "water"),
    box("ship-glazing", from + 35, y, 5, 17, "dark", 22, 19, "water")];
  });
  const trains = [-199, -245, -268].map((y, index) => {
    const x = 224 - index * 31;
    return [box("locomotive", x, y, 28, 7, "blue", 6.7, .75),
      box("locomotive-roof", x + 7, y, 9, 6, "dark", 8, 6),
      ...series(7, x - 31, -27, (wagon, i) => [
        box("flat-wagon", wagon, y, 24, 7, "dark", 2.4, .75),
        box("rail-cargo", wagon, y, 20, 5.5, cargo[(i + index) % cargo.length], 6.5, 2.4),
      ]).flat()];
  });
  const moduleLoads = series(5, -222, 30, x => box("module-load", x, -305, 13, 6, "gold", 4));

  const frames = new Map();
  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  scenes.lianyungang = (handled, used = {}, stage) => {
    const ships = Math.min(vessels.length, Math.ceil(handled / 7));
    const trainsHere = Math.min(trains.length, Math.ceil((used.portRail ?? 0) / 2));
    const loadsHere = Math.min(moduleLoads.length, used.jiangsuModules ?? 0);
    const rail = stage === "portRail";
    const modules = stage === "jiangsuModules";
    const key = [ships, trainsHere, loadsHere, stage ?? "lygHandling"].join("/");
    if (!frames.has(key)) frames.set(key, {type: "FeatureCollection", features: [
      ...[["lygFeeder", -158, 64], ["lygDirect", 159, 70]].map(([terminalStage, x, y]) =>
        part("berth-zone", rectangle(x, y, 206, 40), stage === terminalStage ? "gold" : "water", "water",
          {opacity: stage === terminalStage ? .74 : .31, selectable: true, terminalStage})),
      slab("quay-apron", 0, -37, 645, 79, !stage || stage === "lygHandling" ? "selected" : "apron",
        {selectable: true, terminalStage: "lygHandling"}),
      slab("rail-yard", 0, -233, 642, 102, rail ? "selected" : "railYard", {selectable: true, terminalStage: "portRail"}),
      part("working-zone", rectangle(-153, -330, 168, 33), modules ? "gold" : "wall", "land",
        {height: 15, selectable: true, terminalStage: "jiangsuModules"}),
      ...ground, ...rails, ...quayCranes, ...railCranes, ...stacks, ...vessels.slice(0, ships).flat(), ...trains.slice(0, trainsHere).flat(),
      ...moduleLoads.slice(0, loadsHere),
    ]});
    return frames.get(key);
  };
})();
