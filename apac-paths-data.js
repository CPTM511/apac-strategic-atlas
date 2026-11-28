const apacDevelopmentSites = {
  heilongjiang: ["harbin-rail-hub", ["eastRail", "borderSlots"], ["southRail", "dalianDirect"], ["southRail", "dalianDirect"]],
  primorye: ["vladivostok-port", ["vladBusan", "vladBerths"], ["vladDirect", "primoryeRail"], ["vladDirect", "vladBerths"]],
  liaoning: ["dalian-port", ["dalianHandling", "yellowSea"], ["dalianDirect", "dalianHandling"], ["dalianDirect", "dalianHandling"]],
  busan: ["busan-new-port", ["pacificSlots", "busanHandling"], ["busanRegional", "pacificStrait"], ["pacificStrait", "busanHandling"]],
  kazakhstan: ["almaty", ["dostyk", "kazEastRail"], ["khorgos", "borderApproach"], ["khorgos", "borderApproach"]],
  xinjiang: ["urumqi", ["continentalRail", "portRail"], ["borderApproach", "dostyk"], ["borderApproach", "continentalRail"]],
  jiangsu: ["lianyungang", ["portRail", "lygHandling"], ["lygDirect", "jiangsuModules"], ["lygDirect", "lygHandling"]],
  sichuan: ["qingbaijiang", ["rail", "beibu"], ["rail", "sichuanModules"], ["rail", "beibu"]],
  singapore: ["tuas", ["tuas", "pacificStrait"], ["singaporeFirm", "jurongModules"], ["tuas", "singaporeFirm"]],
  johor: ["senai", ["land", "production"], ["ptp", "johorLocal"], ["land", "johorLocal"]],
  batam: ["batu-ampar", ["batuAmpar", "batamFeeder"], ["batamDirect", "batamLocal"], ["batamFeeder", "batamLocal"]],
  selangor: ["klang", ["klang", "klangBatam"], ["selangorSupply", "klangModules"], ["klang", "klangModules"]],
  kyushu: ["hakata", ["hakata", "japanTaiwan"], ["hakataDirect", "kitakyushuBulk"], ["hakata", "kitakyushuBulk"]],
  taiwan: ["kaohsiung", ["taiwanPackaging", "kaohsiung"], ["taiwanDirect", "taiwanLocal"], ["taiwanLocal", "taiwanPackaging"]],
  haiphong: ["lach-huyen", ["lachHuyen", "haiPhongTuas"], ["haiPhongDirect", "haiPhongLocal"], ["lachHuyen", "haiPhongLocal"]],
  laos: ["thanaleng", ["laoIndustry", "laoThaiFreight"], ["laoChinaRail", "laoFirm"], ["laoChinaRail", "laoHydro"]],
  thailand: ["laem-chabang", ["thaiIndustry", "laemTuas"], ["laemDirect", "thaiSupplement"], ["thaiSupplement", "thaiFirm"]],
  pilbara: ["pilbara-inland", ["hedlandBulk", "hedlandMarket"], ["dampierRail", "dampierMarket"], ["dampierRail", "oreProduction"]],
  queensland: ["bowen-basin", ["hayRail", "hayMarket"], ["abbotRail", "abbotMarket"], ["abbotJapan", "abbotIndia"]],
  odisha: ["paradip", ["paradipHandling", "paradipDirect"], ["paradipTuas", "odishaStore"], ["paradipRail", "paradipHandling"]],
};

function createApacPathsScenario(base) {
  const projects = {...base.projects};
  const regions = {...base.regions};
  const developmentPaths = {};
  for (const [side, [node, main, backup, protectedLimits]] of Object.entries(apacDevelopmentSites)) {
    const site = base.nodes[node].label;
    const direct = `${side}-main-yard`;
    const reserve = `${side}-backup-yard`;
    const hub = `${side}-main-hub`;
    const continuity = `${side}-continuity-hub`;
    const named = ([zh, en]) => [`${site[0]} · ${zh}`, `${site[1]} · ${en}`];
    projects[direct] = {
      node, plot: "development-yard", cost: 27, years: 1, upkeep: 2, available: 1,
      label: named(["主通道堆场", "Main corridor yard"]),
      detail: ["把开发用地给主通道集货和周转。堆场投运后可扩建主通道枢纽。",
        "Commit the development site to consolidation on the main corridor. The operating yard unlocks the main corridor hub."],
      limits: {[main[0]]: 3, [main[1]]: 1},
    };
    projects[reserve] = {
      node, plot: "development-yard", cost: 32, years: 1, upkeep: 3, available: 1,
      label: named(["备用通道堆场", "Reserve corridor yard"]),
      detail: ["为替代运输或本地供给设专用用地。堆场投运后可建设应急调度枢纽。",
        "Dedicate the site to alternate shipping or local supply. The operating yard unlocks the continuity hub."],
      limits: {[backup[0]]: 3, [backup[1]]: 1},
    };
    projects[hub] = {
      node, plot: "development-hub", requiresProject: direct, cost: 62, years: 2, upkeep: 5, available: 9,
      label: named(["主通道枢纽", "Main corridor hub"]),
      detail: ["沿一期用地扩建主通道枢纽，同时扩大两个相连环节的常年运力。",
        "Extend the first-phase yard into a hub. Add year-round capacity at two linked stages of the main corridor."],
      limits: {[main[0]]: 5, [main[1]]: 3},
    };
    projects[continuity] = {
      node, plot: "development-hub", requiresProject: reserve, cost: 53, years: 2, upkeep: 5, available: 9,
      label: named(["应急调度枢纽", "Continuity hub"]),
      detail: ["扩大备用运力。遇到减容事件时，备用设备和调度为列出的环节抵消部分损失。",
        "Expand reserve capacity. During disruptions, backup equipment and scheduling offset part of the loss at the listed links."],
      limits: {[backup[0]]: 3, [backup[1]]: 3},
      relief: {[protectedLimits[0]]: 4, [protectedLimits[1]]: 4},
    };
    regions[side] = {...regions[side], first: [direct, reserve]};
    developmentPaths[side] = [
      {id: "throughput", label: ["扩大主通道", "Expand the main corridor"], projects: [direct, hub]},
      {id: "continuity", label: ["保留备用通道", "Build alternate capacity"], projects: [reserve, continuity]},
    ];
  }
  const scenario = {...base,
    id: "apac-paths", version: "apac-paths-2024-25-v1", rulesetVersion: "corridor-v17",
    title: ["亚太联运 · 发展路线", "Asia–Pacific Trade · Development Paths"],
    shortTitle: ["发展路线", "Development Paths"],
    context: ["20 个地区各有两条发展路线，共用一处开发用地。选择主通道或备用通道，等一期投运后再扩建。二期将改变常年运力或减容年份的交付。工程及回报均为游戏模拟。",
      "Each of the 20 regions has two development paths sharing one site. Choose the main or reserve corridor, then expand after the first phase opens. Phase two changes normal capacity or deliveries during disruptions. Projects and returns are simulated."],
    projects, regions, developmentPaths,
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
