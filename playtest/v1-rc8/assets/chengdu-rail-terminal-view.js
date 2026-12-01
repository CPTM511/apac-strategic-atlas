// Schematic loading yard aligned with the east–west container spurs at Chengxiang.
(() => {
  const palette = {
    asphalt: "#515e60", concrete: "#a4ada5", verge: "#758671", ballast: "#75817f",
    sleeper: "#38494a", rail: "#c7d0bd", marking: "#e8d1a1", frame: "#d89752",
    wall: "#d1cbbb", roof: "#618089", shadow: "#304c54", steel: "#c9d5c4",
    copper: "#b96550", blue: "#4e8295", green: "#6b927c", amber: "#ca9a61",
  };
  const cargo = ["copper", "blue", "green", "amber"];
  const {slab, box} = corridorTerminalGeometry(chengduRailTerminalPoint, 2.8, palette);
  const areas = [
    {stage: "rail", y: -62, width: 102, tracks: [-96, -74, -51, -28], paint: "blue", direction: 1},
    {stage: "continentalRail", y: 39, width: 76, tracks: [20, 52], paint: "green", direction: -1},
    {stage: "sichuanModules", y: 109, width: 51, tracks: [95], paint: "copper", direction: 1},
  ];

  function track(y, length) {
    return [slab("rail-ballast", 0, y, length, 11, "ballast"),
      ...Array.from({length: Math.floor(length / 42)}, (_, index) =>
        slab("rail-sleeper", -length / 2 + 18 + index * 42, y, 2.8, 7.5, "sleeper")),
      ...[-1.45, 1.45].map(offset => slab("running-rail", 0, y + offset, length - 2, .9, "rail"))];
  }

  function gantry(x) {
    return [
      ...[-4, 4].flatMap(dx => [-78, 67].map(y => box("gantry-leg", x + dx, y, 3.5, 4.4, "frame", 23))),
      box("gantry-beam", x, -5.5, 10.3, 154, "frame", 27, 22),
      box("gantry-cab", x + 6, 29, 12, 9, "shadow", 26, 20),
      box("lift-gear", x - .5, 21, 8.5, 13, "steel", 20, 17),
    ];
  }

  const ground = [
    slab("rail-yard-apron", 0, 14, 1070, 300, "concrete"),
    slab("yard-edge", 0, -132, 1070, 9, "verge"),
    ...areas.map(({stage, y, width}) => slab("working-zone", 0, y, 965, width, "asphalt",
      {selectable: true, terminalStage: stage})),
    ...areas.flatMap(({tracks}) => tracks.flatMap((y, index) => track(y, 970 - index * 26))),
    ...[-117, -3, 78, 134].map(y => slab("apron-line", 0, y, 987, 2, "marking")),
    slab("service-road", 0, 150, 1060, 14, "asphalt"),
    ...Array.from({length: 18}, (_, i) => slab("road-mark", -468 + i * 55, 150, 24, 1.5, "marking")),
    ...[-284, 96, 302].flatMap(gantry),
    box("loading-hall", -339, 120, 160, 24, "wall", 12),
    box("loading-roof", -339, 120, 166, 28, "roof", 15, 11),
    ...[-393, -359, -325, -291].map(x => box("loading-bay", x, 107, 13, 2.2, "shadow", 5)),
    box("dispatch-office", 397, 116, 78, 24, "wall", 11),
    box("dispatch-roof", 397, 116, 84, 27, "roof", 13, 10),
    ...[-11, 8].flatMap((dy, row) => Array.from({length: 10}, (_, index) =>
      box("container-stack", -117 + index * 20, 116 + dy * .7, 15, 4.6,
        cargo[(index + row) % cargo.length], (index + row) % 4 ? 3.1 : 6.2))),
  ];

  function train({tracks, paint, direction, stage}, rows) {
    return rows.slice(0, tracks.length).flatMap(({id, lots}, i) => {
      const y = tracks[i];
      const x = direction * (321 - 58 * i);
      const cars = Array.from({length: Math.min(9, 3 + Math.ceil(lots / 2))}, (_, index) => {
        const at = x - direction * (37 + index * 30);
        return [box("flat-wagon", at, y, 26, 7.1, "sleeper", 2.4, .6),
          box("rail-container", at, y, 21, 6.25, cargo[(index + i) % cargo.length], 6.5, 2.4)];
      }).flat();
      const line = [box("locomotive", x, y, 32, 8.5, paint, 7.5, .65),
        box("locomotive-stripe", x, y, 31, 8.7, "steel", 4.5, 3.6),
        box("locomotive-cab", x + direction * 9, y, 10, 8, "shadow", 9, 7.2), ...cars];
      return line.map(part => ({...part, properties: {...part.properties, selectable: true, terminalStage: stage, terminalRoute: id}}));
    });
  }

  let previousKey, previous;
  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  scenes.qingbaijiang = (_handled, _used, _selected, _stock, operations) => {
    const seen = new Set();
    const departures = [...areas].reverse().map(area => {
      const rows = (operations?.departures[area.stage] ?? []).filter(({id}) => !seen.has(id)).slice(0, area.tracks.length);
      for (const {id} of rows) seen.add(id);
      return {area, rows};
    });
    const key = JSON.stringify(departures.map(({rows}) => rows.map(({id, lots}) => [id, lots])));
    if (previousKey !== key) {
      previousKey = key;
      previous = {type: "FeatureCollection", features: [...ground, ...departures.flatMap(({area, rows}) => train(area, rows))]};
    }
    return previous;
  };
})();
