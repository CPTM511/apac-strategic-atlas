function createApacWorldScenario(central, northeast, strait) {
  const title = ["亚太联运大局", "Asia–Pacific Trade Network"];
  const theaters = {
    "world-inland": {label: ["中亚与中国西北", "Central Asia & Northwest China"], color: "#94d8ad", regions: ["kazakhstan", "xinjiang"],
      bounds: [[74.92, 39.6], [89.3, 47.5]]},
    "world-northeast": {label: ["中国沿海与东北亚", "Coastal China & Northeast Asia"], color: "#a4c9fa",
      regions: ["heilongjiang", "liaoning", "jiangsu", "busan", "primorye"], bounds: [[117.4, 32.0], [132.6, 46.9]]},
    "world-strait": {label: ["四川与马六甲", "Sichuan & Malacca"], color: "#f0aabd",
      regions: ["singapore", "johor", "batam", "selangor", "sichuan"], bounds: [[98.3, 0.82], [110.9, 32.8]]},
  };
  const focusAreas = {
    ...theaters,
    ...northeast.focusAreas, ...central.focusAreas, ...strait.focusAreas,
  };
  const merge = (field) => ({...northeast[field], ...central[field], ...strait[field]});
  const sources = {
    ...merge("sources"),
    pacificStraitLiner: [["马士基 · 亚洲 A14 航线公告（2026）", "Maersk · Asia A14 service advisory (2026)"],
      "https://www.maersk.com/news/articles/2026/09/04/asia-shuttle-network-a04-a14-integration"],
    jiangsuIndustry: [["江苏省统计局 · 2024 年国民经济和社会发展统计公报", "Jiangsu Bureau of Statistics · 2024 provincial statistical communiqué"],
      "https://tj.jiangsu.gov.cn/art/2025/3/15/art_87586_11514118.html"],
  };
  const regions = {
    ...merge("regions"),
    jiangsu: {...central.regions.jiangsu, first: ["lyg-electronics", ...central.regions.jiangsu.first],
      intro: ["可发运江苏制造货，也可经釜山和大士港向柔佛供应部件。两类货物共用连云港。",
        "Ship Jiangsu goods or supply Johor with components via Busan and Tuas. Both rely on Lianyungang."],
      fact: ["江苏省统计局公布，2024 年江苏电子行业增加值同比增长 13.3%。",
        "Jiangsu’s statistical bureau reported 13.3% year-on-year growth in electronics-industry value added in 2024."],
      source: "jiangsuIndustry"},
    busan: {...central.regions.busan, intro: ["釜山港同时服务北线班列、东北亚支线和南向海运。可经营本地出货或与新加坡共建。",
      "Serve inland rail, Northeast Asian feeders and southbound shipping. Manage local freight or invest jointly with Singapore."]},
    singapore: {...strait.regions.singapore, intro: ["大士港接入东北亚航线。可扩港、向柔佛和巴淡供应部件，或与釜山共同扩充运力。",
      "Tuas connects to Northeast Asia. Expand capacity, supply Johor and Batam with modules, or invest jointly with Busan."]},
    johor: {...strait.regions.johor, intro: ["在士乃用本地或区域部件组装控制设备，选择南向出口，亦可经新加坡北上釜山。",
      "Assemble controls at Senai using local or regional modules. Export through the Strait or head north to Busan via Singapore."]},
  };
  const limits = {...merge("limits"), pacificStrait: ["釜山—大士港双向舱位", "Busan–Tuas two-way slots"],
    jiangsuModules: ["连云港电子部件集货", "Lianyungang component consolidation"]};
  const capacity = {...northeast.openings.busan, ...central.openings.busan, ...strait.openings.johor,
    busanHandling: 20, pacificSlots: 15, tuas: 17, pacificStrait: 8, jiangsuModules: 5};
  const overview = {
    almaty: [0, ["阿拉木图", "Almaty"]], urumqi: [0, ["乌鲁木齐", "Urumqi"]], xian: [0, ["西安", "Xi’an"]],
    "harbin-rail-hub": [0, ["哈尔滨", "Harbin"]], "busan-new-port": [0, ["釜山", "Busan"]],
    tuas: [0, ["大士港", "Tuas"]], qinzhou: [0, ["钦州", "Qinzhou"]],
    lianyungang: [2.55, ["连云港", "Lianyungang"]], qingbaijiang: [2.55, ["成都", "Chengdu"]],
    klang: [2.65, ["巴生港", "Port Klang"]], "vladivostok-port": [2.75, ["符拉迪沃斯托克", "Vladivostok"]],
    "dalian-port": [3.55, ["大连", "Dalian"]],
  };
  const places = {...merge("nodes"), market: central.nodes.market, ussuriysk: northeast.nodes.ussuriysk};
  const nodes = Object.fromEntries(Object.entries(places).map(([id, node]) => {
    if (!node.point) return [id, node];
    const [zoom, overviewLabel] = overview[id] ?? [4.4, undefined];
    return [id, {...node, minZoom: Math.max(node.minZoom ?? 0, zoom), overviewLabel}];
  }));
  const sea = [[128.72, 34.82], [128.25, 34.40], [126.22, 33.90], [125.31, 32.51], [124.73, 29.33],
    [123.20, 25.48], [121.71, 21.52], [117.70, 17.50], [112.45, 10.65], [107.35, 4.60],
    [104.51, 1.89], [104.20, 1.27], [103.80, 1.17], [103.64, 1.20]];
  const edge = {from: "busan-new-port", to: "tuas", limit: "pacificStrait", additionalLimits: ["busanHandling", "tuas"], via: sea};
  const edges = {...merge("edges"), "busan-tuas": edge,
    "tuas-busan": {...edge, from: "tuas", to: "busan-new-port", via: [...sea].reverse()},
    "busan-tuas-local": {...edge, additionalLimits: [...edge.additionalLimits, "busanSupply"]},
    "lyg-busan-modules": {...central.edges["lyg-busan-local"],
      additionalLimits: [...central.edges["lyg-busan-local"].additionalLimits, "jiangsuModules"]},
  };
  const component = "jiangsu-johor-modules";
  const freight = {...merge("freight"), [component]: {owner: "jiangsu", origin: "lianyungang",
    buyer: "johor", destination: "senai", sale: 6, productionCost: 3,
    label: ["江苏部件 → 柔佛", "Jiangsu modules → Johor"]}};
  const rates = {...merge("rates"), "harbin-south-haul": northeast.rates["south-haul"],
    "pacific-strait-liner": {points: 2}, "tuas-world-fee": {points: 2, recipient: "singapore"}};
  const originalRoutes = merge("routes");
  for (const id of ["harbin-dalian-busan", "harbin-dalian-direct"]) {
    const route = originalRoutes[id];
    originalRoutes[id] = {...route, rates: route.rates.map((rate) => rate === "south-haul" ? "harbin-south-haul" : rate)};
  }
  const southbound = (id, label) => {
    const route = originalRoutes[id];
    return {...route, label, source: "pacificStraitLiner", path: [...route.path.slice(0, -1), "busan-tuas", "tuas-sea"],
      rates: [...route.rates, "pacific-strait-liner", "tuas-world-fee"]};
  };
  const northbound = (id, label) => {
    const route = strait.routes[id];
    return {...route, label, source: "pacificStraitLiner", path: [...route.path.slice(0, -1), "tuas-busan", "pacific"],
      rates: [...route.rates, "pacific-strait-liner", "busan-fee"]};
  };
  const routes = {
    ...originalRoutes,
    "kaz-dostyk-tuas": southbound("kaz-dostyk-busan", ["哈货经多斯特克、釜山至大士港", "Kazakhstan via Dostyk and Busan to Tuas"]),
    "kaz-khorgos-tuas": southbound("kaz-khorgos-busan", ["哈货经霍尔果斯、釜山至大士港", "Kazakhstan via Khorgos and Busan to Tuas"]),
    "xin-lyg-tuas": southbound("xin-lyg-busan", ["新疆经连云港、釜山至大士港", "Xinjiang via Lianyungang and Busan to Tuas"]),
    "lyg-tuas": southbound("lyg-busan", ["江苏经釜山至大士港", "Jiangsu via Busan to Tuas"]),
    "harbin-tuas": southbound("harbin-dalian-busan", ["黑龙江经大连、釜山至大士港", "Heilongjiang via Dalian and Busan to Tuas"]),
    "dalian-tuas": southbound("liaoning-busan", ["辽宁经釜山至大士港", "Liaoning via Busan to Tuas"]),
    "primorye-tuas": southbound("primorye-busan", ["俄远东经釜山至大士港", "Primorye via Busan to Tuas"]),
    "busan-tuas-cargo": {...central.routes["busan-pacific"], label: ["釜山经大士港出货", "Busan via Tuas"],
      source: "pacificStraitLiner", path: ["busan-tuas-local", "tuas-sea"], rates: ["pacific-strait-liner", "tuas-world-fee"]},
    "sichuan-busan": northbound("via-qinzhou", ["四川经钦州、大士港至釜山", "Sichuan via Qinzhou and Tuas to Busan"]),
    "johor-busan": northbound("via-tuas", ["柔佛经大士港至釜山", "Johor via Tuas to Busan"]),
    "batam-busan": northbound("batam-tuas", ["巴淡经大士港至釜山", "Batam via Tuas to Busan"]),
    "jiangsu-johor-input": {cargo: component, label: freight[component].label,
      path: ["lyg-busan-modules", "busan-tuas", "tuas-jb", "jb-senai"],
      rates: ["lyg-ship", "busan-fee", "pacific-strait-liner", "tuas-world-fee", "border-cost"],
      source: "jiangsuIndustry", color: strait.industry.color},
  };
  const bridgeColor = "#f0c77d";
  const regionColors = Object.fromEntries(Object.values(theaters).flatMap(({color, regions}) => regions.map((side) => [side, color])));
  for (const [id, route] of Object.entries(routes)) {
    const {owner, buyer} = freight[route.cargo];
    if (buyer) continue;
    const color = route.path.some((key) => edges[key].limit === "pacificStrait") ? bridgeColor : regionColors[owner];
    routes[id] = {...route, color};
  }
  const option = (label, ...routes) => ({label, routes});
  const north = (...routes) => option(["北上釜山", "Northbound via Busan"], ...routes);
  const south = (...routes) => option(["南下大士港", "Southbound via Tuas"], ...routes);
  const dispatch = {
    ...central.dispatch,
    kazakhstan: {cargo: "kazakhstan", options: {...central.dispatch.kazakhstan.options,
      southbound: south("kaz-dostyk-tuas", "kaz-khorgos-tuas")}},
    xinjiang: {cargo: "xinjiang", options: {...central.dispatch.xinjiang.options, southbound: south("xin-lyg-tuas")}},
    jiangsu: {cargo: "jiangsu", options: {...central.dispatch.jiangsu.options, southbound: south("lyg-tuas")}},
    busan: {cargo: "busan", options: {...central.dispatch.busan.options, southbound: south("busan-tuas-cargo")}},
    primorye: {cargo: "primorye", options: {...central.dispatch.primorye.options, southbound: south("primorye-tuas"),
      west: option(["西向进入东北", "Westbound into Northeast China"], "primorye-west")}},
    heilongjiang: {cargo: "heilongjiang", options: {rail: option(["南向大连", "Southward via Dalian"],
      "harbin-dalian-direct", "harbin-dalian-busan"), east: option(["东向绥芬河", "Eastbound via Suifenhe"],
      "harbin-vlad-direct", "harbin-vlad-busan"), southbound: south("harbin-tuas")}},
    liaoning: {cargo: "liaoning", options: {local: option(["大连直航", "Direct from Dalian"], "liaoning-direct"),
      feeder: option(["经釜山转运", "Connect via Busan"], "liaoning-busan"), southbound: south("dalian-tuas")}},
    sichuan: {cargo: "sichuan", options: {strait: option(["大士港或巴生港出货", "Via Tuas or Port Klang"], "via-qinzhou", "sichuan-klang"),
      northbound: north("sichuan-busan")}},
    johor: {cargo: "johor", options: {strait: option(["柔佛港口与巴生港", "Johor and Port Klang"], "via-ptp", "johor-klang"),
      northbound: north("johor-busan")}},
    batam: {cargo: "batam", options: {direct: option(["巴淡直航", "Direct from Batam"], "batam-direct"),
      northbound: north("batam-busan")}},
  };
  const projects = {
    ...merge("projects"),
    "harbin-south-reserve": {...northeast.projects["harbin-south-reserve"], rates: {"harbin-south-haul": -1}},
    "lyg-electronics": {node: "lianyungang", plot: "electronic-module-staging", available: 1, cost: 22, years: 1, upkeep: 1,
      label: ["连云港电子部件集货", "Lianyungang electronics consolidation"],
      detail: ["每年多集货 4 批部件，海铁装卸增加 2 批。部件仍需与江苏制造货共用连云港和釜山。",
        "Consolidate 4 more module lots and add 2 rail–sea handling lots annually. Modules share Lianyungang and Busan with Jiangsu goods."],
      limits: {jiangsuModules: 4, lygHandling: 2}},
  };
  const disruptions = {
    1: {label: ["亚太各地接到首批订单", "First orders arrive across the network"]},
    5: {label: ["南北航线叠加海峡支线减班", "Fewer north–south and Strait sailings"], limits: {pacificStrait: -3}},
    20: {label: ["陆路口岸与南北航线同时减容", "Rail crossings and north–south sailings lose capacity"], limits: {pacificStrait: -5}},
    22: {label: ["釜山、大士港和内陆设施轮修", "Maintenance at Busan, Tuas and inland facilities"], limits: {pacificStrait: -4}},
    23: {label: ["陆路与电子部件供货收紧", "Rail and component supply tighten"], limits: {pacificStrait: -3, jiangsuModules: -3}},
    24: {label: ["亚太联运收官", "Asia–Pacific campaign concludes"]},
  };
  const events = central.events.map((event, i) => ({
    label: disruptions[i + 1]?.label ?? event.label,
    orders: {...northeast.events[i].orders, ...event.orders, ...strait.events[i].orders},
    limits: {...northeast.events[i].limits, ...event.limits, ...strait.events[i].limits, ...disruptions[i + 1]?.limits},
  }));
  const bridge = {partners: ["busan", "singapore"], node: "tuas", capital: 34, shares: [8, 17, 26],
    gains: {pacificStrait: 5, busanHandling: 4, tuas: 4}, available: 1, years: 2, upkeep: {busan: 1, singapore: 1},
    label: ["釜山—大士港联合扩容", "Busan–Tuas capacity partnership"],
    detail: ["双向船期合计增加 5 批，两港各多处理 4 批。过境货、本地出口和电子部件均可使用。",
      "Add 5 shared sailing lots and 4 handling lots at each port. Transit goods, local exports and modules can all use them."],
    source: "pacificStraitLiner"};
  const agreements = {...merge("agreements"),
    "busan-tuas-slots": {buyer: "busan", seller: "singapore", route: "busan-tuas-cargo", lots: 2, opens: 2, fees: [1, 2, 4]},
    "johor-busan-slots": {buyer: "johor", seller: "busan", route: "johor-busan", lots: 2, opens: 2, fees: [1, 2, 4]},
  };
  const scenario = {
    id: "apac-world", title, theaters, openingTheater: "world-strait", bridgeColor, years: events.length,
    baselineYear: 2024, version: "apac-world-2024-v1",
    rulesetVersion: "corridor-v10", mapVersion: "natural-earth-5.1.2-apac-world-v1",
    bounds: [[74.92, 0.76], [134.1, 47.8]], maxZoom: 10, maxConstruction: 2, focusAreas,
    regions, openings: Object.fromEntries(Object.keys(regions).map((id) => [id, capacity])),
    nodes, edges, limits, rates, routes, freight, dispatch, projects, sources, agreements, events,
    destination: "market", hubLimit: "pacificStrait", hubLabel: ["南北向海运舱位", "North–south sailing slots"],
    context: ["哈中铁路、东北亚与马六甲海峡共用一套收支和运力账。釜山和大士港连接南北两向，江苏部件可送往柔佛装配。同一批货会占用沿途各站的容量。2024 年是主要统计基准，2026 年航线公告提供港口连接的例证。",
      "The Kazakhstan–China railway, Northeast Asia and the Malacca Strait share one market and capacity ledger. Busan and Tuas link both directions, and Jiangsu can supply components to Johor. Each lot uses capacity on every leg. The main statistical baseline is 2024, with a 2026 carrier advisory documenting port connectivity."],
    goals: {fromYear: 21, deliveryPercent: 77},
    industry: {...strait.industry, recipes: {...strait.industry.recipes,
      johor: {...strait.industry.recipes.johor, suppliers: [...strait.industry.recipes.johor.suppliers, component]}}},
    strategy: {...central.strategy,
      phases: [
        {from: 1, label: ["打通本地链路", "Link your region"],
          summary: ["先扩一个瓶颈，或为本年出货选优先通道。釜山与大士港同时服务南北两向。",
            "Expand a bottleneck or choose a route for this year. Busan and Tuas serve both directions."]},
        {from: 9, label: ["跨区域分工", "Coordinate across regions"],
          summary: ["通过联合投资扩容，或在供货、组装和本地出口之间调配运力。",
            "Add capacity through joint investment or allocate it between sourcing, assembly and exports."]},
        {from: 17, label: ["通过联合压力测试", "Prepare for network disruption"],
          summary: ["第 20、22、23 年有减容。两年预约、备用路线和应急调度可以帮助维持交付。",
            "Years 20, 22 and 23 bring disruptions. Use two-year bookings, alternate routes and emergency routing to keep goods moving."]},
      ],
      roles: {...northeast.strategy.roles, ...central.strategy.roles, ...strait.strategy.roles,
        jiangsu: {...central.strategy.roles.jiangsu, tradeMeasure: ["jiangsu", component], tradeTarget: 42},
        busan: {...central.strategy.roles.busan, relief: [...central.strategy.roles.busan.relief, "pacificStrait"]},
        singapore: {...strait.strategy.roles.singapore, relief: [...strait.strategy.roles.singapore.relief, "pacificStrait"]}},
    },
    cooperation: {...central.cooperation, projects: {...northeast.cooperation.projects, ...central.cooperation.projects,
      ...strait.cooperation.projects, "busan-tuas-link": bridge}},
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
