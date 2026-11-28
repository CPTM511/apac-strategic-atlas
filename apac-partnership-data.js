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

function createApacConnectionsScenario(base) {
  const project = "johor-batam-export-link";
  const expansion = "johor-batam-feeder-expansion";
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
  ];
  const {scenarioVersion: version, rulesetVersion} = saveRevisions.at(-1);
  const scenario = {...base,
    id: "apac-strait-links", version, rulesetVersion, saveRevisions,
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
      connections: {[project]: {limit, routes: ["johor-batu-export", "batam-ptp-export"], expansion}},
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
      },
    },
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
