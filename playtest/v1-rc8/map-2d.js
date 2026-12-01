function createFlatAtlas(host, initialCamera, onSelect, onCameraChange) {
  const minZoom = Math.max(1.05, Math.min(2.5, Math.log2(innerWidth / 512)));
  const map = L.map(host, {
    zoomControl: false, attributionControl: false, zoomSnap: 0, zoomDelta: 1,
    minZoom: minZoom + 1, maxZoom: atlasCloseupZoom + 1, maxBounds: [[-84.8, -100000], [84.8, 100000]],
    preferCanvas: true, zoomAnimation: true, fadeAnimation: false,
  });
  host.setAttribute("aria-label", localized(interfaceLabels.title));
  let padding = {top: 0, bottom: 0, left: 0, right: 0};
  let layer = "terrain";
  let theme;
  let selection = {type: null, ids: []};
  let playing = false;
  let game;
  let selectedSite;
  let corridor;
  let corridorRoutes;
  let corridorWorksiteLayer;
  let worksiteShoreLayer;
  let worksiteShore;
  let terminalLayer;
  let terminalVehicleLayer;
  let terminalFrame;
  let gridEnabled = false;
  let moving = false;
  let initialised = false;
  const worlds = new Map();
  let countryShapes = geography.countries;
  let developmentBoundaries = window.ATLAS_DEVELOPMENT_BOUNDARIES ?? collection([]);
  let lakeShapes = geography.lakes;
  const lakes = createAtlasLakeLayer((data) => {
    lakeShapes = data;
    for (const {waters} of worlds.values()) waters.clearLayers().addData(data);
  });
  const labelGroup = L.layerGroup().addTo(map);
  const grid = L.geoJSON(null, {interactive: false, style: {color: "#e6d8a3", weight: 0.8, opacity: 0.3}}).addTo(map);

  const toLatLng = (center) => L.latLng(center.lat ?? center[1], center.lng ?? center[0]);
  const fromLatLng = (center) => ({lng: center.lng, lat: center.lat, toArray: () => [center.lng, center.lat]});
  const offsetFor = (p) => L.point((p.left - p.right) / 2, (p.top - p.bottom) / 2);
  const activeZoom = () => map.getZoom() - 1;
  const nearestWorld = (lng) => lng + 360 * Math.round((map.getCenter().lng - lng) / 360);
  const wrappedPoint = ([lng, lat]) => L.latLng(lat, nearestWorld(lng));

  function jump(options = {}) {
    const center = toLatLng(options.center ?? camera.getCenter());
    const zoom = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), (options.zoom ?? activeZoom()) + 1));
    padding = options.padding ?? padding;
    const shift = offsetFor(padding);
    const projected = map.project(center, zoom).subtract(shift);
    const destination = map.unproject(projected, zoom);
    if (options.duration > 0 && initialised) {
      map.flyTo(destination, zoom, {animate: true, duration: options.duration / 1000});
    } else {
      map.setView(destination, zoom, {animate: false});
    }
  }

  function cameraForBounds(bounds, options) {
    const bounds2d = L.latLngBounds(toLatLng(bounds[0]), toLatLng(bounds[1]));
    const p = options?.padding ?? padding;
    const zoom = map.getBoundsZoom(bounds2d, false, L.point(p.left + p.right, p.top + p.bottom));
    const middle = map.project(bounds2d.getNorthWest(), zoom).add(map.project(bounds2d.getSouthEast(), zoom)).divideBy(2);
    return {center: fromLatLng(map.unproject(middle, zoom)), zoom: zoom - 1, padding: p};
  }

  const camera = {
    getCenter: () => fromLatLng(map.containerPointToLatLng(map.getSize().divideBy(2).add(offsetFor(padding)))),
    getZoom: activeZoom,
    getBearing: () => 0,
    getPitch: () => 0,
    getPadding: () => ({...padding}),
    getBounds: () => map.getBounds(),
    getTerrain: () => null,
    cameraForBounds,
    fitBounds(bounds, options) {
      const fit = cameraForBounds(bounds, options);
      return jump({...options, ...fit, zoom: Math.min(fit.zoom, options?.maxZoom ?? Infinity)});
    },
    flyTo: jump,
    easeTo: jump,
    jumpTo: (options) => jump({...options, duration: 0}),
    zoomIn: (options) => jump({...options, zoom: activeZoom() + 1}),
    zoomOut: (options) => jump({...options, zoom: activeZoom() - 1}),
    isMoving: () => moving,
    loaded: () => !relief.isLoading(),
    project: (coordinate) => map.latLngToContainerPoint(wrappedPoint(coordinate)),
    getCanvas: () => host,
  };

  const fit = initialCamera.bounds ? cameraForBounds(initialCamera.bounds, initialCamera) : initialCamera;
  jump({...fit, center: initialCamera.center ?? fit.center, zoom: Math.min(fit.zoom, initialCamera.maxZoom ?? atlasCloseupZoom)});
  initialised = true;
  const TileLayer = L.GridLayer.extend({
    createTile(coords, done) {
      const tile = document.createElement("canvas");
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      (async () => {
        const {data, type} = await atlasTileImage("color", coords.z, coords.x, coords.y);
        const image = data instanceof ArrayBuffer ? await createImageBitmap(new Blob([data], {type})) : data;
        try {
          // Leaflet sets the CSS tile size. Keep the decoded pixel density in the backing canvas.
          tile.width = image.width;
          tile.height = image.height;
          tile.getContext("2d").drawImage(image, 0, 0);
        } finally {
          image.close();
        }
        done(null, tile);
      })().catch((error) => done(error, tile));
      return tile;
    },
  });
  const relief = new TileLayer({
    tileSize: 256, maxNativeZoom: atlasColorMaxZoom, maxZoom: atlasCloseupZoom + 1, keepBuffer: 1, updateWhenIdle: true,
  }).addTo(map);

  function select(type, props) {
    if (!playing && !corridor) onSelect({type, id: props.id, name: placeName(props)});
  }

  function worldLayers(offset) {
    const fromGeo = (coords) => L.latLng(coords[1], coords[0] + offset);
    const geo = (data, options) => L.geoJSON(data, {coordsToLatLng: fromGeo, ...options});
    const borders = geo(geography.borders, {interactive: false, style: {color: "#e3c99a", weight: 1, opacity: 0.7}});
    const disputed = geo(geography.disputed, {interactive: false, style: {color: "#e9d8b5", weight: 1, dashArray: "4 3", opacity: 0.75}});
    const waters = geo(lakeShapes, {interactive: false, style: {fillColor: "#3d6874", fillOpacity: 0.82, stroke: false, smoothFactor: 0.7}});
    const rivers = geo(geography.rivers, {interactive: false, style: {color: "#5c90a1", weight: 0.7, opacity: 0.65}});
    const countries = geo(countryShapes, {style: countryStyle, onEachFeature(feature, path) {
      path.on("click", () => { if (feature.properties.scope) select("country", feature.properties); });
    }});
    const farEast = geo(geography.farEast, {style: regionStyle, onEachFeature(feature, path) {
      path.on("click", () => select("region", feature.properties));
    }});
    const regional = geo(null, {onEachFeature(feature, path) {
      path.on("click", () => select("regional-stat", feature.properties));
    }});
    const route = geo(collection([line(fieldwork.seaLane, {id: "strait", name: "马六甲—新加坡航道示意", en: "Malacca–Singapore indicative lane"})]), {
      style: {color: "#f8d392", weight: 2, dashArray: "7 5", opacity: 0.94},
      onEachFeature(feature, path) { path.on("click", () => select("strait", feature.properties)); },
    });
    const development = geo(null, {interactive: false, style: {color: "#ffda92", opacity: 0.85, weight: 1.6, fillOpacity: 0.09}});
    const group = L.layerGroup([waters, rivers, countries, borders, disputed, farEast, development, regional]).addTo(map);
    return {waters, countries, farEast, route, development, regional, group, regionId: undefined};
  }

  const thematicFrame = () => corridor ? corridor.statFrame : playing ? undefined : theme;

  function countryStyle({properties: p}) {
    const picked = !playing && !corridor && selection.type === "country" && selection.ids.includes(p.id);
    const frame = thematicFrame();
    if (frame && !frame.geometry && p.scope) {
      const fill = frame.fills[p.id];
      return {color: "#ffe8a6", weight: picked ? 1.6 : 0, fillColor: fill || atlasStatMissingColor,
        fillOpacity: fill ? atlasStatOpacity : atlasStatMissingOpacity};
    }
    if (picked) return {color: "#ffe8a6", weight: 1.6, fillColor: "#f7d28d", fillOpacity: 0.36};
    return {weight: 0, fillColor: "#142b30", fillOpacity: !p.scope && activeZoom() < 3.5 ? 0.25 : 0.002};
  }

  function regionStyle({properties: p}) {
    const picked = !playing && !corridor && ["country", "region"].includes(selection.type) && selection.ids.includes(p.id);
    return {color: picked ? "#fae6a9" : "#dec291", weight: activeZoom() >= 9 ? 0 : picked ? 1.8 : 1, dashArray: "4 3",
      opacity: picked ? 0.93 : 0.7, fillOpacity: picked && !theme ? 0.22 : 0};
  }

  function updateWorlds() {
    const bounds = map.getBounds();
    const left = Math.floor((bounds.getWest() + 180) / 360);
    const right = Math.floor((bounds.getEast() + 180) / 360);
    for (const [id, wrapper] of worlds) {
      if (id < left || id > right) {
        wrapper.group.remove();
        worlds.delete(id);
      }
    }
    for (let id = left; id <= right; id++) {
      if (!worlds.has(id)) worlds.set(id, worldLayers(id * 360));
    }
    const frame = thematicFrame();
    for (const world of worlds.values()) {
      world.countries.setStyle(countryStyle);
      world.farEast.setStyle(regionStyle);
      if (world.regionalGeometry !== frame?.geometry) {
        world.regionalGeometry = frame?.geometry;
        world.regional.clearLayers();
        if (frame?.geometry) world.regional.addData(frame.geometry);
      }
      if (frame?.geometry) world.regional.setStyle(({properties: {id}}) => ({
        color: frame.outlines[id] ?? "#304446", weight: frame.outlines[id] ? 2.1 : 0.65,
        fillColor: frame.fills[id], opacity: 0.93, fillOpacity: atlasStatOpacity,
      }));
      if (layer === "shipping" && !playing && !corridor) world.group.addLayer(world.route);
      else world.group.removeLayer(world.route);
      const regionId = corridor ? corridor.regions.join("/") : playing ? game?.regionId ?? "*" : null;
      if (world.regionId !== regionId) {
        world.regionId = regionId;
        world.development.clearLayers();
        if (regionId) world.development.addData(collection(developmentBoundaries.features.filter(({properties}) =>
          corridor ? corridor.regions.includes(properties.id) : regionId === "*" || properties.id === regionId)));
      }
    }
  }

  const pins = createDevelopmentPins((button, coordinate, offset) => {
    const className = button.classList.contains("corridor-decluttered") ? "flat-development-icon flat-decluttered-icon" : "flat-development-icon";
    const marker = L.marker(wrappedPoint(coordinate), {
      icon: L.divIcon({className, html: button, iconSize: [31, 31], iconAnchor: [15 - offset[0], 15 - offset[1]]}),
      keyboard: false, bubblingMouseEvents: false,
    }).addTo(map);
    return {
      remove: () => marker.remove(),
      updatePosition() {
        const openingTarget = button.matches("[data-opening-base], [data-first-plot]");
        const zIndexOffset = openingTarget ? 1000 : 0;
        if (marker.options.zIndexOffset !== zIndexOffset) marker.setZIndexOffset(zIndexOffset);
        marker.setLatLng(wrappedPoint(coordinate));
      },
    };
  }, onSelect, activeZoom, host);

  function updateCorridorRoutes() {
    if (!corridor && !corridorRoutes) return;
    if (!corridorRoutes) {
      const pane = map.createPane("corridor-paths");
      pane.style.zIndex = "450";
      const canvas = L.canvas({pane: "corridor-paths", tolerance: 9});
      const options = {coordsToLatLng: wrappedPoint, renderer: canvas, pane: "corridor-paths"};
      const shadow = L.geoJSON(null, {...options, interactive: false, style: ({properties: p}) => ({
        color: "#143033", weight: p.width + 3, opacity: p.planned ? 0 : p.opacity,
      })}).addTo(map);
      const paths = L.geoJSON(null, {...options,
        style: ({properties: p}) => ({color: p.color, weight: p.width, opacity: p.opacity, dashArray: p.planned || p.delta < 0 ? "11 11" : null}),
        onEachFeature(feature, path) {
          const {type = "corridor-route", id} = feature.properties;
          path.on("click", () => onSelect({type, id}));
        },
      }).addTo(map);
      corridorRoutes = [shadow, paths];
    }
    const data = atlasCorridorLinesAtZoom(corridor, activeZoom());
    host.toggleAttribute("data-corridor-overview", Boolean(data && data === corridor.overviewLines));
    for (const layer of corridorRoutes) {
      layer.clearLayers();
      if (data) layer.addData(data);
    }
  }

  function updateCorridorWorksites() {
    const shore = activeZoom() >= atlasWorksiteShoreZoom ? corridor?.worksiteShore : undefined;
    if (shore !== worksiteShore) {
      if (!worksiteShoreLayer) {
        const pane = map.createPane("worksite-shore");
        pane.style.zIndex = "420";
        worksiteShoreLayer = L.geoJSON(null, {coordsToLatLng: wrappedPoint, interactive: false,
          pane: "worksite-shore", renderer: L.canvas({pane: "worksite-shore"}),
          style: {color: "#bec8a1", weight: 1.15, opacity: .65, fillColor: "#aeb68f", fillOpacity: .17}}).addTo(map);
      }
      worksiteShoreLayer.clearLayers();
      if (shore) worksiteShoreLayer.addData(shore);
      worksiteShore = shore;
    }
    const data = activeZoom() >= atlasWorksiteMinZoom ? corridor?.worksites : null;
    const scene = activeZoom() >= atlasWorksiteShoreZoom ? corridor?.terminal : undefined;
    if (!data && !scene && !corridorWorksiteLayer) return;
    if (!corridorWorksiteLayer) {
      const pane = map.createPane("corridor-worksites");
      pane.style.zIndex = "460";
      const renderer = L.canvas({pane: "corridor-worksites"});
      const options = {coordsToLatLng: wrappedPoint, pane: "corridor-worksites", renderer};
      const terminalStyle = ({properties}) => ({stroke: false, fillColor: properties.color, fillOpacity: properties.opacity});
      // The canvas handles pointer tests for both the quay and the buildable parcels.
      terminalLayer = L.geoJSON(null, {...options,
        style: terminalStyle,
        onEachFeature(feature, polygon) {
          const {selectable, terminalStage: stage, terminalRoute} = feature.properties;
          polygon.options.interactive = selectable;
          if (selectable) polygon.on("click", () => onSelect({type: "corridor-terminal", id: corridor.selected, stage, terminalRoute}));
        },
      }).addTo(map);
      terminalVehicleLayer = L.geoJSON(null, {...options, interactive: false, style: terminalStyle}).addTo(map);
      corridorWorksiteLayer = L.geoJSON(null, {
        ...options,
        style: ({properties: p}) => {
          const parcel = p.part === "parcel";
          const outline = p.planned && p.part === "structure" && activeZoom() >= atlasWorksiteFocusZoom;
          return {stroke: parcel || outline, color: p.stroke ?? p.color, weight: p.width ?? .8,
            opacity: parcel ? 1 : .58, fillColor: p.color, fillOpacity: p.fill,
            dashArray: parcel && p.phase === "available" ? "4 3" : null};
        },
        onEachFeature(feature, polygon) {
          if (feature.properties.part === "parcel") {
            polygon.on("click", () => onSelect({type: "corridor-worksite", id: feature.properties.id}));
          } else polygon.options.interactive = false;
        },
      }).addTo(map);
    }
    if (scene !== terminalFrame) {
      terminalFrame = scene;
      host.toggleAttribute("data-terminal-detail", Boolean(scene));
      const {fixed, vehicles} = atlasTerminalParts(scene);
      terminalLayer.clearLayers();
      terminalVehicleLayer.clearLayers();
      if (fixed) terminalLayer.addData(fixed);
      if (vehicles) terminalVehicleLayer.addData(vehicles);
    }
    corridorWorksiteLayer.clearLayers();
    if (data) corridorWorksiteLayer.addData(data);
  }

  function labelIcon(feature, type, selected) {
    const container = document.createElement("span");
    container.className = `flat-map-label flat-map-label--${type}${selected ? " selected-port" : ""}`;
    const title = document.createElement("span");
    title.textContent = placeName(feature.properties);
    container.append(title);
    return L.divIcon({className: "flat-map-icon", html: container, iconSize: [0, 0]});
  }

  function updateLabels() {
    labelGroup.clearLayers();
    const zoom = activeZoom();
    const width = map.getSize().x;
    const height = map.getSize().y;
    const localOnly = layer === "terrain" || layer === "shipping";
    const urbanRank = zoom >= 8.1 ? 10 : zoom >= 6.7 ? 6 : zoom >= 5.5 ? 4 : 2;
    const occupied = [];

    function add(feature, kind, clickKind) {
      const pos = wrappedPoint(feature.geometry.coordinates);
      const px = map.latLngToContainerPoint(pos);
      if (px.x < 0 || px.y < 6 || px.x > width || px.y > height) return;
      const name = placeName(feature.properties);
      const labelWidth = Math.max(22, [...name].reduce((total, character) => total + (character.charCodeAt(0) > 255 ? 12 : 7), 0));
      const box = {left: px.x - labelWidth / 2, right: px.x + labelWidth / 2, top: px.y - 8, bottom: px.y + 13};
      if (kind !== "port" && occupied.some((b) => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top)) return;
      occupied.push(box);
      const picked = kind === "port" && selection.type === "port" && selection.ids.includes(feature.properties.id);
      const interactive = Boolean(clickKind) && layer !== "regional";
      const mark = L.marker(pos, {icon: labelIcon(feature, kind, picked), interactive, keyboard: false, title: name});
      if (interactive) mark.on("click", () => select(clickKind, feature.properties));
      labelGroup.addLayer(mark);
    }

    if (layer === "shipping" && !playing && !corridor && zoom >= 4.3) for (const port of portSource.features) add(port, "port", "port");
    if (layer === "terrain" && !playing && !corridor && zoom >= 8.8) {
      for (const facility of atlasSurfaceFacilities.features) add(facility, "facility");
    }
    if (!corridor && (!playing || !game) && zoom < 9) {
      for (const feature of [...labels].sort((a, b) => a.properties.rank - b.properties.rank)) {
        add(feature, "country", feature.properties.id === "RFE" ? "region" : "country");
      }
    }
    if (!playing && !corridor && zoom >= 4 && layer !== "economy" && layer !== "forest") {
      for (const feature of geography.cities.features) {
        const p = feature.properties;
        if (p.rank <= urbanRank && (!localOnly || p.local) && !(layer === "shipping" && neighboringCities.has(p.id))) add(feature, "city", "city");
      }
    }
    for (const feature of places.features) {
      const {min, max, kind} = feature.properties;
      if (zoom >= min && zoom < max) add(feature, kind);
    }
  }

  function refreshMap() {
    updateWorlds();
    lakes.update(map.getBounds(), activeZoom());
    updateLabels();
    grid.clearLayers();
    if (gridEnabled) grid.addData(atlasHexGrid(map.getBounds(), activeZoom()));
    pins(playing, game, selectedSite, corridor);
    if (corridor) updateCorridorRoutes();
    updateCorridorWorksites();
    onCameraChange(camera);
  }
  map.on("movestart", () => { moving = true; });
  map.on("moveend", () => { moving = false; refreshMap(); });
  refreshMap();

  return {
    map: camera,
    remove() { lakes.dispose(); map.remove(); },
    whenTilesReady(callback) {
      if (relief.isLoading()) relief.once("load", callback);
      else callback();
    },
    setDevelopmentBoundaries(data) {
      if (developmentBoundaries === data) return;
      developmentBoundaries = data;
      for (const world of worlds.values()) world.regionId = undefined;
      updateWorlds();
    },
    setCountryShapes(data) {
      if (countryShapes === data) return;
      countryShapes = data;
      for (const world of worlds.values()) world.countries.clearLayers().addData(data);
    },
    setLabelLanguage() { host.setAttribute("aria-label", localized(interfaceLabels.title)); updateLabels(); pins(playing, game, selectedSite, corridor); },
    setDevelopment(enabled, run, site) {
      const changedRegion = playing !== enabled || game?.regionId !== run?.regionId;
      playing = enabled;
      game = run;
      selectedSite = site;
      if (changedRegion) refreshMap();
      else pins(playing, game, selectedSite, corridor);
    },
    setCorridor(value) {
      const changed = corridor?.scenarioId !== value?.scenarioId;
      const changedTheme = corridor?.statFrame !== value?.statFrame;
      corridor = value;
      if (changed) refreshMap();
      else {
        if (changedTheme) updateWorlds();
        pins(playing, game, selectedSite, corridor);
      }
      if (!changed || !corridor) updateCorridorRoutes();
      if (!changed) updateCorridorWorksites();
    },
    setTerminalVehicles(frame) {
      if (!terminalFrame || !frame) return;
      const polygons = terminalVehicleLayer.getLayers();
      for (const [index, feature] of frame.features.entries()) {
        polygons[index]?.setLatLngs(L.GeoJSON.coordsToLatLngs(feature.geometry.coordinates, 1, wrappedPoint));
      }
    },
    layer(next, frame) { layer = next; theme = frame; refreshMap(); },
    highlight(type, ids) { selection = {type, ids}; updateWorlds(); updateLabels(); },
    toggleGrid(enabled) { gridEnabled = enabled; refreshMap(); },
  };
}
