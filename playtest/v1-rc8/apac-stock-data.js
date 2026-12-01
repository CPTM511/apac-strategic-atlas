function createApacStockScenario(base) {
  const steel = "odisha-steel";
  const coal = "queensland-odisha-coal";
  const india = {label: ["印度 · 孟加拉湾", "India · Bay of Bengal"], color: "#e3ca86", regions: ["odisha"],
    bounds: [[80.6, 17.4], [90.7, 24.3]]};
  const focusAreas = {...base.focusAreas, "world-india": india,
    odisha: {label: ["奥迪沙钢铁与帕拉迪普港", "Odisha steel and Paradip"], bounds: [[85.73, 20.08], [86.95, 21.28]]},
    paradip: {label: ["帕拉迪普港", "Paradip Port"], bounds: [[86.49, 20.12], [86.86, 20.43]]},
    kalinganagar: {label: ["卡林加纳加尔钢铁基地", "Kalinganagar Steel Works"], bounds: [[85.88, 20.80], [86.26, 21.17]]},
    "coal-corridor": {label: ["澳洲—印度—日本冶金煤", "Australia–India–Japan coal"], bounds: [[82, -23], [153, 36.5]]}};
  const sources = {...base.sources,
    paradipTraffic: [["帕拉迪普港务局 · 同口径财年吞吐量", "Paradip Port Authority · financial-year throughput"],
      "https://paradipport.gov.in/major-achievements/"],
    indiaCoal: [["印度煤炭部 · 炼焦煤进口", "India Ministry of Coal · coking coal imports"],
      "https://www.coal.nic.in/major-statistics/production-and-supplies"],
    kalinganagarSteel: [["塔塔钢铁 · 奥迪沙业务和卡林加纳加尔扩建", "Tata Steel · Odisha and Kalinganagar expansion"],
      "https://www.tatasteel.com/investors/integrated-report-2024-25/100-years-in-odisha.html"],
    tataMines: [["塔塔钢铁 · 印度铁矿采购基础", "Tata Steel · iron ore operations in India"],
      "https://www.tatasteel.com/investors/integrated-report-2024-25/corporate-portrait.html"],
  };
  const site = (point, limit, type, label, note, source, minZoom, overviewLabel) =>
    ({owner: "odisha", point, limit, type, label, note, source, minZoom, overviewLabel, showUsage: true});
  const nodes = {...base.nodes,
    paradip: site([86.691, 20.261], "paradipHandling", "port", ["帕拉迪普港", "Paradip Port"],
      ["港务局统计 2024–25 财年全港货物吞吐量为 1.5041 亿吨。剧本中原料接卸与钢材出港共享码头。",
        "Port authority records 150.41 million tonnes of all cargo in FY2024–25. In the campaign, imports and steel exports share the port."],
      "paradipTraffic", 3.15, ["帕拉迪普", "Paradip"]),
    kalinganagar: site([86.042, 20.965], "odishaMill", "industry", ["卡林加纳加尔钢铁基地", "Kalinganagar Steel Works"],
      ["塔塔钢铁称，该基地二期将粗钢年产能由 300 万吨扩至 800 万吨。游戏经营范围包括炼钢和冶金煤储备。",
        "Tata Steel reports that Phase II expanded rated crude steel capacity from 3 to 8 million tonnes a year. The game models steelmaking and coal storage."],
      "kalinganagarSteel", 5.4, ["奥迪沙", "Odisha"]),
    "odisha-ore": site([85.422, 22.013], "odishaOre", "industry", ["焦达铁矿产区", "Joda iron ore district"],
      ["塔塔钢铁的印度矿业名录包括焦达东矿。点位代表奥迪沙国内原料来源。",
        "Tata Steel’s mining portfolio includes Joda East. The point represents domestic ore in Odisha."], "tataMines", 5.75),
  };
  const limits = {...base.limits,
    paradipHandling: ["帕拉迪普港装卸共用", "Paradip shared dock"], paradipRail: ["帕拉迪普至卡林加纳加尔周转", "Paradip–Kalinganagar transfer"],
    odishaMill: ["卡林加纳加尔钢材产量", "Kalinganagar steel output"], odishaOre: ["奥迪沙国内矿石", "Odisha iron ore"],
    odishaCoalSpot: ["奥迪沙补充冶金煤现货", "Odisha spot metallurgical coal"], hayIndia: ["海波因特赴印度运力", "Hay Point–India sailings"],
    abbotIndia: ["阿博特角赴印度运力", "Abbot Point–India sailings"], paradipDirect: ["帕拉迪普钢材直航", "Paradip direct steel sailings"],
    paradipTuas: ["帕拉迪普—大士港钢材货位", "Paradip–Tuas steel slots"], odishaStore: ["奥迪沙冶金煤库容", "Odisha coal storage"],
    yawataOreStore: ["八幡铁矿库容", "Yawata ore storage"], yawataCoalStore: ["八幡冶金煤库容", "Yawata coal storage"],
  };
  const opening = {...base.openings.kyushu, coalProduction: 17, hayRail: 10, hayBulk: 11, abbotRail: 7, abbotBulk: 7,
    hayIndia: 4, abbotIndia: 4, paradipHandling: 14, paradipRail: 8, odishaMill: 7, odishaOre: 8,
    odishaCoalSpot: 3, paradipDirect: 7, paradipTuas: 4, odishaStore: 4, yawataOreStore: 3, yawataCoalStore: 4};
  const edge = (from, to, limit, additionalLimits = [], via = []) => ({from, to, limit, additionalLimits, via});
  const indianOcean = [[151.1, -21], [151.4, -14.2], [145.2, -9.9], [141.2, -10.7], [137.1, -9.9],
    [130.4, -10.3], [123, -12], [114.45, -10], [105.04, -8.4], [96.72, -4.3], [89.2, 4.1], [88.56, 13.4], [87.5, 18.8]];
  const malacca = [[87.42, 18.71], [91.94, 13.95], [95.68, 8.2], [95.65, 5.8], [98.15, 5.24], [100.5, 2.76], [103.44, 1.24]];
  const edges = {...base.edges,
    "hay-paradip": edge("hay-point", "paradip", "hayIndia", ["hayBulk", "paradipHandling"], indianOcean),
    "abbot-paradip": edge("abbot-point", "paradip", "abbotIndia", ["abbotBulk", "paradipHandling"], [[150.4, -19.1], ...indianOcean.slice(1)]),
    "paradip-receive": edge("paradip", "kalinganagar", "paradipRail", [], [[86.47, 20.49], [86.22, 20.72]]),
    "paradip-ship": edge("kalinganagar", "paradip", "odishaMill", ["paradipRail"], [[86.22, 20.72], [86.47, 20.49]]),
    "paradip-world": edge("paradip", "market", "paradipDirect", ["paradipHandling"], [[86.85, 19.99], [87.56, 18.15]]),
    "paradip-tuas": edge("paradip", "tuas", "paradipTuas", ["paradipHandling", "tuas"], malacca),
  };
  const freight = {...base.freight,
    [steel]: {owner: "odisha", origin: "kalinganagar", sale: 54, productionCost: 7, label: ["奥迪沙钢材", "Odisha steel"]},
    [coal]: {owner: "queensland", origin: "bowen-basin", buyer: "odisha", destination: "kalinganagar", sale: 12, productionCost: 6,
      label: ["昆士兰冶金煤 → 奥迪沙", "Queensland coal → Odisha"]},
  };
  const rates = {...base.rates, "coal-india": {points: 3}, "coal-india-alternate": {points: 5}, "paradip-rail": {points: 2},
    "india-direct": {points: 4}, "india-feeder": {points: 4}};
  const route = (cargo, label, path, rates, source) => ({cargo, label, path, rates, source,
    color: freight[cargo].buyer ? base.industry.materials.color : india.color});
  const routes = {...base.routes,
    "hay-coal-paradip": route(coal, ["海波因特冶金煤至奥迪沙", "Hay Point coal to Odisha"], ["coal-hay", "hay-paradip", "paradip-receive"],
      ["coal-rail", "coal-india", "paradip-rail"], "australianExports"),
    "abbot-coal-paradip": route(coal, ["阿博特角冶金煤至奥迪沙", "Abbot Point coal to Odisha"], ["coal-abbot", "abbot-paradip", "paradip-receive"],
      ["coal-rail", "coal-india-alternate", "paradip-rail"], "australianExports"),
    "odisha-direct": route(steel, ["奥迪沙钢材由帕拉迪普直航", "Odisha steel via Paradip direct"], ["paradip-ship", "paradip-world"],
      ["paradip-rail", "india-direct"], "paradipTraffic"),
    "odisha-tuas": route(steel, ["奥迪沙钢材经大士港转运", "Odisha steel via Tuas"], ["paradip-ship", "paradip-tuas", "tuas-sea"],
      ["paradip-rail", "india-feeder", "tuas-world-fee"], "paradipTraffic"),
  };
  const project = (node, plot, available, cost, years, label, detail, limits) => ({node, plot, available, cost, years, upkeep: 2, label, detail, limits});
  const projects = {...base.projects,
    "odisha-coal-yard": project("kalinganagar", "reserves", 1, 24, 1, ["奥迪沙冶金煤储备场", "Odisha coal reserve yard"],
      ["库容增加 4 批。原料采购仍受当年余量和预算约束。", "Add four storage spaces. Buys depend on available freight and funds."], {odishaStore: 4}),
    "paradip-unloader": project("paradip", "unloader", 1, 26, 2, ["帕拉迪普卸船机", "Paradip unloader"],
      ["共用码头和港铁周转各增加 4 批。", "Add four lots each to the shared dock and rail transfer."], {paradipHandling: 4, paradipRail: 4}),
    "kalinganagar-rolling": project("kalinganagar", "mill", 1, 28, 2, ["卡林加纳加尔轧制产线", "Kalinganagar rolling line"],
      ["钢材产量增加 4 批。", "Increase steel output by four lots."], {odishaMill: 4}),
    "odisha-ore-yard": project("odisha-ore", "ore", 1, 23, 1, ["焦达铁矿集货场", "Joda ore handling"],
      ["国内铁矿供应增加 5 批。", "Add five lots of domestic ore."], {odishaOre: 5}),
    "paradip-service": project("paradip", "direct", 6, 29, 2, ["帕拉迪普钢材出海泊位", "Paradip steel berth"],
      ["直航增加 4 批，码头能力增加 6 批。", "Add four direct slots and six handling lots."], {paradipDirect: 4, paradipHandling: 6}),
    "odisha-rail-relief": project("paradip", "rail", 12, 34, 2, ["帕拉迪普铁路备用线", "Paradip relief rail"],
      ["港铁共同周转量增加 6 批，赴大士港舱位增加 3 批。", "Add six transfer and three Tuas sailing lots."], {paradipRail: 6, paradipTuas: 3}),
    "odisha-spot-terminal": project("kalinganagar", "spot", 15, 29, 1, ["卡林加纳加尔现货验收场", "Kalinganagar spot receiving"],
      ["现货渠道增加 3 批冶金煤。", "Add three lots of spot coal."], {odishaCoalSpot: 3}),
    "yawata-stock-pads": project("yawata-mill", "stock-pads", 1, 25, 1, ["八幡长期储料场", "Yawata stockyard"],
      ["铁矿与冶金煤各增加 3 批库容。", "Add three storage spaces each for ore and coal."], {yawataOreStore: 3, yawataCoalStore: 3}),
  };
  const regions = {...base.regions,
    odisha: {label: ["印度奥迪沙", "Odisha, India"], opening: 113, income: 20, overhead: 8, focus: "odisha",
      intro: ["用奥迪沙铁矿炼钢。你可以从昆士兰采购冶金煤，也可以提前入库，维持航路减容时的生产。",
        "Make steel from Odisha ore. Buy Queensland coal and store supplies ahead of tighter shipping years."],
      fact: nodes.kalinganagar.note, source: "kalinganagarSteel", first: ["odisha-coal-yard", "paradip-unloader", "kalinganagar-rolling", "odisha-ore-yard"]},
    kyushu: {...base.regions.kyushu, first: [...base.regions.kyushu.first, "yawata-stock-pads"],
      intro: ["每批钢材需要铁矿与冶金煤。余力允许时可以补库，减少之后对进口船期的依赖。",
        "Steel uses both iron ore and metallurgical coal. Build reserves when freight is available for a tighter year."]},
  };
  const industry = {...base.industry, recipes: {...base.industry.recipes,
    [steel]: {label: ["奥迪沙铁矿与冶金煤配套炼钢", "Steelmaking with Odisha ore and metallurgical coal"], sharedHandling: "paradipHandling",
      inputs: {ore: {label: ["铁矿石", "Iron ore"], local: {limit: "odishaOre", price: 7, label: ["奥迪沙铁矿", "Odisha ore"]}, suppliers: []},
        coal: {label: ["冶金煤", "Metallurgical coal"], local: {limit: "odishaCoalSpot", price: 25, label: ["补充冶金煤现货", "Spot metallurgical coal"]}, suppliers: [coal]}}},
  }};
  const warehouses = {
    "odisha-coal": {product: steel, input: "coal", node: "kalinganagar", limit: "odishaStore", initial: 0, aiMode: "buffer",
      label: ["奥迪沙冶金煤储备", "Odisha coal reserve"]},
    "yawata-ore": {product: "kyushu-steel", input: "ore", node: "yawata-mill", limit: "yawataOreStore", initial: 0, aiMode: "standby",
      label: ["八幡铁矿储备", "Yawata iron ore reserve"]},
    "yawata-coal": {product: "kyushu-steel", input: "coal", node: "yawata-mill", limit: "yawataCoalStore", initial: 0, aiMode: "buffer",
      label: ["八幡冶金煤储备", "Yawata coal reserve"]},
  };
  const dispatch = {...base.dispatch, odisha: {cargo: steel, options: {
    direct: {label: ["帕拉迪普直航优先", "Paradip direct first"], routes: ["odisha-direct"]},
    tuas: {label: ["经大士港转运优先", "Tuas connection first"], routes: ["odisha-tuas"]},
  }}};
  const agreements = {...base.agreements,
    "odisha-tuas-slots": {buyer: "odisha", seller: "singapore", route: "odisha-tuas", lots: 2, opens: 2, fees: [1, 2, 4]},
  };
  const cooperation = {...base.cooperation, projects: {...base.cooperation.projects,
    "hay-paradip-joint": {label: ["海波因特—帕拉迪普原料共建", "Hay Point–Paradip materials partnership"], node: "paradip",
      detail: ["扩充澳洲矿区、赴印航线、帕拉迪普港铁和奥迪沙库存。", "Expand Australian output, India sailings, Paradip handling and Odisha storage."],
      source: "australianExports", available: 1, years: 2, partners: ["queensland", "odisha"], capital: 30, shares: [7, 15, 23],
      gains: {coalProduction: 3, hayRail: 2, hayBulk: 2, hayIndia: 3, paradipRail: 3, odishaStore: 2}, upkeep: {queensland: 1, odisha: 1}},
  }};
  const demand = [3, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12, 12, 13, 13, 13];
  const disruptions = {
    2: {label: ["赴印与赴日的冶金煤船期收紧", "Tighter coal sailings to India and Japan"],
      limits: {hayIndia: -4, abbotIndia: -3, hayJapan: -3, abbotJapan: -2}},
    7: {label: ["孟加拉湾风雨压缩港铁周转", "Bay of Bengal weather cuts rail transfers"], limits: {paradipRail: -4}},
    20: {label: ["气旋减容与散货船期受限", "Cyclone cuts and constrained bulk sailings"], limits: {hayIndia: -4, abbotJapan: -2}},
    22: {label: ["跨区港口检修与澳洲铁路减容", "Regional port maintenance and Australian rail cuts"],
      limits: {hayIndia: -4, abbotIndia: -3, hayJapan: -1}},
    23: {label: ["南北港口与供应链同步承压", "Port and supply limits across the network"], limits: {paradipHandling: -6, abbotIndia: -2}},
  };
  const events = base.events.map((event, index) => ({...event, label: disruptions[index + 1]?.label ?? event.label,
    orders: {...event.orders, [steel]: demand[index]}, limits: {...event.limits, ...disruptions[index + 1]?.limits}}));
  const scenario = {...base,
    id: "apac-stock", version: "apac-stock-2024-25-v1", rulesetVersion: "corridor-v14", mapVersion: "natural-earth-5.1.2-apac-odisha-v1",
    title: ["亚太联运 · 供应链储备", "Asia–Pacific Trade · Supply Reserves"], shortTitle: ["供应链储备", "Supply Reserves"],
    bounds: [[72.8, -26], [153, 48]], theaters: {...base.theaters, "world-india": india}, openingTheater: "world-india", focusAreas,
    context: ["奥迪沙与九州在同一市场采购澳洲冶金煤。先发当年订单，有余运力和预算再补库。库存次年可用。线路、价格和年度扰动为剧本参数。",
      "Odisha and Kyushu buy Australian coal in the same market. Replenishment follows current orders and uses spare freight and funds. Stock becomes available next year. Routes, prices and annual disruptions are game values."],
    nodes, limits, edges, rates, freight, routes, regions, projects, sources, agreements, events, dispatch, cooperation, industry, warehouses,
    openings: Object.fromEntries(Object.keys(regions).map((id) => [id, opening])),
    strategy: {...base.strategy, roles: {...base.strategy.roles,
      odisha: {measure: steel, primary: "paradipDirect", backup: "paradipTuas", digitalRate: "paradip-rail",
        relief: ["paradipRail", "paradipHandling", "hayIndia", "abbotIndia"], preferred: "reserve", tradeTarget: 38, reserveTarget: 7},
      queensland: {...base.strategy.roles.queensland, tradeMeasure: [...base.strategy.roles.queensland.tradeMeasure, coal], tradeTarget: 84},
    }},
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
const apacWaferStockRules = "apac-wafer-stock-v1";

function createApacWaferStockScenario(base) {
  const {hazardRules, contractResponseRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v12", rulesetVersion: "corridor-v32",
    hazardRules, contractResponseRules, stockRules: apacWaferStockRules};
  const warehouses = {...base.warehouses,
    "nanzih-wafers": {product: "taiwan", node: "nanzih", capacity: 5, initial: 0, aiMode: "standby",
      rule: apacWaferStockRules, label: ["楠梓晶圆储备", "Nanzih wafer reserve"]},
  };
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], warehouses};
  freezeScenarioInputs(scenario);
  return scenario;
}
