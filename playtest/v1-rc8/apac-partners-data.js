function createApacPartnersScenario(base) {
  const scenario = {...base,
    id: "apac-partners", version: "apac-partners-2024-25-v1", rulesetVersion: "corridor-v15",
    title: ["亚太联运 · 区域竞合", "Asia–Pacific Trade · Regional Competition"],
    shortTitle: ["区域竞合", "Regional Competition"],
    openingTheater: "world-strait",
    theaterMarkers: {
      "world-inland": {anchor: "xinjiang", label: ["中亚与西北", "Central Asia & Northwest"]},
      "world-northeast": {anchor: "heilongjiang", label: ["沿海与东北亚", "Coast & Northeast Asia"]},
      "world-strait": {anchor: "singapore", label: ["四川与马六甲", "Sichuan & Malacca"]},
      "world-east": {anchor: "taiwan", label: ["东亚电子", "East Asian electronics"]},
      "world-mekong": {anchor: "thailand", label: ["湄公河", "Mekong"]},
      "world-australia": {anchor: "pilbara", label: ["澳洲原料港", "Australian ports"]},
      "world-india": {anchor: "odisha", label: ["奥迪沙", "Odisha"]},
    },
    context: ["其他地区也会出资共建。合作方按预期收益分担成本，工程投运后可能改变港口分流和你所在地区的收入。年度订单和报价用于模拟。",
      "Other regions can fund projects together. They share costs according to expected returns. The new capacity can redirect freight and change your region’s income. Annual demand and prices are game values."],
    cooperation: {...base.cooperation, regionalReview: {first: 2, interval: 3}},
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
