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

function createApacRegionalOpeningsScenario(base) {
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const initial = {
    scenarioVersion: "apac-strait-links-2024-25-v22", rulesetVersion: "corridor-v42", projectRules: "regional-openings-v1",
    hazardRules, contractResponseRules, stockRules,
  };
  const openings = {
    "sichuan-main-yard": {
      label: ["铁海集拼场", "Rail–sea consolidation yard"],
      detail: ["在成都集拼集装箱。成都—钦州班列和海运增加余量，每批铁路运费少 1 点。",
        "Consolidate containers in Chengdu. Add rail and sea capacity on the Qinzhou corridor and save one point of rail freight per lot."],
      limits: {rail: 3, beibu: 1}, rates: {"rail-cost": -1},
    },
    "sichuan-backup-yard": {
      label: ["巴生港分流场", "Port Klang diversion yard"],
      detail: ["在成都为巴生港分流集货，将长期接卸纳入工程。巴生港共用装卸增加 2 批，四川经巴生港的每批海运少 1 点。",
        "Consolidate diversion cargo in Chengdu with long-term handling at Port Klang. Add two shared handling lots and save one point per lot on Sichuan’s Port Klang service."],
      limits: {rail: 2, klang: 2, sichuanModules: 2}, rates: {"klang-sea-cost": -1},
    },
    "odisha-main-yard": {
      label: ["港铁周转场", "Port–rail transfer yard"],
      detail: ["让帕拉迪普港安排更多煤炭进厂与钢材出港。两向共用的港铁周转增加 4 批，码头装卸增加 3 批。",
        "Move more coal inland and steel out through Paradip. Add four lots of shared two-way rail transfer and three lots of dock handling."],
      limits: {paradipRail: 4, paradipHandling: 3},
    },
    "odisha-backup-yard": {
      label: ["冶金煤缓冲场", "Coking coal buffer yard"],
      detail: ["提高港铁周转、煤炭库容和补充现货能力。为船期收紧做准备时，可在卡林加纳加尔按「保持半仓」补货。",
        "Increase rail transfer capacity, coal storage and spot supply. To buy ahead of tight sailings, set the Kalinganagar reserve to Keep half full."],
      limits: {paradipRail: 2, odishaStore: 4, odishaCoalSpot: 2},
    },
  };
  const northeast = {
    ...initial, scenarioVersion: "apac-strait-links-2024-25-v23", rulesetVersion: "corridor-v43", projectRules: "regional-openings-v2",
  };
  const northeastOpenings = {
    ...openings,
    "primorye-main-yard": {
      label: ["釜山接驳场", "Busan feeder yard"],
      detail: ["在符港集中接驳货物，缩短铁路进港和支线装船流程。两段运费各省 1 点／批，出货仍需使用釜山的接卸和远洋舱位。",
        "Consolidate feeder cargo at Vladivostok. Save one point per lot on the rail approach and one on the feeder leg. Shipments still need handling and ocean slots at Busan."],
      limits: {vladBusan: 3, vladBerths: 1}, rates: {"primorye-haul": -1, "vlad-feeder": -1},
    },
    "primorye-backup-yard": {
      label: ["太平洋直航场", "Pacific direct yard"],
      detail: ["增开符港直航并配套港内铁路。直航多 3 批，进港铁路多 1 批，每批远洋运费省 1 点。",
        "Expand direct sailings and the rail approach at Vladivostok. Add three direct lots and one rail lot, and save one point per lot on direct ocean freight."],
      limits: {vladDirect: 3, primoryeRail: 1}, rates: {"vlad-liner": -1},
    },
    "primorye-main-hub": {
      label: ["港铁接驳枢纽", "Rail–feeder hub"],
      detail: ["扩建符港进港铁路和共同装卸区，两项各多 5 批。赴釜山支线多 3 批，货物到釜山后仍与其他地区共用运力。",
        "Add five lots each to the port railway and shared terminal at Vladivostok, plus three lots on the Busan feeder. All shippers still share capacity at Busan."],
      limits: {primoryeRail: 5, vladBerths: 5, vladBusan: 3},
    },
  };
  const mekong = {
    ...northeast, scenarioVersion: "apac-strait-links-2024-25-v24", rulesetVersion: "corridor-v44", projectRules: "regional-openings-v3",
  };
  const mekongOpenings = {
    ...northeastOpenings,
    "laos-main-yard": {
      label: ["泰线集拼场", "Thai corridor consolidation yard"],
      detail: ["在塔纳楞集拼发往泰国的货物。南线多 3 批运力，陆港多处理 1 批，本地多加工 3 批。经林查班发运的跨境段每批省 1 点。",
        "Consolidate Thailand-bound freight at Thanaleng. Add three southbound slots, one handling lot and three production lots. Save one point per lot on the cross-border leg to Laem Chabang."],
      limits: {laoIndustry: 3, laoThaiFreight: 3, laoHandling: 1}, rates: {"lao-road": -1},
    },
    "laos-backup-yard": {
      label: ["北线班列与备电场", "Northern rail and backup power"],
      detail: ["扩充北上昆明的班列和钦州接续，并为陆港配置稳定电源。北线多 3 批，昆明至钦州多 2 批，铁路跨境段每批省 2 点，稳定供电多 3 单位。",
        "Expand the rail connection via Kunming and Qinzhou and add firm power at the dry port. Gain three northbound slots and two onward slots, save two points per lot on the cross-border rail leg, and add three units of firm power."],
      limits: {laoChinaRail: 3, kunmingQinzhou: 2, laoFirm: 3}, rates: {"lao-rail": -2},
    },
    "laos-main-hub": {
      label: ["南线加工联运枢纽", "Southern production and freight hub"],
      detail: ["扩建加工设施、陆港和赴泰线路。新增 5 批加工、4 批装卸和 4 批南向运力。林查班的装卸和舱位仍由老挝与泰国共同使用。",
        "Add five production lots, four handling lots and four southbound slots. Laos and Thailand still share handling and sailings at Laem Chabang."],
      limits: {laoIndustry: 5, laoThaiFreight: 4, laoHandling: 4},
    },
    "laos-continuity-hub": {
      label: ["北线联运与备用电站", "Northern freight hub and reserve power"],
      detail: ["新增 4 批加工、3 批北向班列、2 批钦州接续和 4 单位稳定供电。遇到枯水或铁路减容时，配套调节可在各受影响环节抵消最多 4 单位损失。",
        "Add four production lots, three northbound slots, two onward slots and four firm power units. Reserve dispatch offsets up to four units of lost hydropower or rail capacity on each affected link."],
      limits: {laoIndustry: 4, laoChinaRail: 3, kunmingQinzhou: 2, laoFirm: 4},
    },
  };
  const queensland = {
    ...mekong, scenarioVersion: "apac-strait-links-2024-25-v25", rulesetVersion: "corridor-v45", projectRules: "regional-openings-v4",
  };
  const queenslandOpenings = {
    ...mekongOpenings,
    "queensland-main-yard": {
      label: ["海波因特集运场", "Hay Point consolidation yard"],
      detail: ["在鲍恩盆地为海波因特集货。冶金煤多出 2 批，进港铁路多运 3 批，港区装卸和直出船期各多 2 批。经海波因特赴九州每批海运省 1 点。",
        "Consolidate Hay Point freight at Bowen. Add two lots of coal, three of rail, and two each of handling and direct sailings. Save one point per lot on Hay Point sailings to Kyushu."],
      limits: {coalProduction: 2, hayRail: 3, hayBulk: 2, hayMarket: 2}, rates: {"coal-to-kyushu": -1},
    },
    "queensland-backup-yard": {
      label: ["阿博特角赴印集运场", "Abbot Point yard for India"],
      detail: ["通过北向联络线向阿博特角分流。进港铁路和装卸各多 3 批，赴印度运力多 2 批。经阿博特角赴奥迪沙每批海运省 3 点。",
        "Route more coal north to Abbot Point. Add three lots each of rail and handling, and two India sailing lots. Save three points per lot on Abbot Point sailings to Odisha."],
      limits: {abbotRail: 3, abbotBulk: 3, abbotIndia: 2}, rates: {"coal-india-alternate": -3},
    },
    "queensland-main-hub": {
      label: ["海波因特矿铁装船枢纽", "Hay Point rail-to-ship hub"],
      detail: ["扩建矿区、海波因特进港铁路和装卸，各多 4 批。散货直出多 3 批，赴九州多 2 批。",
        "Add four lots each of mine output, Hay Point rail and port handling, three direct sailing lots and two Kyushu sailing lots."],
      limits: {coalProduction: 4, hayRail: 4, hayBulk: 4, hayMarket: 3, hayJapan: 2},
    },
    "queensland-continuity-hub": {
      label: ["阿博特角防洪联运枢纽", "Abbot Point flood-resilient hub"],
      detail: ["扩建北向铁路、装卸和船期，冶金煤多出 5 批。调度和防洪设施可抵消北线铁路最多 4 批、赴印船期最多 3 批的减容。",
        "Expand the northern railway, port handling and sailings, and add five lots of coal. Flood protection and reserve scheduling offset up to four lost rail lots and three lost India sailing lots."],
      limits: {coalProduction: 5, abbotRail: 3, abbotBulk: 3, abbotJapan: 2, abbotIndia: 3, abbotMarket: 3},
      relief: {abbotRail: 4, abbotIndia: 3},
    },
  };
  const tuas = {
    ...queensland, scenarioVersion: "apac-strait-links-2024-25-v26", rulesetVersion: "corridor-v46", projectRules: "regional-openings-v5",
  };
  const tuasOpenings = {
    ...queenslandOpenings,
    "singapore-main-yard": {
      label: ["大士港中转堆场", "Tuas transshipment yard"],
      detail: ["增加 3 批港区处理量和 1 批太平洋接驳运力。可扩建自动化码头。港区满负荷时可能需要向柔佛购电。",
        "Add three handling lots and one Pacific feeder slot. This yard unlocks the automated terminal. Running at full capacity may require power from Johor."],
    },
    "singapore-backup-yard": {
      label: ["供电与部件储备场", "Power and components yard"],
      detail: ["新增 3 单位稳定供电和 1 批裕廊部件产能。二期可为大士港检修和区域供电高峰提供后备能力。",
        "Add three units of firm supply and one lot of Jurong component capacity. Phase two provides backup during Tuas maintenance and peaks in regional power demand."],
    },
    "singapore-main-hub": {
      label: ["大士港自动化码头", "Tuas automated terminal"],
      detail: ["增加 5 批处理量和 3 批太平洋接驳运力。干支线联营投运后，自动场桥和电动集卡可按统一排期工作。模拟中，前 16 批每两批用 1 单位电。",
        "Add five handling lots and three Pacific feeder slots. Coordinated mainline and feeder services activate automated yard operations. In the simulation the first 16 lots use one power unit per pair."],
      powerEfficiency: {lots: 16, requiresProject: "tuas-connecting-sailings"},
    },
    "singapore-continuity-hub": {
      label: ["大士港备用供电枢纽", "Tuas reserve power hub"],
      detail: ["新增 3 单位稳定供电和 3 批裕廊部件产能。备用设备在检修中抵消最多 4 批港口减容和 4 单位本地发电减容。",
        "Add three firm power units and three lots of Jurong component capacity. Backup equipment offsets up to four lost handling lots and four lost generation units during maintenance."],
    },
  };
  const dalian = {
    ...tuas, scenarioVersion: "apac-strait-links-2024-25-v27", rulesetVersion: "corridor-v47", projectRules: "regional-openings-v6",
  };
  const dalianOpenings = {
    ...tuasOpenings,
    "liaoning-main-yard": {
      label: ["大窑湾海铁接驳场", "Dayaowan rail–sea yard"],
      detail: ["港区多处理 4 批，哈尔滨至大连铁路和赴釜山支线各多运 2 批。哈尔滨南下铁路每批省 2 点，大连本地港区短驳每批省 1 点。",
        "Add four terminal lots and two lots each on the Harbin rail approach and the Busan feeder. Save two points per lot on southbound rail and one on Dalian drayage."],
      limits: {dalianHandling: 4, southRail: 2, yellowSea: 2}, rates: {"harbin-south-haul": -2, "liaoning-haul": -1},
    },
    "liaoning-main-hub": {
      label: ["东北海铁联运枢纽", "Northeast rail–sea hub"],
      detail: ["再增加 5 批装卸、4 批南下班列、4 批赴釜山支线和 2 批赴高雄舱位。南下铁路每批再省 2 点，两条接驳航线各省 1 点。",
        "Add five handling lots, four southbound rail lots, four Busan feeder slots and two Kaohsiung slots. Southbound rail saves another two points per lot. Each feeder costs one point less per lot."],
      limits: {dalianHandling: 5, southRail: 4, yellowSea: 4, dalianTaiwan: 2},
      rates: {"harbin-south-haul": -2, "yellow-feeder": -1, "dalian-taiwan": -1},
    },
    "liaoning-backup-yard": {
      label: ["大窑湾直航堆场", "Dayaowan direct sailing yard"],
      detail: ["增开 4 批大连直航，增加 1 批本地集货和 1 批装卸。直航每批省 1 点。",
        "Add four direct sailing lots, one local consolidation lot and one handling lot. Direct sailings save one point per lot."],
      limits: {dalianDirect: 4, dalianHandling: 1, liaoningSupply: 1}, rates: {"dalian-liner": -1},
    },
    "liaoning-continuity-hub": {
      label: ["直航保障枢纽", "Direct sailing continuity hub"],
      detail: ["新增 4 批直航、3 批装卸和 1 批本地集货。船期缩减或港区检修时，备用排班和堆场最多抵消 4 批直航损失、3 批装卸损失。",
        "Add four direct sailing lots, three handling lots and one local consolidation lot. Reserve scheduling offsets up to four lost direct slots and three lost handling lots."],
      limits: {dalianDirect: 4, dalianHandling: 3, liaoningSupply: 1}, relief: {dalianDirect: 4, dalianHandling: 3},
    },
  };
  const harbin = {
    ...dalian, scenarioVersion: "apac-strait-links-2024-25-v28", rulesetVersion: "corridor-v48", projectRules: "regional-openings-v7",
  };
  const harbinOpenings = {
    ...dalianOpenings,
    "heilongjiang-main-yard": {
      label: ["东线跨境集货场", "Eastbound cross-border yard"],
      detail: ["从哈尔滨经绥芬河向符港发运。增加 2 批本地集货、3 批东线铁路运力和 2 批双向换装运力，东线铁路每批省 1 点。口岸仍由两向货物共用。",
        "Send Harbin cargo toward Vladivostok via Suifenhe. Add two local consolidation lots, three lots on the eastern railway and two shared transfer lots. Save one point per lot on the eastern railway."],
      limits: {eastRail: 3, borderSlots: 2, harbinSupply: 2}, rates: {"east-haul": -1},
    },
    "heilongjiang-main-hub": {
      label: ["双向班列与换装枢纽", "Two-way rail and transfer hub"],
      detail: ["增设东线装车和口岸换装。二期多 4 批本地集货、4 批东线铁路、3 批双向换装和 2 批哈尔滨接货，可同时服务出口班列与西向入境货。",
        "Add four local consolidation lots, four eastern railway lots, three shared transfers and two inbound handling lots at Harbin. Both export trains and westbound arrivals can use the expanded corridor."],
      limits: {eastRail: 4, borderSlots: 3, harbinSupply: 4, harbinReceipts: 2},
    },
    "heilongjiang-backup-yard": {
      label: ["南向大连班列场", "Southbound Dalian rail yard"],
      detail: ["在哈尔滨集中南下大连的货物。配套增加 3 批铁路、2 批大连直航和 1 批装卸，南下铁路每批省 2 点。",
        "Consolidate Dalian-bound freight in Harbin. Add three southbound rail lots, two Dalian direct sailing slots and one handling lot. Save two points per lot on the southern railway."],
      limits: {southRail: 3, dalianDirect: 2, dalianHandling: 1}, rates: {"harbin-south-haul": -2},
    },
    "heilongjiang-continuity-hub": {
      label: ["南线联运保障枢纽", "Southern corridor continuity hub"],
      detail: ["再增加 3 批本地集货、5 批南下铁路、4 批大连装卸和 3 批直航舱位，铁路每批再省 1 点。检修时最多抵消 4 批铁路、3 批装卸和 4 批直航减容。",
        "Add three local consolidation lots, five southbound rail lots, four Dalian handling lots and three direct sailing slots. Save one more point per rail lot. Reserve capacity offsets up to four lost rail lots, three handling lots and four direct slots."],
      limits: {harbinSupply: 3, southRail: 5, dalianHandling: 4, dalianDirect: 3}, rates: {"harbin-south-haul": -1},
      relief: {southRail: 4, dalianHandling: 3, dalianDirect: 4},
    },
  };
  const urumqi = {
    ...harbin, scenarioVersion: "apac-strait-links-2024-25-v29", rulesetVersion: "corridor-v49", projectRules: "regional-openings-v8",
  };
  const urumqiOpenings = {
    ...harbinOpenings,
    "xinjiang-main-yard": {
      label: ["东向铁海集拼场", "Eastbound rail–sea yard"],
      detail: ["在乌鲁木齐集拼东向货物。增加 2 批本地集货、3 批西安干线、2 批连云港进港铁路和 1 批直航舱位。干线每批省 1 点。",
        "Consolidate eastbound freight in Urumqi. Add two local consolidation lots, three trunk rail lots to Xi’an, two on the Lianyungang approach and one direct sailing slot. Save one point per trunk lot."],
      limits: {xinSupply: 2, continentalRail: 3, portRail: 2, lygDirect: 1}, rates: {trunk: -1},
    },
    "xinjiang-main-hub": {
      label: ["西安—连云港联运枢纽", "Xi’an–Lianyungang intermodal hub"],
      detail: ["二期增加 3 批本地集货、5 批西安干线、4 批进港铁路、4 批连云港装卸和 4 批直航。干线费率每批再降 1 点，进港和装卸仍与其他地区共用。",
        "Add three local consolidation lots, five Xi’an trunk lots and four each for the port approach, handling at Lianyungang and direct sailings. Cut the trunk rate by another point. Other regions share the port and rail capacity."],
      limits: {xinSupply: 3, continentalRail: 5, portRail: 4, lygHandling: 4, lygDirect: 4}, rates: {trunk: -1},
    },
    "xinjiang-backup-yard": {
      label: ["西向双口岸集散场", "Westbound interchange yard"],
      detail: ["增加 2 批口岸接入、2 批阿拉山口换装、1 批霍尔果斯换装与 2 批乌鲁木齐到货接收。北线每批省 1 点，扩出的口岸运力可供双向货物使用。",
        "Add two border approach lots, two transfers at Alashankou, one at Khorgos and two inbound handling lots in Urumqi. Save one point per northern rail lot. Freight in both directions can use the extra capacity."],
      limits: {borderApproach: 2, dostyk: 2, khorgos: 1, xinReceipts: 2}, rates: {"north-haul": -1},
    },
    "xinjiang-continuity-hub": {
      label: ["双口岸调度与接货枢纽", "Dual-crossing dispatch and receiving hub"],
      detail: ["增加 1 批本地集货、4 批口岸接入运力、3 批北线换装、2 批南线换装和 3 批到货接收。检修时最多保住两处口岸各 2 批换装和 4 批接入运力。",
        "Add one local consolidation lot, four lots on the approaches, three northern transfers, two southern transfers and three inbound handling lots. During maintenance, reserve capacity offsets up to two lost lots at each crossing and four on the approaches."],
      limits: {xinSupply: 1, borderApproach: 4, dostyk: 3, khorgos: 2, xinReceipts: 3},
      relief: {dostyk: 2, khorgos: 2, borderApproach: 4},
    },
  };
  const haiphong = {
    ...urumqi, scenarioVersion: "apac-strait-links-2024-25-v30", rulesetVersion: "corridor-v50", projectRules: "regional-openings-v9",
  };
  const haiphongOpenings = {
    ...urumqiOpenings,
    "haiphong-main-yard": {
      label: ["双向支线集拼场", "Two-way feeder yard"],
      detail: ["扩充沥县港装卸与双向支线舱位，加强长裔部件验收和港区集疏运。支线进出港货物每批均少付 1 点运费。",
        "Expand Lach Huyen handling and shared feeder slots, with more receiving and drayage capacity for Trang Due. Save one point per lot on the feeder in both directions."],
      limits: {lachHuyen: 3, haiPhongTuas: 2, haiPhongIntake: 1, haiPhongRoad: 2}, rates: {"haiphong-tuas": -1},
    },
    "haiphong-main-hub": {
      label: ["支线联运与装配枢纽", "Feeder and assembly hub"],
      detail: ["二期增加 4 批大士港共用舱位、5 批长裔装配和 2 批本地部件，并扩充装卸、集疏运和验收。支线每批再省 1 点。",
        "Add four shared Tuas slots, five lots of assembly capacity and two lots of local parts. Expand terminal handling, drayage and receiving. Save another point per feeder lot."],
      limits: {lachHuyen: 5, haiPhongTuas: 4, haiPhongAssembly: 5, haiPhongRoad: 5, haiPhongIntake: 2, haiPhongLocal: 2},
      rates: {"haiphong-tuas": -1},
    },
    "haiphong-backup-yard": {
      label: ["直航堆场与本地配套", "Direct-export yard and local parts"],
      detail: ["增加 3 批直航舱位、2 批本地部件和 1 批集疏运。直航每批少付 1 点运费。",
        "Add three direct export slots, two lots of local parts and one of drayage. Save one point per direct export lot."],
      limits: {haiPhongDirect: 3, haiPhongLocal: 2, haiPhongRoad: 1}, rates: {"haiphong-ocean": -1},
    },
    "haiphong-continuity-hub": {
      label: ["本地配套与备用装卸", "Local supply and reserve handling"],
      detail: ["二期扩充本地部件、装配、集疏运和直航。例行检修时最多保住 3 批装卸和 4 批本地部件产能。",
        "Expand local parts, assembly, drayage and direct exports. During scheduled maintenance, preserve up to three handling lots and four lots of local parts."],
      limits: {haiPhongDirect: 3, haiPhongLocal: 4, haiPhongAssembly: 1, haiPhongRoad: 3, lachHuyen: 1},
      relief: {lachHuyen: 3, haiPhongLocal: 4},
    },
  };
  const northeastOrders = {
    ...haiphong, scenarioVersion: "apac-strait-links-2024-25-v31", rulesetVersion: "corridor-v51", marketRules: "northeast-orders-v1",
  };
  const senai = {
    ...northeastOrders, scenarioVersion: "apac-strait-links-2024-25-v32", rulesetVersion: "corridor-v52", projectRules: "regional-openings-v10",
  };
  const senaiOpenings = {
    ...haiphongOpenings,
    "johor-main-yard": {
      label: ["士乃跨境集配场", "Senai cross-border freight yard"],
      detail: ["增加 5 批双向跨境运力、2 批部件验收和 1 批装配。经大士港进货或出货的跨境手续每批少付 1 点。",
        "Add five shared border lots, two lots of inbound inspection and one of assembly. Save one point per lot on border processing to or from Tuas."],
      limits: {land: 5, production: 1, johorIntake: 2}, rates: {"border-cost": -1},
    },
    "johor-main-hub": {
      label: ["双向通关与装配枢纽", "Two-way clearance and assembly hub"],
      detail: ["再增加 4 批跨境运力、3 批进货验收和 4 批装配，并补充 2 单位稳定电力。跨境手续每批再省 1 点。进出货共用边境运力，海运仍需港口余量。",
        "Add four border lots, three intake lots, four assembly lots and two firm power units. Save another point per lot on border processing. Inbound and outbound loads share the border. Sea freight still needs port capacity."],
      limits: {land: 4, production: 4, johorIntake: 3, johorFirm: 2}, rates: {"border-cost": -1},
    },
    "johor-backup-yard": {
      label: ["本地部件与帕拉帕斯集货场", "Local modules and Pelepas yard"],
      detail: ["士乃每年多生产 2 批本地部件，丹戎帕拉帕斯港多处理 2 批。优先补齐本地供货和出海能力。",
        "Add two local module lots at Senai and two handling lots at Tanjung Pelepas. Expand local sourcing and export capacity."],
      limits: {ptp: 2, johorLocal: 2},
    },
    "johor-continuity-hub": {
      label: ["本地配套与港口备用枢纽", "Local supply and reserve port hub"],
      detail: ["再增加 3 批本地部件、3 批港口处理与 2 批装配。遇到检修时可保住最多 4 批部件产能和 2 批港口运力。",
        "Add three local module lots, three lots of port handling and two of assembly. Protect up to four module lots and two port lots during maintenance."],
      limits: {ptp: 3, johorLocal: 3, production: 2}, relief: {ptp: 2, johorLocal: 4},
    },
  };
  const busan = {
    ...senai, scenarioVersion: "apac-strait-links-2024-25-v33", rulesetVersion: "corridor-v53", projectRules: "regional-openings-v11",
  };
  const busanOpenings = {
    ...senaiOpenings,
    "busan-main-yard": {
      label: ["干支线接驳堆场", "Feeder-to-ocean transfer yard"],
      detail: ["增加 4 批新港共用装卸和 3 批远洋舱位。可接驳大连、符拉迪沃斯托克等地的货物，本地货走远洋每批省 1 点。",
        "Add four shared handling lots and three Pacific slots. The yard can transfer freight from Dalian, Vladivostok and other ports. Busan's own Pacific freight saves one point per lot."],
      limits: {busanHandling: 4, pacificSlots: 3}, rates: {"busan-liner": -1},
    },
    "busan-main-hub": {
      label: ["新港远洋接驳枢纽", "New Port ocean transfer hub"],
      detail: ["二期再增加 7 批共用装卸、6 批远洋舱位和 2 批本地集货。扩出的装卸和远洋运力继续与各地共用。",
        "Add seven shared handling lots, six Pacific slots and two lots of local consolidation. Other regions continue to share the added handling and ocean capacity."],
      limits: {busanHandling: 7, pacificSlots: 6, busanSupply: 2},
    },
    "busan-backup-yard": {
      label: ["本地集货与近海配船", "Local consolidation and regional sailings"],
      detail: ["增加 2 批本地集货、3 批近海舱位和 2 批共用装卸。本地货走近海每批省 1 点。",
        "Add two lots of local consolidation, three regional slots and two shared handling lots. Busan's own regional freight saves one point per lot."],
      limits: {busanHandling: 2, busanSupply: 2, busanRegional: 3}, rates: {"busan-short": -1},
    },
    "busan-continuity-hub": {
      label: ["近海配船与备用装卸中心", "Regional sailings and reserve handling hub"],
      detail: ["二期再增加 3 批本地集货、4 批近海舱位和 3 批共用装卸，近海每批再省 1 点。检修时最多保住 5 批装卸、3 批近海舱位和 2 批本地集货。",
        "Add three local consolidation lots, four regional slots and three shared handling lots. Save another point per regional lot. During maintenance, protect up to five handling lots, three regional slots and two local consolidation lots."],
      limits: {busanHandling: 3, busanSupply: 3, busanRegional: 4}, rates: {"busan-short": -1},
      relief: {busanHandling: 5, busanRegional: 3, busanSupply: 2},
    },
  };
  const batam = {
    ...busan, scenarioVersion: "apac-strait-links-2024-25-v34", rulesetVersion: "corridor-v54", projectRules: "regional-openings-v12",
  };
  const batamOpenings = {
    ...busanOpenings,
    "batam-main-yard": {
      label: ["海峡支线集货场", "Strait feeder yard"],
      detail: ["增加 4 批港区装卸、2 批大士港支线舱位和 1 批部件验收。经大士港出口的船运每批省 1 点。",
        "Add four handling lots, two Tuas feeder slots and one lot of component intake. Save one point per export lot shipped via Tuas."],
      limits: {batuAmpar: 4, batamFeeder: 2, batamIntake: 1}, rates: {"feeder-cost": -1},
    },
    "batam-main-hub": {
      label: ["海峡支线集配枢纽", "Strait feeder logistics hub"],
      detail: ["二期增加 5 批港区装卸、3 批大士港支线舱位、2 批部件验收、3 批成品供货及 1 批赴柔佛部件舱位。进货和出货仍共用港区装卸。",
        "Add five handling lots, three Tuas feeder slots, two intake lots, three lots of factory supply and one feeder slot for modules bound for Johor. Inbound and outbound loads share terminal handling."],
      limits: {batuAmpar: 5, batamFeeder: 3, batamIntake: 2, batamSupply: 3, batamJohor: 1},
    },
    "batam-backup-yard": {
      label: ["直航与本地部件堆场", "Direct export and local supply yard"],
      detail: ["增加 3 批直航舱位、2 批港区装卸与 2 批本地部件供料。直航每批省 1 点。使用本地部件可以为出货腾出装卸。",
        "Add three direct slots, two handling lots and two lots of local modules. Save one point per direct lot. Locally sourced modules leave more room for loading exports."],
      limits: {batuAmpar: 2, batamDirect: 3, batamLocal: 2}, rates: {"direct-cost": -1},
    },
    "batam-continuity-hub": {
      label: ["直航与备用装卸枢纽", "Direct export and reserve handling hub"],
      detail: ["二期增加 4 批直航舱位、3 批港区装卸、3 批本地部件与 2 批成品供货。直航每批再省 1 点。检修时最多保住 4 批装卸、2 批直航和 3 批本地部件产能。",
        "Add four direct slots, three handling lots, three lots of local modules and two lots of factory supply. Save another point per direct lot. During maintenance, protect up to four handling lots, two direct slots and three lots of local parts."],
      limits: {batuAmpar: 3, batamDirect: 4, batamLocal: 3, batamSupply: 2}, rates: {"direct-cost": -1},
      relief: {batuAmpar: 4, batamDirect: 2, batamLocal: 3},
    },
  };
  const klang = {
    ...batam, scenarioVersion: "apac-strait-links-2024-25-v35", rulesetVersion: "corridor-v55",
    projectRules: "regional-openings-v13",
  };
  const klangOpenings = {
    ...batamOpenings,
    "selangor-main-yard": {
      label: ["海峡转运堆场", "Strait transshipment yard"],
      detail: ["增加 3 批巴生港共用装卸与 1 批巴淡支线舱位。来自四川和柔佛的货物通过巴生港出海时，港区按实际装卸收取费用。",
        "Add three lots of shared Port Klang handling and one Batam feeder slot. The port earns handling fees on Sichuan and Johor cargo carried through Klang."],
    },
    "selangor-main-hub": {
      label: ["干支线接驳枢纽", "Mainline–feeder hub"],
      detail: ["二期增加 5 批港区装卸与 3 批巴淡支线舱位。枢纽投运后，可用末四年的外地货运量争取港口枢纽胜利。",
        "Add five handling lots and three Batam feeder slots. Once the hub opens, freight from other regions can qualify you for a port hub victory in the final four years."],
    },
    "selangor-backup-yard": {
      label: ["巴生谷出口集货场", "Klang Valley export yard"],
      detail: ["增加 3 批本地集货与 1 批部件集货。莎阿南货物仍和其他地区共用巴生港装卸。",
        "Add three lots of local haulage and one lot of component consolidation. Shah Alam freight still shares Port Klang handling with other regions."],
    },
    "selangor-continuity-hub": {
      label: ["巴生谷应急集运枢纽", "Klang Valley continuity hub"],
      detail: ["增加 3 批本地集货及 3 批部件集货。检修时，港区装卸与部件集货分别最多保住 4 批运力。",
        "Add three lots each of local haulage and module consolidation. During disruptions protect up to four lots each of terminal handling and module consolidation."],
    },
  };
  const kyushu = {
    ...klang, scenarioVersion: "apac-strait-links-2024-25-v36", rulesetVersion: "corridor-v56",
    projectRules: "regional-openings-v14",
  };
  const kyushuOpenings = {
    ...klangOpenings,
    "kyushu-main-yard": {
      label: ["博多精密货物集运场", "Hakata precision freight yard"],
      detail: ["沿熊本—博多通道增配 3 批设备、3 批陆运、3 批装卸、2 批直航舱位和 1 批晶圆供货。两类货仍共用陆运和港区。",
        "Add three equipment lots, three inland lots, three handling lots, two direct slots and one wafer lot. Both industries share the Kumamoto road and Hakata terminal."],
      limits: {kyushuProduction: 3, kumamotoRoad: 3, hakata: 3, hakataDirect: 2, kyushuWafers: 1},
    },
    "kyushu-main-hub": {
      label: ["熊本—博多精密物流枢纽", "Kumamoto–Hakata precision hub"],
      detail: ["再增加 5 批设备、6 批陆运、5 批装卸、3 批直航舱位、1 批晶圆供货和 2 批赴高雄运力。台湾实际采购将决定晶圆增产能卖出多少。",
        "Add five equipment lots, six inland lots, five handling lots, three direct slots, one wafer lot and two Kaohsiung slots. Taiwan’s purchases determine how much added wafer supply sells."],
      limits: {kyushuProduction: 5, kumamotoRoad: 6, hakata: 5, hakataDirect: 3, kyushuWafers: 1, japanTaiwan: 2},
    },
    "kyushu-backup-yard": {
      label: ["北九州原料联运计划", "Kitakyushu materials logistics plan"],
      detail: ["将共用开发用地用于北九州原料调度。配套增加 5 批码头处理、3 批进厂、2 批钢材直航、1 批现货冶金煤和两种原料各 2 批库容。",
        "Commit the development site to Kitakyushu materials logistics. Add five dock lots, three inbound lots, two direct steel slots, one spot coal lot and two storage spaces for each input."],
      limits: {kitakyushuBulk: 5, yawataReceipt: 3, steelDirect: 2, yawataCoalSpot: 1, yawataOreStore: 2, yawataCoalStore: 2},
    },
    "kyushu-continuity-hub": {
      label: ["北九州散货与钢材枢纽", "Kitakyushu bulk and steel hub"],
      detail: ["增加 5 批装卸、4 批进厂、3 批轧钢、3 批钢材直航以及铁矿和冶金煤各 2 批库容。检修时最多保住 5 批装卸和 3 批进厂。",
        "Add five dock lots, four inbound lots, three rolling lots, three direct steel slots and two storage spaces per material. Protect up to five dock lots and three inbound lots during disruptions."],
      limits: {kitakyushuBulk: 5, yawataReceipt: 4, steelMill: 3, steelDirect: 3, yawataOreStore: 2, yawataCoalStore: 2},
      relief: {kitakyushuBulk: 5, yawataReceipt: 3},
    },
  };
  const pilbara = {
    ...kyushu, scenarioVersion: "apac-strait-links-2024-25-v37", rulesetVersion: "corridor-v57",
    projectRules: "regional-openings-v15",
  };
  const pilbaraOpenings = {
    ...kyushuOpenings,
    "pilbara-main-yard": {
      label: ["黑德兰直出集运场", "Hedland export yard"],
      detail: ["增加 1 批矿区出货、3 批进港铁路、3 批装船与 2 批黑德兰直出运力。黑德兰直出每批少付 1 点运费。",
        "Add one mine lot, three rail lots, three loading lots and two Hedland export slots. Save one freight point per lot on Hedland direct exports."],
      limits: {oreProduction: 1, hedlandRail: 3, hedlandBulk: 3, hedlandMarket: 2}, rates: {"bulk-market": -1},
    },
    "pilbara-main-hub": {
      label: ["黑德兰铁矿直出枢纽", "Hedland ore export hub"],
      detail: ["再增加 1 批矿区出货、4 批进港铁路、4 批装船与 3 批直出运力。矿区仍要同时供给直出和九州订单。",
        "Add one mine lot, four rail lots, four loading lots and three direct slots. The mines still supply both direct exports and Kyushu orders."],
      limits: {oreProduction: 1, hedlandRail: 4, hedlandBulk: 4, hedlandMarket: 3},
    },
    "pilbara-backup-yard": {
      label: ["丹皮尔分流调度场", "Dampier diversion yard"],
      detail: ["增加 3 批丹皮尔铁路运力和 1 批直出运力。丹皮尔直出每批少付 1 点运费。装船能力仍由丹皮尔泊位决定。",
        "Add three Dampier rail lots and one direct slot. Save one freight point per lot on Dampier direct exports. The berths still set the loading limit."],
      limits: {dampierRail: 3, dampierMarket: 1}, rates: {"alternate-bulk": -1},
    },
    "pilbara-continuity-hub": {
      label: ["丹皮尔备用发运枢纽", "Dampier continuity hub"],
      detail: ["再增加 3 批丹皮尔铁路与 3 批直出运力。减容时最多保住 4 批铁路、2 批装船和 4 批矿区出货。",
        "Add three Dampier rail lots and three direct slots. Protect up to four rail lots, two loading lots and four mine lots during disruption."],
      limits: {dampierRail: 3, dampierMarket: 3}, relief: {dampierRail: 4, dampierBulk: 2, oreProduction: 4},
    },
  };
  const taiwan = {
    ...pilbara, scenarioVersion: "apac-strait-links-2024-25-v38", rulesetVersion: "corridor-v58",
    projectRules: "regional-openings-v16",
  };
  const taiwanOpenings = {
    ...pilbaraOpenings,
    "taiwan-main-yard": {
      label: ["高雄晶圆接卸场", "Kaohsiung wafer receiving yard"],
      detail: ["增加 2 批验收、2 批集疏运、2 批高雄装卸和 1 批楠梓封测。进口晶圆每批少付 1 点到厂运费。",
        "Add two wafer intake, drayage and terminal lots, plus one packaging lot. Save one point per lot on incoming wafers."],
      limits: {taiwanIntake: 2, nanzihRoad: 2, kaohsiung: 2, taiwanPackaging: 1}, rates: {"nanzih-intake": -1},
    },
    "taiwan-main-hub": {
      label: ["高雄—楠梓晶圆联运枢纽", "Kaohsiung–Nanzih wafer hub"],
      detail: ["再增加 3 批进口验收、4 批集疏运、3 批高雄装卸和 2 批赴海防舱位。直航仍按原有船期分配。",
        "Add three intake, four drayage, three handling and two Hai Phong lots. Direct exports use the existing sailings."],
      limits: {taiwanIntake: 3, nanzihRoad: 4, kaohsiung: 3, taiwanHaiPhong: 2},
    },
    "taiwan-backup-yard": {
      label: ["楠梓本地晶圆协作场", "Nanzih local wafer yard"],
      detail: ["把共同开发用地的投资配到 3 批本地晶圆、1 批楠梓封测与 1 批高雄直航。本地晶圆可直接到厂。",
        "Commit the development site to three local wafer lots, one packaging lot and one direct slot. Local wafers go straight to the factory."],
      limits: {taiwanLocal: 3, taiwanDirect: 1, taiwanPackaging: 1},
    },
    "taiwan-continuity-hub": {
      label: ["楠梓本地供料枢纽", "Nanzih local supply hub"],
      detail: ["再增加 4 批本地晶圆、2 批封测与 3 批高雄直航。减容时最多各保住 4 批本地晶圆和封测产能。",
        "Add four local wafer lots, two packaging lots and three direct slots. Protect up to four lots each of local wafers and packaging during disruption."],
      limits: {taiwanLocal: 4, taiwanPackaging: 2, taiwanDirect: 3}, relief: {taiwanLocal: 4, taiwanPackaging: 4},
    },
  };
  const odisha = {
    ...taiwan, scenarioVersion: "apac-strait-links-2024-25-v39", rulesetVersion: "corridor-v59",
    projectRules: "regional-openings-v17",
  };
  const odishaOpenings = {
    ...taiwanOpenings,
    "odisha-main-yard": {
      label: ["帕拉迪普港铁周转场", "Paradip port–rail transfer yard"],
      detail: ["增加 4 批双向港铁周转和 3 批装卸。煤炭进厂与钢材出港每批各少付 1 点铁路运费。",
        "Add four two-way rail lots and three handling lots. Save one rail freight point per lot on incoming coal and outgoing steel."],
      limits: {paradipRail: 4, paradipHandling: 3}, rates: {"paradip-rail": -1},
    },
    "odisha-main-hub": {
      label: ["帕拉迪普钢材联运枢纽", "Paradip steel logistics hub"],
      detail: ["再增加 5 批双向铁路、5 批港口装卸、3 批钢材直航和 3 批轧制产量。增产仍需铁矿和冶金煤。",
        "Add five two-way rail lots, five dock lots, three direct sailings and three rolling lots. Higher output still needs iron ore and coking coal."],
      limits: {odishaMill: 3, paradipRail: 5, paradipHandling: 5, paradipDirect: 3},
    },
    "odisha-backup-yard": {
      label: ["卡林加纳加尔冶金煤缓冲场", "Kalinganagar coal buffer yard"],
      detail: ["增加 2 批双向港铁周转、4 批煤库库容和 2 批现货到厂能力。已入库的煤可供次年生产。",
        "Add two two-way rail lots, four stock spaces and two spot coal lots. Stocked coal is available next year."],
      limits: {paradipRail: 2, odishaStore: 4, odishaCoalSpot: 2},
    },
    "odisha-continuity-hub": {
      label: ["卡林加纳加尔保供枢纽", "Kalinganagar supply continuity hub"],
      detail: ["再增加 2 批港铁周转、3 批赴大士港舱位、3 批库容和 1 批钢材产量。减容时最多各保住 4 批港铁周转和装卸。",
        "Add two rail lots, three Tuas lots, three stock spaces and one steel lot. Protect up to four rail and four handling lots during disruptions."],
      limits: {paradipRail: 2, paradipTuas: 3, odishaStore: 3, odishaMill: 1}, relief: {paradipRail: 4, paradipHandling: 4},
    },
  };
  const sichuanRail = {...odisha, scenarioVersion: "apac-strait-links-2024-25-v40", rulesetVersion: "corridor-v60",
    projectRules: "regional-openings-v18"};
  const bookingPlans = {...sichuanRail, scenarioVersion: "apac-strait-links-2024-25-v41", rulesetVersion: "corridor-v61",
    type: "order", field: "bookingPlan"};
  const dalianGateway = {...sichuanRail, scenarioVersion: "apac-strait-links-2024-25-v42", rulesetVersion: "corridor-v62",
    projectRules: "regional-openings-v19"};
  const hazardContinuity = {...dalianGateway, scenarioVersion: "apac-strait-links-2024-25-v43", rulesetVersion: "corridor-v63",
    projectRules: "regional-openings-v20"};
  const sichuanOpenings = {...odishaOpenings,
    "sichuan-backup-terminal": {label: ["北部湾备用舱位扩容", "Beibu Gulf reserve sailings"],
      detail: ["投运后，北部湾航线每年增加 2 批舱位。", "Add room for two more lots a year on Beibu Gulf sailings."]},
  };
  const inlandRoutes = ["sichuan-khorgos", "sichuan-dostyk"];
  const inlandRoute = (arm, label, source) => ({cargo: "sichuan", label, source, color: "#8cc7f3",
    path: ["chengdu-urumqi", `${arm}-approach-back`, `${arm}-crossing-back`, `${arm}-domestic-back`, "kazakhstan-receipt"],
    rates: ["trunk", `${arm}-haul`, "kaz-transfer"], since: sichuanRail.projectRules, dispatchOnly: true});
  const hazardOpenings = {...sichuanOpenings,
    "haiphong-continuity-hub": {...sichuanOpenings["haiphong-continuity-hub"],
      detail: ["二期扩充本地部件、装配、集疏运和直航。检修或台风减容时，备用设备和调度最多保住 3 批装卸和 4 批本地部件产能，以实际受限环节为准。",
        "Expand local parts, assembly, drayage and direct exports. During maintenance or a typhoon, reserve equipment and scheduling can preserve up to three handling lots and four local parts lots at affected links."],
    },
  };
  const scenario = {...base, version: hazardContinuity.scenarioVersion, rulesetVersion: hazardContinuity.rulesetVersion,
    hazardProjectReliefSince: hazardContinuity.projectRules,
    edges: {...base.edges, "chengdu-urumqi": {from: "qingbaijiang", to: "urumqi", limit: "continentalRail",
      via: [[104.74, 31.47], [105.83, 32.45], [106.16, 32.98], [106.73, 33.33], ...base.edges["western-trunk-back"].via]}},
    routes: {...base.routes,
      [inlandRoutes[0]]: inlandRoute("south", ["成都经霍尔果斯至阿拉木图", "Chengdu to Almaty via Khorgos"], "chengduKhorgos"),
      [inlandRoutes[1]]: inlandRoute("north", ["成都经阿拉山口至阿拉木图", "Chengdu to Almaty via Alashankou"], "chengduAlashankou"),
    },
    dispatch: {...base.dispatch, sichuan: {...base.dispatch.sichuan, options: {...base.dispatch.sichuan.options,
      "central-asia": {label: ["优先中亚铁路", "Prioritize Central Asia rail"], routes: inlandRoutes, since: sichuanRail.projectRules},
    }}},
    strategy: {...base.strategy, transit: {
      selangor: {node: "klang", project: "selangor-main-hub", target: 8, since: klang.projectRules, source: "klangGateway"},
      liaoning: {node: "dalian-port", project: "liaoning-main-hub", target: 12, since: dalianGateway.projectRules,
        source: "dalianDayaowan", nextConstruction: "dalian-direct"},
    }},
    sources: {...base.sources, tuasAutomation: [
      ["新加坡交通部 · 大士港电动化设备", "Singapore MOT · Electrified equipment at Tuas"],
      "https://www.mot.gov.sg/news-resources/newsroom/enhancing-singapore-s-connectivity-securing-our-future/",
    ], dalianDayaowan: [
      ["辽宁省政府 · 东北至大窑湾铁水联运", "Liaoning government · Northeast–Dayaowan rail–sea freight"],
      "https://www.ln.gov.cn/web/qmzx/lnsqmzxxtpsnxd/lnzxd/bm/2024112609304759474/index.shtml",
    ], harbinEast: [
      ["黑龙江省 · 东向跨境及陆海联运通道", "Heilongjiang province · Eastern rail and rail–sea corridors"],
      "https://qjd.zwfw.hlj.gov.cn/zczx/zwzx/art/2026/art_e0cb7ed56d19468a836bfe0042ebf086.html",
    ], urumqiWest: [
      ["乌鲁木齐市政府 · 国际陆港与中亚班列", "Urumqi government · Dry-port rail services to Central Asia"],
      "https://www.wlmq.gov.cn/wlmqs/c119052/202411/8c2ef118aa994fad8e436725349dca81.shtml",
    ], busanNewPort: [
      ["釜山港务公社 · 新港开发", "Busan Port Authority · New Port development"],
      "https://www.busanpa.com/eng/index.bpa?menuCd=DOM_000000201005001000",
    ], batamDirectCall: [
      ["巴淡管理局 · 巴图安帕港对华直航", "BP Batam · Batu Ampar direct service to China"],
      "https://bpbatam.go.id/untuk-pertama-kalinya-muhammad-rudi-berhasil-buka-direct-call-batam-china/",
    ], klangGateway: [
      ["巴生港务局 · 港区与航道", "Port Klang Authority · Terminals and approaches"],
      "https://www.pka.gov.my/phocadownload/Publication/MARINE%20HANDBOOK%20LPK.pdf",
    ], klangWestports: [
      ["西港运营方 · 集装箱码头布置", "Westports · Container terminal layout"],
      "https://www.westportsholdings.com/wp-content/uploads/2022/06/Westport-Corporate-Brochure-2024-PDF.pdf#page=11",
    ], hakataTerminal: [
      ["福冈市 · 博多港岛城集装箱码头", "Fukuoka City · Hakata Island City container terminal"],
      "https://www.city.fukuoka.lg.jp/kowan/k-kikaku/hakata-port/terminal.html",
    ], pilbaraDampier: [
      ["力拓 · 丹皮尔铁矿码头与铁路", "Rio Tinto · Dampier iron ore terminals and rail"],
      "https://www.riotinto.com/en/operations/anz/western-australia/cape-lambert-and-dampier-ports",
    ], kaohsiungWaferFabs: [
      ["台积电 · 2025 年报高雄晶圆厂布局", "TSMC · 2025 annual report, Kaohsiung fabs"],
      "https://investor.tsmc.com/static/annualReports/2025/english/index.html",
    ], odishaRailLogistics: [
      ["塔塔钢铁 · 焦达装车和卡林加纳加尔原料物流", "Tata Steel · Joda loading and Kalinganagar materials logistics"],
      "https://www.tatasteel.com/investors/integrated-report-2024-25/manufactured-capital.html",
    ], chengduKhorgos: [
      ["国家发展改革委 · 成都班列经霍尔果斯", "National Development and Reform Commission · Chengdu trains via Khorgos"],
      "https://en.ndrc.gov.cn/netcoo/achievements/202303/t20230321_1352188.html",
    ], chengduAlashankou: [
      ["卢森堡政府 · 班列经阿拉山口抵达成都青白江", "Luxembourg government · Qingbaijiang rail service via Alashankou"],
      "https://gouvernement.lu/en/actualites/toutes_actualites/communiques/2019/04-avril/04-freight-train-luxembourg-china.html",
    ]},
    saveRevisions: [...base.saveRevisions, initial, northeast, mekong, queensland, tuas, dalian, harbin, urumqi, haiphong,
      northeastOrders, senai, busan, batam, klang, kyushu, pilbara, taiwan, odisha, sichuanRail, bookingPlans, dalianGateway, hazardContinuity],
    marketRulesets: {...base.marketRulesets, [northeastOrders.marketRules]: [{
      id: "northeast-export-orders", label: ["东北亚出口增单", "Additional Northeast Asia export orders"],
      first: 21, last: 24, focus: "world-northeast", orders: {heilongjiang: 3, primorye: 1},
    }]},
    projectRulesets: {...base.projectRulesets, [initial.projectRules]: openings, [northeast.projectRules]: northeastOpenings,
      [mekong.projectRules]: mekongOpenings, [queensland.projectRules]: queenslandOpenings,
      [tuas.projectRules]: tuasOpenings, [dalian.projectRules]: dalianOpenings, [harbin.projectRules]: harbinOpenings,
      [urumqi.projectRules]: urumqiOpenings, [haiphong.projectRules]: haiphongOpenings, [senai.projectRules]: senaiOpenings,
      [busan.projectRules]: busanOpenings, [batam.projectRules]: batamOpenings, [klang.projectRules]: klangOpenings,
      [kyushu.projectRules]: kyushuOpenings, [pilbara.projectRules]: pilbaraOpenings, [taiwan.projectRules]: taiwanOpenings,
      [odisha.projectRules]: odishaOpenings, [sichuanRail.projectRules]: sichuanOpenings, [dalianGateway.projectRules]: sichuanOpenings,
      [hazardContinuity.projectRules]: hazardOpenings}};
  freezeScenarioInputs(scenario);
  return scenario;
}
