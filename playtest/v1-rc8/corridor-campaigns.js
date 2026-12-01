const query = new URLSearchParams(location.search);
const corridorScenarioKey = "apac-atlas-corridor-scenario";
const corridorWelcomeKey = "apac-atlas-corridor-welcome";
const corridorActiveKey = "apac-atlas-active-corridor";
const corridorActiveBranchKey = "apac-atlas-active-corridor-branch";
const corridorActiveTabKey = "apac-atlas-corridor-active-tab";
const guideScenarioId = "singapore-johor";
const mainCorridorScenarioId = "apac-strait-links";
const corridorCoreFiles = ["corridor-data.js", "corridor-model.js", "corridor-storage.js", "corridor-view.js", "corridor-guide.js"];
const corridorCoreBundle = "assets/apac-core-a72c71424340cea365ba.js";
const mainCorridorBundle = "assets/apac-campaign-604a69e54b5ee112157a.js";
const corridorForecastWorker = "assets/apac-forecast-b97527e1206c3b368cb6.js";
const challengeCorridorScenarioId = "apac-partnership";
const johorFeederStart = {
  scenarioId: mainCorridorScenarioId, side: "johor", year: 9, seed: 2,
  bookingOffer: {id: "johor-batu-priority", lots: 2, fee: 1, duration: 1},
  orders: {2: [["co-invest", {id: "johor-batam-export-link", contribution: 10}]]},
};
const vladivostokResilienceStart = {
  scenarioId: mainCorridorScenarioId, side: "primorye", seed: 0, goal: "reserve",
  orders: {
    1: [["order", "primorye-backup-yard"]],
    9: [["order", "primorye-continuity-hub"], ["research", "clearance"]],
    12: [["research", "reserve"]],
    15: [["order", "vlad-deepsea"]],
  },
};
const lianyungangTradeStart = {
  scenarioId: mainCorridorScenarioId, side: "jiangsu", year: 17, goal: "trade",
  hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1",
  stockRules: "apac-wafer-stock-v1", projectRules: "regional-openings-v12", marketRules: "northeast-orders-v1",
  starterEncoding: "gzip",
  intro: ["第 17 年接手连云港。比较集货与接驳投资，完成末四年的出口目标。",
    "Take over Lianyungang in Year 17. Compare consolidation and feeder investment to meet the final export target."],
  tradePreparation: {project: "lyg-storage", limits: ["jiangsuSupply", "lygFeeder"]},
  orders: {
    1: [["order", "jiangsu-main-yard"]],
    9: [["order", "jiangsu-main-hub"], ["research", "clearance"]],
    12: [["research", "trade"]],
  },
};
const urumqiTradeStart = {
  scenarioId: mainCorridorScenarioId, side: "xinjiang", year: 20, goal: "trade",
  hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
  projectRules: "regional-openings-v19", marketRules: "northeast-orders-v1", starterEncoding: "gzip",
  intro: ["第 20 年接手乌鲁木齐。比较扩建本地场站和维持现状，看看增加的集货与接收能否在终局前收回成本。",
    "Take over Urumqi in Year 20. Test whether a larger yard earns back its cost through outbound and inbound freight before the campaign ends."],
  tradePreparation: {project: "xinjiang-dry-port", limits: ["xinSupply", "xinReceipts", "portRail", "borderApproach"]},
  orders: {
    1: [["order", "xinjiang-main-yard"]],
    9: [["order", "xinjiang-main-hub"], ["research", "clearance"]],
    12: [["research", "trade"]],
  },
};
const corridorChallenges = [
  {
    key: "rail-diversion", side: "kazakhstan", year: 20, lastYear: 20, seed: 0, policy: "emergency-routing", goal: "trade",
    branchId: "223951371ba869943a5f0238afbd2d84", sourceRunId: "rail-diversion-start-v1",
    starterFile: "corridor-rail-challenge-start.js",
    title: ["铁路改道挑战", "Rail Diversion Challenge"],
    intro: ["哈萨克斯坦 · 一次应急调度", "Kazakhstan · One emergency decision"],
    orders: {
      1: [["order", "kazakhstan-main-yard"]],
      9: [["order", "kazakhstan-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "rail-expansion-timing", scenarioId: mainCorridorScenarioId, side: "kazakhstan", year: 13, seed: 0,
    hazardRules: "apac-disasters-v5", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "reserve", branchId: "294a64d4f6a41d91727b99c0126116db", sourceRunId: "rail-expansion-timing-start-v1",
    starterFile: "corridor-rail-timing-start.js", starterEncoding: "gzip",
    title: ["哈萨克斯坦铁路扩建", "Kazakhstan Rail Expansion"],
    intro: ["从第 13 年开始，为三次货运考核选择扩建时机。", "Start in Year 13 and time the expansion ahead of three freight assessments."],
    openingPlan: {
      brief: ["备用货场已经投运。货运韧性考核从第 20 年开始。", "Your backup rail yard is open. Freight resilience assessments begin in Year 20."],
      alternativeYear: 19,
    },
    orders: {
      1: [["order", "kazakhstan-backup-yard"]],
      9: [["research", "clearance"]],
      12: [["research", "reserve"], ["plan-expansion", {id: "kazakhstan-continuity-hub", phaseTwoYear: 22}]],
    },
  },
  {
    ...vladivostokResilienceStart, key: "vladivostok-disruption", year: 20,
    branchId: "af45877935f003e4c5c6445d265a2454", sourceRunId: "vladivostok-disruption-start-v1",
    starterFile: "corridor-vladivostok-disruption-start.js",
    title: ["符港检修", "Vladivostok Disruption"],
    intro: ["滨海边疆区 · 从第 20 年开始，调整发运以通过货运考核", "Primorsky Krai · Start in Year 20 and reroute cargo to pass the freight assessment"],
  },
  {
    ...vladivostokResilienceStart, key: "vladivostok-freight-plan", year: 18,
    hazardRules: "apac-disasters-v5", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    branchId: "406ed3719b32480f8e8f8cb9b4a61352", sourceRunId: "vladivostok-freight-plan-start-v1",
    starterFile: "corridor-vladivostok-freight-plan-start.js",
    title: ["符港的三次货运考核", "Vladivostok’s Three Assessments"],
    intro: ["滨海边疆区 · 从第 18 年比较三次检修下的发运方向，并计划各年的货流。",
      "Primorsky Krai · Start in Year 18 and plan freight through three network disruptions."],
  },
  {
    key: "vladivostok-booking-adjustment", scenarioId: mainCorridorScenarioId, side: "primorye", year: 22, seed: 7,
    hazardRules: "apac-disasters-v5", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "reserve", branchId: "50889b56041c4dfb8ccde43da1bbcfa8", sourceRunId: "vladivostok-booking-adjustment-start-v1",
    starterFile: "corridor-vladivostok-booking-adjustment-start.js",
    title: ["符港最后两批预约", "Vladivostok’s Final Slots"],
    intro: ["滨海边疆区 · 两年期预约进入最后一年。比较运费收入、双方交付和本地韧性考核。",
      "Primorsky Krai · A two-year booking enters its final year. Weigh booking income against freight deliveries and the local resilience assessment."],
    orders: {
      1: [["order", "primorye-backup-yard"]],
      9: [["order", "primorye-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
      15: [["order", "vlad-deepsea"]],
      19: [["research", "recognition"]],
      20: [["dispatch", "direct"], ["request", null, {id: "heilongjiang-border-east", fee: 4, duration: 2}]],
    },
  },
  {
    key: "heilongjiang-booking-adjustment", scenarioId: mainCorridorScenarioId, side: "heilongjiang", year: 22, seed: 2,
    hazardRules: "apac-disasters-v5", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "reserve", branchId: "3269fcad88d44a84b0626d4a3a913ef3", sourceRunId: "heilongjiang-booking-adjustment-start-v1",
    starterFile: "corridor-heilongjiang-booking-adjustment-start.js",
    title: ["黑龙江返还东线舱位", "Heilongjiang’s Eastbound Booking"],
    intro: ["黑龙江 · 比较保留东线预约、归还一批及全部归还。预留费用和从符港直航的货量随方案变化。",
      "Heilongjiang · Compare keeping both slots, releasing one, or releasing both. Fees and direct sailings from Vladivostok change with your choice."],
    orders: {
      1: [["order", "heilongjiang-backup-yard"]],
      9: [["order", "heilongjiang-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
      19: [["research", "recognition"]],
      20: [["request", null, {id: "heilongjiang-border-east", fee: 4, duration: 2}]],
    },
  },
  {
    key: "suifenhe-disruption", scenarioId: mainCorridorScenarioId, side: "heilongjiang", year: 20, seed: 1,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1",
    stockRules: "apac-wafer-stock-v1", projectRules: "regional-openings-v7", goal: "trade",
    branchId: "53f27e3ce2aa4a57bf6582c915b3494d", sourceRunId: "suifenhe-disruption-start-v1",
    starterFile: "corridor-suifenhe-disruption-start.js", starterEncoding: "gzip",
    title: ["绥芬河口岸检修", "Suifenhe Crossing Disruption"],
    intro: ["黑龙江 · 从第 20 年开始，对比维持原调度和优先南下大连。检修期间，东出与西向入境货物仍共用换装运力。",
      "Heilongjiang · Start in Year 20 and compare existing routing with dispatch via Dalian first. Eastbound and westbound cargo still share the crossing during maintenance."],
    orders: {
      1: [["order", "heilongjiang-main-yard"]],
      2: [["co-invest", {id: "border-interchange", contribution: 24}]],
      9: [["order", "heilongjiang-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "harbin-export-orders", scenarioId: mainCorridorScenarioId, side: "heilongjiang", year: 20, seed: 2,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1",
    stockRules: "apac-wafer-stock-v1", projectRules: "regional-openings-v9", marketRules: "northeast-orders-v1", goal: "reserve",
    branchId: "728d2050f6ea4d7cab97f591f55bf2e0", sourceRunId: "harbin-export-orders-start-v1",
    starterFile: "corridor-harbin-export-orders-start.js", starterEncoding: "gzip",
    title: ["哈尔滨出口增单", "Harbin’s Extra Export Orders"],
    intro: ["黑龙江 · 第 20 年，南线已建。第 21–24 年每年增加 3 批黑龙江出口订单。推演扩建集货场能否赶上这批订单。",
      "Heilongjiang · Start in Year 20 with the southern route built. Three additional export lots arrive each year from Year 21 to 24. See whether a new yard opens in time to serve them."],
    orders: {
      1: [["order", "heilongjiang-backup-yard"]],
      9: [["order", "heilongjiang-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    key: "dalian-hub-assessment", scenarioId: mainCorridorScenarioId, side: "liaoning", year: 20, seed: 0,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v19", marketRules: "northeast-orders-v1", goal: "transit",
    branchId: "118b8683f35d3c65c8e93183aa03f2e8", sourceRunId: "dalian-hub-assessment-start-v1",
    starterFile: "corridor-dalian-hub-assessment-start.js", starterEncoding: "gzip",
    title: ["大窑湾海铁枢纽", "Dayaowan Rail–Sea Hub"],
    intro: ["第 20 年接手大窑湾。扩充本地集货争取贸易胜利，或增加直航舱位服务东北腹地货源，争取港口枢纽胜利。",
      "Take over Dayaowan in Year 20. Expand local consolidation for a trade win, or add direct sailings for inland customers and pursue a port hub win."],
    tradePreparation: {project: "dalian-direct", terminal: "dalian-port", limits: ["southRail", "dalianHandling", "dalianDirect", "yellowSea"]},
    orders: {
      1: [["order", "liaoning-main-yard"]],
      9: [["order", "liaoning-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "sichuan-westbound-rail", scenarioId: mainCorridorScenarioId, side: "sichuan", year: 20, seed: 0,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v18", marketRules: "northeast-orders-v1", goal: "reserve",
    branchId: "42b2836fa3124cfbba932679c065be02", sourceRunId: "sichuan-westbound-rail-start-v1",
    starterFile: "corridor-sichuan-westbound-rail-start.js", starterEncoding: "gzip",
    title: ["四川的中亚铁路备线", "Sichuan’s Central Asia Rail Option"],
    intro: ["四川 · 从第 20 年规划三次货运考核。对照钦州出海与中亚铁路，核对共用口岸、货量、费用及后续考核。",
      "Sichuan · Plan three freight assessments from Year 20. Compare sailings via Qinzhou with Central Asia rail and review border capacity, lots, costs and later assessments."],
    orders: {
      1: [["order", "sichuan-backup-yard"]],
      9: [["order", "sichuan-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    ...lianyungangTradeStart, key: "lianyungang-trade-metals", seed: 0,
    title: ["连云港贸易收官 · 原料需求开局", "Lianyungang Trade · Metals Demand"],
    tradeAlternate: "lianyungang-trade-south",
    branchId: "9240da3cafcfcd47af10571f90b36c1b", sourceRunId: "lianyungang-trade-metals-start-v1",
    starterFile: "corridor-lianyungang-trade-metals-start.js",
  },
  {
    ...lianyungangTradeStart, key: "lianyungang-trade-south", seed: 1,
    title: ["连云港贸易收官 · 中亚分流开局", "Lianyungang Trade · Southern Rail Diversion"],
    tradeAlternate: "lianyungang-trade-metals",
    branchId: "aca13db39a350d2f0cc84a6e142f30fa", sourceRunId: "lianyungang-trade-south-start-v1",
    starterFile: "corridor-lianyungang-trade-south-start.js",
  },
  {
    ...urumqiTradeStart, key: "urumqi-trade-south", seed: 0,
    branchId: "eff9cbb25a5342765cdd869792667bcd", sourceRunId: "urumqi-trade-south-start-v1",
    starterFile: "corridor-urumqi-trade-south-start.js", tradeAlternate: "urumqi-trade-metals",
    title: ["乌鲁木齐陆港收官 · 中亚分流", "Urumqi Dry Port · Southern Rail Diversion"],
  },
  {
    ...urumqiTradeStart, key: "urumqi-trade-metals", seed: 1,
    branchId: "97c8a232472e6b9f6e0cb831b2c958e1", sourceRunId: "urumqi-trade-metals-start-v1",
    starterFile: "corridor-urumqi-trade-metals-start.js", tradeAlternate: "urumqi-trade-south",
    title: ["乌鲁木齐陆港收官 · 原料旺季", "Urumqi Dry Port · Metals Demand"],
  },
  {
    key: "kyushu-wafer-finish", scenarioId: mainCorridorScenarioId, side: "kyushu", year: 17, seed: 0,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v14", marketRules: "northeast-orders-v1", goal: "trade",
    branchId: "d4319b028d63e94871d02f63b24a5e97", sourceRunId: "kyushu-wafer-finish-start-v1",
    starterFile: "corridor-kyushu-wafer-finish-start.js", starterEncoding: "gzip",
    title: ["九州精密物流收官", "Kyushu Precision Freight Finish"],
    intro: ["第 17 年接手熊本—博多枢纽，在直航扩容和菊阳晶圆集货间选择。",
      "Take over the Kumamoto–Hakata hub in Year 17 and weigh more direct sailings against wafer consolidation at Kikuyo."],
    tradePreparation: {project: "kikuyo-wafer-line", limits: ["kyushuWafers", "hakata"]},
    orders: {
      1: [["order", "kyushu-main-yard"]],
      9: [["order", "kyushu-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "kyushu-ore-partnership", scenarioId: mainCorridorScenarioId, side: "kyushu", year: 2, seed: 0,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v14", marketRules: "northeast-orders-v1", goal: "cooperation",
    branchId: "ef87015dc9478b3ed1691a5c208d3485", sourceRunId: "kyushu-ore-partnership-start-v1",
    starterFile: "corridor-kyushu-ore-partnership-start.js", starterEncoding: "gzip",
    title: ["九州钢铁原料共建", "Kyushu Steel Supply Partnership"],
    intro: ["第 2 年接手北九州原料联运，向皮尔巴拉报价，将更多铁矿送到八幡制铁所。",
      "Take over Kitakyushu materials logistics in Year 2 and negotiate with Pilbara to move more ore to Yawata."],
    orders: {1: [["order", "kyushu-backup-yard"]]},
  },
  {
    key: "klang-hub-assessment", scenarioId: mainCorridorScenarioId, side: "selangor", year: 20, seed: 0,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v13", marketRules: "northeast-orders-v1", goal: "transit",
    branchId: "5938423ed82fa58cf03e99a2d7b5c641", sourceRunId: "klang-hub-assessment-start-v1",
    starterFile: "corridor-klang-hub-start.js", starterEncoding: "gzip",
    title: ["巴生港枢纽考核", "Port Klang Hub Assessment"],
    intro: ["第 20 年接手巴生港。比较现在扩建或保持现状，查清接下来四年有多少外地货需要装卸。",
      "Take over Port Klang in Year 20. Compare building now with keeping the current terminal and track outside freight over the final four years."],
    tradePreparation: {project: "selangor-main-hub", terminal: "klang", limits: ["klang", "klangBatam", "klangModules"]},
    orders: {
      1: [["order", "selangor-main-yard"]],
      9: [["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "batam-closing-trade", scenarioId: mainCorridorScenarioId, side: "batam", year: 23, seed: 0,
    hazardRules: "apac-disasters-v2", goal: "trade",
    branchId: "6122896a0469483aa258331224d23f73", sourceRunId: "batam-closing-trade-start-v1",
    starterFile: "corridor-batam-closing-start.js",
    title: ["巴淡的最后两年", "Batam’s Final Two Years"],
    intro: ["巴淡 · 在第 23 年安排工程和发运，争取达到贸易目标。",
      "Batam · Coordinate investment and dispatch in Year 23 to reach the trade target."],
    orders: {
      1: [["order", "batam-main-yard"]],
      9: [["order", "batam-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "batam-order-contest", scenarioId: mainCorridorScenarioId, side: "batam", year: 4, seed: 0,
    hazardRules: "apac-disasters-v2", contractResponseRules: "apac-contract-responses-v1", goal: "trade",
    branchId: "5d035e0fc61a478daa09a07fd59d73b4", sourceRunId: "batam-order-contest-start-v1",
    starterFile: "corridor-batam-order-start.js",
    title: ["巴淡的订单竞争", "Batam’s Order Contest"],
    intro: ["巴淡 · 第 4 年比较采购与扩建，观察柔佛如何争取下一期设备订单。",
      "Batam · Compare sourcing and investment in Year 4 as Johor contests the next equipment orders."],
  },
  {
    key: "batam-final-order-review", scenarioId: mainCorridorScenarioId, side: "batam", year: 22, seed: 5,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1",
    stockRules: "apac-wafer-stock-v1", projectRules: "regional-openings-v5", goal: "trade",
    branchId: "84e34c7dddb941aca1c7edbd543d92cd", sourceRunId: "batam-final-order-review-start-v1",
    starterFile: "corridor-batam-final-order-start.js", starterEncoding: "gzip",
    title: ["巴淡的末轮争单", "Batam’s Final Order Review"],
    intro: ["第 22 年是最后一轮设备订单取样。比较部件车间和采购的组合，决策后继续交付至第 24 年。",
      "Year 22 is the final sample for equipment orders. Pair a component-line investment with sourcing, then serve the awards through Year 24."],
    orders: {
      1: [["order", "batam-main-yard"]],
      9: [["order", "batam-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "tuas-market-response", scenarioId: mainCorridorScenarioId, side: "singapore", year: 20, seed: 0,
    hazardRules: "apac-disasters-v6", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    branchId: "55e266d3dcd1432c97b9d1dc191468af", sourceRunId: "tuas-market-response-start-v1",
    transitGoal: {throughput: 20, last: 22, funds: 170},
    starterFile: "corridor-tuas-response-start.js", starterEncoding: "gzip",
    title: ["大士港的货源竞争", "Tuas Port and the Order Contest"],
    intro: ["第 20 年，柔佛为争取设备订单而调整采购。从货流地图比较港口投资，再看下一期订单如何改变货量和收入。",
      "In Year 20, Johor changes sourcing to win equipment orders. Compare port investments on the map and see how the next awards affect freight and revenue."],
    orders: {1: [["order", "singapore-main-yard"]]},
  },
  {
    key: "feeder-operations", scenarioId: mainCorridorScenarioId, side: "johor", year: 10, seed: 2,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "trade", branchId: "a2633030faa74c77a2bf5f97b6abee09", sourceRunId: "feeder-operations-start-v1",
    starterFile: "corridor-feeder-operations-start.js", starterEncoding: "gzip",
    title: ["柔佛—巴淡支线运营谈判", "Johor–Batam Feeder Negotiation"],
    intro: ["第 10 年，巴淡占满了共用支线。比较继续开航与停航一年，报价补偿并查看次年复航。",
      "In Year 10, Batam is using all the shared slots. Compare keeping the feeder open with a one-year pause, negotiate compensation, and see next year’s return to service."],
    orders: {2: [["co-invest", {id: "johor-batam-export-link", contribution: 10}]]},
  },
  {
    key: "pilbara-port-repair", scenarioId: mainCorridorScenarioId, side: "pilbara", year: 18, seed: 2, goal: "reserve",
    branchId: "1bb36101ffe62638dab69ac6e63cc234", sourceRunId: "pilbara-port-repair-start-v1",
    starterFile: "corridor-pilbara-port-repair-start.js",
    title: ["西澳港口检修", "Pilbara Port Repair"],
    intro: ["皮尔巴拉 · 第 18 年考虑修复工程，应对下一次货运考核", "Pilbara · Decide in Year 18 whether to repair the port before the next freight assessment"],
    orders: {
      1: [["order", "pilbara-backup-yard"]],
      2: [["order", "dampier-backup-berth"]],
      3: [["order", "hedland-shiploader"]],
      4: [["order", "pilbara-consolidation"]],
      9: [["order", "pilbara-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    key: "pilbara-ore-expansion", scenarioId: mainCorridorScenarioId, side: "pilbara", year: 17, seed: 2, goal: "trade",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v15", marketRules: "northeast-orders-v1",
    branchId: "01f5feb48738069c974afca301e62552", sourceRunId: "pilbara-ore-expansion-start-v1",
    starterFile: "corridor-pilbara-ore-expansion-start.js", starterEncoding: "gzip",
    title: ["皮尔巴拉铁矿出口收官", "Pilbara Ore Export Finish"],
    intro: ["第 17 年接手黑德兰枢纽，比较增加矿区出货与扩充装船，争取末四年贸易胜利。",
      "Take over the Hedland hub in Year 17. Compare more ore from the mines with more loading capacity to meet the final trade target."],
    tradePreparation: {project: "pilbara-consolidation", limits: ["oreProduction", "hedlandBulk"]},
    orders: {
      1: [["order", "pilbara-main-yard"]],
      9: [["order", "pilbara-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "pilbara-two-port-continuity", scenarioId: mainCorridorScenarioId, side: "pilbara", year: 18, seed: 2, goal: "reserve",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v15", marketRules: "northeast-orders-v1",
    branchId: "fc0744880e5b5c028e969b0de944679c", sourceRunId: "pilbara-two-port-continuity-start-v1",
    starterFile: "corridor-pilbara-two-port-continuity-start.js", starterEncoding: "gzip",
    title: ["皮尔巴拉两港保供", "Pilbara Two-Port Continuity"],
    intro: ["第 18 年接手丹皮尔枢纽。比较黑德兰复航工期和两港发运，完成三次货运考核。",
      "Take over the Dampier hub in Year 18. Time the Hedland recovery and split shipments between both ports to pass three freight assessments."],
    orders: {
      1: [["order", "pilbara-backup-yard"]],
      2: [["order", "dampier-backup-berth"]],
      3: [["order", "hedland-shiploader"]],
      4: [["order", "pilbara-consolidation"]],
      9: [["order", "pilbara-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    key: "queensland-coal-allocation", scenarioId: mainCorridorScenarioId, side: "queensland", year: 20, seed: 0, goal: "reserve",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v18", marketRules: "northeast-orders-v1",
    branchId: "f72ce950a741bf4c1b663049bebc5655", sourceRunId: "queensland-coal-allocation-start-v1",
    starterFile: "corridor-queensland-coal-allocation-start.js", starterEncoding: "gzip",
    title: ["昆士兰的两港煤运", "Queensland Coal, Two Ports"],
    intro: ["第 20 年接手海波因特枢纽。比较两港发运与建设，争取通过三次货运考核，同时兼顾九州和奥迪沙到货。",
      "Take over the Hay Point hub in Year 20. Compare dispatch and investment at both ports to pass three freight assessments while serving Kyushu and Odisha."],
    orders: {
      1: [["order", "queensland-main-yard"]],
      9: [["order", "queensland-main-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    key: "typhoon-recovery", scenarioId: mainCorridorScenarioId, side: "haiphong", year: 7, seed: 15,
    hazardRules: "apac-typhoons-v1", goal: "trade",
    branchId: "e425357231c04fcba56e5f258f160cb5", sourceRunId: "typhoon-recovery-start-v1",
    starterFile: "corridor-typhoon-start.js",
    title: ["海防台风应对", "Hai Phong Typhoon Response"],
    intro: ["海防 · 港口收到预警。加固码头、安排改道，并决定何时抢修。",
      "Hai Phong · A typhoon watch is in effect. Harden the port, reroute freight, and decide when to repair."],
  },
  {
    key: "thailand-grid-readiness", scenarioId: mainCorridorScenarioId, side: "thailand", year: 18, seed: 13,
    hazardRules: "apac-disasters-v1", goal: "power",
    branchId: "6904e4e6d0a24a718238cc2934357d05", sourceRunId: "thailand-grid-readiness-start-v1",
    starterFile: "corridor-thailand-grid-start.js",
    title: ["泰国供电考核", "Thailand Power Assessments"],
    intro: ["泰国 · 第 18 年用现有电源、备用电源与老泰共建推演三次考核。",
      "Thailand · From Year 18, compare the existing grid, reserve generation and a Laos partnership across three assessments."],
    orders: {
      1: [["order", "thailand-main-yard"]],
      9: [["order", "thailand-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "laem-chabang-trade", scenarioId: mainCorridorScenarioId, side: "thailand", year: 20, seed: 13, goal: "trade",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v18", marketRules: "northeast-orders-v1",
    branchId: "49160c40b39d242868c7eb9f0c046832", sourceRunId: "laem-chabang-trade-start-v1",
    starterFile: "corridor-laem-chabang-trade-start.js", starterEncoding: "gzip",
    title: ["林查班港的末期贸易", "Laem Chabang’s Final Trade Push"],
    intro: ["第 20 年接手林查班港。扩充支线并安排大士港检修年的舱位，争取完成末四年的贸易目标。",
      "Take over Laem Chabang in Year 20. Expand feeder capacity and plan around tight Tuas slots in its maintenance year to meet the final trade target."],
    tradePreparation: {project: "laem-feeder", terminal: "laem-chabang", limits: ["laemHandling", "laemDirect", "laemTuas", "tuas"]},
    orders: {
      1: [["order", "thailand-main-yard"]],
      2: [["order", "thai-energy-park"]],
      3: [["order", "chonburi-line"]],
      5: [["order", "laem-expansion"]],
      9: [["order", "thailand-main-hub"], ["research", "clearance"]],
      10: [["co-invest", {id: "mekong-grid-joint", contribution: 23}]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "kaohsiung-export-finish", scenarioId: mainCorridorScenarioId, side: "taiwan", year: 17, seed: 2, goal: "trade",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v16", marketRules: "northeast-orders-v1",
    branchId: "f94d4fe68b6c57139e227bb241ce4e90", sourceRunId: "kaohsiung-export-finish-start-v1",
    starterFile: "corridor-kaohsiung-export-finish-start.js", starterEncoding: "gzip",
    title: ["高雄芯片出口收官", "Kaohsiung Chip Export Finish"],
    intro: ["第 17 年接手晶圆联运枢纽。比较扩封测和扩直航，完成末四年的芯片交付目标。",
      "Take over the wafer hub in Year 17. Compare packaging expansion with new direct sailings to meet the final chip delivery target."],
    tradePreparation: {project: "kaohsiung-yard", limits: ["taiwanDirect", "taiwanPackaging", "kaohsiung"]},
    orders: {
      1: [["order", "taiwan-main-yard"]],
      9: [["order", "taiwan-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "nanzih-local-continuity", scenarioId: mainCorridorScenarioId, side: "taiwan", year: 19, seed: 2, goal: "reserve",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v16", marketRules: "northeast-orders-v1",
    branchId: "ce937ce27ce26a973049110eefa19d81", sourceRunId: "nanzih-local-continuity-start-v1",
    starterFile: "corridor-nanzih-local-continuity-start.js", starterEncoding: "gzip",
    title: ["楠梓晶圆备货与考核", "Nanzih Wafers and Assessments"],
    intro: ["第 19 年接手楠梓供料枢纽。提前备货，遇到晶圆减供时比较本地供料和库存领用。",
      "Take over the Nanzih supply hub in Year 19. Build a wafer buffer and compare local supply with drawing stock when arrivals fall."],
    orders: {
      1: [["order", "taiwan-backup-yard"]],
      9: [["order", "taiwan-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    key: "kaohsiung-landfall-sourcing", scenarioId: mainCorridorScenarioId, side: "taiwan", year: 19, seed: 6, goal: "reserve",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v18", marketRules: "northeast-orders-v1",
    branchId: "8376d9ca6c5336c0c1935a5f7b3917bb", sourceRunId: "kaohsiung-landfall-sourcing-start-v1",
    starterFile: "corridor-kaohsiung-landfall-sourcing-start.js", starterEncoding: "gzip",
    title: ["高雄台风前的晶圆供料", "Kaohsiung Typhoon and Wafer Supply"],
    intro: ["第 19 年接手楠梓供料枢纽。高雄已发布台风预警，比较港区加固、优先本地晶圆和两项一起采用。",
      "Take over the Nanzih supply hub in Year 19 under a Kaohsiung typhoon watch. Compare port hardening, local wafers and a combined plan."],
    orders: {
      1: [["order", "taiwan-backup-yard"]],
      9: [["order", "taiwan-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    key: "odisha-ore-finish", scenarioId: mainCorridorScenarioId, side: "odisha", year: 17, seed: 0, goal: "trade",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v17", marketRules: "northeast-orders-v1",
    branchId: "e49224ab2a8e8563411cad38de928a75", sourceRunId: "odisha-ore-finish-start-v1",
    starterFile: "corridor-odisha-ore-finish-start.js", starterEncoding: "gzip",
    title: ["焦达铁矿与钢材出口", "Joda Ore and Steel Exports"],
    intro: ["第 17 年接手帕拉迪普联运枢纽。昆士兰共建已投运，比较铁矿集货与追加轧制。",
      "Take over the Paradip logistics hub in Year 17. The Queensland partnership is operating. Compare ore consolidation with more rolling capacity."],
    tradePreparation: {project: "odisha-ore-yard", limits: ["odishaOre", "odishaMill", "paradipRail"]},
    orders: {
      1: [["order", "odisha-main-yard"]],
      2: [["co-invest", {id: "hay-paradip-joint", contribution: 15}]],
      9: [["order", "odisha-main-hub"], ["research", "clearance"]],
      12: [["research", "trade"]],
    },
  },
  {
    key: "odisha-coal-and-rail", scenarioId: mainCorridorScenarioId, side: "odisha", year: 19, seed: 0, goal: "reserve",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v17", marketRules: "northeast-orders-v1",
    branchId: "acbd14da3b2a77c20f332c23db534dd1", sourceRunId: "odisha-coal-and-rail-start-v1",
    starterFile: "corridor-odisha-coal-and-rail-start.js", starterEncoding: "gzip",
    title: ["奥迪沙储煤与备用铁路", "Odisha Coal and Relief Rail"],
    intro: ["第 19 年接手卡林加纳加尔保供枢纽。提前储煤，应对船期收紧，并为后续考核确定备用铁路工期。",
      "Take over the Kalinganagar supply hub in Year 19. Stock coal before sailings tighten, then time the relief rail project for later assessments."],
    orders: {
      1: [["order", "odisha-backup-yard"]],
      9: [["order", "odisha-continuity-hub"], ["research", "clearance"]],
      12: [["research", "reserve"]],
    },
  },
  {
    key: "kumamoto-earthquake", scenarioId: mainCorridorScenarioId, side: "kyushu", year: 9, seed: 25,
    hazardRules: "apac-disasters-v1", goal: "trade",
    branchId: "d5f3505877f4478d9cf17c069b85814a", sourceRunId: "kumamoto-earthquake-start-v1",
    starterFile: "corridor-earthquake-start.js",
    title: ["熊本地震应对", "Kumamoto Earthquake Response"],
    intro: ["九州 · 地震冲击熊本产线和跨区晶圆供应。选择抢修或分年恢复。",
      "Kyushu · An earthquake disrupts Kumamoto production and wafer supply. Decide whether to pay for an early restart."],
  },
  {
    key: "wafer-supply-disruption", scenarioId: mainCorridorScenarioId, side: "taiwan", year: 9, seed: 25,
    hazardRules: "apac-disasters-v2", contractResponseRules: "apac-contract-responses-v1", goal: "trade",
    branchId: "7d0c958412124d4083c36bf7e6bb479f", sourceRunId: "wafer-supply-disruption-start-v1",
    starterFile: "corridor-wafer-supply-start.js",
    title: ["晶圆断供应对", "Wafer Supply Disruption"],
    intro: ["台湾 · 熊本地震减少晶圆到货。比较进口与本地采购对封测和两地账目的影响。",
      "Taiwan · A Kumamoto earthquake cuts wafer arrivals. Compare import and local sourcing for chip packaging and both regions’ budgets."],
    orders: {1: [["order", "nanzih-line"]]},
  },
  {
    key: "nanzih-wafer-reserve", scenarioId: mainCorridorScenarioId, side: "taiwan", year: 8, seed: 25,
    hazardRules: "apac-disasters-v3", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "trade", branchId: "b084d2392335b875b5dbde2c37119e8a", sourceRunId: "nanzih-wafer-reserve-start-v1",
    title: ["楠梓晶圆储备", "Nanzih Wafer Reserve"],
    intro: ["台湾 · 决定用多少本年预算备货，再检验库存对下一年芯片交付的影响。",
      "Taiwan · Decide how much of this year's budget to spend on wafers, then see how your stock affects next year's chip deliveries."],
    orders: {1: [["order", "taiwan-main-yard"]]},
  },
  {
    key: "wafer-restart-support", scenarioId: mainCorridorScenarioId, side: "taiwan", year: 13, seed: 26,
    hazardRules: "apac-disasters-v4", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "trade", branchId: "471a3a670ab8865fda1ac55388c0911d", sourceRunId: "wafer-restart-support-start-v1",
    title: ["九州晶圆复产协商", "Kyushu Wafer Restart"],
    intro: ["台湾 · 熊本地震切断部分晶圆供应。谈妥两地出资，争取恢复本年交付。",
      "Taiwan · The Kumamoto earthquake cuts wafer supply. Negotiate a funding split to bring some shipments back this year."],
    orders: {1: [["order", "taiwan-main-yard"]]},
  },
  {
    key: "paradip-reopening", scenarioId: mainCorridorScenarioId, side: "odisha", year: 13, seed: 32,
    hazardRules: "apac-disasters-v5", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "reserve", branchId: "71abb55fd02f47c2ba4f9dccfe03e0c3", sourceRunId: "paradip-reopening-start-v1",
    title: ["帕拉迪普港紧急复航", "Reopening Paradip"],
    intro: ["奥迪沙 · 海啸冲击港口及铁路。动用煤炭储备，或与昆士兰分摊复航费用，保住钢材交付。",
      "Odisha · A tsunami cuts dock and rail capacity. Draw on coal reserves or split reopening costs with Queensland to keep steel moving."],
    orders: {1: [["order", "odisha-coal-yard"], ["stock", {warehouse: "odisha-coal", choice: "buffer"}]]},
  },
  {
    key: "queensland-recovery-offer", scenarioId: mainCorridorScenarioId, side: "queensland", year: 13, seed: 32,
    hazardRules: "apac-disasters-v5", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "trade", branchId: "04dd69d291f443e29bb766cc45e6c524", sourceRunId: "queensland-recovery-offer-start-v1",
    title: ["昆士兰的复航报价", "Queensland’s Reopening Offer"],
    intro: ["昆士兰 · 帕拉迪普港受灾。比较分摊复航费用能多保住多少煤炭发运和奥迪沙钢材，以及两地的期末资金。",
      "Queensland · Paradip is hit by a tsunami. Weigh the coal and steel shipments a reopening offer would save against its cost to both regions."],
  },
  {
    key: "rail-earthquake", scenarioId: mainCorridorScenarioId, side: "kazakhstan", year: 12, seed: 29,
    hazardRules: "apac-disasters-v6", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "reserve", branchId: "ed03a4e2c77bd672e4579d20345b5d55", sourceRunId: "rail-earthquake-start-v1",
    starterFile: "corridor-rail-earthquake-start.js", starterEncoding: "gzip",
    title: ["阿腾科里铁路地震应对", "Altynkol Rail Earthquake"],
    intro: ["阿腾科里换装场震后减容。观察北线能分担多少货量，并决定是否抢修南线。",
      "An earthquake cuts capacity at the Altynkol dry port. See how much freight Dostyk can absorb and decide whether to repair the southern crossing."],
    orders: {1: [["order", "altynkol-cranes"]]},
  },
  {
    key: "lianyungang-typhoon", scenarioId: mainCorridorScenarioId, side: "jiangsu", year: 9, seed: 104,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "trade", branchId: "f546bff18cb14aa4b4296af206f1d95a", sourceRunId: "lianyungang-typhoon-start-v1",
    starterFile: "corridor-lianyungang-typhoon-start.js", starterEncoding: "gzip",
    title: ["连云港台风应对", "Lianyungang Typhoon Response"],
    intro: ["台风即将登陆。查看黄海航线的预估损失，决定是否加固港区，再应对海铁运力下降。",
      "A typhoon watch is in effect. Preview the effects on Yellow Sea freight, decide whether to harden the port, and manage the capacity loss."],
    orders: {1: [["order", "lyg-rail-yard"]]},
  },
  {
    key: "johor-typhoon-supply", scenarioId: mainCorridorScenarioId, side: "johor", year: 10, seed: 104,
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    goal: "trade", branchId: "ebb3283bf8c44237871c6fdbe14ea66b", sourceRunId: "johor-typhoon-supply-start-v1",
    starterFile: "corridor-johor-typhoon-supply-start.js", starterEncoding: "gzip",
    title: ["柔佛台风断供应对", "Johor’s Typhoon Supply Response"],
    intro: ["连云港装卸减容，柔佛电子部件到货减少。比较替代采购，争取保住组装交付和现金。",
      "Storm damage at Lianyungang cuts component arrivals in Johor. Compare suppliers to protect assembly deliveries and cash."],
    orders: {1: [["order", "johor-main-yard"], ["source", {product: "johor", choice: "jiangsu-johor-modules"}]]},
  },
  {
    key: "paradip-tsunami", scenarioId: mainCorridorScenarioId, side: "odisha", year: 10, seed: 13,
    hazardRules: "apac-disasters-v1", goal: "reserve",
    branchId: "b2eda324f3c3462693d79c663fbab8c9", sourceRunId: "paradip-tsunami-start-v1",
    starterFile: "corridor-tsunami-start.js",
    title: ["奥迪沙海啸应对", "Odisha Tsunami Response"],
    intro: ["奥迪沙 · 帕拉迪普港铁减容。决定是否动用现有冶金煤储备维持钢材交付。",
      "Odisha · Paradip's port and rail links lose capacity. Decide whether to draw down coal reserves to keep steel moving."],
    orders: {1: [["order", "odisha-coal-yard"], ["stock", {warehouse: "odisha-coal", choice: "buffer"}]]},
  },
  {
    key: "joint-bid", side: "heilongjiang", year: 11, lastYear: 13, seed: 2, project: "border-interchange", partner: "primorye", goal: "cooperation",
    branchId: "bf55aa88aa80234909d194631bf2a5f4", sourceRunId: "joint-bid-start-v1",
    starterFile: "corridor-joint-bid-start.js",
    title: ["跨境共建谈判", "Cross-border Joint Bid"],
    intro: ["黑龙江 · 争取共同扩建换装线", "Heilongjiang · Negotiate a rail expansion"],
    orders: Object.fromEntries([2, 4, 6, 8, 10].map((year) => [year, [["request", null,
      {id: "heilongjiang-border-east", fee: 4, duration: 1}]]])),
  },
  {
    ...johorFeederStart, key: "booking-review",
    branchId: "9a13e1807aad529b8847740000000045", sourceRunId: "booking-review-start-v1",
    starterFile: "corridor-booking-review-start.js",
    title: ["预约与订单评审", "Booking and Order Review"],
    intro: ["柔佛 · 预约巴淡支线，争取下一轮订单", "Johor · Book the Batam feeder to compete for the next round of orders"],
  },
  {
    key: "johor-capacity-review", scenarioId: mainCorridorScenarioId, side: "johor", year: 12, seed: 2, goal: "trade",
    hazardRules: "apac-disasters-v7", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1",
    projectRules: "regional-openings-v19", marketRules: "northeast-orders-v1",
    branchId: "e34f4c6da8b54e59afaf2719f3c17bd9", sourceRunId: "johor-capacity-review-start-v1",
    starterFile: "corridor-johor-capacity-review-start.js", starterEncoding: "gzip",
    title: ["柔佛保单", "Johor’s Order Review"],
    intro: ["柔佛 · 第 12 年，部件检修压缩交付。到运力地图比较应对，在第 13 年核对订单结果。",
      "Johor · In Year 12, component maintenance cuts deliveries. Compare responses on the capacity map and check the Year 13 allocation."],
    orders: {1: [["order", "johor-main-yard"]], 9: [["order", "johor-main-hub"]]},
  },
  {
    ...johorFeederStart, key: "feeder-expansion", expansion: true,
    branchId: "99a77e7ad7c14a45929674038dde0046", sourceRunId: "feeder-expansion-start-v1",
    starterFile: "corridor-feeder-expansion-start.js",
    title: ["预约还是扩容", "Book or Expand"],
    intro: ["柔佛 · 保住下一年交付，或与巴淡共同投资", "Johor · Secure next year's shipments or invest with Batam"],
  },
  {
    ...johorFeederStart, key: "feeder-capacity", seed: 3, expansion: true,
    branchId: "61aa5df128f14899acf5ac7abc1036ec", sourceRunId: "feeder-capacity-start-v1",
    starterFile: "corridor-feeder-capacity-start.js", starterEncoding: "gzip",
    defaultFeederPlan: "feeder-package", feederGoal: {year: 10, deliveries: 9, last: 13, funds: 605},
    title: ["满载支线的取舍", "The Full Feeder"],
    intro: ["柔佛 · 第 9 年，现有舱位已满。与巴淡谈判，争取第 10 年交付 9 批，并在第 13 年保有 605 点资金。",
      "Johor · The feeder is full in Year 9. Negotiate with Batam to deliver 9 lots in Year 10 and finish Year 13 with 605 points."],
  },
  {
    key: "supply-renewal", scenarioId: mainCorridorScenarioId, side: "johor", year: 5, seed: 3,
    hazardRules: "apac-disasters-v2", contractResponseRules: "apac-contract-responses-v1", goal: "trade",
    branchId: "a7e69f8330a64919bfc1313f29f7a1ea", sourceRunId: "supply-renewal-start-v1",
    starterFile: "corridor-supply-renewal-start.js",
    title: ["供货协议最后一年", "The Last Year of the Supply Deal"],
    intro: ["柔佛 · 三年供货协议即将到期。比较续签与到期，再决定如何与江苏分摊费用。",
      "Johor · Your three-year supply deal is expiring. Compare renewal with expiry and decide how to split the cost with Jiangsu."],
    orders: {1: [["order", "johor-backup-yard"]], 2: [["co-invest", {id: "jiangsu-johor-qualification", contribution: 8}]]},
  },
  {
    key: "johor-supplier-switch", scenarioId: mainCorridorScenarioId, side: "johor", year: 9, seed: 29,
    hazardRules: "apac-disasters-v5", contractResponseRules: "apac-contract-responses-v1", stockRules: "apac-wafer-stock-v1", goal: "trade",
    branchId: "3c1d8942e252f15bb86ab7e6d2992d7e", sourceRunId: "johor-supplier-switch-start-v1",
    starterFile: "corridor-johor-supplier-switch-start.js",
    title: ["柔佛的供应商换签", "Johor’s Supplier Decision"],
    intro: ["柔佛 · 江苏协议进入最后一年。比较连续达标交付与等待四川试供的资金和货运，再决定下一期合作方。",
      "Johor · The Jiangsu agreement expires this year. Weigh uninterrupted qualified deliveries against the wait for Sichuan’s pilot."],
    orders: {1: [["order", "johor-backup-yard"]], 6: [["co-invest", {id: "jiangsu-johor-qualification", contribution: 6}]]},
  },
  {
    key: "steel-reserves", scenarioId: mainCorridorScenarioId, side: "odisha", year: 1, lastYear: 3, seed: 1,
    warehouse: "odisha-coal", market: "steel", goal: "reserve",
    branchId: "2a0be18dcd8b4b9f6eab2ee7856accbe", sourceRunId: "steel-reserves-start-v1",
    title: ["钢厂备货挑战", "Steel Supply Challenge"],
    intro: ["奥迪沙 · 提前采购冶金煤，争取保住钢材订单", "Odisha · Buy coal ahead of a shipping squeeze and defend your steel orders"],
  },
];
const corridorChallengeScenario = (challenge) => challenge.scenarioId ?? challengeCorridorScenarioId;
const corridorChallengeByKey = (key) => corridorChallenges.find((challenge) => challenge.key === key);
const corridorChallengeBySlot = (id, side) => corridorChallenges.find((challenge) => challenge.branchId === id && challenge.side === side);
const corridorChallengeStarterFile = (challenge) =>
  challenge?.starterEncoding === "gzip" && typeof DecompressionStream !== "function" ? null : challenge?.starterFile;
const corridorChallengeByBranch = (branch) => branch && corridorChallenges.find(({branchId, sourceRunId, year}) =>
  branch.id === branchId && branch.sourceRunId === sourceRunId && branch.year === year);
const malaccaSides = ["sichuan", "singapore", "johor", "batam", "selangor"];
const freightAssets = ["corridor-network.js", "corridor-network-view.js"];
const strategyAssets = ["corridor-long.js", "corridor-long-view.js"];
const networkAssets = [["sichuan-strait-data.js", ...freightAssets], ["malacca-network-data.js"]];
const longAssets = [[...networkAssets[0], ...strategyAssets], networkAssets[1], ["malacca-long-data.js"]];
const industryModules = ["corridor-industry.js", "corridor-industry-view.js", "strait-industry-data.js"];
const industryAssets = [[...longAssets[0], ...industryModules], ...longAssets.slice(1)];
const cooperationAssets = ["corridor-cooperation.js", "corridor-cooperation-view.js"];
const pacificAssets = [...freightAssets, ...strategyAssets, ...cooperationAssets, "northeast-corridor-data.js"];
const worldSides = ["kazakhstan", "xinjiang", "heilongjiang", "liaoning", "jiangsu", "busan", "primorye", ...malaccaSides];
const worldAssets = [[...pacificAssets, "sichuan-strait-data.js", ...industryModules, "strait-cooperation-data.js", "apac-world-data.js"],
  ["central-pacific-data.js", "malacca-network-data.js"], ["malacca-long-data.js"]];
const buildApacWorld = () => createApacWorldScenario(centralPacificScenario, northeastCorridorScenario,
  createStraitCooperationScenario(createStraitIndustryScenario(malaccaLongScenario)));
const eastSides = [...worldSides, "kyushu", "taiwan", "haiphong"];
const eastAssets = [[...worldAssets[0], "apac-east-data.js"], ...worldAssets.slice(1)];
const buildApacEast = () => createApacEastScenario(buildApacWorld());
const powerSides = [...eastSides, "laos", "thailand"];
const powerAssets = [[...eastAssets[0], "corridor-power.js", "corridor-power-view.js", "apac-power-data.js"], ...eastAssets.slice(1)];
const buildApacPower = () => createApacPowerScenario(buildApacEast());
const steelSides = [...powerSides, "pilbara", "queensland"];
const steelAssets = [[...powerAssets[0], "apac-steel-data.js"], ...powerAssets.slice(1)];
const buildApacSteel = () => createApacSteelScenario(buildApacPower());
const stockSides = [...steelSides, "odisha"];
const stockAssets = [[...steelAssets[0], "corridor-stock.js", "corridor-stock-view.js", "apac-stock-data.js"], ...steelAssets.slice(1)];
const buildApacStock = () => createApacStockScenario(buildApacSteel());
const partnersAssets = [[...stockAssets[0], "apac-partners-data.js", "corridor-picker.js"], ...stockAssets.slice(1)];
const buildApacPartners = () => createApacPartnersScenario(buildApacStock());
const accordsAssets = [[...partnersAssets[0], "apac-accords-data.js", "corridor-offers-view.js"], ...partnersAssets.slice(1)];
const buildApacAccords = () => createApacAccordsScenario(buildApacPartners());
const pathsAssets = [[...accordsAssets[0], "apac-paths-data.js", "corridor-paths-view.js", "corridor-worksites-view.js", "corridor-annual-view.js",
  "corridor-construction-view.js", "assets/tuas-worksite-shore-view.js"], ...accordsAssets.slice(1)];
const buildApacPaths = () => createApacPathsScenario(buildApacAccords());
const marketAssets = [[...pathsAssets[0], "corridor-market-cycles.js", "apac-market-data.js", "corridor-market-view.js"], ...pathsAssets.slice(1)];
const buildApacMarket = () => createApacMarketScenario(buildApacPaths());
const partnershipAssets = [[...marketAssets[0], "apac-partnership-data.js", "corridor-track-view.js", "corridor-goals-view.js"], ...marketAssets.slice(1)];
const buildApacPartnership = () => createApacPartnershipScenario(buildApacMarket());
const buildApacContracts = () => createApacContractsScenario(buildApacPartnership());
function buildApacCampaign() {
  const connections = createApacConnectionsScenario(buildApacContracts());
  const singleDisaster = createApacContractResponseScenario(createApacHazardScenario(connections));
  const recurring = createApacRecurringHazardScenario(singleDisaster);
  const waferAid = createApacHazardAidScenario(createApacWaferStockScenario(recurring));
  const bookings = createApacBookingAdjustmentScenario(createApacPortRecoveryScenario(waferAid));
  const operations = createApacProjectOperationsScenario(createApacDispatchScheduleScenario(createApacCompetingSupplyScenario(bookings)));
  const feeders = createApacFeederOperationsScenario(createApacYellowSeaHazardScenario(createApacRailHazardScenario(operations)));
  return createApacRegionalOpeningsScenario(feeders);
}
const corridorCampaigns = [
  {id: mainCorridorScenarioId, query: "links", sides: stockSides, preload: true, bundle: mainCorridorBundle,
    title: ["亚太主战役 · 海峡新航线", "Asia–Pacific Campaign · New Strait Routes"],
    intro: ["20 地经营 24 年。柔佛与巴淡可共建双向出口支线，也在同一市场争取订单。",
      "Manage 20 regions over 24 turns. Johor and Batam can open a shared export feeder while competing for orders."],
    files: [[...partnershipAssets[0], "corridor-hazards.js", "apac-hazards-data.js", "corridor-hazards-view.js",
      "corridor-audio.js", "corridor-advance.js", "corridor-advance-view.js"],
      ...partnershipAssets.slice(1)],
    scenario: buildApacCampaign},
  {id: "apac-contracts", query: "campaign", aliases: ["contracts"], sides: stockSides, preload: true,
    title: ["亚太联运 · 订单竞争", "Asia–Pacific Trade · Competing for Orders"],
    intro: ["20 地同局 · 24 年 · 钢材及工业电气设备订单评审",
      "20 regions · 24 years · Steel and industrial equipment order reviews"],
    files: partnershipAssets,
    scenario: buildApacContracts},
  {id: challengeCorridorScenarioId, query: "partnership", sides: stockSides, preload: true,
    title: ["亚太联运 · 长期协作", "Asia–Pacific Trade · Long-term Cooperation"],
    intro: ["20 地同局 · 24 年 · 履约影响预约与共建", "20 regions · 24 years · A track record shapes bookings and joint projects"],
    files: partnershipAssets, scenario: buildApacPartnership},
  {id: "apac-market", query: "market", sides: stockSides, preload: true,
    title: ["亚太联运 · 市场周期", "Asia–Pacific Trade · Market Cycles"],
    intro: ["20 地同局 · 24 年 · 订单转移与通道压力", "20 regions · 24 years · Shifting demand and corridor pressure"],
    files: marketAssets, scenario: buildApacMarket},
  {id: "apac-paths", query: "paths", sides: stockSides, preload: true,
    title: ["亚太联运 · 发展路线", "Asia–Pacific Trade · Development Paths"],
    intro: ["20 地同局 · 24 年 · 主通道扩张与备用运力", "20 regions · 24 years · Main and reserve corridors"],
    files: pathsAssets, scenario: buildApacPaths},
  {id: "apac-accords", query: "accords", sides: stockSides, preload: true,
    title: ["亚太联运 · 合作谈判", "Asia–Pacific Trade · Regional Negotiation"],
    intro: ["20 地同局 · 24 年 · 跨区邀约与出资谈判", "20 regions · 24 years · Offers and funding negotiations"],
    files: accordsAssets, scenario: buildApacAccords},
  {id: "apac-partners", query: "partners", sides: stockSides, preload: true,
    title: ["亚太联运 · 区域竞合", "Asia–Pacific Trade · Regional Competition"],
    intro: ["20 地同局 · 24 年 · 其他地区也会签约共建", "20 regions · 24 years · Other regions invest together"],
    files: partnersAssets, scenario: buildApacPartners},
  {id: "apac-stock", query: "stock", sides: stockSides, preload: true,
    title: ["亚太联运 · 供应链储备", "Asia–Pacific Trade · Supply Reserves"],
    intro: ["20 地同局 · 24 年 · 提前采购与跨年储备", "20 regions · 24 years · Forward buying and inventory"],
    files: stockAssets, scenario: buildApacStock},
  {id: "apac-steel", query: "steel", sides: steelSides, preload: true,
    title: ["亚太联运 · 澳洲—九州钢铁走廊", "Asia–Pacific Trade · Australia–Kyushu Steel"],
    intro: ["19 地同局 · 24 年 · 铁矿、冶金煤与钢材", "19 regions · 24 years · Ore, metallurgical coal and steel"],
    files: steelAssets, scenario: buildApacSteel},
  {id: "apac-power", query: "power", sides: powerSides, preload: true,
    title: ["亚太联运 · 湄公河电力与港口", "Asia–Pacific Trade · Mekong Power and Ports"],
    intro: ["17 地同局 · 24 年 · 跨境购电与货运", "17 regions · 24 years · Regional power and freight"],
    files: powerAssets, scenario: buildApacPower},
  {id: "apac-east", query: "east", sides: eastSides,
    title: ["亚太联运 · 东亚电子走廊", "Asia–Pacific Trade · East Asian Supply Chain"], preload: true,
    intro: ["15 地同局 · 24 年 · 晶圆、封测与装配", "15 regions · 24 years · Wafers, packaging and assembly"],
    files: eastAssets, scenario: buildApacEast},
  {id: "apac-world", query: "world",
    sides: worldSides,
    title: ["亚太联运大局", "Asia–Pacific Trade Network"], preload: true,
    intro: ["12 地同局 · 24 年 · 共用铁路、港口和供应链", "12 regions · 24 years · Shared rail, ports and supply chains"],
    files: worldAssets, scenario: buildApacWorld},
  {id: "central-pacific", query: "central", sides: ["kazakhstan", "xinjiang", "jiangsu", "busan", "primorye"],
    title: ["中亚—太平洋联运", "Central Asia–Pacific Network"], intro: ["24 年 · 双口岸、东西向发运与太平洋接驳", "24 years · Two crossings, dispatch preferences and Pacific connections"],
    files: [pacificAssets, ["central-pacific-data.js"]], scenario: () => centralPacificScenario},
  {id: "northeast-corridor", query: "northeast", sides: ["heilongjiang", "primorye", "liaoning", "busan"],
    title: ["东北亚铁路与港口", "Northeast Asia Rail & Ports"],
    intro: ["24 年 · 双向口岸与三港分流", "24 years · Shared rail crossing and three ports"],
    files: [pacificAssets],
    scenario: () => northeastCorridorScenario},
  {id: "strait-cooperation", query: "cooperation", sides: malaccaSides,
    title: ["海峡共建", "Building the Strait Together"], intro: ["24 年 · 联合投资与跨区回报", "24 years · Joint investments and regional returns"],
    files: [[...industryAssets[0], ...cooperationAssets, "strait-cooperation-data.js"], ...industryAssets.slice(1)],
    scenario: () => createStraitCooperationScenario(createStraitIndustryScenario(malaccaLongScenario))},
  {id: "strait-industry", query: "industry", sides: malaccaSides,
    title: ["海峡电子供应链", "Strait Electronics Supply Chain"], intro: ["24 年 · 部件采购、装配与区域贸易", "24 years · Sourcing, assembly and regional trade"],
    files: industryAssets,
    scenario: () => createStraitIndustryScenario(malaccaLongScenario)},
  {id: "malacca-containers", query: "containers", historical: true, sides: ["singapore", "selangor", "johor"],
    title: ["马六甲 · 集装箱时代", "Malacca · The Container Age"],
    intro: ["1972–1995 年 · 三地港口转型", "1972–1995 · Three regions shift to containers"],
    files: [[...freightAssets, ...strategyAssets, "malacca-containers-data.js"]], scenario: () => malaccaContainersScenario},
  {id: "malacca-long", query: "long", sides: malaccaSides,
    title: ["马六甲长局", "Malacca Long Campaign"], intro: ["24 年 · 科技、政策与两种胜利方向", "24 years · Research, policy and two victory paths"],
    files: longAssets, scenario: () => malaccaLongScenario},
  {id: "malacca-long-pressure", query: "pressure", sides: malaccaSides,
    title: ["马六甲长局 · 运力压力", "Malacca Long Campaign · Capacity Pressure"],
    intro: ["24 年 · 增加内陆与支线压力", "24 years · Higher inland and feeder pressure"], files: longAssets, scenario: () => malaccaLongPressureScenario},
  {id: "malacca-network", query: "network", sides: malaccaSides,
    title: ["马六甲五地联运", "Malacca Freight Network"], intro: ["五地经营 · 运力竞合和报价", "Five regions · Freight competition and deals"],
    files: networkAssets,
    scenario: () => malaccaNetworkScenario},
  {id: "sichuan-strait", query: "sandbox", sides: ["sichuan", "singapore", "johor"],
    title: ["四川—海峡沙盒", "Sichuan–Strait Sandbox"], intro: ["三地经营 · 成都经钦州接入海峡货流", "Three regions · Chengdu freight via Qinzhou"],
    files: [["sichuan-strait-data.js"]], scenario: () => sichuanStraitScenario},
  {id: "singapore-johor", query: "corridor", sides: ["singapore", "johor"],
    title: ["新加坡—柔佛走廊", "Singapore–Johor Corridor"], intro: ["两个地区 · 同一局的货流与运力", "Two regions · One shared freight network"]},
];
const reload = performance.getEntriesByType("navigation")[0]?.type === "reload" && !globalThis.atlasRetryingEntry;
const challengeLink = !reload ? corridorChallengeByKey(query.get("challenge")) : null;
const requestedCorridorSide = ({query: name, sides, aliases = []}) => [name, ...aliases].map((param) => query.get(param))
  .find((value) => value === "choose" || sides.includes(value));
const linkedCampaign = corridorCampaigns.find((campaign) =>
  challengeLink ? campaign.id === corridorChallengeScenario(challengeLink) : requestedCorridorSide(campaign));
const corridorLink = linkedCampaign ? {scenario: linkedCampaign.id,
  side: challengeLink?.side ?? requestedCorridorSide(linkedCampaign)} : null;
const directCorridor = corridorLink && !reload;

function corridorStartupBundle(campaign, loaded) {
  return campaign.bundle && !campaign.files.some((group) => group.some((file) => loaded?.has(file))) ? campaign.bundle : null;
}

function preloadCorridorScripts(files, lowPriority = false) {
  if (location.protocol === "file:") return [];
  return files.map((file) => {
    const id = "preload-" + file;
    const existing = document.getElementById(id);
    if (existing) return existing;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "preload";
    link.as = "script";
    link.href = file;
    if (lowPriority) link.fetchPriority = "low";
    document.head.append(link);
    return link;
  });
}

function preloadCorridorCampaign(campaign, loaded) {
  if (!campaign?.preload) return [];
  const bundle = corridorStartupBundle(campaign, loaded);
  const files = bundle ? [bundle] : campaign.files.flat().filter((file) => !loaded?.has(file));
  return preloadCorridorScripts(files, !loaded);
}

if (directCorridor) {
  preloadCorridorScripts(corridorCoreBundle ? [corridorCoreBundle] : corridorCoreFiles, true);
  preloadCorridorCampaign(linkedCampaign);
}

function corridorResumeWelcome(value) {
  if (value === "campaign") return "campaign";
  return value === "guide" || value === true || value === "1" ? "guide" : null;
}

function readCorridorResume() {
  try {
    const tab = JSON.parse(sessionStorage.getItem(atlasStorageKey(corridorActiveTabKey)));
    if (tab?.scenarioId) return {...tab, welcome: corridorResumeWelcome(tab.welcome)};
  } catch {
    // Tabs with restricted storage can still resume the last accessible campaign.
  }
  return {scenarioId: readLocal(corridorScenarioKey), side: readLocal(corridorActiveKey),
    branchId: readLocal(corridorActiveBranchKey), welcome: corridorResumeWelcome(readLocal(corridorWelcomeKey))};
}

function rememberCorridorResume(scenarioId, side, branchId, welcome) {
  const guide = welcome === "guide";
  writeLocal(corridorScenarioKey, scenarioId);
  writeLocal(corridorActiveKey, side);
  writeLocal(corridorActiveBranchKey, branchId);
  writeLocal(corridorWelcomeKey, guide ? "1" : welcome ?? "");
  try {
    sessionStorage.setItem(atlasStorageKey(corridorActiveTabKey),
      JSON.stringify({scenarioId, side, branchId, welcome: guide ? true : welcome ?? false}));
  } catch {
    // The last-opened campaign remains available from shared local storage.
  }
}
