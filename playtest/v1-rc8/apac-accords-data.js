function createApacAccordsScenario(base) {
  const scenario = {...base,
    id: "apac-accords", version: "apac-accords-2024-25-v1", rulesetVersion: "corridor-v16",
    title: ["亚太联运 · 合作谈判", "Asia–Pacific Trade · Regional Negotiation"],
    shortTitle: ["合作谈判", "Regional Negotiation"],
    context: ["地区评审会带来本年有效的共建邀约。可接受原条件或调整出资。对方会比较其他项目的预期回报，并在结算时决定签约。运量和报价是游戏参数。",
      "Regional reviews can bring a joint investment offer for the current year. Accept the opening terms or change the funding split. The partner weighs its other opportunity before signing at settlement. Freight and quotes are game values."],
    cooperation: {...base.cooperation, regionalOffers: true},
  };
  freezeScenarioInputs(scenario);
  return scenario;
}
