// An original game layout. The three yards represent operations at the packaging district.
(() => {
  const palette = {
    campus: "#546866", paving: "#74817b", active: "#949e83", road: "#3d5356", paint: "#d2c899",
    wall: "#d0cdb8", stripe: "#608387", roof: "#759a9b", bay: "#35565d", glass: "#385d6c",
    cooling: "#b5beb8", dark: "#273d45", panel: "#284b64", copper: "#bb8059",
    storage: "#509b8d", empty: "#67796f", green: "#61856a", work: "#e5c483",
  };
  const {part, rectangle, slab, box} = corridorTerminalGeometry(corridorTerminalSites.nanzih.center, 11, palette);
  const receiving = "taiwanIntake";
  const packaging = "taiwanPackaging";
  const reserve = "nanzih-wafers";
  const series = (count, first, step, build) => Array.from({length: count}, (_, i) => build(first + step * i, i));
  const zones = {
    [receiving]: [-148, -78, 176, 210],
    [packaging]: [83, 1, 257, 290],
    [reserve]: [-148, 100, 176, 128],
  };
  const building = (component, stage, dimensions, color, height) =>
    part(component, rectangle(...dimensions), color, "land", {height, selectable: Boolean(stage), terminalStage: stage});
  const courts = [
    slab("plant-campus", -10, -6, 505, 382, "campus"),
    slab("service-road", -46, -2, 24, 372, "road"),
    slab("gate-approach", -139, -170, 218, 32, "road"),
    slab("delivery-lane", -188, -87, 19, 181, "road"),
    slab("service-road", 77, -164, 240, 25, "road"),
    ...series(8, -169, 46, y => slab("road-marking", -46, y, 1.5, 15, "paint")),
    ...[-233, 224].map(x => slab("planting-belt", x, -2, 12, 345, "green")),
    box("gatehouse", -71, -171, 19, 14, "wall", 12),
    box("gatehouse-roof", -71, -171, 21, 16, "bay", 15, 12),
  ];

  const intake = [
    building("receiving-hall", receiving, [-152, -26, 133, 50], "stripe", 22),
    box("receiving-roof", -152, -26, 128, 46, "roof", 26, 22),
    box("dock-canopy", -152, -58, 131, 14, "wall", 15, 13),
    ...series(5, -201, 25, x => box("dock-door", x, -51.2, 12, 3, "bay", 12)),
    ...series(6, -219, 25, x => slab("loading-bay-line", x, -88, 1.5, 44, "paint")),
    ...series(5, -202, 25, x => box("roof-light", x, -23, 6, 21, "glass", 27, 26)),
  ];
  const halls = [
    building("packaging-hall", packaging, [71, 49, 186, 112], "wall", 38),
    box("packaging-roof", 71, 49, 179, 106, "roof", 42, 38),
    box("clerestory", 71, -8, 162, 3, "glass", 29, 18),
    box("testing-gallery", 76, -68, 153, 42, "stripe", 25),
    box("testing-roof", 76, -68, 149, 38, "wall", 28, 25),
    box("enclosed-bridge", 13, -27, 13, 46, "glass", 22, 15),
    box("plant-services", 177, 51, 30, 109, "bay", 27),
    box("utility-roof", 177, 51, 27, 105, "cooling", 30, 27),
    ...series(5, 0, 34, x => box("rooftop-air-handler", x, 63, 20, 24, "cooling", 50, 42)),
    ...series(5, 0, 34, x => box("air-handler-grille", x, 63, 12, 18, "dark", 51, 50)),
    ...series(6, -2, 27, x => box("solar-panel", x, 15, 21, 19, "panel", 44, 42)),
    ...series(5, 4, 30, x => box("test-hall-window", x, -90, 19, 2, "glass", 18, 11)),
    ...series(5, 10, 20, y => box("cooling-module", 176, y, 18, 12, "dark", 36, 30)),
    slab("testing-apron", 82, -119, 226, 35, "road"),
    ...series(8, -10, 24, x => slab("dispatch-marking", x, -119, 1.6, 23, "paint")),
  ];
  const tanks = [
    box("controlled-storage", -150, 110, 131, 63, "wall", 24),
    box("storage-roof", -150, 110, 127, 59, "panel", 28, 24),
    box("storage-canopy", -150, 73, 130, 13, "stripe", 17, 15),
    box("storage-air-handler", -159, 110, 37, 24, "cooling", 35, 28),
    box("storage-air-handler", -119, 110, 23, 24, "cooling", 35, 28),
  ];
  const trucks = series(5, -202, 25, x => [
    box("receiving-truck", x, -87, 7, 24, "cooling", 7, 0),
    box("truck-cab", x, -103, 7, 8, "copper", 6),
  ]);
  const dispatchLights = series(6, -8, 30, x => box("active-test-bay", x, -89.8, 15, 3, "work", 17, 12));
  const slots = series(5, -199, 24, x => slab("inventory-slot", x, 58, 17, 18, "empty"));
  const pallets = series(5, -199, 24, x => box("reserved-lot", x, 58, 14, 15, "storage", 14));

  let previous;
  const scenes = window.ATLAS_TERMINAL_SCENES ??= {};
  scenes.nanzih = (produced, used, stage, stock) => {
    const dockActivity = Math.min(trucks.length, Math.ceil((used.taiwanIntake ?? 0) / 2));
    const lineActivity = Math.min(dispatchLights.length, Math.ceil(produced / 3));
    const capacity = stock?.capacity ?? 0;
    const occupied = stock?.closing ?? 0;
    const key = [dockActivity, lineActivity, capacity, occupied, stage].join("/");
    if (previous?.key === key) return previous.frame;
    const pads = Object.entries(zones).map(([id, coordinates]) => {
      const selectable = id !== reserve || capacity > 0;
      return slab("operation-yard", ...coordinates, id === stage ? "active" : "paving",
        {selectable, terminalStage: selectable ? id : undefined});
    });
    const storagePick = capacity ? [building("storage-loading-front", reserve, [-150, 78, 129, 4], "bay", 15)] : [];
    const frame = {type: "FeatureCollection", features: [
      courts[0], ...pads, ...courts.slice(1), ...intake, ...halls, ...tanks, ...storagePick,
      ...slots.slice(0, capacity), ...pallets.slice(0, occupied), ...trucks.slice(0, dockActivity).flat(),
      ...dispatchLights.slice(0, lineActivity),
    ]};
    previous = {key, frame};
    return frame;
  };
})();
