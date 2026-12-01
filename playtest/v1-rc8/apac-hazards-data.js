const apacTyphoonRules = "apac-typhoons-v1";
const apacDisasterRules = "apac-disasters-v1";
const apacAnnouncedDisasterRules = "apac-disasters-v2";
const apacRecurringDisasterRules = "apac-disasters-v3";
const apacHazardAidRules = "apac-disasters-v4";
const apacPortRecoveryRules = "apac-disasters-v5";
const apacRailHazardRules = "apac-disasters-v6";
const apacYellowSeaHazardRules = "apac-disasters-v7";

function createApacHazardScenario(base) {
  const typhoonRevision = {scenarioVersion: "apac-strait-links-2024-25-v6", rulesetVersion: "corridor-v26", hazardRules: apacTyphoonRules};
  const disasterRevision = {scenarioVersion: "apac-strait-links-2024-25-v7", rulesetVersion: "corridor-v27", hazardRules: apacDisasterRules};
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v8", rulesetVersion: "corridor-v28", hazardRules: apacAnnouncedDisasterRules};
  const sources = {...base.sources,
    haiPhongYagi: [["海防海事港务局 · 台风摩羯应对及恢复", "Hai Phong Maritime Administration · Response and recovery after Typhoon Yagi"],
      "https://cangvuhaiphong.gov.vn/cang-vu-hang-hai-hai-phong-trien-khai-cong-tac-ung-pho-khac-phuc-hau-qua-bao-so-3-yagi-va-lu-quet-tai-khu-vuc-cang-bien-hai-phong/"],
    kaohsiungKrathon: [["中央气象署 · 台风山陀儿路径与警报", "Central Weather Administration · Typhoon Krathon track and warnings"],
      "https://rdc28.cwa.gov.tw/TDB/public/typhoon_detail?typhoon_id=202418"],
    kumamotoEarthquake: [["索尼集团 · 2016 年熊本地震后的工厂停产", "Sony Group · Factory suspension after the 2016 Kumamoto earthquakes"],
      "https://www.sony.com/en/SonyInfo/News/Press/201604/16-039E/"],
    odishaTsunami: [["印度地球科学部 · 奥迪沙沿海海啸预警与准备", "Indian Ministry of Earth Sciences · Tsunami preparedness along the Odisha coast"],
      "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2247541&lang=1&reg=3"],
  };
  const typhoonSites = {
    "haiphong-typhoon": {kind: "typhoon", node: "lach-huyen", source: "haiPhongYagi", weight: 5,
      advanceNotice: 1, disruption: [100, 60, 30], loss: {lachHuyen: 5, haiPhongDirect: 7},
      hardening: "lach-huyen-storm-hardening", repair: "lach-huyen-storm-repair", protection: 50, fallback: "singapore"},
    "kaohsiung-typhoon": {kind: "typhoon", node: "kaohsiung", source: "kaohsiungKrathon", weight: 4,
      advanceNotice: 1, disruption: [100, 60, 30], loss: {kaohsiung: 9, taiwanDirect: 6},
      hardening: "kaohsiung-storm-hardening", repair: "kaohsiung-storm-repair", protection: 50, fallback: "busan"},
  };
  const sites = {...typhoonSites,
    "kumamoto-earthquake": {
      kind: "earthquake", node: "kikuyo", source: "kumamotoEarthquake", weight: 3,
      advanceNotice: 0, disruption: [100, 65, 35], loss: {kyushuWafers: 5, kyushuProduction: 7, kumamotoRoad: 5},
      hardening: "kikuyo-seismic-isolation", repair: "kikuyo-line-restart", protection: 60,
      dependentCargo: "kyushu-taiwan-wafers",
    },
    "paradip-tsunami": {
      kind: "tsunami", node: "paradip", source: "odishaTsunami", weight: 3,
      advanceNotice: 0, disruption: [100, 70, 35], loss: {paradipHandling: 10, paradipRail: 4},
      hardening: "paradip-coastal-protection", repair: "paradip-dock-reopening", protection: 50,
      dependentCargo: "queensland-odisha-coal", warehouse: "odisha-coal",
    },
  };
  const disasterConfig = {firstYear: 8, lastYear: 17, quietWeight: 5, sites};
  const naturalHazards = {
    [apacTyphoonRules]: {firstYear: 8, lastYear: 17, quietWeight: 5, sites: typhoonSites},
    [apacDisasterRules]: disasterConfig,
    [apacAnnouncedDisasterRules]: {...disasterConfig, announcedOnly: true},
  };
  const response = (hazard, plot, cost, available, label, detail) =>
    ({node: sites[hazard].node, hazard, plot, cost, available, years: 1, upkeep: 0, label, detail});
  const projects = {...base.projects,
    "lach-huyen-storm-hardening": response("haiphong-typhoon", "storm-protection", 21, 2,
      ["沥县港防风加固", "Lach Huyen storm hardening"],
      ["加固港口供电和进港设施，降低台风导致的减容。须在登陆前完工。", "Protect port power and access to reduce typhoon capacity losses. Complete before landfall."]),
    "lach-huyen-storm-repair": response("haiphong-typhoon", "storm-recovery", 26, 9,
      ["沥县港应急抢修", "Lach Huyen emergency repair"],
      ["抢修进港设施和码头，本年结算时恢复台风损失的运力。", "Repair port access and handling to recover typhoon-related capacity at this year's settlement."]),
    "kaohsiung-storm-hardening": response("kaohsiung-typhoon", "storm-protection", 25, 2,
      ["高雄港防风加固", "Kaohsiung storm hardening"],
      ["加固港口供电与装卸设备，降低台风导致的减容。须在登陆前完工。", "Protect port power and handling equipment to reduce typhoon capacity losses. Complete before landfall."]),
    "kaohsiung-storm-repair": response("kaohsiung-typhoon", "storm-recovery", 34, 9,
      ["高雄港应急抢修", "Kaohsiung emergency repair"],
      ["抢修进港设施和码头，本年结算时恢复台风损失的运力。", "Repair port access and handling to recover typhoon-related capacity at this year's settlement."]),
    "kikuyo-seismic-isolation": response("kumamoto-earthquake", "seismic-protection", 28, 2,
      ["菊阳产线抗震工程", "Kikuyo seismic retrofit"],
      ["加固关键设备与产线支撑，预先降低地震造成的产能损失。", "Secure critical equipment and line supports to reduce capacity lost to an earthquake."]),
    "kikuyo-line-restart": response("kumamoto-earthquake", "line-recovery", 32, 9,
      ["菊阳产线复产工程", "Kikuyo production restart"],
      ["修复停产设备与出货环节，本年结算时恢复地震造成的产能损失。", "Repair machinery and outbound handling to recover earthquake-related capacity at this year's settlement."]),
    "paradip-coastal-protection": response("paradip-tsunami", "coastal-protection", 25, 2,
      ["帕拉迪普沿海防护工程", "Paradip coastal protection"],
      ["提高关键设备位置并加固港铁接口，预先降低海啸造成的减容。", "Elevate critical equipment and protect the port–rail interface to reduce tsunami-related capacity losses."]),
    "paradip-dock-reopening": response("paradip-tsunami", "dock-recovery", 30, 9,
      ["帕拉迪普复航工程", "Paradip dock reopening"],
      ["清障并恢复装卸和港铁接驳，本年结算时恢复海啸造成的运力损失。", "Clear the dock and restore handling and rail access to recover tsunami-related capacity at this year's settlement."]),
  };
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, typhoonRevision, disasterRevision, revision], naturalHazards, projects, sources};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacRecurringHazardScenario(base) {
  const prior = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v11", rulesetVersion: "corridor-v31",
    hazardRules: apacRecurringDisasterRules, contractResponseRules: prior.contractResponseRules};
  const naturalHazards = {...base.naturalHazards, [revision.hazardRules]: {
    ...base.naturalHazards[prior.hazardRules], recurrence: {firstYear: 14, lastYear: 21, quietWeight: 12},
  }};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], naturalHazards};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacHazardAidScenario(base) {
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v13", rulesetVersion: "corridor-v33",
    hazardRules: apacHazardAidRules, contractResponseRules, stockRules};
  const config = base.naturalHazards[hazardRules];
  const earthquake = "kumamoto-earthquake";
  const sites = {...config.sites, [earthquake]: {...config.sites[earthquake],
    aid: {cost: 12, shares: [4, 6, 8, 10], relief: {kyushuWafers: 2, kumamotoRoad: 2}},
  }};
  const naturalHazards = {...base.naturalHazards, [revision.hazardRules]: {...config, sites}};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], naturalHazards};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacPortRecoveryScenario(base) {
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v14", rulesetVersion: "corridor-v34",
    hazardRules: apacPortRecoveryRules, contractResponseRules, stockRules};
  const config = base.naturalHazards[hazardRules];
  const tsunami = "paradip-tsunami";
  const sites = {...config.sites, [tsunami]: {...config.sites[tsunami],
    aid: {cost: 16, shares: [3, 5, 11, 13], relief: {paradipHandling: 4, paradipRail: 3},
      ownerCanPropose: true, finishedCargo: "odisha-steel"},
  }};
  const naturalHazards = {...base.naturalHazards, [revision.hazardRules]: {...config, sites}};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], naturalHazards};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacRailHazardScenario(base) {
  const {hazardRules, contractResponseRules, stockRules} = base.saveRevisions.at(-1);
  const revision = {scenarioVersion: "apac-strait-links-2024-25-v19", rulesetVersion: "corridor-v39",
    hazardRules: apacRailHazardRules, contractResponseRules, stockRules};
  const id = "altynkol-earthquake";
  const site = {kind: "earthquake", node: "altynkol", source: "iliValleySeismology", weight: 2,
    advanceNotice: 0, disruption: [100, 55, 25], loss: {khorgos: 6}, protection: 50, fallback: "dostyk",
    hardening: "altynkol-seismic-hardening", repair: "altynkol-rail-reopening"};
  const config = base.naturalHazards[hazardRules];
  const naturalHazards = {...base.naturalHazards, [revision.hazardRules]: {
    ...config, sites: {...config.sites, [id]: site}, quietWeight: config.quietWeight - site.weight,
    recurrence: {...config.recurrence, quietWeight: config.recurrence.quietWeight - site.weight},
  }};
  const works = {node: site.node, hazard: id, years: 1, upkeep: 0};
  const projects = {...base.projects,
    [site.hardening]: {...works, plot: "rail-seismic-protection", cost: 23, available: 2,
      label: ["阿腾科里换装场抗震", "Altynkol transfer yard retrofit"],
      detail: ["加固换装设备支撑和检修通道。地震前投运可减轻南线换装减容。", "Reinforce transfer equipment and rail access. Complete before the earthquake to reduce loss of southern transfer capacity."]},
    [site.repair]: {...works, plot: "rail-seismic-recovery", cost: 28, available: 9,
      label: ["阿腾科里铁路抢修", "Altynkol rail reopening"],
      detail: ["校验轨道并恢复换装，本年结算时解除地震造成的南线减容。", "Inspect tracks and restore transfers. Earthquake limits are lifted at this year's settlement."]},
  };
  const sources = {...base.sources, iliValleySeismology: [
    ["美国地质调查局 · 伊犁河谷附近地震目录", "USGS · Earthquake near the Ili Valley"],
    "https://earthquake.usgs.gov/earthquakes/eventpage/us7000sqlk",
  ]};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], naturalHazards, projects, sources};
  freezeScenarioInputs(scenario);
  return scenario;
}

function createApacYellowSeaHazardScenario(base) {
  const prior = base.saveRevisions.at(-1);
  const revision = {...prior, scenarioVersion: "apac-strait-links-2024-25-v20", rulesetVersion: "corridor-v40",
    hazardRules: apacYellowSeaHazardRules};
  const id = "lianyungang-typhoon";
  const site = {kind: "typhoon", node: "lianyungang", source: "jiangsuMaritimeTyphoon", weight: 1,
    advanceNotice: 1, disruption: [100, 55, 25], loss: {lygHandling: 9, lygFeeder: 5, lygDirect: 4},
    protection: 55, fallback: "inland", dependentCargo: "jiangsu-johor-modules",
    hardening: "lyg-storm-hardening", repair: "lyg-storm-reopening"};
  const config = base.naturalHazards[prior.hazardRules];
  // Reassign the end of the quiet interval so established event draws keep their order.
  const extendWindow = (window) => ({...window, quietWeight: window.quietWeight - site.weight, quietBefore: id});
  const naturalHazards = {...base.naturalHazards, [revision.hazardRules]: {
    ...extendWindow(config), sites: {...config.sites, [id]: site}, recurrence: extendWindow(config.recurrence),
  }};
  const works = {node: site.node, hazard: id, years: 1, upkeep: 0};
  const projects = {...base.projects,
    [site.hardening]: {...works, plot: "storm-protection", cost: 22, available: 2,
      label: ["连云港港区防台加固", "Lianyungang storm hardening"],
      detail: ["加固海铁换装场的供电和装卸设备，预警年完工可减少台风造成的减容。", "Protect rail–sea handling equipment and power during the watch to reduce capacity losses at landfall."]},
    [site.repair]: {...works, plot: "storm-recovery", cost: 28, available: 9,
      label: ["连云港海铁抢修", "Lianyungang rail–sea reopening"],
      detail: ["检查装卸设备、恢复供电与接驳，本年结算时解除台风造成的减容。", "Inspect handling equipment and restore power and connections to lift storm-related capacity limits at this year's settlement."]},
  };
  const sources = {...base.sources, jiangsuMaritimeTyphoon: [
    ["江苏海事局 · 防御台风应急预案", "Jiangsu Maritime Safety Administration · Typhoon response plan"],
    "https://www.js.msa.gov.cn/art/2025/6/9/art_11442_1553469.html",
  ]};
  const scenario = {...base, version: revision.scenarioVersion, rulesetVersion: revision.rulesetVersion,
    saveRevisions: [...base.saveRevisions, revision], naturalHazards, projects, sources};
  freezeScenarioInputs(scenario);
  return scenario;
}
