async function atlasWebGLTile(request, controller) {
  const [kind, zoom, column, row] = request.url.replace("atlas://", "").split("/");
  const result = await atlasTileImage(kind, Number(zoom), Number(column), Number(row));
  if (controller.signal.aborted) {
    result.data.close?.();
    throw new DOMException("Tile cancelled", "AbortError");
  }
  return {data: result.data};
}

const nameFont = ["PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Arial", "sans-serif"];
const areaPaint = {
  "text-color": "#fbebc4", "text-halo-color": "#192822", "text-halo-width": 1.55,
  "text-halo-blur": 0.52,
};

function pointLayer(id, source, kind, layout, paint, extra = {}) {
  return {
    id, source, type: "symbol",
    layout: {"text-field": ["get", "name"], "text-font": nameFont, ...layout},
    paint: {...areaPaint, ...paint},
    ...(kind ? {filter: ["==", ["get", "kind"], kind]} : {}),
    ...extra,
  };
}

function geojson(data) {
  return {type: "geojson", data};
}

const OFF = {visibility: "none"};
const NoMatch = ["==", ["get", "id"], ""];
const labelField = () => language === "en" ? ["coalesce", ["get", "en"], ["get", "name"]] : ["get", "name"];

function atlasStyle() {
  return {
    version: 8,
    sources: {
      relief: {type: "raster", tiles: ["atlas://color/{z}/{x}/{y}"], tileSize: 256, maxzoom: atlasColorMaxZoom},
      dem: {type: "raster-dem", tiles: ["atlas://dem/{z}/{x}/{y}"], encoding: "terrarium", tileSize: 256, maxzoom: 10},
      countries: geojson(geography.countries),
      regions: geojson(geography.farEast),
      "regional-statistics": geojson(collection([])),
      labels: geojson(geography.labels),
      cities: geojson(geography.cities),
      borders: geojson(geography.borders),
      disputed: geojson(geography.disputed),
      rivers: geojson(geography.rivers),
      lakes: geojson(geography.lakes),
      ports: geojson(portSource),
      places: geojson(places),
      facilities: geojson(atlasSurfaceFacilities),
      channel: geojson(collection([line(fieldwork.seaLane, {id: "strait", name: "马六甲—新加坡航道示意", en: "Malacca–Singapore indicative lane"})])),
      grid: geojson(collection([])),
      development: geojson(window.ATLAS_DEVELOPMENT_BOUNDARIES ?? collection([])),
      "corridor-lines": geojson(collection([])),
      "worksite-shore": geojson(collection([])),
      "corridor-worksites": geojson(collection([])),
      "corridor-terminal": geojson(collection([])),
      "corridor-terminal-vehicles": geojson(collection([])),
    },
    terrain: {source: "dem", exaggeration: 1.38},
    layers: [
      {id: "water-background", type: "background", paint: {"background-color": "#153f4a"}},
      {id: "relief", type: "raster", source: "relief", paint: {"raster-fade-duration": 160}},
      {id: "context-land", type: "fill", source: "countries", filter: ["==", ["get", "scope"], false],
        paint: {"fill-color": "#153943", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 1.2, 0.39, 3.5, 0]}},
      {id: "country-hit", type: "fill", source: "countries", paint: {"fill-color": "#fff5cc", "fill-opacity": 0.001}},
      {id: "region-hit", type: "fill", source: "regions", paint: {"fill-color": "#fff5cc", "fill-opacity": 0.001}},
      {id: "thematic", type: "fill", source: "countries", layout: OFF,
        filter: ["==", ["get", "scope"], true], paint: {"fill-color": atlasStatMissingColor, "fill-opacity": atlasStatMissingOpacity}},
      {id: "regional-stat-fill", type: "fill", source: "regional-statistics", layout: OFF,
        paint: {"fill-opacity": atlasStatOpacity}},
      {id: "regional-stat-outline", type: "line", source: "regional-statistics", layout: OFF,
        paint: {"line-opacity": 0.93}},
      {id: "country-highlight", type: "fill", source: "countries", filter: NoMatch,
        paint: {"fill-color": "#ffe8a7", "fill-opacity": 0.18}},
      {id: "lakes", type: "fill", source: "lakes", paint: {"fill-color": "#3d6874", "fill-opacity": 0.82}},
      {id: "rivers", type: "line", source: "rivers", minzoom: 3.1,
        paint: {"line-color": "#5e9695", "line-opacity": 0.78, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.35, 10, 1.0]}},
      {id: "graticule", type: "line", source: "grid", layout: OFF,
        paint: {"line-color": "#e6d8a3", "line-opacity": 0.24, "line-width": 0.8}},
      {id: "land-borders", type: "line", source: "borders",
        paint: {"line-color": "#344139", "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.75, 8, 1.9], "line-opacity": 0.75}},
      {id: "border-ink", type: "line", source: "borders",
        paint: {"line-color": "#ddc499", "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.4, 8, 0.85], "line-opacity": 0.75}},
      {id: "disputed-borders", type: "line", source: "disputed",
        paint: {"line-color": "#e5d7bd", "line-opacity": 0.84, "line-width": 1, "line-dasharray": [3, 2]}},
      {id: "far-east-border", type: "line", source: "regions", maxzoom: 9,
        paint: {"line-color": "#e6c88f", "line-opacity": 0.7, "line-width": 1, "line-dasharray": [3, 3]}},
      {id: "country-outline", type: "line", source: "countries", filter: NoMatch,
        paint: {"line-color": "#fae6a9", "line-width": 1.6, "line-opacity": 0.93}},
      {id: "region-highlight", type: "fill", source: "regions", filter: NoMatch,
        paint: {"fill-color": "#f7d28d", "fill-opacity": 0.22}},
      {id: "development-area-color", type: "fill", source: "development", layout: OFF,
        paint: {"fill-color": "#f2c980", "fill-opacity": 0.07}},
      {id: "development-boundary", type: "line", source: "development", layout: OFF,
        paint: {"line-color": "#ffda92", "line-opacity": 0.85, "line-width": 1.8}},
      {id: "worksite-shore-fill", type: "fill", source: "worksite-shore", minzoom: atlasWorksiteShoreZoom,
        paint: {"fill-color": "#aeb68f", "fill-outline-color": "#bec8a1", "fill-opacity": .17}},
      {id: "corridor-shadow", type: "line", source: "corridor-lines", layout: {"line-join": "round", "line-cap": "round"},
        filter: ["!=", ["get", "planned"], true],
        paint: {"line-color": "#143033", "line-width": ["+", ["get", "width"], 3], "line-opacity": ["get", "opacity"]}},
      {id: "corridor-stroke", type: "line", source: "corridor-lines", layout: {"line-join": "round", "line-cap": "round"},
        filter: ["all", ["!=", ["get", "type"], "corridor-route-capacity"], ["!=", ["get", "planned"], true],
          [">=", ["number", ["get", "delta"], 0], 0]],
        paint: {"line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": ["get", "opacity"]}},
      {id: "corridor-loss-stroke", type: "line", source: "corridor-lines", layout: {"line-join": "round", "line-cap": "round"},
        filter: ["any", ["==", ["get", "planned"], true], ["<", ["number", ["get", "delta"], 0], 0]],
        paint: {"line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": ["get", "opacity"], "line-dasharray": [2, 2]}},
      {id: "corridor-capacity-stroke", type: "line", source: "corridor-lines", layout: {"line-join": "round", "line-cap": "round"},
        filter: ["==", ["get", "type"], "corridor-route-capacity"],
        paint: {"line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": ["get", "opacity"]}},
      {id: "corridor-hit", type: "line", source: "corridor-lines",
        paint: {"line-width": 19, "line-opacity": 0.001}},
      {id: "terminal-surface", type: "fill", source: "corridor-terminal", minzoom: atlasWorksiteShoreZoom,
        filter: ["==", ["get", "height"], 0], paint: {"fill-color": ["get", "color"], "fill-opacity": ["get", "opacity"]}},
      {id: "terminal-structures", type: "fill-extrusion", source: "corridor-terminal", minzoom: atlasWorksiteShoreZoom,
        filter: [">", ["get", "height"], 0], paint: {"fill-extrusion-color": ["get", "color"],
          "fill-extrusion-height": ["get", "height"], "fill-extrusion-base": ["get", "base"]}},
      {id: "terminal-vehicles", type: "fill-extrusion", source: "corridor-terminal-vehicles", minzoom: atlasWorksiteShoreZoom,
        paint: {"fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": ["get", "base"]}},
      {id: "worksite-parcels", type: "fill", source: "corridor-worksites", minzoom: atlasWorksiteMinZoom,
        filter: ["==", ["get", "part"], "parcel"], paint: {"fill-color": ["get", "color"], "fill-opacity": ["get", "fill"]}},
      {id: "worksite-surfaces", type: "fill", source: "corridor-worksites", minzoom: atlasWorksiteMinZoom,
        filter: ["==", ["get", "part"], "surface"], paint: {"fill-color": ["get", "color"], "fill-opacity": ["get", "fill"]}},
      {id: "worksite-shadows", type: "fill", source: "corridor-worksites", minzoom: atlasWorksiteFocusZoom,
        filter: ["==", ["get", "part"], "shadow"], paint: {"fill-color": ["get", "color"], "fill-opacity": ["get", "fill"]}},
      {id: "worksite-outlines", type: "line", source: "corridor-worksites", minzoom: atlasWorksiteMinZoom,
        filter: ["==", ["get", "part"], "parcel"], paint: {"line-color": ["get", "stroke"], "line-width": ["get", "width"]}},
      {id: "worksite-plan-outlines", type: "line", source: "corridor-worksites", minzoom: atlasWorksiteFocusZoom,
        filter: ["all", ["==", ["get", "part"], "structure"], ["==", ["get", "planned"], true]],
        paint: {"line-color": ["get", "color"], "line-opacity": .58, "line-width": .8}},
      ...[["worksite-plans", true, .37], ["worksite-buildings", false, .97]].map(([id, planned, opacity]) => ({
        id, type: "fill-extrusion", source: "corridor-worksites", minzoom: atlasWorksiteMinZoom,
        filter: ["all", ["==", ["get", "part"], "structure"], ["==", ["get", "planned"], planned]],
        paint: {"fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": ["get", "base"], "fill-extrusion-opacity": opacity},
      })),
      {id: "lane-glow", type: "line", source: "channel", layout: {...OFF, "line-join": "round", "line-cap": "round"},
        paint: {"line-color": "#f1bf68", "line-blur": 4, "line-opacity": 0.55, "line-width": ["interpolate", ["linear"], ["zoom"], 2, 3, 9, 8]}},
      {id: "lane", type: "line", source: "channel", layout: {...OFF, "line-join": "round", "line-cap": "round"},
        paint: {"line-color": "#ffdb8e", "line-width": ["interpolate", ["linear"], ["zoom"], 2, 1.3, 9, 2.2], "line-dasharray": [5, 2]}},
      {id: "lane-hit", type: "line", source: "channel", layout: OFF,
        paint: {"line-color": "#ffeecc", "line-opacity": 0.001, "line-width": 15}},
      pointLayer("water-names", "places", "water", {
        "text-size": ["interpolate", ["linear"], ["zoom"], 1, 13, 4, 17, 9, 16],
        "text-letter-spacing": ["interpolate", ["linear"], ["zoom"], 4, 0.25, 9, 0.055], "text-max-width": 16,
      }, {"text-color": "#b8d9d8", "text-halo-color": "#174450", "text-halo-width": 1.15}),
      pointLayer("terrain-names", "places", "land", {
        "text-size": ["interpolate", ["linear"], ["zoom"], 3, 12, 8, 16],
        "text-letter-spacing": 0.12, "text-max-width": 12,
      }, {"text-color": "#f3deae", "text-halo-color": "#43523b", "text-halo-width": 1.2}),
      pointLayer("country-labels", "labels", null, {
        "text-size": ["interpolate", ["linear"], ["zoom"], 1.2, 12, 3.5, 17, 6, 20],
        "text-letter-spacing": 0.095, "symbol-sort-key": ["get", "rank"], "text-max-width": 14,
      }, {"text-opacity": ["interpolate", ["linear"], ["zoom"], 5.8, 1, 8.5, 0.38]}, {maxzoom: 9.8}),
      {id: "city-dots", type: "circle", source: "cities", minzoom: 3.75, layout: OFF,
        paint: {"circle-radius": ["case", ["get", "capital"], 3.4, 2.3], "circle-color": "#f6e1b2", "circle-stroke-width": 1.2, "circle-stroke-color": "#34443b"}},
      pointLayer("city-labels", "cities", null, {
        visibility: "none", "text-size": ["interpolate", ["linear"], ["zoom"], 4, 11, 9, 13],
        "text-offset": [0, 0.58], "text-anchor": "top", "symbol-sort-key": ["get", "rank"],
      }, {"text-color": "#eee6ce"}, {minzoom: 4.05}),
      {id: "port-halo", source: "ports", type: "circle", minzoom: 4.3, filter: NoMatch,
        paint: {"circle-radius": 17, "circle-color": "#fce1a3", "circle-opacity": 0.25, "circle-stroke-width": 1.3, "circle-stroke-color": "#f8d398"}},
      pointLayer("port-labels", "ports", null, {
        visibility: "none", "icon-image": "port-insignia", "icon-size": ["interpolate", ["linear"], ["zoom"], 4.3, 0.67, 8, 0.95],
        "icon-allow-overlap": true, "text-optional": true, "text-size": ["interpolate", ["linear"], ["zoom"], 4.3, 12, 9, 14],
        "text-variable-anchor": ["top", "bottom", "right", "left"], "text-radial-offset": 1.1,
        "text-justify": "auto", "symbol-sort-key": ["get", "rank"],
      }, {"text-color": "#fff0c7", "text-halo-color": "#132a2a", "text-halo-width": 1.8}, {minzoom: 4.3}),
      {id: "facility-dots", type: "circle", source: "facilities", minzoom: 8.8,
        paint: {"circle-radius": 3.8, "circle-color": "#f2ce88", "circle-stroke-width": 1.6, "circle-stroke-color": "#173439"}},
      pointLayer("facility-labels", "facilities", null, {
        "text-size": 13, "text-variable-anchor": ["top", "bottom", "right", "left"],
        "text-radial-offset": 0.65, "text-max-width": 18,
      }, {"text-color": "#fff0c7", "text-halo-color": "#162d2f", "text-halo-width": 2}, {minzoom: 8.8}),
    ],
  };
}

function portInsignia() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 54;
  const pen = canvas.getContext("2d");
  pen.lineJoin = "round";
  pen.beginPath();
  pen.moveTo(27, 2);
  pen.lineTo(51, 27);
  pen.lineTo(27, 52);
  pen.lineTo(3, 27);
  pen.closePath();
  pen.fillStyle = "#1b3536";
  pen.fill();
  pen.strokeStyle = "#f5d188";
  pen.lineWidth = 3.2;
  pen.stroke();
  pen.beginPath();
  pen.arc(27, 16.7, 3, 0, Math.PI * 2);
  pen.moveTo(27, 20);
  pen.lineTo(27, 37);
  pen.moveTo(21.5, 23);
  pen.lineTo(32.5, 23);
  pen.moveTo(17.7, 28.5);
  pen.quadraticCurveTo(18.5, 36.2, 27, 37);
  pen.quadraticCurveTo(35.5, 36.2, 36.2, 28.5);
  pen.lineWidth = 2.35;
  pen.lineCap = "round";
  pen.stroke();
  return pen.getImageData(0, 0, 54, 54);
}

function createTerrainAtlas(host, initialCamera, onSelect, onIdle, onCameraChange, onError) {
  let developmentBoundaries = window.ATLAS_DEVELOPMENT_BOUNDARIES;
  let countryShapes = geography.countries;
  maplibregl.addProtocol("atlas", atlasWebGLTile);
  maplibregl.setWorkerCount(2);
  const map = new maplibregl.Map({
    container: host, style: atlasStyle(), attributionControl: false, maxZoom: atlasCloseupZoom,
    minZoom: Math.max(1.05, Math.min(2.5, Math.log2(innerWidth / 512))), maxPitch: 57,
    fadeDuration: reduceMotion.matches ? 0 : 200,
    ...initialCamera, renderWorldCopies: true,
    locale: {"Map.Title": localized(interfaceLabels.title), "ScaleControl.Kilometers": "km", "ScaleControl.Meters": "m"},
  });
  map.jumpTo(initialCamera);
  map.on("error", (event) => onError(event.error));
  map.on("webglcontextlost", () => onError(new Error("WebGL context lost"), true));
  const hover = new maplibregl.Popup({closeButton: false, closeOnClick: false, offset: 14, focusAfterOpen: false, maxWidth: "220px"});
  let gridEnabled = false;
  let activeLayer = "terrain";
  let exploreFrame;
  let regionalGeometry;
  let hovered = "";
  let developmentEnabled = false;
  let developmentRun;
  let developmentSite;
  let corridor;
  let corridorLineData;
  const lakes = createAtlasLakeLayer((data) => map.getSource("lakes")?.setData(data));
  const updateDevelopmentMarkers = createDevelopmentPins((element, coordinate, offset) =>
    new maplibregl.Marker({element, anchor: "center", offset}).setLngLat(coordinate).addTo(map), onSelect, () => map.getZoom(), host);
  const hitLayer = [
    ["regional-stat-fill", "regional-stat"], ["port-labels", "port"], ["lane-hit", "strait"], ["city-labels", "city"],
    ["city-dots", "city"], ["country-labels", "country"], ["region-hit", "region"], ["country-hit", "country"],
  ];

  map.on("styleimagemissing", (event) => {
    if (event.id === "port-insignia" && !map.hasImage(event.id)) {
      map.addImage(event.id, portInsignia(), {pixelRatio: 2});
    }
  });
  map.on("load", () => {
    lakes.update(map.getBounds(), map.getZoom());
  });
  map.on("idle", onIdle);

  function hit(event, padding = 3) {
    const {x, y} = event.point;
    if (corridor) {
      const box = [[x - padding, y - padding], [x + padding, y + padding]];
      if (corridor.worksites && map.getZoom() >= atlasWorksiteMinZoom) {
        const [worksite] = map.queryRenderedFeatures(box, {layers: ["worksite-buildings", "worksite-plans", "worksite-parcels"]});
        if (worksite) return {type: "corridor-worksite", id: worksite.properties.id, name: worksite.properties.name};
      }
      if (corridor.terminal && map.getZoom() >= atlasWorksiteShoreZoom) {
        const terminal = map.queryRenderedFeatures(box, {layers: ["terminal-structures", "terminal-surface"]})
          .find(({properties}) => properties.selectable);
        if (terminal) {
          const {terminalStage: stage, terminalRoute} = terminal.properties;
          return {type: "corridor-terminal", id: corridor.selected, stage, terminalRoute,
            name: terminalRoute ? tr("追踪航线", "Trace route") : tr("查看设施货流", "View terminal freight")};
        }
      }
      const [target] = map.queryRenderedFeatures(box, {layers: ["corridor-hit"]});
      if (!target) return null;
      const {type = "corridor-route", id, name} = target.properties;
      return {type, id, name};
    }
    if (developmentEnabled) return null;
    // Use screen distance at the current pitch when adjacent ports share a query box.
    if (activeLayer === "shipping" && map.getZoom() >= 4.3) {
      let bestDistance = 11 + padding;
      let nearest = null;
      for (const port of fieldwork.ports) {
        const pos = map.project(port.point);
        const distance = Math.hypot(pos.x - x, pos.y - y);
        if (distance < bestDistance) {
          bestDistance = distance;
          nearest = port;
        }
      }
      if (nearest) return {type: "port", id: nearest.id, name: placeName(nearest)};
    }
    const results = map.queryRenderedFeatures([[x - padding, y - padding], [x + padding, y + padding]], {
      layers: hitLayer.map(([id]) => id),
    });
    for (const [id, type] of hitLayer) {
      const target = results.find((item) => item.layer.id === id &&
        (type !== "country" || item.properties.scope || item.properties.id === "RFE"));
      if (target) return {id: target.properties.id, type: target.properties.id === "RFE" ? "region" : type, name: placeName(target.properties)};
    }
    return null;
  }

  function updateLabels() {
    const zoom = map.getZoom();
    const facilities = !corridor && !developmentEnabled && activeLayer === "terrain";
    for (const id of ["facility-labels", "facility-dots"]) map.setLayoutProperty(id, "visibility", facilities ? "visible" : "none");
    for (const [id, kind] of [["water-names", "water"], ["terrain-names", "land"]]) {
      map.setFilter(id, ["all", ["==", ["get", "kind"], kind], ["<=", ["get", "min"], zoom], [">", ["get", "max"], zoom]]);
    }
    const localOnly = activeLayer === "terrain" || activeLayer === "shipping";
    const cityRank = zoom >= 8.1 ? 10 : zoom >= 6.7 ? 6 : zoom >= 5.5 ? 4 : 2;
    const filter = ["all", ["<=", ["get", "rank"], cityRank], ...(localOnly ? [["==", ["get", "local"], true]] : [])];
    map.setFilter("city-labels", filter);
    map.setFilter("city-dots", filter);
    if (activeLayer === "shipping" && neighboringCities.size) {
      map.setFilter("city-labels", [...filter, ["!", ["in", ["get", "id"], ["literal", [...neighboringCities]]]]]);
    }
  }

  function updateCorridorLines() {
    const source = map.getSource("corridor-lines");
    if (!source) return;
    const data = atlasCorridorLinesAtZoom(corridor, map.getZoom());
    host.toggleAttribute("data-corridor-overview", Boolean(data && data === corridor.overviewLines));
    host.toggleAttribute("data-terminal-detail", Boolean(corridor?.terminal && map.getZoom() >= atlasWorksiteShoreZoom));
    if (data === corridorLineData) return;
    corridorLineData = data;
    source.setData(data ?? collection([]));
  }

  map.on("moveend", () => {
    if (map.getSource("lakes")) lakes.update(map.getBounds(), map.getZoom());
    updateLabels();
    updateCorridorLines();
    if (corridor?.declutter || corridor?.pins.some((pin) => pin.minZoom != null)) updateDevelopmentMarkers(false, null, null, corridor);
    if (gridEnabled) map.getSource("grid").setData(atlasHexGrid(map.getBounds(), map.getZoom()));
    onCameraChange(map);
  });
  map.on("movestart", () => {
    hover.remove();
    hovered = "";
  });
  map.on("rotate", () => onCameraChange(map));
  map.on("pitch", () => onCameraChange(map));
  map.on("click", (event) => {
    // Rendered targets stay interactive while neighboring terrain tiles load.
    if (!map.getLayer("corridor-hit")) return;
    const selection = hit(event, 6);
    if (!selection) return;
    hover.remove();
    hovered = "";
    onSelect(selection);
  });
  map.on("mousemove", (event) => {
    if (map.isMoving() || !map.loaded()) return;
    const marker = event.originalEvent?.target?.closest?.(".development-pin");
    const target = marker ? null : hit(event);
    map.getCanvas().style.cursor = target ? "pointer" : "";
    const key = target ? `${target.type}:${target.id}` : "";
    if (key === hovered) return;
    hovered = key;
    if (target && target.type !== "country") {
      hover.setLngLat(event.lngLat).setText(target.name).addTo(map);
    } else {
      hover.remove();
    }
  });
  map.getCanvas().addEventListener("mouseleave", () => { hover.remove(); hovered = ""; });

  function paintThematic() {
    const frame = corridor ? corridor.statFrame : developmentEnabled ? undefined : exploreFrame;
    const regional = Boolean(frame?.geometry);
    map.setLayoutProperty("thematic", "visibility", frame && !regional ? "visible" : "none");
    for (const layer of ["regional-stat-fill", "regional-stat-outline"]) {
      map.setLayoutProperty(layer, "visibility", regional ? "visible" : "none");
    }
    map.setPaintProperty("country-highlight", "fill-opacity", frame ? 0 : 0.18);
    map.setPaintProperty("region-highlight", "fill-opacity", frame ? 0 : 0.22);
    if (!frame) return;
    const groups = Array.from(frame.colorGroups, ([color, ids]) => [ids, color]).flat();
    const key = ["get", "id"];
    const color = groups.length ? ["match", key, ...groups, atlasStatMissingColor] : atlasStatMissingColor;
    if (regional) {
      if (regionalGeometry !== frame.geometry) {
        regionalGeometry = frame.geometry;
        map.getSource("regional-statistics").setData(regionalGeometry);
      }
      const outlines = Object.entries(frame.outlines).flat();
      const picked = ["in", key, ["literal", Object.keys(frame.outlines)]];
      map.setPaintProperty("regional-stat-fill", "fill-color", color);
      map.setPaintProperty("regional-stat-outline", "line-color", outlines.length ? ["match", key, ...outlines, "#304446"] : "#304446");
      map.setPaintProperty("regional-stat-outline", "line-width", ["case", picked, 2.1, 0.65]);
      return;
    }
    const withData = ["in", ["get", "id"], ["literal", Object.keys(frame.fills)]];
    map.setPaintProperty("thematic", "fill-color", color);
    map.setPaintProperty("thematic", "fill-opacity", ["case", withData, atlasStatOpacity, atlasStatMissingOpacity]);
  }

  function paintDevelopment() {
    const enabled = Boolean(corridor) || developmentEnabled;
    const filter = corridor ? ["in", ["get", "id"], ["literal", corridor.regions]]
      : developmentRun ? ["==", ["get", "id"], developmentRun.regionId] : null;
    for (const layer of ["development-boundary", "development-area-color"]) {
      map.setLayoutProperty(layer, "visibility", enabled ? "visible" : "none");
      if (enabled) map.setFilter(layer, filter);
    }
    map.setLayoutProperty("country-labels", "visibility", corridor || (enabled && developmentRun) ? "none" : "visible");
    if (enabled) {
      for (const layer of ["city-labels", "city-dots", "lane", "lane-hit", "lane-glow", "port-labels", "port-halo"]) {
        map.setLayoutProperty(layer, "visibility", "none");
      }
      map.setFilter("country-highlight", NoMatch);
      map.setFilter("country-outline", NoMatch);
      map.setFilter("region-highlight", NoMatch);
      map.setPaintProperty("far-east-border", "line-width", 1);
      hover.remove();
    }
    paintThematic();
    updateDevelopmentMarkers(developmentEnabled, developmentRun, developmentSite, corridor);
    updateLabels();
  }

  return {
    map,
    remove() { lakes.dispose(); map.remove(); },
    setDevelopmentBoundaries(data) {
      if (developmentBoundaries === data) return;
      developmentBoundaries = data;
      map.getSource("development").setData(data);
    },
    setCountryShapes(data) {
      if (countryShapes === data) return;
      countryShapes = data;
      map.getSource("countries").setData(data);
    },
    setLabelLanguage() {
      for (const layer of ["country-labels", "city-labels", "port-labels", "water-names", "terrain-names", "facility-labels"]) {
        map.setLayoutProperty(layer, "text-field", labelField());
      }
      map.getCanvasContainer().setAttribute("aria-label", localized(interfaceLabels.title));
      hover.remove();
      hovered = "";
    },
    setDevelopment(enabled, run, selectedSite) {
      developmentEnabled = enabled;
      developmentRun = run;
      developmentSite = selectedSite;
      paintDevelopment();
    },
    setCorridor(value) {
      if (!value && !corridor) return;
      const changed = value?.scenarioId !== corridor?.scenarioId;
      const changedTheme = value?.statFrame !== corridor?.statFrame;
      const changedWorksites = value?.worksites !== corridor?.worksites;
      const changedShore = value?.worksiteShore !== corridor?.worksiteShore;
      const changedTerminal = value?.terminal !== corridor?.terminal;
      corridor = value;
      if (corridor?.selected && hovered) {
        hover.remove();
        hovered = "";
      }
      updateCorridorLines();
      if (changedWorksites) map.getSource("corridor-worksites").setData(corridor?.worksites ?? collection([]));
      if (changedShore) map.getSource("worksite-shore").setData(corridor?.worksiteShore ?? collection([]));
      if (changedTerminal) {
        const {fixed, vehicles} = atlasTerminalParts(corridor?.terminal);
        map.getSource("corridor-terminal").setData(fixed ?? collection([]));
        map.getSource("corridor-terminal-vehicles").setData(vehicles ?? collection([]));
      }
      if (changed) paintDevelopment();
      else {
        if (changedTheme) paintThematic();
        updateDevelopmentMarkers(developmentEnabled, developmentRun, developmentSite, corridor);
      }
    },
    setTerminalVehicles(frame) {
      map.getSource("corridor-terminal-vehicles").setData(frame ?? collection([]));
    },
    layer(layer, frame) {
      activeLayer = layer;
      exploreFrame = frame;
      const show = (id, visible) => map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
      for (const id of ["lane", "lane-hit", "lane-glow", "port-labels", "port-halo"]) show(id, layer === "shipping");
      for (const id of ["city-labels", "city-dots"]) show(id, layer !== "economy" && layer !== "forest");
      paintThematic();
      updateLabels();
    },
    highlight(type, ids) {
      const match = ids.length ? ["in", ["get", "id"], ["literal", ids]] : NoMatch;
      map.setFilter("port-halo", type === "port" ? match : NoMatch);
      map.setFilter("region-highlight", type === "region" || type === "country" ? match : NoMatch);
      map.setPaintProperty("far-east-border", "line-width", ids.includes("RFE") ? 1.8 : 1);
      map.setFilter("country-highlight", type === "country" ? match : NoMatch);
      map.setFilter("country-outline", type === "country" ? match : NoMatch);
    },
    toggleGrid(enabled) {
      gridEnabled = enabled;
      if (enabled) map.getSource("grid").setData(atlasHexGrid(map.getBounds(), map.getZoom()));
      map.setLayoutProperty("graticule", "visibility", enabled ? "visible" : "none");
    },
  };
}
