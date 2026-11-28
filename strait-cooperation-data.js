function createStraitCooperationScenario(base) {
  const joint = (partners, node, available, years, capital, shares, gains, label, detail, source) =>
    ({partners, node, available, years, capital, shares, gains, label, detail, source,
      upkeep: Object.fromEntries(partners.map((side) => [side, 1]))});
  const cooperation = {
    horizon: 4,
    projects: {
      "cross-border-hub": joint(["johor", "singapore"], "jb-sentral", 1, 2, 30, [6, 15, 24],
        {land: 6, johorIntake: 3, tuas: 2}, ["新柔集疏运共建", "Singapore–Johor freight upgrade"],
        ["在新山改进到厂验收和跨境集疏运，并扩大大士港处理能力。", "Expand factory intake and cross-border freight at Johor Bahru, with additional handling at Tuas."], "jssez"),
      "singapore-batam-feeder": joint(["singapore", "batam"], "batu-ampar", 2, 2, 24, [4, 12, 20],
        {batamFeeder: 4, batuAmpar: 4, tuas: 2}, ["新加坡—巴淡支线共建", "Singapore–Batam feeder upgrade"],
        ["两端港口增加装卸能力，支线可承运更多部件和成品。", "Expand both terminals and carry more components and finished goods on the feeder."], "batamInfrastructure"),
      "johor-batam-berths": joint(["johor", "batam"], "ptp", 3, 1, 20, [4, 10, 16],
        {batamJohor: 3, batuAmpar: 2, ptp: 3}, ["柔佛—巴淡部件码头共建", "Johor–Batam component berths"],
        ["两端码头与支线一起扩容。泊位同时服务部件和成品。", "Expand the feeder and both terminals. The berths serve both components and finished goods."], "batamInfrastructure"),
      "qinzhou-rail-sea": joint(["sichuan", "singapore"], "qinzhou", 2, 2, 32, [6, 16, 26],
        {rail: 5, beibu: 4, tuas: 3}, ["成都—钦州铁海共建", "Chengdu–Qinzhou intermodal upgrade"],
        ["给班列、南向海运和大士装卸同时扩容。四川部件与成品共用这些运力。", "Expand rail, southbound sailings and Tuas handling. Sichuan components and exports share capacity."], "qinzhouSea"),
      "klang-batam-feeder": joint(["selangor", "batam"], "klang", 1, 2, 24, [4, 12, 20],
        {klang: 3, klangBatam: 4, batuAmpar: 2, batamIntake: 2}, ["巴生—巴淡仓配共建", "Port Klang–Batam distribution upgrade"],
        ["扩建巴生港支线和巴淡到厂能力，船舶与装卸也服务其他货主。", "Expand the Port Klang feeder and Batam intake. Other shippers also use the added handling capacity."], "klangStat"),
    },
  };
  const scenario = {
    ...base,
    id: "strait-cooperation", title: ["海峡共建", "Building the Strait Together"], version: "strait-cooperation-2025-v1",
    rulesetVersion: "corridor-v7", cooperation,
    sources: {...base.sources, batamInfrastructure: [["巴淡管理局 · 巴图安帕港基础设施", "BP Batam · Batu Ampar infrastructure"],
      "https://bpbatam.go.id/about-batam/batam-infrastructure/"]},
    strategy: {...base.strategy, phases: [
      {from: 1, label: ["建立供货", "Secure supply"], summary: ["安排部件、发展本地产业，也可以找地区伙伴共建运力。", "Secure components, develop local industry or build capacity with a regional partner."]},
      ...base.strategy.phases.slice(1),
    ]},
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
