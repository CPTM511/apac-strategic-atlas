// Schematic transfer yards aligned to the mapped Kazakhstan rail approaches.
(() => {
  const colors = {
    ballast: "#666863", sleeper: "#353e43", rail: "#abb8b2", apron: "#626e6e",
    paving: "#858f87", road: "#48555a", lining: "#c2bf9d", frame: "#c49b55",
    wall: "#d5c7aa", roof: "#6e888b", copper: "#b96a53", blue: "#41758c",
    green: "#638c73", yellow: "#cfa260", glass: "#294552", steel: "#dae0d3",
  };
  const containers = ["copper", "blue", "green", "yellow"];
  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};

  function yard(id, length, sidingEnds) {
    const approach = corridorRailApproach(id);
    if (!approach || approach.length < 2) return;
    const origin = approach.at(-1);
    const [fromLon, fromLat] = approach.at(-2);
    const heading = Math.atan2(origin[1] - fromLat,
      (origin[0] - fromLon) * Math.cos(origin[1] * Math.PI / 180)) * 180 / Math.PI;
    const {slab, box} = corridorTerminalGeometry(origin, heading, colors);
    const positions = [-74, -55, -36, 36, 55, 74];
    const tracks = positions.flatMap((y, index) => {
      const span = length - sidingEnds[index % 3];
      const railOffset = index < 3 ? 1.6 : 1.35;
      return [slab("rail-ballast", 0, y, span, 12, "ballast"),
        ...Array.from({length: Math.floor(span / 28)}, (_, i) =>
          slab("rail-sleeper", i * 28 - span / 2 + 12, y, 2.5, 7, "sleeper")),
        ...[-railOffset, railOffset].map((dy) => slab("running-rail", 0, y + dy, span - 2, .75, "rail"))];
    });
    const gantries = [-length / 5, 0, length / 5].flatMap((x) => [
      ...[-13, 13].flatMap(dx => [-45, 45].map(y => box("rail-crane-leg", x + dx, y, 3, 4, "frame", 19))),
      box("rail-crane-beam", x, 0, 6, 101, "frame", 23, 19),
      box("rail-crane-trolley", x, 8, 10, 8, "blue", 22, 16),
    ]);
    const apron = [
      slab("transfer-apron", 0, 0, length * .89, 54, "apron", {selectable: true}),
      ...[-24, 24].map(y => slab("apron-edge", 0, y, length * .85, 1.4, "lining")),
      slab("service-road", 5, 97, length * .87, 13, "road"),
      slab("truck-court", -length * .26, 126, 202, 43, "paving"),
      box("service-shed", -length * .30, 134, 116, 29, "wall", 11),
      box("ribbed-roof", -length * .30, 134, 111, 27, "roof", 13, 11),
      box("dispatch-office", length * .27, 125, 54, 25, "roof", 9),
      ...[-10, 9].flatMap((y, row) => Array.from({length: 9}, (_, index) =>
        box("yard-container", length * .26 + index * 17 - 70, y, 13, 4.6,
          containers[(row + index) % containers.length], 3.6 + (index % 3 === 0 ? 3 : 0)))),
    ];
    const consists = [2, 3, 1, 4, 0, 5].map((track, index) => {
      const y = positions[track];
      const direction = track < 3 ? 1 : -1;
      const x = direction * (length / 2 - 86);
      const livery = track < 3 ? "copper" : "blue";
      const locomotive = [box("locomotive", x, y, 25, 6.8, livery, 6.7, .8),
        box("locomotive-cab", x + direction * 7, y, 9, 6.5, "glass", 8, 6.5),
        box("locomotive-stripe", x, y, 22, 6.9, "steel", 3.1, 2.9)];
      const wagons = Array.from({length: 6 - index % 3}, (_, i) => {
        const position = x - direction * (29 + i * 26);
        return [box("flat-wagon", position, y, 23, 6.6, "sleeper", 2.4, .75),
          box("rail-container", position, y, 19, 5.5, containers[(index + i) % containers.length], 6, 2.4)];
      }).flat();
      return [...locomotive, ...wagons];
    });
    const frames = new Map();
    return (handled) => {
      const working = Math.min(consists.length, Math.ceil(handled / 2));
      if (!frames.has(working)) frames.set(working, {type: "FeatureCollection", features: [
        ...apron, ...tracks, ...gantries, ...consists.slice(0, working).flat(),
      ]});
      return frames.get(working);
    };
  }

  for (const [id, length, sidingEnds] of [["altynkol", 820, [98, 38, 0]], ["dostyk", 730, [135, 61, 0]]]) {
    let frame;
    scenes[id] = (handled) => (frame ??= yard(id, length, sidingEnds))?.(handled);
  }
})();
