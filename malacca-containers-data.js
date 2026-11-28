const malaccaContainersScenario = (() => {
  const formats = {
    breakbulk: {label: ["件杂货", "Breakbulk"], color: "#efc477"},
    container: {label: ["集装箱", "Containers"], color: "#8ed4fa"},
  };
  const regions = {
    singapore: {label: ["新加坡", "Singapore"], opening: 82, income: 5, overhead: 7, source: "mpa1972",
      intro: ["保住吉宝件杂货，或尽快把泊位转给丹戎巴葛的集装箱业务。", "Keep breakbulk capacity at Keppel or move berths into the container business at Tanjong Pagar."],
      first: ["sg-convert", "sg-breakbulk-maintain", "sg-marshalling"],
      fact: ["1972 年，丹戎巴葛的东泻湖码头迎来首艘集装箱船 M.V. Nihon。", "East Lagoon Terminal at Tanjong Pagar received its first container ship, M.V. Nihon, in 1972."]},
    selangor: {label: ["雪兰莪", "Selangor"], opening: 76, income: 4, overhead: 6, source: "portKlang",
      intro: ["先用件杂货维持现金流，同时为巴生港的全箱船业务留好扩建空间。", "Keep breakbulk income coming in while preparing Port Klang for fully cellular container ships."],
      first: ["klang-sort", "klang-breakbulk-maintain"],
      fact: ["巴生港集装箱码头于 1972 年 11 月宣布启用，1973 年 8 月迎来首艘全箱船 M.V. Tokyo Bay。", "Port Klang opened its container terminal in November 1972 and received its first fully cellular ship, M.V. Tokyo Bay, in August 1973."]},
    johor: {label: ["柔佛", "Johor"], opening: 78, income: 4, overhead: 6, source: "johor1977",
      intro: ["早期经长堤或北运借港出海。巴西古当开港后，可以把货运转回本地。", "Use the Causeway or haul north to reach ports. Bring freight home once Pasir Gudang opens."],
      first: ["jb-transfer", "jb-north-haul"],
      fact: ["柔佛港位于巴西古当，1977 年开始运营。", "Johor Port at Pasir Gudang began operating in 1977."]},
  };
  const limits = {
    sgSupply: ["新加坡腹地集货", "Singapore freight supply"], sgBreakbulk: ["吉宝件杂货泊位", "Keppel breakbulk berths"],
    sgBox: ["丹戎巴葛装卸", "Tanjong Pagar handling"],
    klangSupply: ["巴生谷集货", "Klang Valley freight supply"], klangBreakbulk: ["巴生港件杂货泊位", "Port Klang breakbulk berths"],
    klangBox: ["巴生港集装箱装卸", "Port Klang container handling"],
    johorSupply: ["柔佛腹地集货", "Johor freight supply"], causeway: ["新柔长堤转运", "Johor–Singapore Causeway transfer"],
    northHaul: ["半岛北向集疏运", "Northbound peninsula haulage"], johorBerth: ["柔佛港共同泊位", "Shared Johor Port berths"],
    johorBreakbulk: ["柔佛港件杂货装卸", "Johor Port breakbulk handling"], johorBox: ["柔佛港集装箱装卸", "Johor Port container handling"],
    johorYard: ["柔佛港集装箱堆场", "Johor Port container yard"],
  };
  const opening = {
    sgSupply: 14, sgBreakbulk: 11, sgBox: 0, klangSupply: 13, klangBreakbulk: 11,
    klangBox: 0, johorSupply: 13, causeway: 7, northHaul: 6, johorBerth: 0,
    johorBreakbulk: 0, johorBox: 0, johorYard: 0,
  };
  const nodes = {
    "sg-hinterland": {owner: "singapore", type: "industry", point: [103.762, 1.365], minZoom: 9.1, limit: "sgSupply", source: "mpa1972",
      label: ["新加坡集货区", "Singapore freight district"],
      note: ["点位代表港口腹地，集货量使用游戏批次。", "This marker represents the port hinterland. Supply is measured in game lots."]},
    "keppel-wharves": {owner: "singapore", type: "port", point: [103.812, 1.263], minZoom: 9.3, limit: "sgBreakbulk", source: "mpa1972",
      label: ["吉宝港区", "Keppel Harbour"],
      note: ["这里代表转型期继续承担件杂货的港区。改划泊位能提高集装箱能力，也会压缩原有件杂货容量。", "This marker represents the older breakbulk wharves. Reassigning berths increases container handling and reduces breakbulk capacity in the scenario."]},
    "tanjong-pagar": {owner: "singapore", type: "port", point: [103.850, 1.264], limit: "sgBox", source: "mpa1972",
      label: ["丹戎巴葛码头", "Tanjong Pagar Terminal"],
      note: ["1972 年，前身东泻湖码头迎来首艘集装箱船 M.V. Nihon。", "Its predecessor, East Lagoon Terminal, received its first container ship, M.V. Nihon, in 1972."]},
    "klang-hinterland": {owner: "selangor", type: "industry", point: [101.466, 3.053], minZoom: 8.7, limit: "klangSupply", source: "portKlang",
      label: ["巴生谷集货区", "Klang Valley freight district"],
      note: ["点位代表通往巴生港的集货腹地。", "This marker represents the freight hinterland serving Port Klang."]},
    "klang-wharves": {owner: "selangor", type: "port", point: [101.390, 2.998], limit: "klangBreakbulk", source: "portKlang",
      label: ["巴生港件杂货码头", "Port Klang breakbulk wharves"],
      note: ["这里代表巴生港在引进集装箱前已经营运的通用泊位。", "This marker represents the general cargo berths that were operating before the container transition."]},
    "klang-box": {owner: "selangor", type: "port", point: [101.360, 3.098], limit: "klangBox", source: "portKlang", opens: 2,
      label: ["巴生港集装箱码头", "Port Klang container terminal"],
      note: ["1972 年码头宣布启用。剧本从 1973 年首艘全箱船到港起开放这条线路。", "The terminal opened in 1972. The scenario starts fully cellular service with the first such call in 1973."]},
    "jb-freight": {owner: "johor", type: "rail", point: [103.764, 1.470], minZoom: 8.7, limit: "causeway", source: "causeway1924",
      label: ["新山集货与长堤", "Johor Bahru and the Causeway"],
      note: ["新柔长堤于 1924 年正式启用。早期柔佛货可以经长堤转入新加坡，半岛北向线路也可通往巴生港。", "The Johor–Singapore Causeway officially opened in 1924. Early scenario freight can cross it into Singapore or go north to Port Klang."]},
    "pasir-gudang": {owner: "johor", type: "port", point: [103.893, 1.435], limit: "johorBerth", source: "johor1977", opens: 6,
      label: ["柔佛港 · 巴西古当", "Johor Port · Pasir Gudang"],
      note: ["柔佛港于 1977 年开始运营。游戏中的集装箱堆场由后续投资开放。", "Johor Port began operations in 1977. Later investment opens the container yard in the scenario."]},
    market: {owner: null},
  };
  const landNorth = [[103.25, 1.91], [102.71, 2.19], [102.39, 2.46], [101.94, 2.76], [101.51, 3.05]];
  const strait = [[103.767, 1.441], [103.791, 1.372], [103.810, 1.318]];
  const edges = {
    "sg-wharf-haul": {from: "sg-hinterland", to: "keppel-wharves", limit: "sgSupply"},
    "sg-box-haul": {from: "sg-hinterland", to: "tanjong-pagar", limit: "sgSupply", via: [[103.815, 1.319]]},
    "keppel-ocean": {from: "keppel-wharves", to: "market", limit: "sgBreakbulk", via: [[103.798, 1.234], [103.448, 1.180]]},
    "tanjong-ocean": {from: "tanjong-pagar", to: "market", limit: "sgBox", via: [[103.841, 1.212], [103.518, 1.153]]},
    "klang-wharf-haul": {from: "klang-hinterland", to: "klang-wharves", limit: "klangSupply"},
    "klang-box-haul": {from: "klang-hinterland", to: "klang-box", limit: "klangSupply"},
    "klang-wharf-ocean": {from: "klang-wharves", to: "market", limit: "klangBreakbulk", via: [[101.336, 2.931], [101.229, 2.864], [101.052, 2.608]]},
    "klang-box-ocean": {from: "klang-box", to: "market", limit: "klangBox", via: [[101.283, 3.145], [101.153, 3.035], [101.087, 2.725]]},
    "jb-keppel": {from: "jb-freight", to: "keppel-wharves", limit: "causeway", additionalLimits: ["johorSupply"], via: strait},
    "jb-tanjong": {from: "jb-freight", to: "tanjong-pagar", limit: "causeway", additionalLimits: ["johorSupply"], via: [...strait, [103.842, 1.302]]},
    "jb-klang-wharf": {from: "jb-freight", to: "klang-wharves", limit: "northHaul", additionalLimits: ["johorSupply"], via: landNorth},
    "jb-klang-box": {from: "jb-freight", to: "klang-box", limit: "northHaul", additionalLimits: ["johorSupply"], via: landNorth},
    "jb-gudang": {from: "jb-freight", to: "pasir-gudang", limit: "johorSupply", additionalLimits: ["johorBerth"], via: [[103.817, 1.489], [103.864, 1.464]]},
    "pg-wharf-ocean": {from: "pasir-gudang", to: "market", limit: "johorBreakbulk", via: [[103.919, 1.400], [104.004, 1.335], [104.259, 1.297]]},
    "pg-box-ocean": {from: "pasir-gudang", to: "market", limit: "johorBox", additionalLimits: ["johorYard"],
      via: [[103.932, 1.398], [104.025, 1.353], [104.259, 1.320]]},
  };
  const freight = {
    "singapore-breakbulk": {owner: "singapore", origin: "sg-hinterland", format: "breakbulk",
      label: ["新加坡件杂货", "Singapore breakbulk"], sale: 13, productionCost: 5},
    "singapore-box": {owner: "singapore", origin: "sg-hinterland", format: "container",
      label: ["新加坡集装箱", "Singapore containers"], sale: 16, productionCost: 6},
    "selangor-breakbulk": {owner: "selangor", origin: "klang-hinterland", format: "breakbulk",
      label: ["雪兰莪件杂货", "Selangor breakbulk"], sale: 13, productionCost: 5},
    "selangor-box": {owner: "selangor", origin: "klang-hinterland", format: "container",
      label: ["雪兰莪集装箱", "Selangor containers"], sale: 16, productionCost: 6},
    "johor-breakbulk": {owner: "johor", origin: "jb-freight", format: "breakbulk",
      label: ["柔佛件杂货", "Johor breakbulk"], sale: 14, productionCost: 4},
    "johor-box": {owner: "johor", origin: "jb-freight", format: "container",
      label: ["柔佛集装箱", "Johor containers"], sale: 17, productionCost: 6},
  };
  const route = (cargo, label, path, rates, source) => ({cargo, label, path, rates, source, color: formats[freight[cargo].format].color});
  const routes = {
    "sg-keppel": route("singapore-breakbulk", ["新加坡件杂货 · 吉宝", "Singapore breakbulk · Keppel"], ["sg-wharf-haul", "keppel-ocean"], ["sg-local", "breakbulk-sea"], "mpa1972"),
    "sg-tanjong": route("singapore-box", ["新加坡集装箱 · 丹戎巴葛", "Singapore containers · Tanjong Pagar"], ["sg-box-haul", "tanjong-ocean"], ["sg-local", "box-sea"], "mpa1972"),
    "selangor-wharves": route("selangor-breakbulk", ["雪兰莪件杂货 · 巴生港", "Selangor breakbulk · Port Klang"], ["klang-wharf-haul", "klang-wharf-ocean"],
      ["klang-local", "klang-breakbulk-haul", "breakbulk-sea"], "portKlang"),
    "selangor-box": route("selangor-box", ["雪兰莪集装箱 · 巴生港", "Selangor containers · Port Klang"], ["klang-box-haul", "klang-box-ocean"], ["klang-local", "box-sea"], "portKlang"),
    "johor-keppel": route("johor-breakbulk", ["柔佛件杂货 · 经吉宝", "Johor breakbulk · via Keppel"], ["jb-keppel", "keppel-ocean"], ["jb-crossing", "sg-handling", "breakbulk-sea"], "causeway1924"),
    "johor-tanjong": route("johor-box", ["柔佛集装箱 · 经丹戎巴葛", "Johor containers · via Tanjong Pagar"], ["jb-tanjong", "tanjong-ocean"], ["jb-crossing", "sg-handling", "box-sea"], "causeway1924"),
    "johor-north-wharf": route("johor-breakbulk", ["柔佛件杂货 · 北运经巴生港", "Johor breakbulk · north via Port Klang"], ["jb-klang-wharf", "klang-wharf-ocean"], ["north-cost", "klang-handling", "breakbulk-sea"], "portKlang"),
    "johor-north-box": route("johor-box", ["柔佛集装箱 · 北运经巴生港", "Johor containers · north via Port Klang"], ["jb-klang-box", "klang-box-ocean"], ["north-cost", "klang-handling", "box-sea"], "portKlang"),
    "johor-gudang-wharf": route("johor-breakbulk", ["柔佛件杂货 · 巴西古当直航", "Johor breakbulk · Pasir Gudang direct"], ["jb-gudang", "pg-wharf-ocean"], ["jb-local", "breakbulk-sea"], "johor1977"),
    "johor-gudang-box": route("johor-box", ["柔佛集装箱 · 巴西古当直航", "Johor containers · Pasir Gudang direct"], ["jb-gudang", "pg-box-ocean"], ["jb-local", "box-sea"], "johor1977"),
  };
  const rates = {
    "sg-local": {points: 2}, "klang-local": {points: 2}, "klang-breakbulk-haul": {points: 1}, "jb-local": {points: 2},
    "jb-crossing": {points: 3}, "north-cost": {points: 4}, "breakbulk-sea": {points: 3}, "box-sea": {points: 2},
    "sg-handling": {points: 2, recipient: "singapore"}, "klang-handling": {points: 2, recipient: "selangor"},
  };
  const project = (node, plot, available, cost, years, upkeep, label, detail, deltas, rateDeltas) =>
    ({node, plot, available, cost, years, upkeep, label, detail, limits: deltas, ...(rateDeltas ? {rates: rateDeltas} : {})});
  const projects = {
    "sg-convert": project("keppel-wharves", "berth-use", 1, 23, 1, 2, ["改划泊位给集装箱", "Reassign berths to containers"],
      ["丹戎巴葛每年多处理 5 批集装箱，吉宝少处理 4 批件杂货。与件杂货泊位整修二选一。", "Add 5 annual container lots at Tanjong Pagar and give up 4 at Keppel. Shares the site with the breakbulk refit."],
      {sgBox: 5, sgBreakbulk: -4}),
    "sg-breakbulk-maintain": project("keppel-wharves", "berth-use", 1, 18, 1, 1, ["保留并整修件杂货泊位", "Refit breakbulk berths"],
      ["吉宝每年多处理 3 批件杂货。与改划泊位二选一。", "Keppel handles 3 more breakbulk lots per year. Shares the site with berth reassignment."], {sgBreakbulk: 3}),
    "sg-marshalling": project("sg-hinterland", "consolidation", 1, 18, 1, 1, ["腹地集货场", "Hinterland consolidation yard"],
      ["两类货物合计每年多供应 5 批。", "Supply 5 more lots a year across both formats."], {sgSupply: 5}),
    "sg-yard": project("tanjong-pagar", "yard", 5, 27, 2, 2, ["扩大丹戎巴葛堆场", "Expand Tanjong Pagar yard"],
      ["集装箱每年多处理 5 批。", "Handle 5 more container lots per year."], {sgBox: 5}),
    "sg-quayside": project("tanjong-pagar", "quay", 11, 31, 2, 2, ["增设岸桥班次", "Add quay crane shifts"],
      ["集装箱每年多处理 4 批。", "Handle 4 more container lots per year."], {sgBox: 4}),
    "sg-warehouse": project("keppel-wharves", "warehouse", 13, 23, 2, 1, ["吉宝仓库和周转场", "Keppel sheds and staging"],
      ["件杂货每年多处理 3 批。", "Handle 3 more breakbulk lots per year."], {sgBreakbulk: 3}),
    "klang-sort": project("klang-hinterland", "consolidation", 1, 18, 1, 1, ["巴生谷集货场", "Klang Valley consolidation yard"],
      ["两类货物合计每年多供应 5 批，集货费每批少 1 点。", "Supply 5 more lots a year across both formats and save 1 haulage point per lot."],
      {klangSupply: 5}, {"klang-local": -1}),
    "klang-breakbulk-maintain": project("klang-wharves", "berth-use", 1, 17, 1, 1, ["整修件杂货泊位", "Refit general cargo berths"],
      ["每年多处理 3 批件杂货，件杂货集疏运每批少 1 点。与改划岸线二选一。", "Handle 3 more breakbulk lots a year and save 1 haulage point per local breakbulk lot. Shares the site with wharf reassignment."],
      {klangBreakbulk: 3}, {"klang-breakbulk-haul": -1}),
    "klang-convert": project("klang-wharves", "berth-use", 2, 23, 1, 2, ["改划岸线给集装箱", "Reassign wharf space to containers"],
      ["集装箱每年多处理 5 批，件杂货少处理 4 批。与件杂货泊位整修二选一。", "Add 5 annual container lots and give up 4 breakbulk lots. Shares the site with the breakbulk refit."],
      {klangBox: 5, klangBreakbulk: -4}),
    "klang-yard": project("klang-box", "yard", 5, 27, 2, 2, ["扩大巴生港集装箱堆场", "Expand Port Klang container yard"],
      ["集装箱每年多处理 5 批。", "Handle 5 more container lots per year."], {klangBox: 5}),
    "klang-quayside": project("klang-box", "quay", 11, 29, 2, 2, ["增设巴生港装卸班次", "Add Port Klang handling shifts"],
      ["集装箱每年多处理 4 批。", "Handle 4 more container lots per year."], {klangBox: 4}),
    "klang-warehouse": project("klang-wharves", "warehouse", 13, 21, 2, 1, ["更新件杂货货棚", "Renew breakbulk transit sheds"],
      ["件杂货每年多处理 3 批。", "Handle 3 more breakbulk lots per year."], {klangBreakbulk: 3}),
    "jb-transfer": project("jb-freight", "crossing", 1, 19, 1, 1, ["长堤两端集结场", "Causeway staging yards"],
      ["两类货物每年合计多转运 3 批。", "Transfer 3 more lots a year across both formats."], {causeway: 3}),
    "jb-north-haul": project("jb-freight", "north", 1, 20, 2, 1, ["增开半岛北运班次", "Extra northbound freight runs"],
      ["北运每年多载 3 批，每批费用降低 1 点。", "Haul 3 more lots north per year and save 1 point per lot."], {northHaul: 3}, {"north-cost": -1}),
    "jb-consolidation": project("jb-freight", "consolidation", 3, 22, 1, 1, ["新山腹地集货场", "Johor Bahru consolidation yard"],
      ["两类货物合计每年多供应 5 批。", "Supply 5 more lots a year across both formats."], {johorSupply: 5}),
    "pg-breakbulk": project("pasir-gudang", "general-quay", 6, 21, 1, 2, ["巴西古当增开通用泊位", "Add Pasir Gudang general berths"],
      ["件杂货装卸增加 3 批，两类货物共用泊位增加 2 批。", "Add 3 breakbulk handling lots and 2 shared berth lots."], {johorBreakbulk: 3, johorBerth: 2}),
    "pg-boxyard": project("pasir-gudang", "yard", 8, 28, 2, 2, ["建设首期集装箱堆场", "Build an initial container yard"],
      ["投运后本地开放集装箱直航，初期每年最多装卸 6 批。堆场可支持 11 批。", "Open direct container service with 6 handling lots a year and yard space for 11."], {johorBox: 6, johorYard: 11}),
    "pg-expansion": project("pasir-gudang", "outer-quay", 12, 33, 2, 2, ["扩建巴西古当泊位", "Expand Pasir Gudang berths"],
      ["共用泊位增加 4 批，装卸增加 3 批。集装箱直航需要已投运的堆场。", "Add 4 shared berth lots and 3 container handling lots. Direct container service requires an operational yard."],
      {johorBerth: 4, johorBox: 3}),
  };
  // Orders are scenario inputs. Each row gives breakbulk and container demand for Singapore, Selangor and Johor.
  const demand = [
    [8, 3, 8, 2, 6, 2], [8, 4, 8, 3, 7, 2], [9, 4, 8, 3, 7, 3], [9, 5, 8, 4, 7, 3],
    [8, 5, 8, 4, 7, 4], [8, 6, 9, 5, 8, 4], [8, 7, 8, 5, 7, 5], [7, 7, 8, 6, 8, 5],
    [7, 8, 8, 6, 7, 6], [7, 8, 7, 7, 7, 6], [7, 9, 7, 7, 7, 7], [6, 10, 7, 8, 7, 7],
    [6, 10, 7, 8, 6, 8], [6, 11, 6, 9, 6, 8], [6, 11, 6, 9, 6, 9], [6, 12, 6, 9, 6, 9],
    [5, 12, 6, 10, 6, 10], [5, 13, 6, 10, 5, 10], [5, 13, 6, 11, 5, 11], [5, 14, 6, 11, 5, 11],
    [5, 14, 5, 11, 5, 11], [5, 15, 5, 12, 5, 12], [4, 14, 5, 12, 5, 11], [4, 15, 5, 12, 4, 12],
  ];
  const disturbances = {
    4: {label: ["长堤排队", "Causeway queues"], limits: {causeway: -3}},
    8: {label: ["件杂货泊位翻修", "Breakbulk berth repairs"], limits: {sgBreakbulk: -3, klangBreakbulk: -2}},
    12: {label: ["堆场临时封闭", "Temporary yard closure"], limits: {sgBox: -4, klangBox: -3}},
    16: {label: ["半岛陆运积压", "Peninsula haulage backlog"], limits: {northHaul: -3, johorSupply: -3}},
    20: {label: ["集装箱码头检修", "Container berth maintenance"], limits: {sgBox: -6, klangBox: -5, johorYard: -4}},
    22: {label: ["三地泊位轮修", "Berth maintenance across all ports"], limits: {sgBreakbulk: -4, klangBreakbulk: -4, johorBreakbulk: -4, johorBerth: -3}},
    23: {label: ["陆运与堆场积压", "Haulage and yard backlog"], limits: {sgSupply: -4, klangSupply: -4, causeway: -4, johorYard: -4}},
  };
  const events = demand.map((row, index) => ({
    label: index < 7 ? ["早期货单", "Early freight orders"] : index < 16 ? ["新货单偏向集装箱", "New orders shift to containers"]
      : ["集装箱成为主要货源", "Containers lead freight demand"],
    ...disturbances[index + 1],
    orders: Object.fromEntries(Object.keys(freight).map((id, position) => [id, row[position]])),
  }));
  const commissioning = [
    {year: 1, limits: {sgBox: 5}, source: "mpa1972", label: ["东泻湖码头迎来首艘集装箱船。", "East Lagoon receives its first container ship."]},
    {year: 2, limits: {klangBox: 5}, source: "portKlang", label: ["巴生港迎来首艘全箱船，游戏开放巴生港集装箱线路。", "Port Klang receives its first fully cellular ship, opening its container routes in the scenario."]},
    {year: 6, limits: {johorBerth: 10, johorBreakbulk: 5}, source: "johor1977", label: ["柔佛港在巴西古当开始运营。", "Johor Port begins operating at Pasir Gudang."]},
    {year: 11, source: "mpaMilestones", label: ["新加坡年度集装箱吞吐量首次达 100 万标准箱。", "Singapore handles one million TEU in a year for the first time."]},
    {year: 19, source: "mpaMilestones", label: ["新加坡年度集装箱吞吐量突破 500 万标准箱。", "Singapore’s annual container throughput passes five million TEU."]},
    {year: 23, source: "mpaMilestones", label: ["新加坡年度集装箱吞吐量首次达到 1000 万标准箱。", "Singapore reaches ten million TEU in one year for the first time."]},
  ];
  const role = (id, node, primary, backup, digitalRate, relief, preferred, tradeTarget, reserveTarget) => ({
    node, primary, backup, digitalRate, relief, preferred, tradeTarget, reserveTarget, measure: id + "-box",
    reserveMeasure: [id + "-breakbulk", id + "-box"],
  });
  const strategy = {
    phases: [
      {from: 1, label: ["保住早期货源", "Keep early freight moving"], summary: ["件杂货订单仍占多数。提前改划泊位会争取箱量，也可能让老客户等舱。", "Most early orders are breakbulk. Converting berths can win new container business and leave existing customers waiting."]},
      {from: 8, label: ["切换装卸体系", "Change how ports handle cargo"], summary: ["集装箱需求上升。选岸桥效率，或保住件杂货与备用运力。", "Box demand grows. Specialize in crane throughput or keep reliable capacity for both cargo formats."]},
      {from: 17, label: ["争取稳定航期", "Secure dependable sailings"], summary: ["用定班舱位、备用设施或更大的堆场应对末期检修和积压。", "Use reserved sailings, backup facilities or larger yards to prepare for late maintenance and backlogs."]},
    ],
    victories: {trade: ["集装箱转型胜利", "Container transition victory"], reserve: ["双货类经营胜利", "Mixed freight victory"]},
    roles: {
      singapore: role("singapore", "tanjong-pagar", "sgBox", "sgBreakbulk", "sg-local", ["sgBox", "sgBreakbulk", "sgSupply"], "trade", 52, 16),
      selangor: role("selangor", "klang-box", "klangBox", "klangBreakbulk", "klang-local", ["klangBox", "klangBreakbulk", "klangSupply"], "trade", 44, 14),
      johor: role("johor", "pasir-gudang", "johorBox", "johorBreakbulk", "jb-local", ["causeway", "johorBerth", "johorBreakbulk", "johorYard", "johorSupply"], "reserve", 42, 14),
    },
    checkYears: [20, 22, 23],
    reserveFormatFloor: 4,
    technologies: {
      clearance: {opens: 6, cost: 18, years: 2, label: ["标准箱运单", "Standard container waybills"],
        detail: ["投用后降低本地集疏运费率 1 点，并开放两种经营方向。", "Cut a local freight rate by 1 point and unlock two specializations once ready."]},
      trade: {opens: 9, cost: 27, years: 2, requires: ["clearance"], specialization: true,
        label: ["岸桥与堆场协同", "Crane and yard coordination"],
        detail: ["每年增加 3 批集装箱装卸能力。用于集装箱转型胜利。", "Add handling capacity for 3 container lots per year. Required for the container transition victory."]},
      reserve: {opens: 9, cost: 24, years: 2, requires: ["clearance"], specialization: true,
        label: ["备用泊位调度", "Reserve berth scheduling"],
        detail: ["件杂货装卸增加 2 批，关联环节各缓解最多 3 批减容。用于双货类经营胜利。", "Add 2 breakbulk lots and recover up to 3 lost lots at each covered stage. Required for the mixed freight victory."]},
      recognition: {opens: 15, cost: 24, years: 1, requires: ["clearance"], label: ["定班舱位协议", "Scheduled sailing agreements"],
        detail: ["研究完成后的下一年可为后续两个连续年份议定舱位。", "From the year after completion, negotiate capacity for two consecutive years."]},
    },
    policies: {
      "joint-scheduling": {opens: 8, cost: 5, label: ["岸桥增班", "Extra crane shifts"],
        detail: ["仅本年增加 2 批集装箱装卸能力。", "Add 2 container handling lots this year."]},
      "emergency-routing": {opens: 12, cost: 5, label: ["改派临时泊位", "Temporary berth reassignment"],
        detail: ["仅本年缓解关联环节各最多 3 批减容。", "Recover up to 3 lost lots at each covered stage this year."]},
    },
  };
  const offer = (seller, routeId, opens) => ({buyer: "johor", seller, route: routeId, lots: 2, opens, fees: [1, 2, 4]});
  const sources = {
    mpa1972: [["新加坡海事及港务管理局 · 首艘集装箱船记录", "Singapore MPA · The first container call"],
      "https://www.mpa.gov.sg/docs/mpalibraries/mpa-documents-files/comms-and-community/singapore-nautilus/sn20_web.pdf?sfvrsn=8c71693c_2"],
    portKlang: [["Northport · 巴生港历史大事记", "Northport · Port Klang milestones"],
      "https://www.northport.com.my/np/page-milestones.html"],
    johor1977: [["柔佛港 · 公司与港口沿革", "Johor Port · Company and port history"],
      "https://www.johorport.com.my/JohorPort/files/a1/a1531dcd-0ab8-41f3-a25a-19795525c7e0.pdf"],
    mpaMilestones: [["新加坡海事及港务管理局 · 集装箱吞吐量历史", "Singapore MPA · Container throughput milestones"],
      "https://www.mpa.gov.sg/docs/mpalibraries/default-document-library/who-we-are/newsroom-resources/singapore-nautilus/sn18_web.pdf"],
    causeway1924: [["新加坡国家文物局与国家图书馆管理局 · 新柔长堤百年", "Singapore NHB and NLB · A century of the Johor–Singapore Causeway"],
      "https://www.nhb.gov.sg/-/media/nhb/files/media/releases/2024/the-national-heritage-board-and-national-library-board-celebrate-100-years-of-the-johor-singapore-causeway.pdf"],
  };
  const scenario = {
    id: "malacca-containers", title: ["马六甲 · 集装箱时代", "Malacca · The Container Age"],
    version: "malacca-containers-1972-v1", rulesetVersion: "corridor-v5", mapVersion: "natural-earth-5.1.2-malacca-history-v1",
    baselineYear: 1972, calendarStart: 1972, years: demand.length,
    bounds: [[100.93, 1.03], [104.35, 3.28]], maxZoom: 10.1,
    focusAreas: {
      strait: {label: ["新加坡与柔佛", "Singapore and Johor"], bounds: [[103.62, 1.16], [104.08, 1.54]]},
      klang: {label: ["雪兰莪与巴生港", "Selangor and Port Klang"], bounds: [[101.20, 2.92], [101.56, 3.21]]},
    },
    regions, limits, nodes, edges, rates, freight, routes, formats, projects, events, commissioning, strategy, sources,
    openings: Object.fromEntries(Object.keys(regions).map((id) => [id, opening])),
    destination: "market", hubLimit: "sgBox", hubLabel: ["丹戎巴葛负荷", "Tanjong Pagar load"],
    goals: {fromYear: 21, deliveryPercent: 90},
    agreements: {
      "johor-keppel": offer("singapore", "johor-keppel", 2),
      "johor-tanjong": offer("singapore", "johor-tanjong", 2),
      "johor-north-box": offer("selangor", "johor-north-box", 2),
      "johor-north-wharf": offer("selangor", "johor-north-wharf", 2),
    },
  };
  freezeScenarioInputs(scenario);
  return scenario;
})();
