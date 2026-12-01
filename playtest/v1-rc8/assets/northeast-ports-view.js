// Schematic port operations fitted to the Golden Horn and Busan New Port shoreline.
(() => {
  const palette = {
    pavement: "#617676", apron: "#78878a", yard: "#85938d", selected: "#b3b797", road: "#3b5056",
    light: "#e0d5bc", markings: "#b0b4a0", steel: "#9bafae", dark: "#30434a",
    gold: "#d9ac63", copper: "#ae6047", blue: "#4c8399", green: "#688e79",
    hull: "#334f5e", deck: "#5b7681", rail: "#c5bab0",
  };
  const cargo = ["green", "blue", "copper", "gold"];
  const series = (count, start, step, draw) => Array.from({length: count}, (_, i) => draw(start + step * i, i));

  function port({shore, heading, width, stages, rail, shipLengths, shipOffshore, craneColor}) {
    const {part, box, slab} = corridorTerminalGeometry(shore, heading, palette);
    const [handling] = stages;
    const slots = stages.filter((stage) => stage !== handling && stage !== rail);
    const berthWidth = (width - 24) / slots.length;
    const berthCenters = slots.map((_, i) => (i - (slots.length - 1) / 2) * berthWidth);
    const berthStrips = slots.map((terminalStage, i) => ({terminalStage, x: berthCenters[i]}));
    const roadDepth = rail ? 212 : 247;
    const floor = [
      slab("port-ground", 0, (roadDepth + 46) / 2, width, roadDepth - 2, "pavement"),
      slab("wharf-edge", 0, 26, width, 4, "light"),
      slab("quayside-road", 0, 105, width - 18, 25, "road"),
      slab("quayside-marking", 0, 105, width - 42, 1.2, "markings"),
      slab("service-road", 0, roadDepth, width - 18, 21, "road"),
      ...[-1, 1].map((side) => slab("yard-access", side * (width / 2 - 26), 161, 16, 91, "road")),
    ];
    const quayside = berthCenters.flatMap((center, berth) => [-.23, .23].flatMap((offset) => {
      const x = center + offset * berthWidth;
      return [
        ...[-8, 8].flatMap((dx) => [45, 75].map((y) => box("quay-crane-leg", x + dx, y, 5, 5, craneColor, 37))),
        box("quay-crane-beam", x, 60, 23, 38, craneColor, 42, 37),
        box("quay-crane-boom", x, 26, 6, 105, craneColor, 46, 42, "span"),
        box("quay-crane-mast", x, 66, 8, 9, "dark", 55 + berth * 2, 42),
      ];
    }));
    const columns = rail ? 13 : 22;
    const stacks = [129, 148, 167, 186].flatMap((y, row) => series(columns, -width / 2 + 63,
      (width - 126) / (columns - 1), (x, i) => box("container-stack", x, y, 22, 8,
        cargo[(row + i) % cargo.length], 5.4 + (i + row * 2) % 3 * 2.8)));
    const gate = box("gate-building", width * .29, roadDepth + 28, 72, 22, "light", 12);
    const tracks = rail ? [270, 297, 324].flatMap((y) => [
      slab("track-bed", 0, y, width - 16, 13, "road"),
      ...series(18, -width / 2 + 35, (width - 70) / 17, (x) => slab("sleeper", x, y, 2.2, 8, "dark")),
      ...[-1.5, 1.5].map((side) => slab("rail", 0, y + side, width - 29, .9, "rail")),
    ]) : [];
    const trains = rail ? [270, 297, 324].map((y, lane) => {
      const end = width * .35 - lane * 51;
      return [
        box("freight-locomotive", end, y, 26, 7, "green", 7.7, .8),
        box("locomotive-roof", end + 7, y, 7, 6.2, "steel", 8.9, 7.7),
        ...series(6, end - 31, -28, (x, i) => [
          box("flat-wagon", x, y, 25, 7, "dark", 2.6, .8),
          box("rail-cargo", x, y, 22, 6, cargo[(lane + i) % cargo.length], 7.5, 2.6),
        ]).flat(),
      ];
    }) : [];
    const carriers = series(7, -width * .30, width * .095, (x, i) =>
      box("yard-carrier", x, 101 + i % 2 * 8, 16, 4, cargo[i % cargo.length], 4.8));
    const vessels = berthCenters.map((x, i) => {
      const length = shipLengths[i];
      const bow = x + length / 2;
      const stern = x - length / 2;
      const y = -shipOffshore - i * 5;
      return [
        part("container-ship", [[stern, y - 10], [stern + 11, y - 16], [bow - 27, y - 16], [bow, y],
          [bow - 28, y + 16], [stern + 11, y + 16], [stern, y + 9]], "hull", "water", {height: 8}),
        box("ship-deck", x, y, length - 42, 26, "deck", 10, 8, "water"),
        box("ship-bridge", stern + 31, y, 24, 18, "light", 25, 9, "water"),
        ...series(5, stern + 58, (length - 87) / 5, (bay, j) => [-6, 6].map((side, row) =>
          box("ship-cargo", bay, y + side, 15, 8, cargo[(i + j + row) % cargo.length], 15 + j % 2 * 3, 10, "water"))).flat(),
      ];
    });
    const cache = new Map();
    return (handled, used, selected) => {
      const ships = slots.map((stage) => used[stage] > 0);
      const trainCount = rail ? Math.min(trains.length, Math.ceil((used[rail] ?? 0) / 5)) : 0;
      const carrierCount = Math.min(carriers.length, Math.ceil((handled ?? 0) / 4));
      const key = [selected, carrierCount, trainCount, ...ships].join("/");
      if (!cache.has(key)) {
        const zone = (component, x, y, span, depth, stage, material) => slab(component, x, y, span, depth,
          stage === selected ? "selected" : material, {selectable: true, terminalStage: stage});
        cache.set(key, {type: "FeatureCollection", features: [
          ...floor,
          zone("shared-handling-yard", 0, 156, width - 85, 86, handling, "yard"),
          ...berthStrips.map(({terminalStage, x}) => zone("berth-apron", x, 59, berthWidth - 5, 57, terminalStage, "apron")),
          ...(rail ? [zone("port-rail-yard", 0, 298, width - 10, 94, rail, "apron")] : []),
          ...stacks, gate, ...tracks, ...quayside, ...carriers.slice(0, carrierCount), ...trains.slice(0, trainCount).flat(),
          ...vessels.filter((_, i) => ships[i]).flat(),
        ]});
      }
      return cache.get(key);
    };
  }

  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  scenes["vladivostok-port"] = port({
    shore: [131.8760, 43.1030], heading: 40, width: 660, stages: corridorTerminalSites["vladivostok-port"].stages,
    rail: "primoryeRail", shipLengths: [211, 167], shipOffshore: 57, craneColor: "copper",
  });
  scenes["busan-new-port"] = port({
    shore: [128.791629, 35.0780102], heading: 1, width: 960, stages: corridorTerminalSites["busan-new-port"].stages,
    shipLengths: [258, 209, 169], shipOffshore: 91, craneColor: "gold",
  });
})();
