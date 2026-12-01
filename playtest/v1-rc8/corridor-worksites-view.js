const corridorWorksiteMaterials = {
  asphalt: "#42585a",
  concrete: "#bdb7a3",
  grading: "#94785e",
  paint: "#f1d29a",
  steel: "#8faaa9",
  siding: "#566e74",
  sea: "#558ca0",
  rust: "#b76749",
  green: "#628d77",
  crane: "#eeb658",
  solar: "#294b65",
  coal: "#3b4036",
  roof: "#bcc9c4",
  ballast: "#857c6c",
};

const corridorGridWorksiteNodes = new Set(["tuas-grid", "senai-grid"]);

const corridorTerminalSites = {
  tuas: {center: [103.62275, 1.23742], zoom: 14.65, voyages: true, handling: true, yardActivity: true, history: true, powerGrid: "singapore", quays: {
    south: {label: ["南侧泊位", "South berths"], center: [103.62135, 1.23685], zoom: 15.05, mobileZoom: 14.8, compactZoom: 14.55},
    north: {label: ["北侧泊位", "North berths"], center: [103.6229, 1.2458], zoom: 15.05, mobileZoom: 14.8, compactZoom: 14.55},
  }},
  ptp: {center: [103.54856, 1.35694], zoom: 14.65, voyages: true, handling: true, yardActivity: true, history: true},
  "batu-ampar": {center: [104.0181, 1.19173], zoom: 15.2, voyages: true, handling: true, yardActivity: true, history: true, sources: ["batamDirectCall"]},
  klang: {center: [101.3095, 2.9550], zoom: 14.85, mobileZoom: 14.55, compactZoom: 14.25,
    asset: "assets/port-klang-terminal-view.js", history: true, portAccounting: true,
    stages: ["klang", "klangBatam", "klangModules"],
    stageLabels: {klang: ["共用装卸", "Shared handling"], klangBatam: ["巴淡支线", "Batam feeder"],
      klangModules: ["部件集货", "Module consolidation"]},
    stageView: {minZoom: 14.1, inspectZoom: 15.2}, sources: ["klangGateway", "klangWestports"]},
  "batam-industry": {center: [104.0335, 1.0598], zoom: 15.35, mobileZoom: 14.95, compactZoom: 14.65,
    asset: "assets/mukakuning-industry-view.js", industry: true, history: true, sources: ["batamIndustry"],
    stages: ["batamLocal", "batamIntake", "batamSupply"],
    stageLabels: {batamLocal: ["本地部件", "Local modules"], batamIntake: ["进口收货", "Imported intake"],
      batamSupply: ["成品出厂", "Finished goods"]},
    stageView: {minZoom: 14.3, inspectZoom: 15.45}},
  altynkol: {approach: "south-domestic", zoom: 14.7, label: ["阿腾科里南线", "Southern crossing · Altynkol"],
    history: true, railPeer: "dostyk"},
  dostyk: {approach: "north-domestic", zoom: 14.65, label: ["多斯特克北线", "Northern crossing · Dostyk"],
    history: true, railPeer: "altynkol"},
  qingbaijiang: {zoom: 14.9, mobileZoom: 14.6, compactZoom: 14.25, asset: "assets/chengdu-rail-terminal-view.js",
    railDispatch: true, history: true, sources: ["chengduTerminal", "chengduTerminalMap"],
    stages: ["rail", "continentalRail", "sichuanModules"],
    stageLabels: {rail: ["钦州通道", "Qinzhou corridor"], continentalRail: ["中亚通道", "Central Asia corridor"],
      sichuanModules: ["部件集货", "Module loading"]},
    stageView: {minZoom: 14.4, inspectZoom: 15.2}},
  lianyungang: {center: [119.483683, 34.731414], zoom: 14.65, compactZoom: 14.25, asset: "assets/lianyungang-terminal-view.js",
    label: ["连云港海铁站", "Lianyungang rail–sea terminal"],
    stages: ["portRail", "lygHandling", "lygFeeder", "lygDirect", "jiangsuModules"], transfer: ["portRail", "lygHandling"],
    history: true, stageLabels: {portRail: ["进港铁路", "Inbound rail"], lygHandling: ["海铁装卸", "Rail–sea handling"],
      lygFeeder: ["黄海接驳", "Yellow Sea feeder"], lygDirect: ["直航泊位", "Direct berth"],
      jiangsuModules: ["部件集货", "Module consolidation"]},
    stageView: {minZoom: 13.85, inspectZoom: 15.05}},
  "lach-huyen": {center: [106.90712, 20.79952], zoom: 15.15, mobileZoom: 14.8, compactZoom: 14.35,
    asset: "assets/lach-huyen-terminal-view.js", stages: ["lachHuyen", "haiPhongDirect", "haiPhongTuas"],
    berthLabels: {haiPhongDirect: ["直航泊位", "Direct berth"], haiPhongTuas: ["大士港支线", "Tuas feeder"]},
    hardening: "lach-huyen-storm-hardening", repair: "lach-huyen-storm-repair", history: true,
    sources: ["haiPhongTerminal", "haiPhongQuay"]},
  nanzih: {center: [120.30278, 22.72059], zoom: 14.95, compactZoom: 14.65, asset: "assets/nanzih-factory-view.js",
    factory: true, stages: ["taiwanIntake", "taiwanPackaging", "nanzih-wafers"]},
  "vladivostok-port": {center: [131.87496, 43.104], zoom: 15.27,
    mobileCenter: [131.87496, 43.10384], mobileZoom: 14.45, compactZoom: 13.75, asset: "assets/northeast-ports-view.js",
    stages: ["vladBerths", "primoryeRail", "vladDirect", "vladBusan"], transfer: ["primoryeRail", "vladBerths"]},
  "busan-new-port": {center: [128.791629, 35.079], zoom: 14.95, compactZoom: 14.65, asset: "assets/northeast-ports-view.js",
    stages: ["busanHandling", "pacificSlots", "pacificStrait", "busanRegional"], history: true, sources: ["busanNewPort"]},
  thanaleng: {center: [102.7101, 17.91505], zoom: 14.7, mobileZoom: 14.15, compactZoom: 13.9,
    asset: "assets/thanaleng-terminal-view.js", dryPort: true, history: true, powerGrid: "laos",
    stages: ["laoHandling", "laoThaiFreight", "laoChinaRail", "laoIndustry"],
    stageLabels: {laoHandling: ["集拼与装卸", "Consolidation"], laoThaiFreight: ["泰线", "Thai corridor"],
      laoChinaRail: ["中老铁路", "China–Laos rail"]},
    sources: ["thanaleng", "laosChinaRail", "ltms"]},
  "laem-chabang": {center: [100.8905, 13.0669], zoom: 14.9, mobileZoom: 14.4, compactZoom: 14.05,
    asset: "assets/laem-chabang-terminal-view.js", history: true, powerGrid: "thailand",
    stages: ["laemHandling", "laemDirect", "laemTuas"], freightOwners: ["thailand", "laos"],
    tradePlanning: {builds: {laemDirect: "laem-expansion", laemTuas: "laem-feeder"}, booking: "thai-tuas-slots", downstream: ["tuas"]},
    stageLabels: {laemHandling: ["共用装卸", "Shared handling"], laemDirect: ["直航泊位", "Direct berth"],
      laemTuas: ["大士港支线", "Tuas feeder"]},
    stageView: {minZoom: 13.85, inspectZoom: 15.2}, sources: ["laemBasin", "thaiLiner"]},
  "hay-point": {center: [149.2996, -21.27125], zoom: 14.05, mobileZoom: 13.85, compactZoom: 13.55,
    asset: "assets/queensland-ports-view.js", voyages: true, history: true,
    railPeer: "abbot-point", odishaRoute: "hay-coal-paradip",
    stages: ["hayRail", "hayBulk", "hayMarket", "hayJapan", "hayIndia"], transfer: ["hayRail", "hayBulk"],
    stageLabels: {hayRail: ["进港铁路", "Rail intake"], hayBulk: ["散货堆场", "Stockyard"], hayMarket: ["直出船期", "Direct sailings"]},
    stageView: {minZoom: 13.5, inspectZoom: 14.65}, sources: ["hayPort", "bowenRail", "queenslandStockyards"]},
  "abbot-point": {center: [148.0821, -19.8797], zoom: 13.9, mobileZoom: 13.65, compactZoom: 13.4,
    asset: "assets/queensland-ports-view.js", voyages: true, history: true,
    railPeer: "hay-point", odishaRoute: "abbot-coal-paradip",
    stages: ["abbotRail", "abbotBulk", "abbotIndia", "abbotJapan", "abbotMarket"], transfer: ["abbotRail", "abbotBulk"],
    stageLabels: {abbotRail: ["北向铁路", "Northern rail"], abbotBulk: ["散货堆场", "Stockyard"], abbotIndia: ["赴印船期", "India sailings"]},
    stageView: {minZoom: 13.4, inspectZoom: 14.65}, sources: ["abbotPort", "bowenRail", "queenslandStockyards"]},
};

function corridorRailApproach(id) {
  return window.ATLAS_DETAIL_INDEX?.kazakhstanRail?.legs[corridorTerminalSites[id]?.approach];
}

function requestCorridorTerminal(id) {
  if (!Object.hasOwn(corridorTerminalSites, id) || window.ATLAS_TERMINAL_SCENES?.[id]) return;
  const scenario = activeCorridorScenario;
  const site = corridorTerminalSites[id];
  const file = site.asset ?? (site.approach ? "assets/rail-terminal-view.js" : "assets/strait-terminal-view.js");
  return loadCorridorAsset(file).then(() => {
    if (!ready || state.mode !== "corridor" || activeCorridorScenario !== scenario) return;
    if (corridorView.tab === "planner" && corridorView.selection?.forecastWorksite && corridorView.selection.id === id) {
      const comparison = corridorPlanningSnapshot();
      if (comparison) engine.setCorridor({...corridorPlanningMapState(comparison), statFrame: corridorStatMapFrame()});
      return;
    }
    const report = corridorViewedReport();
    if (corridorHazardFacility(report) === id) {
      engine.setCorridor({...corridorImpactMap(report, report.hazard.impact), statFrame: corridorStatMapFrame()});
      return;
    }
    const facility = corridorView.tab === "network" && corridorView.selection?.type === "corridor-node"
      ? corridorView.selection.id : corridorFirstReceiptSite(report)?.id;
    if (facility !== id) return;
    const map = corridorMapState(report);
    engine.setCorridor({...map, statFrame: corridorStatMapFrame()});
  }).catch(() => {
    // The terrain and selectable plots remain available. The next facility visit can retry.
  });
}

function corridorTerminalGeometry(origin, heading, palette) {
  const longitudeMetres = 111320 * Math.cos(origin[1] * Math.PI / 180);
  const radians = heading * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const offset = (east, north) => [(east * cos - north * sin) / longitudeMetres, (east * sin + north * cos) / 111320];
  const rectangle = (x, y, width, depth) => [
    [x - width / 2, y - depth / 2], [x + width / 2, y - depth / 2],
    [x + width / 2, y + depth / 2], [x - width / 2, y + depth / 2],
  ];
  function part(component, positions, material, location, {height = 0, base = 0, opacity = 1, selectable = false, terminalStage} = {}) {
    const ring = [...positions, positions[0]].map(([east, north]) =>
      offset(east, north).map((delta, axis) => Number((origin[axis] + delta).toFixed(7))));
    return {type: "Feature", geometry: {type: "Polygon", coordinates: [ring]},
      properties: {component, location, color: palette[material], height, base, opacity, selectable,
        ...(terminalStage ? {terminalStage} : {})}};
  }
  const slab = (component, x, y, width, depth, material, options) =>
    part(component, rectangle(x, y, width, depth), material, "land", options);
  const box = (component, x, y, width, depth, material, height, base = 0, location = "land") =>
    part(component, rectangle(x, y, width, depth), material, location, {height, base});
  return {part, rectangle, slab, box, offset};
}

// Ground dimensions are relative to the parcel. Elevations are above local terrain in metres.
function corridorWorksitePart(component, center, halfSize, material, height = 0, {base = 0, foundation = false} = {}) {
  return {component, center, halfSize, material, height, base, foundation};
}

function corridorYardCrane(x, y, lifting = false) {
  const gantry = lifting ? "site-crane" : "gantry-crane";
  const height = lifting ? 37 : 29;
  return [
    corridorWorksitePart(gantry, [x, y - .24], [.024, .033], "crane", height),
    corridorWorksitePart(gantry, [x, y + .24], [.024, .033], "crane", height),
    corridorWorksitePart(gantry, [x, y], [.039, .293], "crane", height, {base: height - 4}),
    corridorWorksitePart(lifting ? gantry : "gantry-trolley", [x, y + .08], [.057, .052], "steel", height + 4, {base: height - 4}),
  ];
}

function corridorContainerYard(reserve) {
  const rows = reserve ? [-.55, -.23, .09] : [-.52, -.21, .10, .41];
  const boxes = ["sea", "rust", "green", "steel"];
  const containers = rows.flatMap((y, row) => [-.65, -.36, -.07, .22].flatMap((x, column) =>
    [-.044, .044].map((offset, stack) => corridorWorksitePart("container-stack",
      [x, y + offset], [.105, .034], boxes[(row + column * 2 + stack) % boxes.length],
      5 + (row + column + stack) % 3 * 3))));
  return [
    corridorWorksitePart("handling-apron", [0, -.04], [.90, .82], "asphalt"),
    corridorWorksitePart("truck-lane", [0, -.755], [.82, .074], "siding"),
    ...[-.65, -.40, -.15, .10, .35, .60].map(x => corridorWorksitePart("lane-marking", [x, -.755], [.052, .007], "paint")),
    ...rows.map(y => corridorWorksitePart("yard-marking", [-.21, y - .133], [.56, .009], "paint")),
    corridorWorksitePart("gatehouse", [.66, -.50], [.15, .18], "steel", 12, {foundation: true}),
    corridorWorksitePart("warehouse", [.62, .35], [.20, .32], "siding", 16, {foundation: true}),
    corridorWorksitePart("warehouse-roof", [.62, .35], [.193, .309], "roof", 18, {base: 16}),
    corridorWorksitePart("warehouse-ridge", [.62, .35], [.018, .288], "steel", 20, {base: 18}),
    ...containers,
    ...corridorYardCrane(-.47, -.30),
    ...(reserve ? [] : corridorYardCrane(.36, .17)),
  ];
}

function corridorAutomatedYard() {
  const yard = corridorContainerYard(false).map(part => part.component === "gantry-crane"
    ? {...part, component: "automated-gantry"} : part);
  return [...yard,
    corridorWorksitePart("charging-lane", [.40, -.54], [.057, .27], "concrete"),
    ...[-.73, -.59, -.45, -.31].flatMap(y => [
      corridorWorksitePart("electric-carrier", [.39, y], [.034, .034], "sea", 6),
      corridorWorksitePart("charging-post", [.45, y], [.012, .02], "crane", 8, {foundation: true}),
    ]),
  ];
}

function corridorRegionalFreightYard(expanded) {
  const part = corridorWorksitePart;
  const bays = expanded ? [-.64, -.38, -.12, .14, .40] : [-.62, -.30, .02, .34];
  return [
    part("truck-apron", [0, -.26], [.89, .59], "asphalt"),
    part("consolidation-shed", [-.08, .40], [expanded ? .68 : .59, .36], "steel", 19, {foundation: true}),
    part("shed-roof-ridge", [-.08, .40], [expanded ? .64 : .55, .045], "siding", 23, {base: 19}),
    part("site-gate", [.72, -.56], [.12, .14], "concrete", 9, {foundation: true}),
    ...bays.flatMap(x => [
      part("dock-bay", [x, .036], [.066, .013], "siding", 7),
      part("bay-marking", [x - .09, -.22], [.008, .20], "paint"),
      part("regional-trailer", [x, -.15], [.044, .096], "sea", 7),
    ]),
    ...(expanded ? [part("backup-generator", [.70, .41], [.10, .22], "green", 9, {foundation: true})] : []),
  ];
}

function corridorPowerAndComponents() {
  return [
    corridorWorksitePart("service-road", [-.04, -.64], [.84, .155], "asphalt"),
    corridorWorksitePart("assembly-hall", [-.36, .10], [.40, .50], "steel", 19, {foundation: true}),
    ...[-.61, -.36, -.11].map(x => corridorWorksitePart("roof-panel", [x, .10], [.089, .41], "solar", 20, {base: 19})),
    corridorWorksitePart("switchyard", [.51, .24], [.34, .39], "concrete"),
    corridorWorksitePart("switchgear", [.39, .40], [.11, .12], "crane", 9, {foundation: true}),
    corridorWorksitePart("transformer", [.65, .41], [.12, .10], "siding", 13),
    ...[.29, .51, .73].map(x => corridorWorksitePart("battery-enclosure", [x, -.17], [.075, .155], "green", 7)),
    corridorWorksitePart("component-loading-bay", [-.32, -.42], [.28, .13], "concrete"),
  ];
}

function corridorGridWorksite(switchyard) {
  const part = corridorWorksitePart;
  const foundation = {foundation: true};
  const equipment = switchyard ? [-.59, -.17, .25].flatMap(x => [
    part("transformer-pad", [x, .12], [.17, .34], "concrete", 2, foundation),
    part("power-transformer", [x, .23], [.102, .16], "siding", 13, {base: 2}),
    part("transformer-cooling", [x, .12], [.116, .036], "steel", 11, {base: 7}),
    part("switchgear-bank", [x, -.09], [.118, .072], "sea", 6, {base: 2}),
    part("bus-support", [x, .61], [.021, .035], "steel", 13),
  ]).concat(part("raised-busbar", [-.17, .61], [.57, .011], "crane", 13, {base: 11}))
    : [.02, .35].flatMap(y => [
      part("reserve-equipment-pad", [-.24, y], [.54, .132], "concrete", 2, foundation),
      ...[-.64, -.39, -.14, .11].flatMap(x => [
        part("reserve-module", [x, y], [.083, .09], "sea", 9, {base: 2}),
        part("module-vent", [x, y + .035], [.048, .018], "steel", 10, {base: 9}),
      ]),
    ]).concat(
      part("reserve-transformer-pad", [.58, -.05], [.20, .20], "concrete", 2, foundation),
      part("reserve-transformer", [.58, -.05], [.13, .13], "solar", 11, {base: 2}));
  return [
    part("grid-apron", [0, .14], [.87, .66], "asphalt"),
    part("grid-service-road", [0, -.65], [.92, .128], "asphalt"),
    ...[-.59, -.26, .07, .40, .73].map(x => part("service-lane-marker", [x, -.65], [.088, .009], "paint")),
    ...[-.86, .86].map(x => part("fence-side", [x, .18], [.009, .56], "steel", 3)),
    part("fence-back", [0, .74], [.86, .01], "steel", 3),
    part("grid-control-building", [.63, .51], [.15, .149], "steel", 13, foundation),
    part("grid-control-roof", [.63, .51], [.163, .156], "solar", 15, {base: 13}),
    ...equipment,
  ];
}

function corridorRailYard(reserve) {
  const tracks = reserve ? [-.50, -.19] : [-.57, -.31, -.05];
  return [
    corridorWorksitePart("track-bed", [0, -.26], [.90, .45], "ballast"),
    ...tracks.flatMap((north, track) => [
      ...[-.77, -.59, -.41, -.23, -.05, .13, .31, .49, .67, .81].map(x =>
        corridorWorksitePart("rail-sleeper", [x, north], [.023, .067], "concrete")),
      corridorWorksitePart("rail", [0, north - .042], [.85, .011], "siding"),
      corridorWorksitePart("rail", [0, north + .042], [.85, .011], "siding"),
      ...[-.61, -.35, -.09, .17, .43].map((east, car) =>
        corridorWorksitePart("freight-wagon", [east, north], [.105, .05], car === 0 ? "crane" : track % 2 ? "sea" : "rust", 6)),
    ]),
    corridorWorksitePart("transload-shed", [-.23, .50], [.57, .23], "steel", 19, {foundation: true}),
    corridorWorksitePart("roof-ridge", [-.23, .50], [.52, .026], "siding", 21, {base: 19}),
    corridorWorksitePart("loading-apron", [.56, .41], [.24, .20], "asphalt"),
  ];
}

function corridorIndustrialSite(reserve) {
  const height = reserve ? 17 : 23;
  return [
    corridorWorksitePart("loading-apron", [.10, -.08], [.82, .73], "asphalt"),
    corridorWorksitePart(reserve ? "warehouse" : "production-hall", [-.32, .29], [.45, .42], "steel",
      height, {foundation: true}),
    corridorWorksitePart("hall-roof", [-.32, .29], [.44, .41], "roof", height + 1, {base: height}),
    ...[-.59, -.29, .01].map(x =>
      corridorWorksitePart("roof-ridge", [x, .29], [.045, .35], "siding", height + 2, {base: height + 1})),
    corridorWorksitePart("service-building", [.56, .33], [.20, .25], "sea", 12, {foundation: true}),
    ...[-.56, -.27, .02, .31].map(x => corridorWorksitePart("staging-lane", [x, -.60], [.022, .20], "paint")),
    corridorWorksitePart("staged-cargo", [-.44, -.57], [.104, .09], "rust", 8),
    corridorWorksitePart("staged-cargo", [.16, -.59], [.102, .09], "green", 6),
  ];
}

function corridorFreightInspectionYard(expansion) {
  const lanes = expansion ? [-.63, -.38, -.13, .12, .37, .62] : [-.52, -.18, .16, .50];
  return [
    corridorWorksitePart("inspection-apron", [0, -.10], [.90, .69], "asphalt"),
    corridorWorksitePart("receiving-hall", [0, .45], [.79, .25], "steel", 16, {foundation: true}),
    corridorWorksitePart("inspection-canopy", [0, .04], [.80, .13], "siding", 13, {base: 11}),
    ...lanes.flatMap((x, index) => [
      corridorWorksitePart("inspection-gate", [x, .04], [.024, .06], "concrete", 11, {foundation: true}),
      corridorWorksitePart("truck-lane", [x - .09, -.34], [.007, .26], "paint"),
      corridorWorksitePart("truck-trailer", [x, -.30], [.035, .13], index % 2 ? "sea" : "green", 6),
      corridorWorksitePart("truck-cab", [x, -.46], [.035, .026], "rust", 5),
    ]),
  ];
}

function corridorCoalWorksite(reserve, expanded) {
  const part = corridorWorksitePart;
  const dispatchTracks = reserve ? [-.55, -.28] : [-.52, -.31, -.10];
  const piles = expanded ? [-.63, -.23, .17] : [-.51, .01];
  return [
    part("mine-service-pad", [0, 0], [.92, .79], "grading"),
    ...dispatchTracks.flatMap((y, row) => [
      part("ballast", [0, y], [.86, .083], "siding"),
      ...[-.029, .029].map(offset => part("running-rail", [0, y + offset], [.85, .007], "steel")),
      ...[-.57, -.34, -.11, .12, .35, .58].map((x, i) =>
        part(i === 5 ? "coal-locomotive" : "loaded-wagon", [x, y], [.095, .05],
          i === 5 ? (reserve ? "rust" : "green") : "coal", 7 + (i + row) % 2 * 2)),
    ]),
    ...piles.map(x => part("coal-stockpile", [x, .43], [.15, .24], "coal", 13)),
    part("loading-tower", [.34, .04], [.085, .15], "steel", 25, {foundation: true}),
    part("conveyor", [0, .34], [.67, .035], "siding", 18, {base: 13}),
    part(reserve ? "pump-house" : "production-shed", [.66, .41], [.17, .22], reserve ? "rust" : "steel", 16, {foundation: true}),
    ...(reserve ? [part("drainage-channel", [.88, .06], [.039, .66], "sea"),
      part("flood-barrier", [.78, .05], [.044, .67], "concrete", expanded ? 8 : 5, {foundation: true})] : []),
  ];
}

function corridorHazardWorksite(kind, repair, type) {
  const part = corridorWorksitePart;
  const foundation = {foundation: true};
  const apron = part("service-apron", [0, 0], [.91, .77], "asphalt");
  if (kind === "earthquake" && type === "rail") {
    return {layout: repair ? "rail-reopening" : "rail-seismic-retrofit", parts: [
      apron,
      part("track-bed", [-.28, 0], [.45, .72], "concrete", 3, foundation),
      ...[-.54, -.30, -.12, .12].map(x => part("rail", [x, 0], [.018, .69], "siding", 4, {base: 3})),
      part(repair ? "inspection-vehicle" : "reinforced-transfer-platform", [-.42, .21], [.078, .21], "crane", 8, {base: 4}),
      part("track-service-shelter", [.56, -.44], [.21, .19], "steel", 13, foundation),
    ]};
  }
  if (kind === "earthquake") {
    const hall = repair ? "restarted-production-hall" : "seismic-production-hall";
    return {layout: repair ? "production-restart" : "seismic-retrofit", parts: [
      apron,
      part("seismic-plinth", [-.23, .12], [.50, .52], "concrete", 4, foundation),
      part(hall, [-.23, .12], [.43, .43], "steel", 24, {base: 4}),
      part("reinforced-roof", [-.23, .12], [.36, .06], "siding", 27, {base: 24}),
      ...[-.62, .16].flatMap(x => [-.32, .56].map(y =>
        part("isolation-support", [x, y], [.07, .07], "crane", 6))),
      part("service-workshop", [.58, -.23], [.20, .26], "sea", 13, foundation),
    ]};
  }
  if (kind === "tsunami") {
    return {layout: repair ? "port-rail-reopening" : "coastal-protection", parts: [
      apron,
      part("raised-equipment-platform", [-.40, .12], [.35, .45], "concrete", 5, foundation),
      part("elevated-substation", [-.40, .18], [.26, .29], "steel", 16, {base: 5}),
      ...(repair ? [
        part("rail-ballast", [.42, 0], [.37, .75], "concrete"),
        ...[.29, .53].map(x => part("restored-rail", [x, 0], [.013, .71], "siding")),
        part("rail-inspection-vehicle", [.41, .16], [.095, .22], "crane", 8),
      ] : [
        part("flood-barrier", [.71, 0], [.087, .75], "concrete", 7, foundation),
        part("flood-gate", [.71, -.15], [.11, .16], "sea", 10),
        part("pump-house", [.23, .39], [.20, .22], "siding", 12, foundation),
      ]),
    ]};
  }
  return {layout: repair ? "port-access-recovery" : "storm-hardening", parts: [
    apron,
    part("protected-utility-enclosure", [-.36, .24], [.39, .34], "steel", 18, foundation),
    part("reinforced-roof", [-.36, .24], [.35, .06], "siding", 21, {base: 18}),
    part("backup-generator", [-.35, -.42], [.28, .13], "green", 7),
    part("reinforced-access-lane", [.49, 0], [.30, .69], "concrete"),
    ...[-.09, .16, .41].map(y => part("access-marking", [.53, y], [.14, .011], "paint")),
    part(repair ? "inspection-shelter" : "storm-screen", [.58, -.48], [.18, .08], "crane", 11),
  ]};
}

function corridorWorksiteBlueprint(scenario, node, project, rules) {
  const works = corridorProject(scenario, project, rules);
  const hazard = works?.hazard;
  const site = hazard && Object.values(scenario.naturalHazards).find(({sites}) => sites[hazard])?.sites[hazard];
  if (site) return corridorHazardWorksite(site.kind, site.repair === project, node.type);
  const path = scenario.developmentPaths?.[node.owner]?.find(({projects}) => projects.includes(project));
  const reserve = path?.id === "continuity";
  const facility = works ?? scenario.cooperation?.projects?.[project];
  if (works?.node === "senai" && path && works !== scenario.projects[project]) {
    if (reserve) return {layout: "local-module-plant", parts: corridorIndustrialSite(false)};
    return {layout: "cross-border-yard", parts: corridorFreightInspectionYard(Boolean(works.requiresProject))};
  }
  if (works?.node === "batu-ampar" && path && works !== scenario.projects[project]) {
    const expanded = Boolean(works.requiresProject);
    return reserve ? {layout: "direct-export-yard", parts: corridorContainerYard(!expanded)}
      : {layout: "feeder-intake-yard", parts: corridorFreightInspectionYard(expanded)};
  }
  if (works?.node === "busan-new-port" && path && works !== scenario.projects[project]) {
    if (reserve) return {layout: "regional-freight-yard", parts: corridorRegionalFreightYard(Boolean(works.requiresProject))};
    const parts = works.requiresProject ? corridorAutomatedYard() : corridorContainerYard(false);
    return {layout: "ocean-transfer-yard", parts};
  }
  if (works?.node === "laem-chabang" && path) {
    const expanded = Boolean(works.requiresProject);
    return reserve ? {layout: "direct-export-yard", parts: corridorContainerYard(!expanded)}
      : {layout: "feeder-consolidation-yard", parts: corridorRegionalFreightYard(expanded)};
  }
  if (facility?.node === "bowen-basin" && path) {
    return {layout: reserve ? "northern-coal-yard" : "southern-coal-yard", parts: corridorCoalWorksite(reserve, Boolean(works.requiresProject))};
  }
  if (corridorGridWorksiteNodes.has(facility?.node)) {
    const switchyard = !works || works.plot === "upgrade";
    return {layout: switchyard ? "grid-switchyard" : "grid-reserve", parts: corridorGridWorksite(switchyard)};
  }
  if (node.type === "port" && works?.powerEfficiency) return {layout: "automated-yard", parts: corridorAutomatedYard()};
  if (node.type === "energy" || (node.owner === "singapore" && reserve)) {
    return {layout: "power-components", parts: corridorPowerAndComponents()};
  }
  if (node.type === "rail" || works?.node === "lianyungang" && works.limits?.portRail) return {layout: "rail-yard", parts: corridorRailYard(reserve)};
  if (node.type === "port") return {layout: "container-yard", parts: corridorContainerYard(reserve)};
  if (project === "batam-logistics-park") {
    const parts = [
      corridorWorksitePart("truck-apron", [0, -.30], [.9, .54], "asphalt"),
      corridorWorksitePart("distribution-shed", [0, .40], [.70, .34], "siding", 22, {foundation: true}),
      corridorWorksitePart("distribution-roof", [0, .40], [.68, .32], "steel", 26, {base: 22}),
      corridorWorksitePart("gatehouse", [.69, -.56], [.10, .12], "concrete", 9, {foundation: true}),
      ...[-.52, -.26, 0, .26, .52].flatMap(x => [
        corridorWorksitePart("dock-bay", [x, .05], [.065, .012], "sea", 8),
        corridorWorksitePart("bay-marking", [x - .088, -.26], [.007, .24], "paint"),
        corridorWorksitePart("parked-trailer", [x, -.12], [.042, .096], "green", 7),
      ]),
    ];
    return {layout: "distribution-yard", parts};
  }
  return {layout: "industrial-site", parts: corridorIndustrialSite(reserve)};
}

function corridorSiteUnderConstruction(parts) {
  return [
    corridorWorksitePart("graded-ground", [0, 0], [.91, .79], "grading"),
    corridorWorksitePart("equipment-track", [0, -.70], [.82, .072], "ballast"),
    corridorWorksitePart("equipment-track", [.80, -.20], [.058, .44], "ballast"),
    ...parts.filter(({foundation}) => foundation).map(part => ({
      ...part, component: "foundation", material: "concrete", height: 4,
    })),
    ...corridorYardCrane(.51, -.23, true),
  ];
}

function corridorWorksitePreview(site, requested) {
  return site?.choices.includes(requested) ? requested : site?.choices[0];
}

function corridorWorksiteShadow({center: [x, y], halfSize: [w, d], height}, shiftEast, shiftSouth) {
  const east = height * shiftEast;
  const south = height * shiftSouth;
  return [[x - w, y - d], [x - w + east, y - d - south], [x + w + east, y - d - south],
    [x + w + east, y + d - south], [x + w, y + d], [x - w, y + d]]
    .map(([a, b]) => [Math.min(1, a), Math.max(-1, b)]);
}

function corridorWorksiteMap(scenario, works, node, selection, footprints, firstPlot, rules) {
  const features = works.flatMap((site) => {
    const footprint = footprints?.[site.key];
    const [lng, lat] = footprint?.center ?? node.point;
    const longitudeScale = 111320 * Math.cos(lat * Math.PI / 180);
    const anchorEast = footprint ? 0 : (site.index % 3 - 1) * 1180;
    const anchorNorth = footprint ? 0 : 1830 + Math.floor(site.index / 3) * 970;
    const width = footprint?.halfWidth ?? 490;
    const depth = footprint?.halfDepth ?? 355;
    const elevationScale = (footprint?.height ?? 24) / 24;
    const ring = (points) => [...points, points[0]].map(([x, y]) =>
      [lng + (anchorEast + x * width) / longitudeScale, lat + (anchorNorth + y * depth) / 111320]);
    const style = corridorWorksiteStyles[site.phase];
    const selected = selection.plot === site.key;
    const active = site.key === (selection.plot ?? firstPlot);
    const planned = site.phase === "available" || site.phase === "scheduled";
    const project = corridorWorksitePreview(site, planned && selected ? selection.projectPreview : null);
    const siteName = `${corridorWorksiteLabel(site)} · ${corridorWorksiteStatus(site)}`;
    const feature = (points, properties) => ({type: "Feature", properties: {id: site.key, phase: site.phase, project,
      name: siteName, ...properties}, geometry: {type: "Polygon", coordinates: [ring(points)]}});
    const rectangle = ([x, y], [w, d], properties) => feature(
      [[x - w, y - d], [x + w, y - d], [x + w, y + d], [x - w, y + d]], properties);
    const parcel = rectangle([0, 0], [1, 1], {part: "parcel", ...style,
      stroke: active ? planned ? style.color : "#f7e4b5" : style.color, width: active ? 2.4 : 1.4});
    if (site.phase === "available" && !selected) return [parcel];
    const {layout, parts} = corridorWorksiteBlueprint(scenario, node, project, rules);
    const shown = site.phase === "building" ? corridorSiteUnderConstruction(parts) : parts;
    const surfaces = [], structures = [], shadows = [];
    const planGround = site.phase === "scheduled" ? "#625440" : "#234b51";
    for (const part of shown) {
      const {component, center, halfSize, material, height, base} = part;
      const structure = height > 0;
      const color = planned ? structure || material === "paint" ? style.color : planGround : corridorWorksiteMaterials[material];
      (structure ? structures : surfaces).push(rectangle(center, halfSize, {
        part: structure ? "structure" : "surface", layout, component, planned, color,
        height: height * elevationScale, base: base * elevationScale,
        fill: planned ? structure ? .39 : .66 : .95,
      }));
      // Schematic afternoon lighting gives the same sense of height in both renderers.
      if (!planned && height * elevationScale >= 9 && base === 0) {
        shadows.push(feature(corridorWorksiteShadow(part, 1.45 * elevationScale / width, 1.12 * elevationScale / depth),
          {part: "shadow", layout, component, planned, color: "#14262a", base: 0, height: 0, fill: .32}));
      }
    }
    return [parcel, ...surfaces, ...shadows, ...structures];
  });
  return collection(features);
}
