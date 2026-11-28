const query = new URLSearchParams(location.search);
const corridorScenarioKey = "apac-atlas-corridor-scenario";
const corridorWelcomeKey = "apac-atlas-corridor-welcome";
const corridorActiveKey = "apac-atlas-active-corridor";
const corridorActiveBranchKey = "apac-atlas-active-corridor-branch";
const corridorActiveTabKey = "apac-atlas-corridor-active-tab";
const guideScenarioId = "singapore-johor";
const mainCorridorScenarioId = "apac-strait-links";
const challengeCorridorScenarioId = "apac-partnership";
const johorFeederStart = {
  scenarioId: mainCorridorScenarioId, side: "johor", year: 9, seed: 2,
  bookingOffer: {id: "johor-batu-priority", lots: 2, fee: 1, duration: 1},
  orders: {2: [["co-invest", {id: "johor-batam-export-link", contribution: 10}]]},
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
    ...johorFeederStart, key: "feeder-expansion", expansion: true,
    branchId: "99a77e7ad7c14a45929674038dde0046", sourceRunId: "feeder-expansion-start-v1",
    starterFile: "corridor-feeder-expansion-start.js",
    title: ["预约还是扩容", "Book or Expand"],
    intro: ["柔佛 · 保住下一年交付，或与巴淡共同投资", "Johor · Secure next year's shipments or invest with Batam"],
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
const pathsAssets = [[...accordsAssets[0], "apac-paths-data.js", "corridor-paths-view.js"], ...accordsAssets.slice(1)];
const buildApacPaths = () => createApacPathsScenario(buildApacAccords());
const marketAssets = [[...pathsAssets[0], "corridor-market-cycles.js", "apac-market-data.js", "corridor-market-view.js"], ...pathsAssets.slice(1)];
const buildApacMarket = () => createApacMarketScenario(buildApacPaths());
const partnershipAssets = [[...marketAssets[0], "apac-partnership-data.js", "corridor-track-view.js", "corridor-goals-view.js"], ...marketAssets.slice(1)];
const buildApacPartnership = () => createApacPartnershipScenario(buildApacMarket());
const buildApacContracts = () => createApacContractsScenario(buildApacPartnership());
const corridorCampaigns = [
  {id: mainCorridorScenarioId, query: "links", sides: stockSides, preload: true,
    title: ["亚太主战役 · 海峡新航线", "Asia–Pacific Campaign · New Strait Routes"],
    intro: ["20 地经营 24 年。柔佛与巴淡可共建双向出口支线，也在同一市场争取订单。",
      "Manage 20 regions over 24 turns. Johor and Batam can open a shared export feeder while competing for orders."],
    files: partnershipAssets,
    scenario: () => createApacConnectionsScenario(buildApacContracts())},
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
const reload = performance.getEntriesByType("navigation")[0]?.type === "reload";
const challengeLink = !reload ? corridorChallengeByKey(query.get("challenge")) : null;
const requestedCorridorSide = ({query: name, sides, aliases = []}) => [name, ...aliases].map((param) => query.get(param))
  .find((value) => value === "choose" || sides.includes(value));
const linkedCampaign = corridorCampaigns.find((campaign) =>
  challengeLink ? campaign.id === corridorChallengeScenario(challengeLink) : requestedCorridorSide(campaign));
const corridorLink = linkedCampaign ? {scenario: linkedCampaign.id,
  side: challengeLink?.side ?? requestedCorridorSide(linkedCampaign)} : null;
const directCorridor = corridorLink && !reload;

function preloadCorridorCampaign(campaign, loaded) {
  if (!campaign?.preload || location.protocol === "file:") return [];
  return campaign.files.flat().filter((file) => !loaded?.has(file)).map((file) => {
    const id = "preload-" + file;
    const existing = document.getElementById(id);
    if (existing) return existing;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "preload";
    link.as = "script";
    link.href = file;
    if (!loaded) link.fetchPriority = "low";
    document.head.append(link);
    return link;
  });
}

// A direct campaign link can start downloading the rules while the map scripts still load.
if (directCorridor) preloadCorridorCampaign(linkedCampaign);

function readCorridorResume() {
  try {
    const tab = JSON.parse(sessionStorage.getItem(corridorActiveTabKey));
    if (tab?.scenarioId) return tab;
  } catch {
    // Tabs with restricted storage can still resume the last accessible campaign.
  }
  return {scenarioId: readLocal(corridorScenarioKey), side: readLocal(corridorActiveKey),
    branchId: readLocal(corridorActiveBranchKey), welcome: readLocal(corridorWelcomeKey) === "1"};
}

function rememberCorridorResume(scenarioId, side, branchId, welcome) {
  writeLocal(corridorScenarioKey, scenarioId);
  writeLocal(corridorActiveKey, side);
  writeLocal(corridorActiveBranchKey, branchId);
  writeLocal(corridorWelcomeKey, welcome ? "1" : "");
  try {
    sessionStorage.setItem(corridorActiveTabKey, JSON.stringify({scenarioId, side, branchId, welcome}));
  } catch {
    // The last-opened campaign remains available from shared local storage.
  }
}
