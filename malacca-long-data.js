function createMalaccaLongScenario(pressure) {
  const base = malaccaNetworkScenario;
  const roles = {
    sichuan: {node: "qingbaijiang", measure: "sichuan", primary: "rail", backup: "beibu", digitalRate: "rail-cost",
      relief: ["rail", "beibu"], preferred: "reserve", tradeTarget: pressure ? 39 : 37, reserveTarget: 7},
    singapore: {node: "tuas", measure: null, primary: "tuas", backup: "tuas", digitalRate: "border-cost",
      relief: ["tuas"], preferred: "trade", tradeTarget: pressure ? 58 : 55, reserveTarget: 11},
    johor: {node: "jb-sentral", measure: "johor", primary: "land", backup: "ptp", digitalRate: "peninsula-cost",
      relief: ["land", "production", "peninsula"], preferred: "reserve", tradeTarget: 42, reserveTarget: 8},
    batam: {node: "batu-ampar", measure: "batam", primary: "batuAmpar", backup: "batamDirect", digitalRate: "feeder-cost",
      relief: ["batuAmpar", "batamFeeder"], preferred: "reserve", tradeTarget: pressure ? 44 : 40, reserveTarget: 7},
    selangor: {node: "klang", measure: "selangor", primary: "klang", backup: "selangorSupply", digitalRate: "klang-local-cost",
      relief: ["klang", "selangorSupply"], preferred: "trade", tradeTarget: 32, reserveTarget: 6},
  };
  const round = (label, numbers, limits) => {
    const [sichuan, johor, batam, selangor] = numbers;
    return {label, orders: {sichuan, johor, batam, selangor}, ...(limits ? {limits} : {})};
  };
  const openingEvents = base.events.map((event, index) => index === 11
    ? {...event, label: ["基础订单调整", "Baseline orders adjust"]} : event);
  const events = [...openingEvents,
    round(["制造订单扩张", "Manufacturing orders expand"], [10, 13, 10, 8]),
    round(["区域航线重新排期", "Regional sailings rescheduled"], [10, 12, 11, 9], {beibu: -3, batamFeeder: -2}),
    round(["直航需求增加", "Direct sailing demand rises"], [10, 13, 12, 9]),
    round(["北向陆运施工", "Northbound road works"], [11, 13, 11, 8], {peninsula: -3, land: -3}),
    round(["联运互认研究开放", "Interoperability research opens"], [11, 15, 12, 9]),
    round(["三条干线进入旺季", "Peak demand on three corridors"], [12, 14, 12, 10]),
    round(["海峡码头轮修", "Strait terminal maintenance"], [11, 14, 11, 9], {tuas: -4, ptp: -2}),
    round(["铁路与支线减容", "Rail and feeder disruption"], [12, 14, 12, 10], {rail: -5, batamFeeder: -4, klang: -3}),
    round(["区域订单集中出货", "Regional export peak"], [11, 14, 11, 9]),
    round(["港口作业中断", "Port handling disruption"], [12, 14, 12, 10], {tuas: -7, batuAmpar: -5, klang: -5}),
    round(["铁路与陆路进入检修季", "Rail and road maintenance"], [11, 14, 12, 9], {rail: -5, land: -5, production: -3, batamFeeder: -4}),
    round(["长期合同收官", "Final year of long-term contracts"], [11, 14, 12, 9]),
  ].map((event, index) => {
    if (!pressure || index < 8) return event;
    const orders = {...event.orders, sichuan: event.orders.sichuan + 2, batam: event.orders.batam + 2,
      johor: Math.max(0, event.orders.johor - 1)};
    const limits = event.limits && {...event.limits};
    if (limits) {
      for (const id of ["rail", "tuas", "batamFeeder", "batuAmpar", "klang"]) {
        if (limits[id] < 0) limits[id] -= 1;
      }
    }
    return {...event, orders, ...(limits ? {limits} : {})};
  });

  const projects = {...base.projects};
  for (const [owner, role] of Object.entries(roles)) {
    const primary = base.limits[role.primary];
    const backup = base.limits[role.backup];
    projects[owner + "-capacity-renewal"] = {node: role.node, plot: "renewal", available: 10, cost: 32, years: 2, upkeep: 2,
      label: ["续建能力升级", "Capacity renewal"],
      detail: [`${primary[0]}每年增加 3 批。`, `Add 3 lots a year to ${primary[1]}.`], limits: {[role.primary]: 3}};
    projects[owner + "-backup-terminal"] = {node: role.node, plot: "reserve-capacity", available: 17, cost: 29, years: 1, upkeep: 2,
      label: ["增设备用能力", "Reserve capacity expansion"],
      detail: [`${backup[0]}每年增加 2 批。`, `Add 2 lots a year to ${backup[1]}.`], limits: {[role.backup]: 2}};
  }
  projects["batam-logistics-park"] = {node: "batam-industry", plot: "distribution", available: 15, cost: 32, years: 2, upkeep: 2,
    label: ["产业区物流扩建", "Industrial logistics expansion"],
    detail: ["巴淡岛每年最多多供应 3 批，额外订单仍要有出海运力。", "Supply 3 more lots a year from Batam, subject to outbound capacity."],
    limits: {batamSupply: 3}};
  projects["tuas-connecting-sailings"] = {node: "tuas", plot: "line-service", available: 15, cost: 31, years: 2, upkeep: 2,
    label: ["干支线联营", "Coordinated mainline and feeder services"],
    detail: ["经大士港的四川货每批物流最多省 3 点，巴淡货每批最多省 1 点。", "Cut freight costs via Tuas by up to 3 points a lot for Sichuan and 1 for Batam."],
    rates: {"sea-cost": -2, "sichuan-tuas-fee": -1, "batam-tuas-fee": -1}};

  const scenario = {
    ...base,
    id: pressure ? "malacca-long-pressure" : "malacca-long",
    title: pressure ? ["马六甲长局 · 运力压力", "Malacca Long Campaign · Capacity Pressure"]
      : ["马六甲长局", "Malacca Long Campaign"],
    version: pressure ? "malacca-long-pressure-v1" : "malacca-long-v1",
    rulesetVersion: "corridor-v4",
    years: 24, projects, events,
    goals: {fromYear: 21, deliveryPercent: pressure ? 77 : 78},
    strategy: {
      phases: [
        {from: 1, label: ["基础设施", "Infrastructure"], summary: ["建设铁路、工厂或码头，为后续订单建立运力。", "Build rail, factories and ports for later demand."]},
        {from: 9, label: ["产业升级", "Industrial upgrading"], summary: ["研究电子单证，再选周转效率或供应韧性。年度政策可以临时补足运力。", "Research digital documents, then specialize in throughput or resilience. Annual policies can relieve capacity constraints."]},
        {from: 17, label: ["区域竞争", "Regional competition"], summary: ["选择扩建、备用能力或两年协议，并应对最后几个关键年份。", "Build extra capacity, prepare a reserve or negotiate a two-year agreement before the final years."]},
      ],
      roles, checkYears: [20, 22, 23],
      technologies: {
        clearance: {opens: 9, years: 2, cost: 20, label: ["电子运输单证", "Electronic shipping documents"],
          detail: ["投用后降低本地区一项运输费率，并开放两条专业化方向。", "Once ready, cuts one regional freight rate and unlocks both specializations."]},
        trade: {opens: 12, years: 2, cost: 29, requires: ["clearance"], specialization: true,
          label: ["自动化周转", "Automated handling"], detail: ["本地区主要通道每年多处理 3 批货。用于贸易结局。", "Add 3 lots of capacity to the primary corridor. Required for the trade outcome."]},
        reserve: {opens: 12, years: 2, cost: 26, requires: ["clearance"], specialization: true,
          label: ["备用运力调度", "Reserve capacity scheduling"], detail: ["备用通道增加 2 批，并缓解关联路段每年最多 3 批减容。用于韧性结局。", "Add 2 backup lots and absorb up to 3 lots of disruption on each covered leg. Required for the resilience outcome."]},
        recognition: {opens: 17, years: 1, cost: 32, requires: ["clearance"], label: ["联运单证互认", "Interoperable shipping records"],
          detail: ["研究完成后的下一年可发起连续两年运力预约。", "From the following year, enables offers for two consecutive years of capacity."]},
      },
      policies: {
        "joint-scheduling": {opens: 9, cost: 5, label: ["联合排期", "Coordinated scheduling"],
          detail: ["仅本年生效。主要通道增加 2 批运力。", "This year only. Add 2 lots to your primary corridor."]},
        "emergency-routing": {opens: 13, cost: 5, label: ["应急调度", "Emergency routing"],
          detail: ["仅本年生效。关联路段各缓解最多 3 批减容。", "This year only. Recover up to 3 lost lots on each covered leg."]},
      },
    },
    sources: {...base.sources,
      portDigital: [["新加坡 MPA · 2024 年报告，港口数字化与跨境协同", "Singapore MPA · 2024 report on port digitalisation and cross-border coordination"],
        "https://www.mpa.gov.sg/docs/mpalibraries/circulars-and-notices/mpa-sr-2024.pdf?sfvrsn=7d7e7a1a_1"],
    },
  };
  freezeScenarioInputs(scenario);
  return scenario;
}

const malaccaLongScenario = createMalaccaLongScenario(false);
const malaccaLongPressureScenario = createMalaccaLongScenario(true);
