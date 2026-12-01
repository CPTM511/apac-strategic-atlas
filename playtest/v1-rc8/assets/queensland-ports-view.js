// Schematic bulk terminals follow the mapped pier alignments at Hay Point and Abbot Point.
(() => {
  const palette = {
    road: "#444b44", gravel: "#7c7d6d", stockyard: "#686d5c", selected: "#aaa27d",
    rail: "#bac3b8", tie: "#394749", steel: "#97aaa6", white: "#d2ceb6",
    roof: "#566769", cabin: "#33535a", coal: "#303a36", ridge: "#535744",
    hull: "#354d55", deck: "#707c78", waterline: "#985846", beacon: "#eed89e",
  };

  function trestle(start, end, colors) {
    const origin = start.map((coordinate, i) => (coordinate + end[i]) / 2);
    const dx = (end[0] - start[0]) * 111320 * Math.cos(origin[1] * Math.PI / 180);
    const dy = (end[1] - start[1]) * 111320;
    const {part, rectangle, box} = corridorTerminalGeometry(origin, Math.atan2(dy, dx) * 180 / Math.PI, colors);
    const length = Math.hypot(dx, dy);
    const spans = Math.ceil(length / 94);
    return [
      part("trestle-deck", rectangle(0, 0, length, 17), "steel", "span", {height: 13, base: 8}),
      box("sea-conveyor", 0, 0, length - 8, 9, "roof", 19, 13, "span"),
      ...Array.from({length: spans}, (_, i) => (i + .5) / spans * length - length / 2).flatMap(x => [
        box("pier-support", x, -5.1, 4, 3.6, "steel", 10, 0, "span"),
        box("pier-support", x, 5.1, 4, 3.6, "steel", 10, 0, "span"),
      ]),
    ];
  }

  function port({yard, rail, pier, wharf, shipSide, stages, loader, train}) {
    const [railStage, handlingStage, sailingStage] = stages;
    const colors = {...palette, loader, train};
    const storage = corridorTerminalGeometry(yard[0], yard[1], colors);
    const siding = corridorTerminalGeometry(rail[0], rail[1], colors);
    const offshore = corridorTerminalGeometry(wharf[0], wharf[1], colors);
    const stock = [-43, 0, 43].flatMap((y, row) => {
      const length = 258 - row * 24;
      return [
        storage.slab("stockpile-bed", 0, y, 296, 31, "gravel"),
        storage.box("coal-stockpile", -3, y, length, 25, "coal", 10),
        storage.box("stockpile-crest", -13, y, length - 42, 13, "ridge", 16, 10),
        storage.box("reclaimer-portal", -98 + row * 94, y, 11, 34, "loader", 19, 11),
        ...[-15, 15].map(offset => storage.box("reclaimer-foot", -98 + row * 94, y + offset, 9, 5, "steel", 12)),
      ];
    });
    const tracks = [-25, 0, 25].flatMap(y => [
      siding.slab("rail-bed", 0, y, 428, 10, "gravel"),
      ...Array.from({length: 18}, (_, i) => siding.slab("sleeper", (i - 8.5) * 23, y, 2.5, 8, "tie")),
      ...[-1.8, 1.8].map(offset => siding.slab("running-rail", 0, y + offset, 424, .8, "rail")),
    ]);
    const trains = [-25, 0, 25].map((y, i) => {
      const engine = 164 - i * 28;
      return [
        siding.box("coal-locomotive", engine, y, 26, 6.8, "train", 6.7, 1),
        siding.box("locomotive-cab", engine + 7, y, 9, 6.2, "cabin", 8.1, 6),
        ...Array.from({length: 7}, (_, n) => engine - 30 - n * 27).flatMap(x => [
          siding.box("coal-wagon", x, y, 23, 7.3, "steel", 4.8, 1),
          siding.box("wagon-load", x, y, 18.4, 5.9, "coal", 6.9, 4.1),
        ]),
      ];
    });
    const quay = [
      offshore.box("offshore-wharf", 0, 0, 640, 27, "steel", 13, 4, "span"),
      offshore.box("wharf-conveyor", 0, -4, 620, 10, "roof", 18, 13, "span"),
      ...[-153, 155].flatMap(x => [
        offshore.box("shiploader-leg", x - 10, -4, 6, 13, "loader", 28, 14, "span"),
        offshore.box("shiploader-leg", x + 10, -4, 6, 13, "loader", 28, 14, "span"),
        offshore.box("shiploader-bridge", x, shipSide * .34, 22, Math.abs(shipSide) * .8, "loader", 33, 27, "span"),
        offshore.box("loading-chute", x, shipSide * .7, 5, 7, "steel", 28, 18, "span"),
        offshore.box("shiploader-cab", x + 8, 1, 14, 11, "cabin", 32, 25, "span"),
      ]),
      ...[-302, -223, -74, 73, 224, 302].map(x =>
        offshore.box("berth-beacon", x, 13, 3, 3, "beacon", 18, 13, "span")),
    ];
    const ships = [-154, 157].map((x, berth) => {
      const stern = x - 113;
      const bow = x + 110;
      const side = shipSide;
      return [
        offshore.part("bulk-carrier", [[stern, side - 13], [stern + 10, side - 18], [bow - 16, side - 14], [bow, side],
          [bow - 16, side + 14], [stern + 10, side + 18], [stern, side + 13]], "hull", "water", {height: 9}),
        offshore.box("bulk-carrier-deck", x, side, 195, 27, "deck", 11, 8, "water"),
        offshore.box("bulk-carrier-bridge", stern + 31, side, 24, 23, "white", 25, 9, "water"),
        offshore.box("bulk-carrier-funnel", stern + 23, side - 5, 6, 5, "waterline", 31, 24, "water"),
        ...[-41, -9, 23, 55].flatMap(offset => [
          offshore.box("cargo-hatch", x + offset, side, 25, 20, "steel", 12.7, 11, "water"),
          offshore.box("bulk-cargo", x + offset, side, 19, 14, "coal", 14.1, 12, "water"),
        ]),
      ].map(feature => ({...feature, properties: {...feature.properties, berth}}));
    });
    const staticFeatures = [
      ...stock, ...tracks, ...trestle(yard[0], pier[0], colors), ...trestle(...pier, colors), ...quay,
      storage.box("transfer-tower", 142, 0, 25, 36, "steel", 24),
      storage.box("transfer-tower-roof", 142, 0, 29, 40, "roof", 27, 24),
      storage.slab("access-road", 0, -82, 302, 16, "road"),
      siding.box("unloader-shed", -111, 0, 68, 70, "steel", 16),
      siding.box("unloader-roof", -111, 0, 73, 74, "roof", 19, 16),
    ];
    const cache = new Map();
    return (handled, used, selected) => {
      const trainCount = Math.min(trains.length, Math.ceil((used[railStage] ?? 0) / 5));
      const shipCount = Math.min(ships.length, Math.ceil(handled / 6));
      const key = [trainCount, shipCount, selected].join("/");
      if (!cache.has(key)) {
        const zone = (frame, stage, x, y, width, depth, location = "land") =>
          frame.part(location === "land" ? "working-zone" : "berth-zone", frame.rectangle(x, y, width, depth),
            stage === selected ? "selected" : "stockyard", location, {
              selectable: true, terminalStage: stage, ...(location !== "land" ? {height: 14, base: 13} : {}),
            });
        cache.set(key, {type: "FeatureCollection", features: [
          zone(storage, handlingStage, 0, 0, 319, 150),
          zone(siding, railStage, 0, 0, 455, 85),
          zone(offshore, sailingStage, 0, 7, 171, 15, "span"),
          ...staticFeatures, ...trains.slice(0, trainCount).flat(), ...ships.slice(0, shipCount).flat(),
        ]});
      }
      return cache.get(key);
    };
  }

  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  scenes["hay-point"] = port({
    yard: [[149.29159, -21.27650], 59], rail: [[149.2917575, -21.2801664], 20],
    pier: [[149.2941626, -21.2716641], [149.3108913, -21.2625644]], wharf: [[149.31158, -21.26367], -59], shipSide: -65,
    stages: ["hayRail", "hayBulk", "hayMarket"], loader: "#cfad61", train: "#568a82",
  });
  scenes["abbot-point"] = port({
    yard: [[148.0776, -19.89385], 89], rail: [[148.0805105, -19.9009041], 30],
    pier: [[148.0774475, -19.8833105], [148.0864547, -19.858237]], wharf: [[148.0867, -19.8583], -19], shipSide: 45,
    stages: ["abbotRail", "abbotBulk", "abbotIndia"], loader: "#c99860", train: "#b47155",
  });
})();
