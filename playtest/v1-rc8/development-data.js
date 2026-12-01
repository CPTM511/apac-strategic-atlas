const developmentYears = 12;
const constructionLimit = 2;
const chengduRailTerminalPoint = [104.30625, 30.83885];
const projectPlan = (label, blurb, cost, years, upkeep, effects) => ({label, blurb, cost, years, upkeep, effects});

const projectPlans = {
  dock: projectPlan(
    ["集装箱堆场升级", "Container Yard Upgrade"],
    ["腾出码头周转空间，增加海运运能。自动化设备需要额外供电。", "Free up terminal space and increase freight capacity. Automated equipment needs more power."],
    29, 2, 2, {output: 10, jobs: 5, freight: 19, powerDemand: 5},
  ),
  air: projectPlan(
    ["航空货运中心", "Air Cargo Centre"],
    ["增加高时效货物的处理能力，为物流提供另一条通道。", "Handle more time-sensitive cargo and add another freight option."],
    28, 2, 2, {output: 12, jobs: 5, freight: 14, powerDemand: 5},
  ),
  rail: projectPlan(
    ["铁路联运中心", "Rail Intermodal Hub"],
    ["增加铁路和公路之间的转运能力，让工业区更容易发货。", "Expand rail-to-road transfer capacity so manufacturers can move more freight."],
    31, 2, 2, {output: 9, jobs: 6, freight: 23, powerDemand: 3},
  ),
  digital: projectPlan(
    ["供应链服务中心", "Supply Chain Services Centre"],
    ["通过订舱、仓储和调度服务增加产出，减少空驶和重复转运。", "Grow booking and dispatch services while reducing empty runs and repeated transfers."],
    19, 1, 1, {output: 15, jobs: 6, freightDemand: -5, powerDemand: 3},
  ),
  industry: projectPlan(
    ["先进制造园", "Advanced Manufacturing Park"],
    ["增加制造产出和岗位。投运后，货运与电力需求都将上升。", "Add manufacturing output and jobs. An operating park increases freight and power demand."],
    36, 3, 3, {output: 24, jobs: 15, freightDemand: 12, powerDemand: 14},
  ),
  upgrade: projectPlan(
    ["生产线技改", "Factory Modernisation"],
    ["用较短工期提高存量产线的产出，仍需留出物流与用电余量。", "Upgrade existing lines on a shorter schedule while reserving freight and power headroom."],
    24, 2, 2, {output: 17, jobs: 8, freightDemand: 6, powerDemand: 8},
  ),
  grid: projectPlan(
    ["电网与储能扩容", "Grid and Storage Upgrade"],
    ["增加可用供电容量，为工业增长和用电高峰留出余量。", "Increase available power for industry growth and demand peaks."],
    28, 2, 2, {power: 25, live: 2},
  ),
  efficiency: projectPlan(
    ["用电效率改造", "Energy Efficiency Retrofit"],
    ["改造用电设备并管理峰值需求，释放现有供电容量。", "Retrofit equipment and manage peak demand to free up existing capacity."],
    17, 1, 1, {output: 4, jobs: 2, powerDemand: -10},
  ),
  city: projectPlan(
    ["住房与公共交通", "Housing and Public Transit"],
    ["改善通勤与公共服务，提高宜居度并增加服务岗位。", "Improve commutes and local services, raising livability and creating service jobs."],
    24, 2, 2, {jobs: 8, live: 16, freightDemand: -2, powerDemand: 2},
  ),
  skills: projectPlan(
    ["职业培训与就业", "Skills and Employment Programme"],
    ["增加技术和服务岗位，改善居民获得就业的机会。", "Create skilled and service jobs and improve access to work."],
    16, 1, 1, {output: 6, jobs: 11, live: 6},
  ),
  research: projectPlan(
    ["产业研发中心", "Applied Research Centre"],
    ["增加高附加值产出与技术岗位，所需货运少于制造园。", "Create high-value output and skilled jobs with lighter freight demand than a manufacturing park."],
    29, 2, 2, {output: 19, jobs: 10, freightDemand: 3, powerDemand: 6},
  ),
};

const developmentSources = {
  sgPeople: [
    ["新加坡人口及人才署 · 2024 年人口简报", "Singapore NPTD · Population in Brief 2024"],
    "https://www.population.gov.sg/media-centre/population-in-brief-2024-key-trends/",
  ],
  sgAir: [
    ["樟宜机场集团 · 2024 年运营数据", "Changi Airport Group · 2024 operations"],
    "https://www.changiairport.com/en/corporate/our-media-hub/newsroom/2025/2024-year-in-review.html",
  ],
  tuas: [
    ["新加坡海事及港务管理局 · 大士港", "MPA Singapore · Tuas Port"],
    "https://www.mpa.gov.sg/maritime-singapore/port-of-the-future",
  ],
  jurong: [
    ["JTC · 裕廊岛能源与化工产业", "JTC · Jurong Island energy and chemicals"],
    "https://www.jtc.gov.sg/jurongisland/about",
  ],
  punggol: [
    ["JTC · 榜鹅数码园区", "JTC · Punggol Digital District"],
    "https://www.jtc.gov.sg/punggoldigitaldistrict",
  ],
  tengah: [
    ["新加坡建屋发展局 · 登加新镇", "Singapore HDB · Tengah"],
    "https://www.hdb.gov.sg/about-us/our-towns-and-estates/tengah",
  ],
  johorPeople: [
    ["马来西亚统计局 · 柔佛州年中人口估计", "DOSM · Johor midyear population estimates"],
    "https://www.dosm.gov.my/uploads/release-content/file_20251001191345.pdf",
  ],
  johorGDP: [
    ["马来西亚统计局 · 州 GDP，含 2024 年修订值", "DOSM · GDP by State, revised 2024 figures"],
    "https://www.dosm.gov.my/portal-main/release-content/gross-domestic-product-gdp-by-state-2025",
  ],
  senai: [
    ["马来西亚交通部 · 士乃国际机场", "Malaysia Ministry of Transport · Senai International Airport"],
    "https://www.mot.gov.my/en/aviation/infrastructure/list-of-airports/SIA",
  ],
  pengerang: [
    ["马来西亚国家石油公司 · 边佳兰综合园区", "PETRONAS · Pengerang Integrated Complex"],
    "https://www.petronas.com/pic/",
  ],
  johorRail: [
    ["马来亚铁道公司 · 列车时刻表", "KTM Berhad · Train timetables"],
    "https://ktmb.com.my/TrainTime.html",
  ],
  sichuanGDP: [
    ["四川省人大 · 2025 年政府工作报告", "Sichuan Provincial People’s Congress · 2025 government report"],
    "https://www.scspc.gov.cn/zfgzbg/202502/153364.html",
  ],
  sichuanStats: [
    ["四川省统计局及国家统计局四川调查总队 · 2024 年统计公报", "Sichuan Statistics Bureau and NBS Sichuan Survey Office · 2024 communique"],
    "https://www.sczgb.org.cn/nd.jsp?id=3412",
  ],
  sichuanAirport: [
    ["四川省政府 · 成都国际航空枢纽行动方案", "Sichuan Government · Chengdu aviation hub action plan"],
    "https://www.sc.gov.cn/10462/zfwjts/2024/11/6/ca11397071da4c84999d3d30fe6c1083/files/%E5%B7%9D%E5%8A%9E%E5%8F%9147%E5%8F%B7%E4%B8%BB%E5%8A%A8%E5%85%AC%E5%BC%80%E7%89%88.pdf",
  ],
  chengduRail: [
    ["成都市财政局 · 成都国际铁路港运营情况", "Chengdu Finance Bureau · Chengdu International Railway Port"],
    "https://cdcz.chengdu.gov.cn/cdsczj/c116719/2023-03/07/2fb073a598d74eada2d5011f6a056c7e/files/0216b3590e374b7baab70ca9ddb04b24.pdf",
  ],
  yaan: [
    ["雅安经济技术开发区 · 地表水与流域资料", "Ya’an Economic Development Zone · Rivers and water resources"],
    "https://jkq.yaan.gov.cn/JKQ_Files/file/20171013/20171013161527552755.pdf",
  ],
  yibin: [
    ["四川省政府 · 2024 年重点项目名单", "Sichuan Government · Key projects in 2024"],
    "https://www.sc.gov.cn/10462/c102942/2024/2/1/8649c40a6b0646afb2179426ae3b1988/files/2024%E5%B9%B4%E5%9B%9B%E5%B7%9D%E7%9C%81%E9%87%8D%E7%82%B9%E9%A1%B9%E7%9B%AE%E5%90%8D%E5%8D%95.pdf",
  ],
};

const developmentTypes = {
  port: {label: ["海港", "Seaport"], color: "#eecb85"},
  air: {label: ["机场", "Airport"], color: "#aed8d9"},
  rail: {label: ["铁路枢纽", "Rail hub"], color: "#aed8d9"},
  industry: {label: ["产业区", "Industrial district"], color: "#d9ad7d"},
  energy: {label: ["能源区", "Energy district"], color: "#bdd68d"},
  city: {label: ["城市", "Urban centre"], color: "#d5c8e3"},
  technology: {label: ["科技园区", "Technology district"], color: "#a3dad0"},
};

const developmentRegions = {
  singapore: {
    label: ["新加坡", "Singapore"], orientation: ["港口、服务业与土地", "Trade, services and land"],
    description: ["在有限用地中分配港口、服务业和公共设施项目。外部订单对本地结算影响较大。", "Allocate limited sites to freight, services and public amenities. External orders have a strong effect on annual results."],
    point: [103.85, 1.34], bounds: [[103.57, 1.21], [104.03, 1.46]], bearing: -13, maxZoom: 10.2,
    facts: [
      [["年中总人口", "Midyear population"], ["604 万人", "6.04 million"], "sgPeople"],
      [["全国集装箱吞吐量", "Total container throughput"], ["4,112 万 TEU", "41.12 million TEU"], "mpa2024"],
      [["樟宜机场航空货运", "Changi air freight"], ["199 万吨", "1.99 million tonnes"], "sgAir"],
    ],
    start: {budget: 82, output: 100, jobs: 100, freight: 83, freightDemand: 72, power: 73, powerDemand: 66, live: 70, revenue: 15, exposure: 1},
    goals: {output: 137, jobs: 127, live: 83, budget: 45},
    sites: [
      {id: "tuas", label: ["大士港", "Tuas Port"], type: "port", point: [103.627, 1.248], capacity: 1, plans: ["dock", "digital"], source: "tuas",
        fact: ["大士港是新加坡港的西部码头群，2022 年正式启用。", "Tuas is a western terminal cluster of the Port of Singapore. It officially opened in 2022."]},
      {id: "jurong", label: ["裕廊岛", "Jurong Island"], type: "industry", point: [103.708, 1.280], capacity: 2, plans: ["upgrade", "grid", "efficiency"], source: "jurong",
        fact: ["裕廊岛集中了新加坡的能源和化工生产设施。", "Jurong Island is a concentration of Singapore’s energy and chemicals industry."]},
      {id: "changi", label: ["樟宜机场", "Changi Airport"], type: "air", point: [103.988, 1.360], capacity: 1, plans: ["air", "efficiency"], source: "sgAir",
        fact: ["2024 年，樟宜机场处理了 199 万吨航空货运。", "Changi handled 1.99 million tonnes of air freight in 2024."]},
      {id: "punggol", label: ["榜鹅数码园区", "Punggol Digital District"], type: "technology", point: [103.910, 1.411], capacity: 1, plans: ["research", "digital", "skills"], source: "punggol",
        fact: ["JTC 在榜鹅规划了连通科技企业与高校的数码园区。", "JTC’s digital district in Punggol brings technology businesses and higher education together."]},
      {id: "tengah", label: ["登加新镇", "Tengah"], type: "city", point: [103.728, 1.365], capacity: 2, plans: ["city", "skills"], source: "tengah",
        fact: ["登加是新加坡西部的住宅新镇。", "Tengah is a residential town in western Singapore."]},
    ],
  },
  johor: {
    label: ["马来西亚柔佛州", "Johor, Malaysia"], orientation: ["制造、陆运与配套", "Industry, freight and capacity"],
    description: ["在港区与州内城镇之间安排产能和配套。制造项目越早投运，运能和供电缺口就越早显现。", "Build industry and supporting capacity across ports and inland towns. Early factories reveal freight and power gaps sooner."],
    point: [103.23, 2.17], bounds: [[102.45, 1.25], [104.33, 2.78]], bearing: -17, maxZoom: 8.15,
    facts: [
      [["年中总人口", "Midyear population"], ["418.44 万人", "4.1844 million"], "johorPeople"],
      [["地区 GDP（2015 年不变价）", "State GDP (constant 2015 prices)"], ["1,583 亿林吉特", "RM158.3 billion"], "johorGDP"],
      [["丹戎帕拉帕斯港吞吐量", "Tanjung Pelepas throughput"], ["1,225.33 万 TEU", "12.2533 million TEU"], "mot2024"],
    ],
    start: {budget: 74, output: 100, jobs: 100, freight: 68, freightDemand: 63, power: 70, powerDemand: 61, live: 65, revenue: 15, exposure: 0.8},
    goals: {output: 143, jobs: 132, live: 80, budget: 40},
    sites: [
      {id: "ptp", label: ["丹戎帕拉帕斯港", "Tanjung Pelepas"], type: "port", point: [103.55, 1.35667], capacity: 2, plans: ["dock", "digital"], source: "mot2024",
        fact: ["马来西亚交通部记录该港 2024 年处理约 1,225 万标准箱。", "Malaysia’s transport ministry recorded approximately 12.25 million TEU in 2024."]},
      {id: "senai", label: ["士乃机场片区", "Senai Airport District"], type: "air", point: [103.670, 1.639], capacity: 2, plans: ["air", "industry", "upgrade"], source: "senai",
        fact: ["士乃国际机场位于新山以北，是柔佛州的民航机场。", "Senai International Airport is north of Johor Bahru and serves the state."]},
      {id: "pengerang", label: ["边佳兰综合园区", "Pengerang Integrated Complex"], type: "energy", point: [104.13, 1.412], capacity: 2, plans: ["grid", "efficiency", "upgrade"], source: "pengerang",
        fact: ["边佳兰综合园区位于柔佛州东南部，包含炼油、石化及配套公用设施。", "Pengerang in southeast Johor includes refining, petrochemicals and supporting utilities."]},
      {id: "johor-bahru", label: ["新山中央车站", "JB Sentral"], type: "city", point: [103.763, 1.463], capacity: 2, plans: ["city", "skills"], source: "johorRail",
        fact: ["新山中央车站连接柔佛州南端铁路和新山市区。", "JB Sentral connects rail services with central Johor Bahru."]},
      {id: "kluang", label: ["居銮", "Kluang"], type: "rail", point: [103.32, 2.03], capacity: 2, plans: ["rail", "industry", "city"], source: "johorRail",
        fact: ["居銮是柔佛州内陆城镇，也是马来亚铁路的客运站点。", "Kluang is an inland town in Johor and a passenger stop on the Malaysian railway." ]},
    ],
  },
  sichuan: {
    label: ["中国四川", "Sichuan, China"], orientation: ["内陆运输、制造与能源", "Inland freight, industry and energy"],
    description: ["利用铁路与空运连接外部市场，在盆地内安排制造、供电和城市投资。扩产前要留意货运瓶颈。", "Connect to outside markets by rail and air, then balance industry, power and city investment across the basin. Watch freight bottlenecks before expanding production."],
    point: [103.1, 30.35], bounds: [[97.25, 26.08], [108.60, 34.31]], hubBounds: [[102.47, 28.48], [105.08, 31.18]], bearing: -8, maxZoom: 7.8,
    facts: [
      [["年末常住人口", "Year-end resident population"], ["8,364 万人", "83.64 million"], "sichuanStats"],
      [["地区 GDP（当年价格）", "Regional GDP (current prices)"], ["6.4697 万亿元", "CNY6.4697 trillion"], "sichuanGDP"],
      [["铁路货物周转量", "Rail freight turnover"], ["978 亿吨公里", "97.8 billion tonne-km"], "sichuanStats"],
    ],
    start: {budget: 78, output: 100, jobs: 100, freight: 62, freightDemand: 57, power: 83, powerDemand: 62, live: 62, revenue: 16, exposure: 0.55},
    goals: {output: 144, jobs: 133, live: 81, budget: 45},
    sites: [
      {id: "chengdu", label: ["成都主城", "Central Chengdu"], type: "city", point: [104.066, 30.656], capacity: 2, plans: ["city", "skills", "research"], source: "naturalEarth",
        fact: ["成都市中心为四川盆地城市发展的代表节点。", "Central Chengdu represents a major urban centre of the Sichuan Basin."]},
      {id: "qingbaijiang", label: ["成都国际铁路港", "Chengdu International Railway Port"], type: "rail", point: chengduRailTerminalPoint, capacity: 2, plans: ["rail", "digital"], source: "chengduRail",
        fact: ["成都国际铁路港位于青白江区，承担国际班列集结和铁路货运。", "The Qingbaijiang railway port consolidates international trains and rail freight." ]},
      {id: "tianfu", label: ["成都天府机场", "Chengdu Tianfu Airport"], type: "air", point: [104.446, 30.311], capacity: 1, plans: ["air", "digital"], source: "sichuanAirport",
        fact: ["天府国际机场与双流机场共同组成成都航空枢纽。", "Tianfu and Shuangliu together form Chengdu’s aviation hub." ]},
      {id: "yaan", label: ["雅安能源区", "Ya’an Energy District"], type: "energy", point: [102.998, 29.982], capacity: 2, plans: ["grid", "efficiency"], source: "yaan",
        fact: ["雅安境内包括青衣江和大渡河水系。地图标记雅安市区，在游戏里代表川西能源条件。", "The Qingyi and Dadu river systems cross Ya’an. Its city marker represents western Sichuan’s regional energy context in the game." ]},
      {id: "yibin", label: ["宜宾三江新区", "Yibin Sanjiang New Area"], type: "industry", point: [104.725, 28.810], capacity: 2, plans: ["industry", "upgrade", "skills"], source: "yibin",
        fact: ["四川重点项目清单在宜宾三江新区列有锂电材料项目。", "Sichuan’s key project list includes battery materials projects in Yibin’s Sanjiang New Area." ]},
    ],
  },
};

const developmentEvents = [
  {label: ["订单平稳", "Steady orders"], market: 0, freight: 0, power: 0},
  {label: ["外部订单增长", "External order growth"], market: 7, freight: 3, power: 0},
  {label: ["雨季运输承压", "Wet-season freight pressure"], market: 0, freight: 8, power: 0},
  {label: ["高温用电", "Heat-driven electricity demand"], market: 1, freight: 0, power: 10},
  {label: ["采购走弱", "Softer purchasing"], market: -6, freight: -2, power: 0},
  {label: ["区域贸易回暖", "Regional trade recovery"], market: 5, freight: 4, power: 1},
  {label: ["运输需求集中", "Concentrated freight demand"], market: 1, freight: 9, power: 0},
  {label: ["生产旺季", "Peak production season"], market: 6, freight: 3, power: 7},
  {label: ["订单延后", "Deferred orders"], market: -7, freight: -2, power: -2},
  {label: ["新一轮订单", "New orders"], market: 7, freight: 4, power: 3},
  {label: ["短期电力高峰", "Short power-demand spike"], market: 2, freight: 1, power: 8},
  {label: ["需求常态化", "Demand normalises"], market: 0, freight: 0, power: 0},
];

// Published baseline-2024-v1 inputs. A later balance change gets a new scenario version.
function freezeScenarioInputs(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freezeScenarioInputs);
    Object.freeze(value);
  }
}
freezeScenarioInputs({projectPlans, developmentRegions, developmentEvents});
