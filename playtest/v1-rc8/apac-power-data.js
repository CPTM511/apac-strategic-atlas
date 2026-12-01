function createApacPowerScenario(base) {
  const mekong = {label: ["湄公河与区域电网", "Mekong & regional power"], color: "#efbc78",
    regions: ["laos", "thailand"], bounds: [[98.65, 0.85], [107.0, 20.0]]};
  const focusAreas = {...base.focusAreas, "world-mekong": mekong,
    laos: {label: ["万象陆港", "Vientiane dry port"], bounds: [[102.39, 17.70], [102.87, 18.20]]},
    thailand: {label: ["泰国东部沿海", "Eastern Thailand"], bounds: [[100.48, 12.83], [101.21, 13.97]]}};
  const sources = {...base.sources,
    ltms: [["新加坡能源市场管理局 · LTMS-PIP 第二阶段（2024）", "Singapore EMA · LTMS-PIP Phase 2 announcement (2024)"],
      "https://www.ema.gov.sg/news-events/news/media-releases/2024/singapore-doubles-power-import-capacity-under-ltms-pip-phase-2"],
    aseanGrid: [["新加坡能源市场管理局 · 区域电网与电力贸易", "Singapore EMA · Regional electricity trade"],
      "https://www.ema.gov.sg/our-energy-story/energy-supply/regional-power-grids"],
    laoHydro: [["国际可再生能源署 · 老挝能源资料", "IRENA · Lao PDR energy profile"],
      "https://www.irena.org/-/media/Files/IRENA/Agency/Statistics/Statistical_Profiles/Asia/Lao-Peoples-Democratic-Republic_Asia_RE_SP.pdf"],
    thaiGrid: [["泰国发电局 · 电力系统调度与购电", "EGAT · Power system dispatch and procurement"],
      "https://www.egat.co.th/sustainability/en/economics/availability-and-reliability-of-electricity-system/"],
    thaiLiner: [["东方海外 · 泰国班轮航线", "OOCL · Thailand liner service profile"],
      "https://www.oocl.com/thailand/eng/localinformation/serviceprofile/Pages/default.aspx?lang=eng"],
    laemBasin: [["和记港口泰国 · 林查班第二港池", "Hutchison Ports Thailand · Laem Chabang Basin 2"],
      "https://hutchisonports.co.th/terminal-c1c2/"],
    laosChinaRail: [["中国政府网 · 中老铁路跨境货量，2025 年", "China government portal · China–Laos rail freight, 2025"],
      "https://english.www.gov.cn/archive/statistics/202603/11/content_WS69b181b3c6d00ca5f9a09cf8.html"],
    qinzhouLao: [["中国政府网 · 钦州港及东盟铁海联运", "China government portal · Qinzhou and ASEAN rail–sea trade"],
      "https://english.www.gov.cn/news/202404/07/content_WS6611f37ec6d0868f4e8e5cfa.html"],
    thanaleng: [["泰国投资促进委员会 · 跨境集装箱与铁路货运", "Thailand BOI · Cross-border container and rail freight"],
      "https://www.boi.go.th/index.php?language=en&page=transportation_costs_including_fuel_and_freight_rates"],
  };
  const site = (owner, point, limit, type, label, note, source, minZoom, overviewLabel) =>
    ({owner, point, limit, type, label, note, source, minZoom, overviewLabel, showUsage: true});
  const nodes = {...base.nodes,
    thanaleng: site("laos", [102.706, 17.914], "laoHandling", "rail", ["塔纳楞陆港", "Thanaleng Dry Port"],
      ["泰国投资促进委员会列有塔纳楞至廊开、廊开至林查班的货运服务。剧本将这些区段与中老铁路安排在同一张网络上。",
        "Thailand’s BOI lists freight between Thanaleng and Nong Khai, and between Nong Khai and Laem Chabang. The game connects these legs with the China–Laos Railway."], "thanaleng", 2.9, ["万象", "Vientiane"]),
    "vientiane-power": site("laos", [102.594, 18.065], "laoHydro", "energy", ["万象区域供电", "Vientiane power area"],
      ["此处代表老挝发电组合。国际可再生能源署的老挝资料列有水电。",
        "This point represents the Lao generation mix. IRENA’s national profile records hydropower."], "laoHydro", 5.25),
    "kunming-freight": site(null, [102.877, 24.948], "laoChinaRail", "rail", ["昆明铁路货运节点", "Kunming freight junction"],
      ["中老铁路 2025 年完成 546 万吨跨境货运。地图上的出海接续由剧本安排。",
        "The China–Laos Railway handled 5.46 million cross-border tonnes in 2025. The onward seaport connection is modeled."], "laosChinaRail", 4.35),
    "chonburi-industry": site("thailand", [101.127, 13.210], "thaiIndustry", "industry", ["春武里加工产业区", "Chonburi manufacturing area"],
      ["代表泰国东部沿海产业带。工厂每年获得的模拟电力限制其出货批次。",
        "This represents Thailand’s eastern industrial coast. Simulated power allocated to factories caps annual shipments."], "thaiGrid", 5.5),
    "laem-chabang": site("thailand", [100.8900, 13.0682], "laemHandling", "port", ["林查班港", "Laem Chabang Port"],
      ["东方海外公布的航线包含林查班至新加坡的接续，也列有从林查班出发的远洋航线。",
        "OOCL lists connections from Laem Chabang to Singapore and ocean services from the Thai port."], "thaiLiner", 2.9, ["林查班", "Laem Chabang"]),
    "thai-power": site("thailand", [100.784, 13.699], "thaiFirm", "energy", ["泰国区域供电", "Thailand power area"],
      ["泰国发电局解释了本地机组和进口电力的统筹调度。点位代表剧本的区域组合。",
        "EGAT documents dispatch of domestic plants and imported electricity. The point represents the modeled regional mix."], "thaiGrid", 5.5),
    "klang-grid": site("selangor", [101.495, 3.148], "selangorFirm", "energy", ["巴生谷区域供电", "Klang Valley power area"],
      ["马来西亚参与了向新加坡供应电力的区域项目。剧本将半岛分为两个供电区。",
        "Malaysia participates in regional electricity supplies to Singapore. The scenario uses two zones on the peninsula."], "aseanGrid", 5.75),
    "senai-grid": site("johor", [103.657, 1.634], "johorFirm", "energy", ["柔佛区域供电", "Johor power area"],
      ["代表柔佛发电及工厂用电组合。地图连线表示剧本里的区际交易。",
        "This represents modeled Johor generation and factory demand. Lines show regional trades."], "ltms", 6.1),
    "tuas-grid": site("singapore", [103.654, 1.324], "singaporeFirm", "energy", ["新加坡区域供电", "Singapore power area"],
      ["新加坡能源市场管理局发布的第二阶段方案将跨境交易上限从 100 MW 提至 200 MW。",
        "The second phase announced by Singapore EMA raises the project’s trading cap from 100 to 200 MW."], "ltms", 6.1),
  };
  const limits = {...base.limits,
    laoHydro: ["老挝水电可调度量", "Lao dispatchable hydropower"], laoFirm: ["老挝其他供电", "Other Lao generation"],
    thaiFirm: ["泰国可调度电源", "Thai firm generation"], thaiSupplement: ["泰国补充电源", "Thai additional generation"],
    selangorFirm: ["雪兰莪本地发电", "Selangor generation"], johorFirm: ["柔佛本地发电", "Johor generation"],
    singaporeFirm: ["新加坡本地发电", "Singapore generation"],
    laoThaiPower: ["老挝—泰国互济额度", "Laos–Thailand exchange"], thaiMalayPower: ["泰国—马来西亚互济额度", "Thailand–Malaysia exchange"],
    peninsulaPower: ["马来西亚半岛内互济额度", "Peninsular Malaysia exchange"], straitPower: ["马来西亚—新加坡互济额度", "Malaysia–Singapore exchange"],
    laoIndustry: ["老挝加工及供电", "Lao production & power"], laoHandling: ["塔纳楞集疏运", "Thanaleng handling"],
    laoThaiFreight: ["老泰跨境货运", "Laos–Thailand freight"], laoChinaRail: ["中老铁路货位", "China–Laos rail slots"],
    kunmingQinzhou: ["昆明—钦州铁路货位", "Kunming–Qinzhou rail slots"],
    thaiIndustry: ["春武里加工及供电", "Chonburi production & power"], laemHandling: ["林查班港处理量", "Laem Chabang handling"],
    laemDirect: ["林查班直航舱位", "Laem Chabang direct slots"], laemTuas: ["林查班—大士港舱位", "Laem Chabang–Tuas slots"],
  };
  const opening = {...base.openings.singapore,
    laoHydro: 18, laoFirm: 4, thaiFirm: 13, thaiSupplement: 5, selangorFirm: 17, johorFirm: 15, singaporeFirm: 22,
    laoThaiPower: 8, thaiMalayPower: 7, peninsulaPower: 7, straitPower: 8,
    laoIndustry: 9, laoHandling: 11, laoThaiFreight: 5, laoChinaRail: 7, kunmingQinzhou: 6,
    thaiIndustry: 12, laemHandling: 13, laemDirect: 8, laemTuas: 6};
  const edge = (from, to, limit, additionalLimits, via) => ({from, to, limit, additionalLimits, via});
  const laemApproach = [[100.8863, 13.0634], [100.8805, 13.0603]];
  const edges = {...base.edges,
    "vientiane-south": edge("thanaleng", "laem-chabang", "laoThaiFreight", ["laoIndustry", "laoHandling"],
      [[102.756, 17.876], [102.82, 17.42], [102.82, 16.44], [102.03, 15.03], [101.30, 14.52], [101.02, 13.44]]),
    "vientiane-north": edge("thanaleng", "kunming-freight", "laoChinaRail", ["laoIndustry", "laoHandling"],
      [[102.565, 18.40], [102.40, 18.98], [102.17, 19.47], [102.05, 20.22], [101.68, 21.22], [101.55, 22.01],
        [101.49, 22.80], [102.52, 24.37]]),
    "kunming-qinzhou": edge("kunming-freight", "qinzhou", "kunmingQinzhou", ["rail"], [[104.35, 24.78], [106.45, 24.15], [108.10, 22.82]]),
    "chonburi-freight": edge("chonburi-industry", "laem-chabang", "thaiIndustry", [], [[101.00, 13.18]]),
    "laem-ocean": edge("laem-chabang", "market", "laemDirect", ["laemHandling"],
      [...laemApproach, [100.77, 13.03], [100.57, 12.38], [101.25, 10.84]]),
    "laem-tuas": edge("laem-chabang", "tuas", "laemTuas", ["laemHandling", "tuas"],
      [...laemApproach, [100.78, 13.04], [100.67, 12.41], [101.33, 11.09], [102.31, 8.98], [103.72, 5.52], [104.57, 2.02],
        [104.17, 1.28], [103.82, 1.16], [103.62, 1.20]]),
  };
  const freight = {...base.freight,
    laos: {owner: "laos", origin: "thanaleng", sale: 26, productionCost: 7, label: ["老挝加工产品", "Lao processed goods"]},
    thailand: {owner: "thailand", origin: "chonburi-industry", sale: 27, productionCost: 8, label: ["泰国工业品", "Thai manufactured goods"]},
  };
  const rates = {...base.rates, "lao-road": {points: 3}, "lao-rail": {points: 4}, "thai-truck": {points: 2},
    "thai-port": {points: 2, recipient: "thailand"}, "laem-direct": {points: 3}, "laem-tuas": {points: 3}};
  const route = (cargo, label, path, rates, source) => ({cargo, label, path, rates, source, color: mekong.color});
  const routes = {...base.routes,
    "laos-laem-direct": route("laos", ["老挝经泰国林查班直航", "Laos via Laem Chabang direct"], ["vientiane-south", "laem-ocean"],
      ["lao-road", "thai-port", "laem-direct"], "thanaleng"),
    "laos-laem-tuas": route("laos", ["老挝经林查班和大士港", "Laos via Laem Chabang and Tuas"],
      ["vientiane-south", "laem-tuas", "tuas-sea"], ["lao-road", "thai-port", "laem-tuas", "tuas-world-fee"], "thaiLiner"),
    "laos-qinzhou": route("laos", ["老挝经昆明和钦州出海", "Laos via Kunming and Qinzhou"],
      ["vientiane-north", "kunming-qinzhou", "beibu-sea", "tuas-sea"], ["lao-rail", "rail-cost", "sea-cost", "sichuan-tuas-fee"], "qinzhouLao"),
    "thailand-direct": route("thailand", ["泰国由林查班直航", "Thailand via Laem Chabang direct"],
      ["chonburi-freight", "laem-ocean"], ["thai-truck", "laem-direct"], "thaiLiner"),
    "thailand-tuas": route("thailand", ["泰国经大士港转运", "Thailand via Tuas"],
      ["chonburi-freight", "laem-tuas", "tuas-sea"], ["thai-truck", "laem-tuas", "tuas-world-fee"], "thaiLiner"),
  };
  const project = (node, plot, available, cost, years, label, detail, limits, rates) =>
    ({node, plot, available, cost, years, upkeep: 2, label, detail, limits, ...(rates ? {rates} : {})});
  const projects = {...base.projects,
    "vientiane-storage": project("vientiane-power", "firm", 1, 24, 1, ["万象调节电源", "Vientiane flexible supply"],
      ["每年增加 5 单位稳定供电，可用于本地或跨区互济。", "Add 5 firm units for local supply or regional exchange."], {laoFirm: 5}),
    "lao-hydro-dispatch": project("vientiane-power", "hydro", 1, 29, 2, ["老挝水电调度改造", "Lao hydropower dispatch"],
      ["可调度水电增加 7 单位。枯水年仍按当年的事件扣减。", "Add 7 dispatchable hydro units, subject to dry-year reductions."], {laoHydro: 7}),
    "thanaleng-yard": project("thanaleng", "yard", 1, 25, 1, ["塔纳楞集货堆场", "Thanaleng consolidation yard"],
      ["增加 3 批加工能力、3 批陆港能力和 2 批赴泰道路运力。", "Add 3 production lots, 3 terminal lots and 2 lots towards Thailand."],
      {laoIndustry: 3, laoHandling: 3, laoThaiFreight: 2}),
    "thanaleng-rail": project("thanaleng", "rail", 5, 27, 2, ["中老班列接驳场", "China–Laos rail transfer yard"],
      ["增加 4 批铁路货位及 2 批钦州接续，铁路每批降 1 点。", "Add 4 rail slots, 2 connections to Qinzhou and cut the rail rate by 1."],
      {laoChinaRail: 4, kunmingQinzhou: 2}, {"lao-rail": -1}),
    "vientiane-renewal": project("vientiane-power", "renewal", 12, 31, 2, ["万象备用机组", "Vientiane backup generation"],
      ["增加 6 单位稳定电力及 2 批本地加工。", "Add 6 firm power units and 2 production lots."], {laoFirm: 6, laoIndustry: 2}),
    "thai-energy-park": project("thai-power", "flex", 1, 24, 1, ["泰国东部补充电源", "Eastern Thailand flexible generation"],
      ["补充电源增加 6 单位。", "Add 6 units of flexible generation."], {thaiSupplement: 6}),
    "laem-expansion": project("laem-chabang", "yard", 1, 28, 2, ["林查班码头扩容", "Laem Chabang port expansion"],
      ["增加 5 批处理量和 3 批直航舱位，老挝和泰国均可使用。", "Add 5 handling lots and 3 direct lots, shared with Lao freight."],
      {laemHandling: 5, laemDirect: 3}),
    "chonburi-line": project("chonburi-industry", "industry", 1, 25, 1, ["春武里加工线", "Chonburi production line"],
      ["多加工 4 批产品，需要供电和出海能力。", "Add 4 production lots, subject to power and shipping."], {thaiIndustry: 4}),
    "laem-feeder": project("laem-chabang", "feeder", 5, 29, 2, ["林查班支线排期", "Laem Chabang feeder schedules"],
      ["增加 5 批赴大士港舱位和 3 批林查班处理量。", "Add 5 slots to Tuas and 3 handling lots at Laem Chabang."],
      {laemTuas: 5, laemHandling: 3}),
    "thai-reserve-supply": project("thai-power", "reserve", 12, 30, 2, ["泰国区域备用电源", "Thai reserve generation"],
      ["增加 7 单位本地电力及 3 单位赴马来西亚互济额度。", "Add 7 local units and 3 exchange units to Malaysia."],
      {thaiFirm: 7, thaiMalayPower: 3}),
    "klang-firm-power": project("klang-grid", "firm", 1, 23, 1, ["巴生谷补充供电", "Klang Valley additional generation"],
      ["增加 5 单位本地供电。", "Add 5 local power units."], {selangorFirm: 5}),
    "senai-power-storage": project("senai-grid", "firm", 1, 23, 1, ["士乃用电储备工程", "Senai power reserve project"],
      ["增加 5 单位供电，支持本地装配与跨区互济。", "Add 5 units for assembly and regional exchange."], {johorFirm: 5}),
    "tuas-backup-supply": project("tuas-grid", "firm", 1, 25, 1, ["大士港供电储备", "Tuas backup power"],
      ["增加 6 单位本地供电。要增加港口处理量，另需建设堆场或泊位。", "Add 6 local power units. Yards and berths set terminal limits."],
      {singaporeFirm: 6}),
    "senai-grid-upgrade": project("senai-grid", "upgrade", 15, 37, 2, ["士乃电网升级", "Senai grid upgrade"],
      ["提高高负荷年份的本地供电，每年增加 5 单位。", "Add 5 local units for years with high demand."], {johorFirm: 5}),
    "tuas-grid-upgrade": project("tuas-grid", "upgrade", 15, 42, 2, ["大士港长期供电工程", "Tuas firm supply upgrade"],
      ["每年增加 7 单位稳定供电，降低检修年份的停产风险。", "Add 7 firm units to protect terminal operations during maintenance years."],
      {singaporeFirm: 7}),
  };
  const region = (label, focus, intro, fact, source, first) => ({label, opening: 94, income: 19, overhead: 8, focus, intro, fact, source, first});
  const regions = {...base.regions,
    laos: region(["老挝", "Laos"], "laos",
      ["经营万象陆港与水电供给。货物可经泰国或中国出海，发电可留给本地，也可通过区域互济出售。",
        "Manage Vientiane freight and hydropower. Send goods through Thailand or China. Use electricity locally or sell it to neighbours."],
      nodes["kunming-freight"].note, "laosChinaRail", ["vientiane-storage", "thanaleng-yard", "lao-hydro-dispatch"]),
    thailand: region(["泰国", "Thailand"], "thailand",
      ["发展春武里加工，并经营林查班港。泰国既可向邻区出售余电，也为老挝电和货物提供过境能力。",
        "Develop production at Chonburi and freight at Laem Chabang. Thailand can sell spare power and provide transit for Lao power and freight."],
      nodes["laem-chabang"].note, "thaiLiner", ["thai-energy-park", "laem-expansion", "chonburi-line"]),
  };
  for (const [side, first] of [["selangor", "klang-firm-power"], ["johor", "senai-power-storage"], ["singapore", "tuas-backup-supply"]]) {
    regions[side] = {...regions[side], first: [...regions[side].first, first]};
  }
  const plant = (limit, cost, price) => ({limit, cost, price});
  const grid = (node, gate, essential, reserve, target, plants) => ({node, gate, essential, reserve, target, plants, plan: "local"});
  const link = (from, to, limit, operator, fee) => ({from, to, limit, operator, fee, label: limits[limit]});
  const power = {grids: {
    laos: grid("vientiane-power", "laoIndustry", 5, 5, 11, [plant("laoHydro", 1, 2), plant("laoFirm", 2, 4)]),
    thailand: grid("thai-power", "thaiIndustry", 5, 4, 15, [plant("thaiFirm", 1, 3), plant("thaiSupplement", 2, 4)]),
    selangor: grid("klang-grid", "selangorSupply", 7, 4, 9, [plant("selangorFirm", 1, 4)]),
    johor: grid("senai-grid", "production", 6, 3, 13, [plant("johorFirm", 1, 4)]),
    singapore: grid("tuas-grid", "tuas", 7, 4, 19, [plant("singaporeFirm", 1, 5)]),
  }, links: {
    mekong: link("laos", "thailand", "laoThaiPower", "thailand", 0),
    border: link("thailand", "selangor", "thaiMalayPower", "thailand", 1),
    peninsula: link("selangor", "johor", "peninsulaPower", "selangor", 0),
    strait: link("johor", "singapore", "straitPower", "johor", 1),
  }, source: "ltms"};
  const option = (label, ...routes) => ({label, routes});
  const dispatch = {...base.dispatch,
    laos: {cargo: "laos", options: {thai: option(["南下泰国", "South via Thailand"], "laos-laem-direct", "laos-laem-tuas"),
      china: option(["北上昆明", "North via Kunming"], "laos-qinzhou")}},
    thailand: {cargo: "thailand", options: {direct: option(["林查班直航", "Laem Chabang direct"], "thailand-direct"),
      singapore: option(["经大士港转运", "Connect via Tuas"], "thailand-tuas")}},
  };
  const booking = (buyer, seller, route) => ({buyer, seller, route, lots: 2, opens: 2, fees: [1, 2, 4]});
  const agreements = {...base.agreements,
    "lao-thai-slots": booking("laos", "thailand", "laos-laem-direct"),
    "thai-tuas-slots": booking("thailand", "singapore", "thailand-tuas")};
  const joint = (partners, node, capital, shares, gains, label, detail) =>
    ({partners, node, capital, shares, gains, label, detail, source: "ltms", available: 1, years: 2,
      upkeep: Object.fromEntries(partners.map((side) => [side, 1]))});
  const cooperation = {...base.cooperation, projects: {...base.cooperation.projects,
    "mekong-grid-joint": joint(["laos", "thailand"], "vientiane-power", 30, [7, 15, 23],
      {laoFirm: 5, laoThaiPower: 4, laoHandling: 2, laoThaiFreight: 2, thaiIndustry: 2, laemHandling: 2},
      ["老泰供电互济共建", "Laos–Thailand power partnership"],
      ["增加 5 单位老挝稳定供电和 4 单位互济容量，并扩充陆港、泰国加工和林查班处理能力。",
        "Add 5 firm Lao units and 4 exchange units. Expand dry port, Thai production and Laem Chabang capacity."]),
    "strait-grid-joint": joint(["johor", "singapore"], "senai-grid", 32, [8, 16, 24],
      {johorFirm: 6, singaporeFirm: 3, straitPower: 4, tuas: 2},
      ["柔佛—新加坡供电共建", "Johor–Singapore power partnership"],
      ["增加 6 单位柔佛供电和 3 单位新加坡供电，互济增加 4 单位，大士港增加 2 批处理能力。",
        "Add 6 Johor and 3 Singapore generation units, 4 exchange units and 2 Tuas handling lots."]),
  }};
  const demand = [[7, 8], [8, 8], [8, 9], [8, 9], [9, 10], [9, 10], [9, 10], [10, 10],
    [10, 11], [10, 11], [11, 11], [11, 12], [11, 12], [11, 12], [12, 13], [12, 13],
    [12, 13], [13, 13], [13, 14], [13, 14], [13, 14], [14, 15], [14, 15], [14, 15]];
  const shocks = {
    5: {label: ["枯水与沿海班轮减班", "Dry conditions and fewer sailings"], limits: {laoHydro: -7, laoThaiFreight: -2}},
    10: {label: ["工业扩张带动负荷增长", "Higher load during industrial growth"], powerLoads: {thailand: 7, johor: 8}},
    16: {label: ["港口转运减容与用电高峰", "Lower terminal capacity and peak demand"], powerLoads: {singapore: 9, thailand: 7}},
    20: {label: ["枯水与陆海联运受限", "Lower hydropower and freight capacity"], limits: {laoHydro: -10, thaiFirm: -5, thaiMalayPower: -3},
      powerLoads: {laos: 6, thailand: 7, selangor: 8, johor: 7, singapore: 9}},
    22: {label: ["港口检修与海峡用电高峰", "Port maintenance and peak Strait demand"], limits: {singaporeFirm: -6, johorFirm: -4, straitPower: -2},
      powerLoads: {thailand: 6, johor: 8, singapore: 10}},
    23: {label: ["跨区供电与部件同时收紧", "Tighter power and component supply"], limits: {laoHydro: -8, peninsulaPower: -4, thaiSupplement: -3},
      powerLoads: {laos: 6, selangor: 9, johor: 7, singapore: 10}},
  };
  const events = base.events.map((event, index) => {
    const [laos, thailand] = demand[index];
    const shock = shocks[index + 1];
    return {...event, label: shock?.label ?? event.label, orders: {...event.orders, laos, thailand},
      limits: {...event.limits, ...shock?.limits}, ...(shock?.powerLoads ? {powerLoads: shock.powerLoads} : {})};
  });
  const role = (measure, primary, backup, digitalRate, relief, tradeTarget, reserveTarget) =>
    ({measure, primary, backup, digitalRate, relief, preferred: "reserve", tradeTarget, reserveTarget});
  const scenario = {...base,
    id: "apac-power", version: "apac-power-2024-v1", rulesetVersion: "corridor-v12", mapVersion: "natural-earth-5.1.2-apac-power-v1",
    title: ["亚太联运 · 湄公河电力与港口", "Asia–Pacific Trade · Mekong Power and Ports"],
    shortTitle: ["湄公河电力与港口", "Mekong Power and Ports"],
    theaters: {...base.theaters, "world-mekong": mekong}, openingTheater: "world-mekong", focusAreas,
    context: ["同一局内先安排电力，再分配货物。老挝、泰国、马来西亚半岛与新加坡可互济，供电影响部分工厂和大士港的当年运力。线路表示剧本交易关系，供电单位、建设与风险均作模拟。",
      "Power clears before freight. Laos, Thailand, Peninsular Malaysia and Singapore can exchange power, which influences factory and Tuas capacity. Links show modeled trades, and units, projects and risks are scenario values."],
    nodes, limits, edges, rates, freight, routes, regions, projects, sources, agreements, events, dispatch, cooperation, power,
    openings: Object.fromEntries(Object.keys(regions).map((id) => [id, opening])),
    strategy: {...base.strategy, roles: {...base.strategy.roles,
      laos: role("laos", "laoIndustry", "laoChinaRail", "lao-rail", ["laoIndustry", "laoHydro", "laoThaiFreight", "laoChinaRail"], 47, 9),
      thailand: role("thailand", "thaiIndustry", "laemDirect", "thai-truck", ["thaiIndustry", "thaiFirm", "laemHandling", "laemTuas"], 49, 9),
    }},
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
