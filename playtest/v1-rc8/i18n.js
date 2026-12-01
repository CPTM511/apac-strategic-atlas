const atlasStorageScope = document.querySelector('meta[name="atlas-storage-scope"]')?.content ?? "";

function atlasStorageKey(key) {
  return atlasStorageScope && key !== "apac-atlas-language" ? `${atlasStorageScope}:${key}` : key;
}

function readLocal(key) {
  try {
    return localStorage.getItem(atlasStorageKey(key));
  } catch {
    return null;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(atlasStorageKey(key), value);
    return true;
  } catch {
    return false;
  }
}

let language = readLocal("apac-atlas-language") === "en" ? "en" : "zh";
const tr = (chinese, english) => language === "en" ? english : chinese;
const localized = (pair) => tr(...pair);
const placeName = (place) => tr(place.name, place.en || place.name);
const alternateName = (place) => tr(place.en, place.name) || placeName(place);
const locale = () => tr("zh-CN", "en-US");

const interfaceLabels = {
  "title": ["亚太战略地图", "Asia–Pacific Strategy Atlas"],
  "explore": ["探索", "Explore"],
  "develop": ["发展", "Develop"],
  "overview": ["亚太全景", "APAC Overview"],
  "malacca": ["马六甲海峡", "Malacca Strait"],
  "singapore": ["新加坡近景", "Singapore Close-up"],
  "starts": ["选择开局", "Choose Region"],
  "rules": ["游戏规则", "Game Rules"],
  "saves": ["存档", "Saves"],
  "search": ["查找", "Find"],
  "sources": ["数据来源", "Sources"],
  "layers": ["图层", "Layers"],
  "controls": ["地图控制", "Map controls"],
  "language": ["切换为英文", "Switch to Chinese"],
  "views": ["地图视角", "Map views"],
  "modes": ["地图模式", "Map modes"],
  "map": ["交互地图", "Interactive map"],
  "zoom-in": ["放大", "Zoom in"],
  "map-tools": ["地图工具", "Map tools"],
  "zoom-out": ["缩小", "Zoom out"],
  "north": ["归北", "Reset north"],
  "pitch": ["切换地图视角", "Switch map view"],
  "grid": ["六边格", "Hex grid"],
  "legend": ["图例", "Legend"],
  "inspector": ["地图详情", "Map details"],
  "mouse": ["拖动平移 · 滚轮缩放 · 右键拖动旋转", "Drag to pan · Scroll to zoom · Right-drag to rotate"],
  "credits": ["Mapzen · Natural Earth · ESA · SLA · © OpenStreetMap", "Mapzen · Natural Earth · ESA · SLA · © OpenStreetMap"],
  "find-place": ["查找地点", "Find a place"],
  "query": ["国家、地区、城市或港口", "Country, region, city or port"],
  "methods": ["数据来源与统计口径", "Data sources and methods"],
  "close": ["关闭", "Close"],
  "loading": ["正在绘制地形", "Drawing terrain"],
  "map-error": ["地图加载失败，请刷新页面重试。", "The map could not load. Refresh the page to try again."],
};

function localizeChrome() {
  document.documentElement.lang = locale();
  document.title = tr("亚太战略地图", "Asia–Pacific Strategy Atlas");
  for (const element of document.querySelectorAll("[data-text], [data-label], [data-tip]")) {
    if (element.dataset.text) element.textContent = localized(interfaceLabels[element.dataset.text]);
    if (element.dataset.label) element.setAttribute("aria-label", localized(interfaceLabels[element.dataset.label]));
    if (element.dataset.tip) element.title = localized(interfaceLabels[element.dataset.tip]);
  }
  document.querySelector("#search").placeholder = localized(interfaceLabels.query);
  const button = document.querySelector("#language");
  button.textContent = tr("English", "中文");
  button.lang = tr("en", "zh-CN");
  button.title = localized(interfaceLabels.language);
}

const englishSources = {
  terrain: "Mapzen · AWS Open Terrain Tiles",
  terrainInputs: "Mapzen · Elevation data and licenses",
  naturalEarth: "Natural Earth · Boundaries, settlements and waterways",
  naturalEarthLakes: "Natural Earth · Lakes and reservoirs",
  kazakhRailGeometry: "HOT · Railways of Kazakhstan",
  openStreetMap: "© OpenStreetMap contributors · ODbL 1.0",
  landColors: "Natural Earth II · Land colors",
  worldCover: "ESA WorldCover · 2021 land cover at 10 m",
  worldCoverLicence: "ESA WorldCover · CC BY 4.0",
  singaporeCoast: "Singapore Land Authority · National Map Polygon",
  singaporeOpenData: "Singapore Open Data Licence 1.0",
  pelepasLocation: "Tanjung Pelepas · Port information, Annex H",
  mpa2024: "MPA Singapore · 2024 port performance",
  mpa2025: "MPA Singapore · 2025 port performance",
  mot2024: "Malaysia Ministry of Transport · 2024 table 3.5",
  mot2025: "Malaysia Ministry of Transport · 2025 table 3.5",
  straitrep: "MPA Singapore · STRAITREP",
  terminal: "MPA Singapore · Port terminals",
  eia: "US EIA · World Oil Transit Chokepoints (tables 1–2)",
  rosstat: "Rosstat · Regions of Russia 2025, Far Eastern Federal District",
};

const englishPorts = {
  singapore: [
    "Whole port · Pasir Panjang terminal cluster marker",
    "Annual volumes cover multiple terminals. Pasir Panjang sits north of the Singapore Strait, with Tuas Port on the island’s western end.",
  ],
  klang: [
    "Whole port · Westports marker",
    "Westports and Northport handle containers on the west coast of the Malay Peninsula. The 2025 statistics record imports, exports and transshipment.",
  ],
  pelepas: [
    "Port total · PTP container terminal",
    "The port sits in southwestern Johor near the western entrance to the Singapore Strait. Malaysia reports PTP separately.",
  ],
  penang: [
    "Whole port · North Butterworth terminal marker",
    "The port is in the northern Malacca Strait. The marker uses the North Butterworth container terminal across from Penang Island.",
  ],
  johor: [
    "Port total · Pasir Gudang",
    "Johor Port is northeast of Singapore on the north side of the Johor Strait. Malaysia reports Johor Port and PTP separately.",
  ],
};

const englishFeatures = {
  金角湾: "Golden Horn Bay",
  东博斯普鲁斯海峡: "Eastern Bosphorus Strait",
  俄罗斯岛: "Russky Island",
  "太平洋": "Pacific Ocean",
  "印度洋": "Indian Ocean",
  "北冰洋": "Arctic Ocean",
  "南海": "South China Sea",
  "孟加拉湾": "Bay of Bengal",
  "鄂霍次克海": "Sea of Okhotsk",
  "菲律宾海": "Philippine Sea",
  "珊瑚海": "Coral Sea",
  "塔斯曼海": "Tasman Sea",
  "青藏高原": "Tibetan Plateau",
  "天山": "Tian Shan",
  "塔里木盆地": "Tarim Basin",
  "安达曼海": "Andaman Sea",
  "马六甲海峡": "Malacca Strait",
  "新加坡海峡": "Singapore Strait",
  "柔佛海峡": "Johor Strait",
  "苏门答腊岛": "Sumatra",
  "马来半岛": "Malay Peninsula",
  "霹雳河": "Perak River",
  "蒂蒂旺沙山脉": "Titiwangsa Range",
  "民丹岛": "Bintan",
  "巴淡岛": "Batam",
};
