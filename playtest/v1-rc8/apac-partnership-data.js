function createApacPartnershipScenario(base) {
  const scenario = {...base,
    id: "apac-partnership", version: "apac-partnership-2024-25-v1", rulesetVersion: "corridor-v19",
    branchSaves: true,
    title: ["亚太联运 · 长期协作", "Asia–Pacific Trade · Long-term Cooperation"],
    shortTitle: ["长期协作", "Long-term Cooperation"],
    context: ["兑现运力预约和一起改善交付，可以在以后争取共建时增加优势。各地区都根据近期的实际履约比较合作方案。订单、预算和共建判断采用游戏规则。",
      "Fulfilled bookings and joint projects that improve deliveries can help win later partnerships. All regions weigh recent performance when choosing partners. Orders, budgets and joint decisions are simulated."],
    cooperation: {...base.cooperation, trackRecord: {window: 5, perYear: 3, cap: 9, termYears: 2}},
  };
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacContractsScenario(base) {
  const scenario = {...base,
    id: "apac-contracts", version: "apac-contracts-2024-25-v1", rulesetVersion: "corridor-v20",
    title: ["亚太联运 · 订单竞争", "Asia–Pacific Trade · Competing for Orders"],
    shortTitle: ["订单竞争", "Competing for Orders"],
    context: [
      "钢材和工业电气设备每两年评审一次订单。按上两年累计交付率判断，领先至少 10 个百分点可从同一市场争取每年最多 2 批订单。订单、履约和收益采用游戏规则。",
      "Buyers review steel and industrial equipment orders every two years. A lead of at least 10 percentage points in fulfilment over the prior two years can win up to two orders per year from the other supplier. Orders, fulfilment and earnings are simulated.",
    ],
    contractMarkets: {
      interval: 2,
      lead: 10,
      groups: {
        steel: {label: ["成品钢材", "Finished steel"], cargos: ["kyushu-steel", "odisha-steel"], maxTransfer: 2},
        equipment: {label: ["工业电气设备", "Industrial electrical equipment"], cargos: ["johor", "batam"], maxTransfer: 2},
      },
    },
  };
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacFeederOperationsScenario(base) {
  const id = "johor-batam-export-link";
  const revision = {...base.saveRevisions.at(-1), scenarioVersion: "apac-strait-links-2024-25-v21", rulesetVersion: "corridor-v41",
    type: "pause-feeder", offers: [id]};
  const {cooperation} = base;
  const connections = {...cooperation.connections,
    [id]: {...cooperation.connections[id], pauseFees: [0, 2, 3, 4, 5, 8]},
  };
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], cooperation: {...cooperation, connections}};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacConnectionsScenario(base) {
  const project = "johor-batam-export-link";
  const expansion = "johor-batam-feeder-expansion";
  const qualification = "jiangsu-johor-qualification";
  const limit = "johorBatamExport";
  const service = "batu-ptp-export";
  const reverse = "ptp-batu-export";
  const {via} = base.edges["batu-ptp"];
  const priorityOffer = (buyer, seller, route) =>
    ({buyer, seller, route, connection: project, opens: 1, lots: [2, 3], fees: [1, 2, 3, 4, 6]});
  const priorityBookings = {
    "johor-batu-priority": priorityOffer("johor", "batam", "johor-batu-export"),
    "batam-ptp-priority": priorityOffer("batam", "johor", "batam-ptp-export"),
  };
  const saveRevisions = [
    {scenarioVersion: "apac-strait-links-2024-25-v1", rulesetVersion: "corridor-v21"},
    {scenarioVersion: "apac-strait-links-2024-25-v2", rulesetVersion: "corridor-v22",
      type: "request", offers: Object.keys(priorityBookings)},
    {scenarioVersion: "apac-strait-links-2024-25-v3", rulesetVersion: "corridor-v23",
      type: "co-invest", offers: [expansion]},
    {scenarioVersion: "apac-strait-links-2024-25-v4", rulesetVersion: "corridor-v24", type: "order", field: "followup"},
    {scenarioVersion: "apac-strait-links-2024-25-v5", rulesetVersion: "corridor-v25", type: "co-invest", offers: [qualification]},
  ];
  const {scenarioVersion: version, rulesetVersion} = saveRevisions.at(-1);
  const scenario = {...base,
    id: "apac-strait-links", version, rulesetVersion, saveRevisions,
    strategy: {...base.strategy, tradePreparation: true},
    title: ["亚太主战役 · 海峡新航线", "Asia–Pacific Campaign · New Strait Routes"],
    shortTitle: ["亚太主战役", "Asia–Pacific Campaign"],
    context: ["柔佛与巴淡可以共建成品出口支线，让货物经对方港口出海。新支线是游戏方案；两地共用运力，并按实际转运结算费用。获批前无运力。",
      "Johor and Batam can co-fund a feeder so finished goods can ship through either port. The new link is a scenario proposal. It shares capacity in both directions and charges for actual transfers after opening."],
    sources: {...base.sources,
      pelepasTerminal: [["丹戎帕拉帕斯港 · 港口概况", "Port of Tanjung Pelepas · Terminal overview"],
        "https://www.ptp.com.my/about-us/about-ptp"],
    },
    limits: {...base.limits, [limit]: ["柔佛—巴淡双向出口舱位", "Johor–Batam shared export slots"]},
    openings: Object.fromEntries(Object.entries(base.openings).map(([side, opening]) => [side, {...opening, [limit]: 0}])),
    edges: {...base.edges,
      [service]: {from: "batu-ampar", to: "ptp", limit, via},
      [reverse]: {from: "ptp", to: "batu-ampar", limit, additionalLimits: ["batuAmpar"], via: [...via].reverse()},
    },
    rates: {...base.rates,
      "strait-export-sailing": {points: 1},
      "strait-receiving-batam": {points: 2, recipient: "batam"},
      "strait-receiving-johor": {points: 2, recipient: "johor"},
    },
    routes: {...base.routes,
      "johor-batu-export": {...base.routes["via-ptp"],
        label: ["柔佛经巴图安帕港出海", "Johor via Batu Ampar"], source: "batamInfrastructure",
        path: ["ptp-road", reverse, "batam-ocean"], rates: ["strait-export-sailing", "strait-receiving-batam"]},
      "batam-ptp-export": {...base.routes["batam-direct"],
        label: ["巴淡经丹戎帕拉帕斯港出海", "Batam via Tanjung Pelepas"], source: "pelepasTerminal",
        path: ["batam-haul", service, "ptp-sea"], rates: ["strait-export-sailing", "strait-receiving-johor"]},
    },
    agreements: {...base.agreements, ...priorityBookings},
    cooperation: {...base.cooperation,
      connections: {[project]: {limit, routes: ["johor-batu-export", "batam-ptp-export"], expansion, gateway: "tuas"}},
      projects: {...base.cooperation.projects,
        [project]: {
          partners: ["johor", "batam"], node: "ptp", available: 1, years: 1, capital: 20, shares: [4, 10, 16],
          upkeep: {johor: 1, batam: 1}, gains: {[limit]: 4}, source: "pelepasTerminal",
          label: ["柔佛—巴淡出口支线", "Johor–Batam export feeder"],
          detail: ["游戏方案。两港合开专用成品接驳，每年双向共用 4 批。接收港提供处理和出海舱位。每批联运费 3 点，其中 2 点付给接收港。",
            "Scenario proposal. Open a dedicated feeder with four shared lots a year. The receiving port provides handling and onward sailing. The bundled fee is three points per lot, including two for the receiving port."],
        },
        [expansion]: {
          partners: ["johor", "batam"], node: "ptp", available: 1, years: 1, capital: 14, shares: [4, 7, 10],
          upkeep: {johor: 1, batam: 1}, gains: {[limit]: 2, ptp: 1, batuAmpar: 1}, source: "pelepasTerminal",
          requires: project, proposalOnly: true,
          label: ["柔佛—巴淡支线扩容", "Johor–Batam feeder expansion"],
          detail: ["游戏方案。现有支线运营后，双方可增加 2 批共用舱位，并在两港各扩充 1 批处理能力。",
            "Scenario proposal. Once the feeder operates, both ports can add two shared slots and one handling lot at each port."],
        },
        [qualification]: {
          partners: ["jiangsu", "johor"], node: "lianyungang", available: 2, years: 1, capital: 10, shares: [2, 4, 6, 8],
          upkeep: {jiangsu: 1, johor: 1}, gains: {}, source: "jiangsuIndustry", proposalOnly: true,
          label: ["江苏—柔佛部件供货协议", "Jiangsu–Johor qualified supply"],
          detail: ["游戏方案。两地共同验证江苏部件，用于柔佛工业控制设备的达标订单。外部市场只对实际交付的合格批次支付溢价。部件沿现有线路运输，产成品仍占原有订单和运力。",
            "Scenario proposal. Qualify Jiangsu modules for Johor’s industrial controls. The external market pays a premium on certified lots delivered. Inputs use the existing network and finished goods use existing orders and capacity."],
          qualification: {product: "johor", supplier: "jiangsu-johor-modules", term: 3, lots: 1, premium: 10,
            marketLots: {"electronics-rebound": 3, "strait-demand": 2}, renewal: {capital: 6, shares: [1, 2, 3, 4, 5]}},
        },
      },
    },
  };
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacBookingAdjustmentScenario(base) {
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v15", rulesetVersion: "corridor-v35",
    hazardRules, contractResponseRules, stockRules, type: "adjust-booking", offers: Object.keys(base.agreements)};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], bookingAdjustments: true};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacCompetingSupplyScenario(base) {
  const id = "sichuan-johor-qualification";
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v16", rulesetVersion: "corridor-v36",
    hazardRules, contractResponseRules, stockRules, type: "co-invest", offers: [id]};
  const pilot = {
    partners: ["sichuan", "johor"], node: "qingbaijiang", available: 6, years: 2, capital: 10, shares: [1, 2, 3, 4, 6, 8, 9],
    upkeep: {sichuan: 1, johor: 1}, gains: {}, source: "westernLandSea", proposalOnly: true,
    label: ["四川—柔佛部件试供", "Sichuan–Johor pilot supply"],
    detail: ["模拟三年试供。青白江电子部件经钦州和新加坡到士乃，与四川原有货物共用铁路。新供应商需两年验证、筹备运输。柔佛同一时期只认证一家。",
      "A simulated three-year pilot. Modules travel from Qingbaijiang to Senai via Qinzhou and Singapore, sharing rail with Sichuan exports. A new supplier needs two years to qualify and prepare shipping. Johor qualifies one supplier at a time."],
    qualification: {product: "johor", supplier: "sichuan-johor-modules", term: 3, lots: 1, premium: 12,
      supplierExpansion: {projects: ["sichuan-backup-yard", "qingbaijiang-modules"], extraLots: 1}},
  };
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision],
    cooperation: {...base.cooperation, projects: {...base.cooperation.projects, [id]: pilot}}};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacDispatchScheduleScenario(base) {
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v17", rulesetVersion: "corridor-v37",
    hazardRules, contractResponseRules, stockRules, type: "schedule-dispatch", field: "schedule"};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision]};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacProjectOperationsScenario(base) {
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v18", rulesetVersion: "corridor-v38",
    hazardRules, contractResponseRules, stockRules, type: "project-operation", field: "choice"};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision]};
  freezeScenarioInputs(scenario);
  return scenario;
}
