// Schematic operations fitted to the two mapped banks of Laem Chabang Basin 2.
(() => {
  const palette = {
    pavement: "#596b6e", directApron: "#788e8f", feederApron: "#8a9281", yard: "#7b8680",
    active: "#bec3a5", asphalt: "#394e54", lines: "#cec2a2", roof: "#ded4b8", steel: "#9faeab",
    ochre: "#e4b459", paint: "#558c9d", slate: "#344d5b", seaSteel: "#486972",
    terracotta: "#ad6953", green: "#5c8d78", dark: "#2f4049",
  };
  const cargo = ["ochre", "paint", "green", "terracotta"];
  const series = (count, first, step, draw) => Array.from({length: count}, (_, i) => draw(first + i * step, i));

  function quay({origin, heading, deck, width, stage, color, paint, length, shared}) {
    const {part, slab, box} = corridorTerminalGeometry(origin, heading, palette);
    const aprons = [
      slab("paved-quay", 0, deck + 111, width, 222, "pavement"),
      slab("quay-marking", 0, deck + 3, width - 10, 3, "lines"),
      slab("container-road", 0, deck + 104, width - 12, 23, "asphalt"),
      slab("container-road-line", 0, deck + 104, width - 34, 1.2, "lines"),
      ...[-1, 1].map(side => slab("yard-access", side * (width / 2 - 47), deck + 162, 19, 107, "asphalt")),
      box("operations-hall", width * .31, deck + 202, 87, 32, "roof", 13),
      box("operations-hall-roof", width * .31, deck + 202, 87, 32, "steel", 13.7, 13),
      ...series(5, -width * .31, width * .14, (x, i) => box("yard-light", x, deck + 121 + i % 2 * 73, 2.6, 2.6, "steel", 23)),
    ];
    const cranes = series(shared ? 5 : 4, -width * .34, width * (shared ? .17 : .225), x => [
      ...[-8, 8].flatMap(dx => [deck + 21, deck + 53].map(y =>
        box("quay-crane-leg", x + dx, y, 5, 5, paint, 36))),
      box("quay-crane-crossbeam", x, deck + 37, 24, 35, paint, 41, 36),
      box("quay-crane-boom", x, deck + (shared ? 3 : 11), 6, shared ? 154 : 99, paint, 44, 41, "span"),
      box("quay-crane-mast", x, deck + 44, 8, 9, "dark", 54, 41),
    ]).flat();
    const rows = [134, 153, 172].flatMap((offset, row) => series(13, -width * .28, width * .045,
      (x, i) => box("container-stack", x, deck + offset, 23, 8.4, cargo[(i + row) % 4], 5.6 + (i + row * 2) % 3 * 2.5)));
    const vehicles = series(6, -width * .30, width * .108, (x, i) => [
      box("terminal-tractor", x, deck + 104 + (i % 2 ? 6 : -6), 8, 4.1, "roof", 4.5),
      box("loaded-chassis", x + 11, deck + 104 + (i % 2 ? 6 : -6), 14, 3.9, cargo[i % 4], 4.2),
    ]);
    const y = shared ? 8 : -5;
    const bow = length / 2;
    const ship = [
      part("container-ship", [[-bow, y - 10], [-bow + 14, y - 15], [bow - 26, y - 15], [bow, y],
        [bow - 26, y + 15], [-bow + 14, y + 15], [-bow, y + 10]], "slate", "water", {height: 7.5}),
      box("ship-deck", -6, y, length - 48, 23, "seaSteel", 9.6, 7.5, "water"),
      box("ship-bridge", -bow + 34, y, 22, 18, "roof", 23, 8, "water"),
      ...series(6, -bow + 61, (length - 105) / 6, (x, i) => [-6.1, 6.1].map((offset, row) =>
        box("ship-cargo", x, y + offset, 13.8, 8.1, cargo[(i + row) % 4], 14 + (i + row) % 2 * 3, 9.6, "water"))).flat(),
    ];
    return (lots, selected) => {
      const zone = (component, x, north, span, depth, id, material) => slab(component, x, north, span, depth,
        id === selected ? "active" : material, {selectable: true, terminalStage: id});
      return [
        ...aprons,
        zone("berth-zone", 0, deck + 36, width - 10, 59, stage, color),
        ...(shared ? [zone("working-zone", 0, deck + 154, width - 109, 73, "laemHandling", "yard")] : []),
        ...rows, ...cranes, ...vehicles.slice(0, lots).flat(), ...(lots ? ship : []),
      ];
    };
  }

  const direct = quay({origin: [100.8904, 13.067], heading: 30, deck: 105, width: 820,
    stage: "laemDirect", color: "directApron", paint: "ochre", length: 259, shared: true});
  const feeder = quay({origin: [100.892, 13.0644], heading: 210, deck: 53, width: 660,
    stage: "laemTuas", color: "feederApron", paint: "paint", length: 185});
  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  const cache = new Map();
  scenes["laem-chabang"] = (_handled, used = {}, selected) => {
    const scale = stage => Math.min(6, Math.ceil((used[stage] ?? 0) / 2));
    const directLots = scale("laemDirect");
    const feederLots = scale("laemTuas");
    const key = `${directLots}/${feederLots}/${selected ?? ""}`;
    if (!cache.has(key)) cache.set(key, {type: "FeatureCollection", features: [
      ...direct(directLots, selected), ...feeder(feederLots, selected),
    ]});
    return cache.get(key);
  };
})();
