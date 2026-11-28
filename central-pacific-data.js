const centralPacificScenario = (() => {
  const pacific = northeastCorridorScenario;
  const pick = (record, ...keys) => Object.fromEntries(keys.map((key) => [key, record[key]]));
  const sources = {
    kazakhRail: [["哈萨克斯坦驻华使馆 · 2024 年双向铁路运输", "Kazakhstan’s embassy in China · 2024 rail freight"],
      "https://www.gov.kz/org/mfa-beijing/activities/2110?lang=en"],
    crossings: [["哈萨克斯坦国家铁路 · 两个铁路口岸", "Kazakhstan Temir Zholy · Two rail crossings"],
      "https://railways.kz/en/news2025/kazakhstan-and-chinese-railway-workers-discussed-growth-freight/"],
    khorgos: [["哈萨克斯坦外交部 · 阿腾科里与境外物流站", "Kazakhstan foreign ministry · Altynkol and overseas terminals"],
      "https://www.gov.kz/org/mfa-geneva/press/news/details/1209372?lang=en"],
    xinjiangRail: [["中国驻老挝使馆 · 新疆双口岸 2024 年班列", "Chinese embassy in Laos · 2024 trains through Xinjiang’s two crossings"],
      "https://la.china-embassy.gov.cn/chn/zt/ydyl/202501/t20250108_11528991.htm"],
    inlandRail: [["中国政府网 · 西安至乌鲁木齐货运班列", "State Council of China · Xi’an–Urumqi freight train"],
      "https://english.www.gov.cn/news/202403/27/content_WS66036ddcc6d0868f4e8e57d4.html"],
    xian: [["西安市政府 · 中哈西安物流场站", "Xi’an municipal government · Kazakhstan–China logistics terminal"],
      "https://en.xa.gov.cn/MediaCenter/News/1811324153816018945.html"],
    lianyungangBase: [["中国政府网 · 中哈连云港物流合作基地", "State Council of China · China–Kazakhstan Lianyungang logistics base"],
      "https://english.www.gov.cn/archive/statistics/202401/14/content_WS65a31ca7c6d0868f4e8e30db.html"],
    jiangsuWest: [["南京市政府 · 江苏至中亚两条铁路路径", "Nanjing municipal government · Jiangsu’s two Central Asia routes"],
      "https://www.nanjing.gov.cn/njxx/202611/t20261127_6050257.html"],
    portTotals: [["中国交通运输部 · 2024 年港口吞吐量", "China transport ministry · 2024 port throughput"],
      "https://xxgk.mot.gov.cn/2020/jigou/zhghs/202503/P020250326508512684765.pdf"],
    lianyungangFeeder: [["高丽海运 · 连云港、青岛与釜山挂靠", "KMTC · Lianyungang, Qingdao and Busan calls"],
      "https://www.kmtc.co.kr/course/86/318"],
    ...pick(pacific.sources, "vladivostok", "koreaLine", "busanStats"),
  };
  const regions = {
    kazakhstan: {label: ["哈萨克斯坦", "Kazakhstan"], opening: 77, income: 6, overhead: 9, focus: "kazakhstan", source: "kazakhRail",
      first: ["altynkol-cranes", "dostyk-loop"],
      intro: ["扩南线换装，或把货量转向北线。", "Expand the southern transfer yard or shift freight north."],
      fact: ["哈萨克斯坦驻华使馆公布，2024 年两国铁路货运约 3,200 万吨，哈方至中方约 1,993.5 万吨。", "Kazakhstan’s embassy reported about 32 million tonnes of bilateral rail freight in 2024, including 19.935 million tonnes from Kazakhstan to China."]},
    xinjiang: {label: ["中国 · 新疆", "Xinjiang · China"], opening: 79, income: 6, overhead: 9, focus: "crossings", source: "xinjiangRail",
      first: ["urumqi-blocks", "alas-siding"],
      intro: ["让货向东出海，或给西向班列留更多运力。", "Expand the route to the sea or improve westbound rail."],
      fact: ["中国铁路乌鲁木齐局公布，2024 年阿拉山口与霍尔果斯合计通行中欧（中亚）班列 16,414 列。", "China Railway’s Urumqi bureau reported 16,414 China–Europe and China–Central Asia trains through Alashankou and Khorgos in 2024."]},
    jiangsu: {label: ["江苏 · 连云港", "Jiangsu · Lianyungang"], opening: 84, income: 7, overhead: 10, focus: "lianyungang", source: "portTotals",
      first: ["lyg-rail-yard", "lyg-direct-berths"],
      intro: ["扩海铁联运堆场，或为本地货增加直航。", "Grow the rail–sea terminal or add direct sailings."],
      fact: ["交通运输部按港口口径统计，连云港 2024 年处理 669 万 TEU。", "The transport ministry lists 6.69 million TEU for Lianyungang in its 2024 port statistics."]},
    busan: {...pacific.regions.busan, intro: ["接中亚与远东的支线货，或给本地增开近海航线。", "Handle Central Asian and Far Eastern freight or add regional sailings for Busan."]},
    primorye: {...pacific.regions.primorye, first: ["vlad-direct", "vlad-feeder-berth"],
      intro: ["扩大直航，或用釜山接驳赚取更多订单。", "Expand direct sailings or reach more buyers via Busan."]},
  };
  const easternLimits = ["primoryeSupply", "primoryeRail", "vladBerths", "vladBusan", "vladDirect", "busanHandling", "pacificSlots", "busanSupply", "busanRegional"];
  const limits = {
    kazSupply: ["阿拉木图集货", "Almaty consolidation"], kazReceipts: ["哈方到货接收", "Kazakh inbound handling"],
    kazEastRail: ["哈方东向铁路", "Eastern Kazakhstan rail"], khorgos: ["阿腾科里—霍尔果斯换装", "Altynkol–Khorgos transfers"],
    dostyk: ["多斯特克—阿拉山口换装", "Dostyk–Alashankou transfers"], borderApproach: ["新疆口岸接入铁路", "Xinjiang border approaches"],
    xinSupply: ["乌鲁木齐集货", "Urumqi consolidation"], xinReceipts: ["新疆内陆到货接收", "Xinjiang inbound handling"],
    continentalRail: ["乌鲁木齐—西安干线", "Urumqi–Xi’an trunk line"], portRail: ["西安—连云港铁路", "Xi’an–Lianyungang railway"],
    lygHandling: ["连云港海铁处理能力", "Lianyungang rail–sea handling"], jiangsuSupply: ["连云港集货", "Lianyungang consolidation"],
    lygFeeder: ["连云港—釜山接驳", "Lianyungang–Busan connection"], lygDirect: ["连云港直航舱位", "Lianyungang direct sailings"],
    ...pick(pacific.limits, ...easternLimits),
  };
  const capacity = {
    kazSupply: 10, kazReceipts: 6, kazEastRail: 14, khorgos: 5, dostyk: 5, borderApproach: 12,
    xinSupply: 9, xinReceipts: 4, continentalRail: 10, portRail: 10, lygHandling: 13, jiangsuSupply: 10, lygFeeder: 6, lygDirect: 5,
    ...pick(pacific.openings.busan, ...easternLimits), pacificSlots: 12,
  };
  const site = (owner, point, limit, type, label, note, source, minZoom) =>
    ({owner, point, limit, type, label, note, source, showUsage: true, minZoom});
  const nodes = {
    almaty: site("kazakhstan", [76.967, 43.313], "kazSupply", "rail", ["阿拉木图铁路枢纽", "Almaty rail hub"],
      ["代表阿拉木图货运集散区。东向班列可经哈中两组铁路口岸。", "Represents the Almaty freight cluster, with access to both China–Kazakhstan rail crossings."], "kazakhRail"),
    altynkol: site("kazakhstan", [80.295, 44.165], "khorgos", "rail", ["阿腾科里", "Altynkol"],
      ["霍尔果斯东门无水港位于哈方阿腾科里站一带。", "The Khorgos Eastern Gate dry port is near Altynkol on the Kazakh side."], "khorgos", 7),
    khorgos: site("xinjiang", [80.489, 44.184], "khorgos", "rail", ["霍尔果斯", "Khorgos"],
      ["对应阿腾科里。两国不同轨距在口岸衔接，游戏中东西向共享换装运力。", "Linked to Altynkol. The two rail gauges meet at the crossing, where both directions share modeled transfer capacity."], "crossings"),
    dostyk: site("kazakhstan", [82.481, 45.252], "dostyk", "rail", ["多斯特克", "Dostyk"],
      ["哈方铁路口岸，与中国阿拉山口衔接。", "The Kazakh crossing connected to Alashankou in China."], "crossings", 7),
    alashankou: site("xinjiang", [82.57, 45.174], "dostyk", "rail", ["阿拉山口", "Alashankou"],
      ["与多斯特克组成北线铁路口岸，可承接南线分流。", "The northern crossing linked to Dostyk offers a second route for rail freight."], "crossings"),
    urumqi: site("xinjiang", [87.482, 43.879], "continentalRail", "rail", ["乌鲁木齐国际陆港", "Urumqi inland port"],
      ["连接两个边境口岸与通往西安的国内铁路，东西向货共享干线运力。", "Links both border crossings with the railway to Xi’an. Eastbound and westbound cargo share trunk capacity."], "inlandRail"),
    xian: site(null, [109.081, 34.401], "continentalRail", "rail", ["西安国际陆港", "Xi’an inland port"],
      ["西安与哈萨克斯坦国家铁路合作建设货运节点。此处显示全段铁路的合计使用量。", "Xi’an hosts a freight terminal developed with Kazakhstan Temir Zholy. The card shows total use of the rail leg."], "xian"),
    lianyungang: site("jiangsu", [119.484, 34.746], "lygHandling", "port", ["连云港中哈物流基地", "Lianyungang rail–sea hub"],
      ["南京海关统计，中哈物流基地 2023 年中欧班列过境量为 66,100 TEU。这是基地的班列口径。", "Nanjing Customs reported 66,100 TEU of rail transit through the China–Kazakhstan base in 2023."], "lianyungangBase"),
    ...pick(pacific.nodes, "vladivostok-port", "busan-new-port", "market"),
    ussuriysk: {...pacific.nodes.ussuriysk, note: ["本地区集货后以铁路南下符拉迪沃斯托克。", "Primorye freight consolidates here before taking rail south to Vladivostok."]},
  };
  const edge = (from, to, limit, via = [], additionalLimits = []) => ({from, to, limit, via, additionalLimits});
  const rail = (id, from, to, limit, via, outward = [], inward = []) => ({
    [id]: edge(from, to, limit, via, outward),
    [id + "-back"]: edge(to, from, limit, [...via].reverse(), inward),
  });
  const lygSea = [[119.61, 34.74], [120.4, 34.91], [122.0, 35.67], [124.7, 35.06], [125.57, 34.35],
    [126.7, 33.91], [128.22, 34.31], [128.73, 34.79]];
  const lygOcean = [[119.61, 34.74], [120.4, 34.91], [122.32, 34.77], [123.16, 34.18]];
  const edges = {
    ...rail("south-domestic", "almaty", "altynkol", "kazEastRail", [[77.19, 43.55], [77.86, 43.82], [78.81, 43.86], [79.67, 44.09]], ["kazSupply"]),
    ...rail("north-domestic", "almaty", "dostyk", "kazEastRail", [[77.19, 43.55], [78.38, 44.79], [79.91, 45.49], [81.38, 45.74]], ["kazSupply"]),
    ...rail("south-crossing", "altynkol", "khorgos", "khorgos", [[80.404, 44.168]]),
    ...rail("north-crossing", "dostyk", "alashankou", "dostyk", [[82.526, 45.221]]),
    ...rail("south-approach", "khorgos", "urumqi", "borderApproach", [[81.34, 43.96], [82.93, 44.62], [84.67, 44.48], [86.09, 44.27]]),
    ...rail("north-approach", "alashankou", "urumqi", "borderApproach", [[82.53, 44.92], [82.93, 44.62], [84.67, 44.48], [86.09, 44.27]]),
    ...rail("western-trunk", "urumqi", "xian", "continentalRail",
      [[89.17, 42.96], [93.51, 42.82], [98.51, 39.76], [100.45, 38.93], [103.83, 36.05], [106.08, 34.58], [107.20, 34.39]]),
    ...rail("coastal-trunk", "xian", "lianyungang", "portRail", [[110.45, 34.55], [112.45, 34.64], [113.63, 34.74], [117.19, 34.27], [118.29, 34.32]], ["lygHandling"], ["lygHandling", "jiangsuSupply"]),
    "xinjiang-ocean-origin": edge("urumqi", "xian", "continentalRail", [[89.17, 42.96], [93.51, 42.82], [98.51, 39.76],
      [100.45, 38.93], [103.83, 36.05], [106.08, 34.58], [107.20, 34.39]], ["xinSupply"]),
    "xinjiang-receipt": edge("urumqi", "market", "xinReceipts", [[87.70, 43.88], [88.14, 43.79]]),
    "kazakhstan-receipt": edge("almaty", "market", "kazReceipts", [[76.55, 43.28], [76.05, 43.23]]),
    "lyg-busan": edge("lianyungang", "busan-new-port", "lygFeeder", lygSea, ["lygHandling", "busanHandling"]),
    "lyg-busan-local": edge("lianyungang", "busan-new-port", "lygFeeder", lygSea, ["lygHandling", "busanHandling", "jiangsuSupply"]),
    "lyg-ocean": edge("lianyungang", "market", "lygDirect", lygOcean, ["lygHandling"]),
    "lyg-ocean-local": edge("lianyungang", "market", "lygDirect", lygOcean, ["lygHandling", "jiangsuSupply"]),
    ...pick(pacific.edges, "vlad-domestic", "vlad-busan", "vlad-ocean", "pacific", "pacific-local", "busan-regional"),
  };
  for (const direction of ["south", "north"]) {
    edges["xin-" + direction + "-origin"] = {...edges[direction + "-approach-back"], additionalLimits: ["xinSupply"]};
  }
  const freight = {
    kazakhstan: {owner: "kazakhstan", origin: "almaty", label: ["哈萨克斯坦加工农货", "Kazakh processed farm goods"], sale: 24, productionCost: 6},
    xinjiang: {owner: "xinjiang", origin: "urumqi", label: ["新疆集货", "Xinjiang freight"], sale: 21, productionCost: 6},
    jiangsu: {owner: "jiangsu", origin: "lianyungang", label: ["江苏制造货", "Jiangsu manufactured goods"], sale: 23, productionCost: 7},
    ...pick(pacific.freight, "busan", "primorye"),
  };
  const color = {kazakhstan: "#ffc987", xinjiang: "#8cddbb", jiangsu: "#dab1f1"};
  const route = (cargo, label, path, rates, source) => ({cargo, label, path, rates, source, color: color[cargo]});
  const south = ["south-domestic", "south-crossing", "south-approach"];
  const north = ["north-domestic", "north-crossing", "north-approach"];
  const toSea = ["western-trunk", "coastal-trunk", "lyg-busan", "pacific"];
  const west = ["coastal-trunk-back", "western-trunk-back"];
  const reverse = (links) => [...links].reverse().map((id) => id + "-back");
  const routes = {
    "kaz-khorgos": route("kazakhstan", ["哈货南线入新疆", "Kazakh freight via Khorgos to Xinjiang"],
      [...south, "xinjiang-receipt"], ["south-haul", "xinjiang-transfer"], "crossings"),
    "kaz-dostyk": route("kazakhstan", ["哈货北线入新疆", "Kazakh freight via Dostyk to Xinjiang"],
      [...north, "xinjiang-receipt"], ["north-haul", "xinjiang-transfer"], "crossings"),
    "kaz-khorgos-busan": route("kazakhstan", ["哈货经霍尔果斯与釜山出海", "Kazakh freight via Khorgos and Busan"],
      [...south, ...toSea], ["south-haul", "xinjiang-transfer", "trunk", "lyg-fee", "lyg-ship", "busan-fee"], "lianyungangBase"),
    "kaz-dostyk-busan": route("kazakhstan", ["哈货经阿拉山口与釜山出海", "Kazakh freight via Alashankou and Busan"],
      [...north, ...toSea], ["north-haul", "xinjiang-transfer", "trunk", "lyg-fee", "lyg-ship", "busan-fee"], "lianyungangBase"),
    "xin-west-south": route("xinjiang", ["新疆货经霍尔果斯西运", "Xinjiang westbound via Khorgos"],
      ["xin-south-origin", ...reverse(south.slice(0, 2)), "kazakhstan-receipt"], ["south-haul", "kaz-transfer"], "crossings"),
    "xin-west-north": route("xinjiang", ["新疆货经阿拉山口西运", "Xinjiang westbound via Alashankou"],
      ["xin-north-origin", ...reverse(north.slice(0, 2)), "kazakhstan-receipt"], ["north-haul", "kaz-transfer"], "crossings"),
    "xin-lyg-direct": route("xinjiang", ["新疆货经连云港直航", "Xinjiang direct via Lianyungang"],
      ["xinjiang-ocean-origin", "coastal-trunk", "lyg-ocean"], ["trunk", "lyg-fee", "lyg-ocean"], "inlandRail"),
    "xin-lyg-busan": route("xinjiang", ["新疆货经连云港与釜山转运", "Xinjiang via Lianyungang and Busan"],
      ["xinjiang-ocean-origin", "coastal-trunk", "lyg-busan", "pacific"], ["trunk", "lyg-fee", "lyg-ship", "busan-fee"], "lianyungangFeeder"),
    "lyg-khorgos-west": route("jiangsu", ["江苏货经霍尔果斯西运", "Jiangsu westbound via Khorgos"],
      [...west, ...reverse(south), "kazakhstan-receipt"], ["trunk", "south-haul", "kaz-transfer"], "jiangsuWest"),
    "lyg-dostyk-west": route("jiangsu", ["江苏货经阿拉山口西运", "Jiangsu westbound via Alashankou"],
      [...west, ...reverse(north), "kazakhstan-receipt"], ["trunk", "north-haul", "kaz-transfer"], "jiangsuWest"),
    "lyg-busan": route("jiangsu", ["连云港经釜山转运", "Lianyungang via Busan"],
      ["lyg-busan-local", "pacific"], ["lyg-ship", "busan-fee"], "lianyungangFeeder"),
    "lyg-direct": route("jiangsu", ["连云港本地直航", "Lianyungang direct sailings"],
      ["lyg-ocean-local"], ["lyg-ocean"], "portTotals"),
    ...pick(pacific.routes, "busan-pacific", "busan-regional", "primorye-busan", "primorye-direct"),
  };
  const rates = {
    "south-haul": {points: 3}, "north-haul": {points: 5},
    "xinjiang-transfer": {points: 2, recipient: "xinjiang"}, "kaz-transfer": {points: 2, recipient: "kazakhstan"},
    trunk: {points: 4}, "lyg-fee": {points: 2, recipient: "jiangsu"}, "lyg-ship": {points: 2}, "lyg-ocean": {points: 6},
    ...pick(pacific.rates, "busan-fee", "busan-liner", "busan-short", "primorye-haul", "vlad-feeder", "vlad-liner"),
  };
  const invest = (node, plot, cost, years, available, label, detail, limits, rates) =>
    ({node, plot, cost, years, available, upkeep: 2, label, detail, limits, ...(rates ? {rates} : {})});
  const projects = {
    "altynkol-cranes": invest("altynkol", "cranes", 24, 1, 1, ["阿腾科里换装设备", "Altynkol transfer cranes"],
      ["南线换装增加 3 批，两方向均可用。", "Add 3 shared transfer lots to the southern crossing."], {khorgos: 3}),
    "dostyk-loop": invest("dostyk", "loop", 25, 1, 1, ["多斯特克会让线", "Dostyk passing loops"],
      ["北线换装增加 3 批，哈方铁路增加 2 批。", "Add 3 northern transfer lots and 2 lots on the Kazakh rail approach."], {dostyk: 3, kazEastRail: 2}),
    "almaty-yard": invest("almaty", "yard", 28, 2, 4, ["阿拉木图集货场", "Almaty freight yard"],
      ["本地集货增加 4 批，西向到货接收增加 2 批。", "Add 4 local consolidation lots and 2 inbound lots."], {kazSupply: 4, kazReceipts: 2}),
    "kaz-rail-extension": invest("dostyk", "approach", 35, 2, 10, ["哈方东部铁路复线", "Double-track eastern Kazakhstan rail"],
      ["哈方铁路增加 5 批，北线运价每批降 1 点。", "Add 5 rail lots and cut northern freight cost by 1 point."], {kazEastRail: 5}, {"north-haul": -1}),
    "alk-inbound": invest("altynkol", "inbound", 33, 1, 15, ["南线查验与到货场", "Southern inbound and clearance yard"],
      ["南线增加 3 批换装，西向接收增加 3 批。", "Add 3 southern transfer lots and 3 inbound lots."], {khorgos: 3, kazReceipts: 3}),
    "urumqi-blocks": invest("urumqi", "eastbound", 26, 1, 1, ["乌鲁木齐东向编组", "Urumqi eastbound assembly tracks"],
      ["乌鲁木齐—西安干线增加 4 批。", "Add 4 lots to the Urumqi–Xi’an trunk."], {continentalRail: 4}),
    "alas-siding": invest("alashankou", "siding", 25, 1, 1, ["阿拉山口换装线", "Alashankou transfer siding"],
      ["北线换装和新疆口岸接入分别增加 3 批。", "Add 3 northern transfers and 3 lots to Xinjiang’s border approaches."], {dostyk: 3, borderApproach: 3}),
    "xinjiang-dry-port": invest("urumqi", "yard", 31, 2, 4, ["乌鲁木齐场站扩建", "Urumqi freight terminal expansion"],
      ["本地集货增加 4 批，接收增加 3 批。", "Add 4 outbound and 3 inbound lots at Urumqi."], {xinSupply: 4, xinReceipts: 3}),
    "khorgos-yard": invest("khorgos", "yard", 33, 2, 10, ["霍尔果斯换装场复线", "Double-track Khorgos transfer yard"],
      ["南线增加 4 批，口岸接入铁路增加 4 批。", "Add 4 southern transfer lots and 4 border approach lots."], {khorgos: 4, borderApproach: 4}),
    "xinjiang-container-siding": invest("urumqi", "capacity", 36, 2, 15, ["乌鲁木齐干线到发场", "Urumqi trunk freight siding"],
      ["东向干线增加 4 批，口岸接入增加 2 批。", "Add 4 trunk lots and 2 border approach lots."], {continentalRail: 4, borderApproach: 2}),
    "lyg-rail-yard": invest("lianyungang", "rail-yard", 25, 1, 1, ["中哈物流基地堆场", "China–Kazakhstan terminal yard"],
      ["进港铁路增加 3 批，码头增加 3 批。", "Add 3 railway lots and 3 terminal handling lots."], {portRail: 3, lygHandling: 3}),
    "lyg-direct-berths": invest("lianyungang", "ocean", 29, 2, 1, ["连云港直航扩班", "Lianyungang direct sailing upgrade"],
      ["直航增加 4 批，每批费率下降 2 点。", "Add 4 direct lots and cut shipping cost by 2 points a lot."], {lygDirect: 4}, {"lyg-ocean": -2}),
    "lyg-storage": invest("lianyungang", "consolidation", 29, 2, 4, ["连云港本地集货场", "Lianyungang consolidation yard"],
      ["本地集货、码头处理各增加 4 批。", "Add 4 lots each to local consolidation and terminal handling."], {jiangsuSupply: 4, lygHandling: 4}),
    "lyg-shared-feeder": invest("lianyungang", "feeder", 32, 2, 10, ["黄海接驳协调场", "Yellow Sea connection yard"],
      ["釜山接驳增加 4 批，海铁处理增加 2 批。", "Add 4 Busan feeder lots and 2 terminal handling lots."], {lygFeeder: 4, lygHandling: 2}),
    "lyg-longhaul": invest("lianyungang", "longhaul", 35, 2, 15, ["连云港远洋泊位", "Lianyungang deep-sea berths"],
      ["直航增加 4 批，进港铁路增加 3 批。", "Add 4 direct sailing lots and 3 railway lots."], {lygDirect: 4, portRail: 3}),
    ...pick(pacific.projects, "vlad-direct", "ussuriysk-yard", "vlad-terminal", "vlad-deepsea",
      "busan-apron", "busan-regional", "busan-rail-yard", "busan-ocean"),
    "vlad-feeder-berth": invest("vladivostok-port", "feeder", 25, 1, 1, ["符港支线泊位", "Vladivostok feeder berth"],
      ["釜山支线增加 3 批，符港处理增加 2 批。", "Add 3 Busan feeder lots and 2 Vladivostok handling lots."], {vladBusan: 3, vladBerths: 2}),
  };
  const role = (measure, primary, backup, digitalRate, relief, preferred, tradeTarget, reserveTarget) =>
    ({measure, primary, backup, digitalRate, relief, preferred, tradeTarget, reserveTarget});
  const round = (label, [kazakhstan, xinjiang, jiangsu, busan, primorye], limits) =>
    ({label, orders: {kazakhstan, xinjiang, jiangsu, busan, primorye}, ...(limits ? {limits} : {})});
  const events = [
    round(["开通东西向班列", "Eastbound and westbound orders"], [8, 7, 7, 7, 6]),
    round(["连云港接驳旺季", "Lianyungang connection peak"], [9, 8, 8, 7, 6]),
    round(["霍尔果斯换装检修", "Khorgos transfer maintenance"], [9, 8, 8, 7, 7], {khorgos: -4}),
    round(["海铁联运订单增加", "Rail–sea demand grows"], [9, 9, 8, 8, 7]),
    round(["阿拉山口接发施工", "Alashankou approach works"], [10, 9, 8, 8, 7], {dostyk: -4}),
    round(["太平洋支线调整", "Pacific feeder services adjust"], [10, 9, 9, 8, 8], {vladBusan: -2}),
    round(["西安干线班次减少", "Xi’an trunk departures reduced"], [10, 10, 9, 8, 8], {continentalRail: -4}),
    round(["内陆接收需求增加", "Inland demand rises"], [10, 10, 9, 8, 8]),
    round(["联合运单研究开放", "Intermodal documentation research begins"], [11, 10, 9, 9, 8]),
    round(["远洋船期缩减", "Ocean sailings reduced"], [11, 10, 10, 9, 8], {pacificSlots: -4}),
    round(["中亚货源增加", "Central Asian freight grows"], [11, 11, 10, 9, 9]),
    round(["高阶调度研究开放", "Advanced dispatch research begins"], [11, 11, 10, 9, 9]),
    round(["连云港铁路场站检修", "Lianyungang rail-yard works"], [12, 11, 10, 9, 9], {portRail: -4}),
    round(["远东码头轮修", "Far Eastern berth maintenance"], [12, 11, 10, 10, 9], {vladBerths: -4}),
    round(["多式联运进入旺季", "Intermodal freight peak"], [12, 11, 11, 10, 10]),
    round(["黄海接驳减班", "Yellow Sea connections reduced"], [12, 12, 11, 10, 10], {lygFeeder: -4}),
    round(["跨区运单互认开放", "Interoperable freight documents"], [12, 12, 11, 10, 10]),
    round(["两年协议窗口", "Multi-year agreement window"], [13, 12, 11, 10, 10]),
    round(["东岸港口集货", "East coast ports consolidate cargo"], [13, 12, 11, 10, 10]),
    round(["双口岸分时检修", "Both crossings rotate maintenance"], [13, 12, 12, 10, 10],
      {khorgos: -7, dostyk: -5, borderApproach: -3}),
    round(["内陆与港口共同旺季", "Inland and port order peak"], [13, 12, 12, 11, 10]),
    round(["出海码头与干线缩减", "Ocean terminals and trunk rail disrupted"], [13, 12, 12, 11, 10],
      {continentalRail: -6, lygHandling: -6, pacificSlots: -6, vladDirect: -3}),
    round(["东线船期与南线换装检修", "Ocean schedules and southern transfers reduced"], [13, 12, 12, 11, 10],
      {khorgos: -6, lygDirect: -5, busanHandling: -7, vladBerths: -4}),
    round(["走廊收官", "Corridor campaign concludes"], [13, 12, 12, 11, 10]),
  ];
  const option = (label, ...routes) => ({label, routes});
  const dispatch = {
    kazakhstan: {cargo: "kazakhstan", options: {
      khorgos: option(["霍尔果斯南线", "Southern route via Khorgos"], "kaz-khorgos", "kaz-khorgos-busan"),
      dostyk: option(["多斯特克北线", "Northern route via Dostyk"], "kaz-dostyk", "kaz-dostyk-busan"),
    }},
    xinjiang: {cargo: "xinjiang", options: {
      east: option(["东向连云港出海", "Eastbound via Lianyungang"], "xin-lyg-direct", "xin-lyg-busan"),
      west: option(["西向哈萨克斯坦", "Westbound to Kazakhstan"], "xin-west-south", "xin-west-north"),
    }},
    jiangsu: {cargo: "jiangsu", options: {
      inland: option(["西向中亚铁路", "Westbound rail to Central Asia"], "lyg-khorgos-west", "lyg-dostyk-west"),
      direct: option(["连云港直航", "Lianyungang direct sailings"], "lyg-direct"),
      feeder: option(["经釜山转运", "Connect via Busan"], "lyg-busan"),
    }},
    busan: {cargo: "busan", options: {
      regional: option(["近海航线", "Regional sailings"], "busan-regional"),
      pacific: option(["远洋航线", "Pacific sailings"], "busan-pacific"),
    }},
    primorye: {cargo: "primorye", options: {
      direct: option(["符港直航", "Vladivostok direct sailings"], "primorye-direct"),
      feeder: option(["釜山支线", "Feeder via Busan"], "primorye-busan"),
    }},
  };
  const offer = (buyer, seller, route) => ({buyer, seller, route, lots: 2, opens: 2, fees: [1, 2, 4]});
  const joint = (partners, node, capital, shares, gains, label, detail, source) =>
    ({partners, node, capital, shares, gains, label, detail, source, available: 1, years: 2,
      upkeep: Object.fromEntries(partners.map((side) => [side, 1]))});
  const scenario = {
    id: "central-pacific", title: ["中亚—太平洋联运", "Central Asia–Pacific Network"], years: events.length,
    version: "central-pacific-2024-v1", rulesetVersion: "corridor-v9", mapVersion: "natural-earth-5.1.2-central-pacific-v1",
    baselineYear: 2024, maxConstruction: 2, maxZoom: 10, bounds: [[74.92, 31.96], [133.2, 47.5]],
    focusAreas: {
      kazakhstan: {label: ["阿拉木图与两座口岸", "Almaty and both crossings"], bounds: [[76.02, 42.35], [83.0, 47.1]]},
      crossings: {label: ["哈中双口岸", "Two Kazakhstan–China crossings"], bounds: [[79.90, 43.87], [83.06, 45.68]]},
      khorgos: {label: ["阿腾科里—霍尔果斯", "Altynkol–Khorgos"], bounds: [[80.06, 43.97], [80.72, 44.49]]},
      dostyk: {label: ["多斯特克—阿拉山口", "Dostyk–Alashankou"], bounds: [[82.16, 44.96], [82.94, 45.46]]},
      xian: {label: ["西安国际陆港", "Xi’an inland port"], bounds: [[108.70, 34.1], [109.53, 34.57]]},
      lianyungang: {label: ["连云港", "Lianyungang"], bounds: [[118.99, 34.37], [120.00, 35.05]]},
      ...pick(pacific.focusAreas, "busan", "primorye", "vladivostok"),
    },
    regions, openings: Object.fromEntries(Object.keys(regions).map((id) => [id, capacity])),
    nodes, edges, limits, routes, freight, rates, events, projects, sources, dispatch,
    destination: "market", hubLimit: "continentalRail", hubLabel: ["乌鲁木齐—西安干线负荷", "Urumqi–Xi’an rail load"],
    context: ["哈中双口岸连接新疆。通过西安、连云港的铁海联运，内陆货与东北亚港口货共用釜山转运能力。铁路和班轮连接有现实出处，游戏中的组合线路和年度订单用于推演。",
      "Two Kazakhstan–China crossings connect to Xinjiang. In this scenario, inland cargo moving through Xi’an and Lianyungang shares Busan terminal capacity with Northeast Asian freight. Rail and liner links use real-world references. The combined itineraries and annual orders are modeled."],
    agreements: {
      "kaz-khorgos-slots": offer("kazakhstan", "xinjiang", "kaz-khorgos"),
      "kaz-dostyk-slots": offer("kazakhstan", "xinjiang", "kaz-dostyk"),
      "xin-lianyungang-slots": offer("xinjiang", "jiangsu", "xin-lyg-direct"),
      "lyg-busan-slots": offer("jiangsu", "busan", "lyg-busan"),
      "vlad-busan-slots": offer("primorye", "busan", "primorye-busan"),
      "jiangsu-kazakhstan-slots": offer("jiangsu", "kazakhstan", "lyg-khorgos-west"),
    },
    goals: {fromYear: 21, deliveryPercent: 76},
    strategy: {...pacific.strategy,
      phases: [
        {from: 1, label: ["打开陆路与出海通道", "Establish rail and sea routes"],
          summary: ["先扩一处瓶颈，或在两组铁路口岸和海运之间调整发运。", "Expand a bottleneck or shift dispatch between the rail crossings and sea routes."]},
        {from: 9, label: ["升级陆海联运", "Improve rail–sea transfers"],
          summary: ["平衡本地出货、过境铁路与码头，加快周转或为减容储备运力。", "Balance local, transit and terminal freight. Improve throughput or prepare capacity for disruptions."]},
        {from: 17, label: ["争取关键运力", "Secure critical capacity"],
          summary: ["两年预约可保护货位。第 20、22、23 年检验切换线路的能力。", "Two-year bookings secure freight slots. Years 20, 22 and 23 test the ability to divert."]},
      ],
      roles: {
        kazakhstan: role("kazakhstan", "kazEastRail", "dostyk", "north-haul", ["dostyk", "khorgos", "kazEastRail"], "reserve", 39, 8),
        xinjiang: role("xinjiang", "continentalRail", "borderApproach", "trunk", ["continentalRail", "borderApproach", "portRail"], "reserve", 39, 8),
        jiangsu: role("jiangsu", "lygHandling", "lygDirect", "lyg-ocean", ["lygHandling", "lygDirect", "portRail"], "trade", 39, 8),
        busan: {...pacific.strategy.roles.busan, tradeTarget: 39, reserveTarget: 8},
        primorye: role("primorye", "vladBerths", "vladDirect", "primorye-haul", ["vladBerths", "vladDirect", "vladBusan"], "reserve", 35, 7),
      },
    },
    cooperation: {
      horizon: 4,
      projects: {
        "dual-border-capacity": joint(["kazakhstan", "xinjiang"], "altynkol", 30, [6, 15, 24],
          {khorgos: 4, dostyk: 4, borderApproach: 4, xinReceipts: 2}, ["哈中双口岸共建", "Shared border crossing expansion"],
          ["扩两组换装与接入铁路，东向和西向均可用。", "Expand both shared rail crossings and their approaches."], "crossings"),
        "intermodal-trunk": joint(["xinjiang", "jiangsu"], "urumqi", 30, [6, 15, 24],
          {continentalRail: 6, portRail: 5, lygHandling: 4, lygDirect: 4, xinSupply: 3}, ["乌鲁木齐—连云港铁海共建", "Urumqi–Lianyungang rail–sea project"],
          ["扩充乌鲁木齐集货、沿线铁路和连云港直航。", "Expand Urumqi consolidation, the rail legs and direct sailings from Lianyungang."], "lianyungangBase"),
        "lianyungang-busan-joint": joint(["jiangsu", "busan"], "lianyungang", 28, [6, 14, 22],
          {lygFeeder: 4, busanHandling: 4, pacificSlots: 5}, ["连云港—釜山接驳共建", "Lianyungang–Busan connection project"],
          ["增开黄海接驳，加强釜山泊位与远洋舱位。", "Add Yellow Sea feeder capacity and expand Busan terminal and ocean connections."], "lianyungangFeeder"),
        "vlad-busan-joint": joint(["primorye", "busan"], "vladivostok-port", 24, [4, 12, 20],
          {vladBusan: 4, vladBerths: 4, vladDirect: 2, busanHandling: 4, pacificSlots: 3}, ["符港—釜山支线共建", "Vladivostok–Busan feeder project"],
          ["两地扩接驳，符港可兼顾直航，内陆与远东船货共享釜山运力。", "Expand the feeder and terminals, add direct slots at Vladivostok, and share Busan capacity with inland cargo."], "koreaLine"),
      },
    },
  };
  freezeScenarioInputs(scenario);
  return scenario;
})();
