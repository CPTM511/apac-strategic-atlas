const apacContractResponseRules = "apac-contract-responses-v1";

function createApacContractResponseScenario(base) {
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v9", rulesetVersion: "corridor-v29",
    hazardRules: base.saveRevisions.at(-1).hazardRules, contractResponseRules: apacContractResponseRules};
  const renewal = {...revision, scenarioVersion: "apac-strait-links-2024-25-v10", rulesetVersion: "corridor-v30",
    type: "renew-supply", offers: ["jiangsu-johor-qualification"]};
  const scenario = {...base, version: renewal.scenarioVersion, rulesetVersion: renewal.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision, renewal], contractResponses: {id: apacContractResponseRules, firstYear: 4}};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacMarketScenario(base) {
  const scenario = {
    ...base,
    id: "apac-market", version: "apac-market-2024-25-v1", rulesetVersion: "corridor-v18",
    title: ["亚太联运 · 市场周期", "Asia–Pacific Trade · Market Cycles"],
    shortTitle: ["市场周期", "Market Cycles"],
    context: [
      "三个市场周期改变订单走向和可用运力。开局即可查看各期安排。比较扩建与备用路线，再决定何时投入。订单、运力和回报均为游戏模拟。",
      "Three market cycles shift orders and available capacity. See the schedule from the start, then compare expansion and reserve routes before committing funds. Orders, capacity and returns are simulated.",
    ],
    marketCycles: {
      starts: [1, 9, 17],
      conditions: [
        {
          id: "north-rail", label: ["北线铁路旺季", "Northern rail boom"], focus: "world-inland",
          description: ["中亚和中国北方铁路货量走高，霍尔果斯的过境货位更紧。多斯特克承担分流。",
            "Central Asian and northern Chinese rail orders rise. Khorgos has fewer crossing slots, so Dostyk can take diverted trains."],
          orders: {kazakhstan: 4, xinjiang: 2, heilongjiang: 2, jiangsu: 2, selangor: -2},
          limits: {khorgos: -3},
        },
        {
          id: "overland-diversion", label: ["中亚南线分流", "Southern rail diversion"], focus: "world-inland",
          description: ["中亚发运订单依然较多。多斯特克压缩过境货位，霍尔果斯可以承接更多发运。",
            "Central Asian orders stay high. With fewer slots at Dostyk, Khorgos can take more dispatches."],
          orders: {kazakhstan: 4, xinjiang: 3, jiangsu: 1, primorye: -2},
          limits: {dostyk: -3},
        },
        {
          id: "strait-demand", label: ["马六甲制造旺季", "Malacca manufacturing boom"], focus: "world-strait",
          description: ["柔佛、巴淡和巴生谷订单增加，经海峡接驳的舱位更紧。",
            "Orders rise in Johor, Batam and the Klang Valley. Connecting vessels have fewer slots through the strait."],
          orders: {sichuan: 2, johor: 3, batam: 2, selangor: 3, laos: 2, thailand: 2, kyushu: -2, kazakhstan: -1},
          limits: {pacificStrait: -2, land: -1},
        },
        {
          id: "electronics-rebound", label: ["东亚电子订单回升", "East Asian electronics rebound"], focus: "world-east",
          description: ["九州设备、台湾封装芯片和海防电子成品订单增加，海防的来料换装货位收紧。",
            "Orders rise for Kyushu equipment, Taiwan-packaged chips and Hai Phong finished electronics. Hai Phong has fewer slots to receive inputs."],
          orders: {kyushu: 3, taiwan: 3, haiphong: 4, jiangsu: 2, busan: 1, johor: -2},
          limits: {haiPhongIntake: -2, japanTaiwan: -1},
        },
        {
          id: "metals-demand", label: ["原料与钢材需求上行", "Metals demand surge"], focus: "world-australia",
          description: ["澳洲原料和九州、奥迪沙钢材订单增加。黑德兰和帕拉迪普的货位承压。",
            "Orders rise for Australian raw materials and steel from Kyushu and Odisha. Fewer slots are available at Port Hedland and on the Paradip–Tuas service."],
          orders: {pilbara: 3, queensland: 3, "kyushu-steel": 3, "odisha-steel": 4, haiphong: -2, batam: -1},
          limits: {hedlandBulk: -2, paradipTuas: -1},
        },
      ],
    },
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
