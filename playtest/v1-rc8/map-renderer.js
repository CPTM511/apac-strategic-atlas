function loadAtlasAsset(element) {
  return new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = () => { element.remove(); reject(new Error("Unable to load " + (element.src || element.href))); };
    document.head.append(element);
  });
}

let terrainCode;
const terrainDownloads = new Map();
const terrainWait = 45_000;
let developmentBoundaryLoad;
let countryShapeLoad;

function loadCountryShapes() {
  if (geography.countries.features.length) return Promise.resolve(geography.countries);
  if (!countryShapeLoad) {
    const script = document.createElement("script");
    script.src = "assets/geography-country-shapes.js";
    countryShapeLoad = loadAtlasAsset(script).then(() => {
      const data = window.ATLAS_COUNTRY_SHAPES;
      if (data?.type !== "FeatureCollection" || !data.features?.length) throw new Error("Missing country shapes");
      geography.countries = unpackAtlasGeography({countries: data}).countries;
      return geography.countries;
    }).catch((error) => {
      script.remove();
      countryShapeLoad = null;
      throw error;
    });
  }
  return countryShapeLoad;
}

function loadDevelopmentBoundaries() {
  if (!developmentBoundaryLoad) {
    const script = document.createElement("script");
    script.src = "assets/development-boundaries.js";
    developmentBoundaryLoad = loadAtlasAsset(script)
      .then(() => {
        const data = window.ATLAS_DEVELOPMENT_BOUNDARIES;
        if (data?.type !== "FeatureCollection") throw new Error("Missing development boundary data");
        return data;
      })
      .catch((error) => { developmentBoundaryLoad = null; throw error; });
  }
  return developmentBoundaryLoad;
}

function loadTerrainRenderer() {
  if (terrainCode) return terrainCode;
  const controller = new AbortController();
  const {signal} = controller;
  let timer = setTimeout(() => controller.abort(new Error("Terrain files took too long to load")), terrainWait);
  const stopTimer = () => {
    clearTimeout(timer);
    timer = null;
  };
  const job = {cancel() {
    // Once local installation begins, let it finish in order for the next attempt.
    if (timer === null) return;
    stopTimer();
    if (terrainCode === job) terrainCode = null;
    controller.abort();
  }};
  terrainCode = job;
  const assets = [
    {file: "vendor/maplibre-gl.css", style: true, loaded: () => document.getElementById("terrain-style")},
    {file: "vendor/maplibre-gl.js", loaded: () => window.maplibregl},
    {file: "map.js", loaded: () => typeof createTerrainAtlas === "function"},
  ].filter(({loaded}) => !loaded());

  async function download({file}) {
    if (terrainDownloads.has(file)) return terrainDownloads.get(file);
    const response = await fetch(file, {signal});
    if (!response.ok) throw new Error("Unable to load " + file);
    const bytes = await response.blob();
    signal.throwIfAborted();
    terrainDownloads.set(file, bytes);
    return bytes;
  }

  async function install({file, style, loaded}, bytes) {
    const url = URL.createObjectURL(new Blob([bytes], {type: style ? "text/css" : "text/javascript"}));
    const element = document.createElement(style ? "link" : "script");
    if (style) {
      element.id = "terrain-style";
      element.rel = "stylesheet";
      element.href = url;
    } else {
      element.async = false;
      element.src = url;
    }
    try {
      await loadAtlasAsset(element);
      if (!loaded()) throw new Error("Unable to initialize " + file);
    } catch (error) {
      element.remove();
      throw error;
    } finally {
      URL.revokeObjectURL(url);
      terrainDownloads.delete(file);
    }
  }

  job.ready = Promise.all(assets.map(download)).then(async (bytes) => {
    signal.throwIfAborted();
    stopTimer();
    // Install from completed downloads. Ordered scripts cannot arrive after cancellation.
    const results = await Promise.allSettled(assets.map((asset, index) => install(asset, bytes[index])));
    const failure = results.find(({status}) => status === "rejected");
    if (failure) throw failure.reason;
  }).catch((error) => {
    if (terrainCode === job) terrainCode = null;
    controller.abort(error);
    throw error;
  }).finally(stopTimer);
  return job;
}

const atlasWorksiteMinZoom = 9.6;
const atlasWorksiteShoreZoom = 11.8;
const atlasWorksiteFocusZoom = 13.2;
const atlasWorksiteDetailZoom = 14.2;

const atlasTerminalPartsByScene = new WeakMap();
function atlasTerminalParts(scene) {
  if (!scene) return {};
  if (!atlasTerminalPartsByScene.has(scene)) {
    const vehicles = scene.features.filter(({properties}) => properties.motionLng !== undefined);
    const fixed = vehicles.length ? collection(scene.features.filter(({properties}) => properties.motionLng === undefined)) : scene;
    atlasTerminalPartsByScene.set(scene, {fixed, vehicles: vehicles.length ? collection(vehicles) : undefined});
  }
  return atlasTerminalPartsByScene.get(scene);
}

function atlasCorridorLinesAtZoom(frame, zoom) {
  if (frame?.closeupLines && zoom >= atlasWorksiteShoreZoom) return frame.closeupLines;
  return frame?.overviewLines && zoom < 3.75 ? frame.overviewLines : frame?.lines;
}

function createAtlasRenderer(root, initialCamera, onSelect, onCameraChange, onViewChange, onCountryShapesStatus) {
  const state = {layer: ["terrain", undefined], development: [false], corridor: null, highlight: [null, []], grid: false, explore: false};
  const perspective = {bearing: 0, pitch: 35};
  let mode = "2d";
  let candidate;
  let active;
  let countryStatus = "idle";

  function host(kind) {
    const element = document.createElement("div");
    element.className = "atlas-renderer";
    element.dataset.renderer = kind;
    element.inert = true;
    root.append(element);
    return element;
  }

  function paint(renderer) {
    renderer.setCountryShapes?.(geography.countries);
    renderer.setLabelLanguage();
    renderer.layer(...state.layer);
    renderer.setDevelopment(...state.development);
    if (state.corridor) renderer.setCorridor(state.corridor);
    if (state.terminalVehicles) renderer.setTerminalVehicles(state.terminalVehicles);
    if (!state.development[0] && !state.corridor) renderer.highlight(...state.highlight);
    renderer.toggleGrid(state.grid);
  }

  function needsCountryShapes() {
    const frame = state.corridor?.statFrame;
    return state.explore || Boolean(frame && !frame.geometry);
  }

  function showCountryShapes() {
    if (!needsCountryShapes()) { onCountryShapesStatus?.("idle"); return; }
    if (geography.countries.features.length) {
      active.renderer.setCountryShapes?.(geography.countries);
      onCountryShapesStatus?.("ready");
      return;
    }
    if (countryStatus === "idle") {
      countryStatus = "loading";
      loadCountryShapes().then((data) => {
        active.renderer.setCountryShapes?.(data);
        countryStatus = "ready";
      }).catch(() => { countryStatus = "unavailable"; }).finally(showCountryShapes);
    }
    onCountryShapesStatus?.(countryStatus);
  }

  function capture(map) {
    return {center: map.getCenter().toArray(), zoom: map.getZoom(), padding: map.getPadding()};
  }

  function sameCamera(a, b) {
    return Math.abs(a.zoom - b.zoom) < 1e-7 &&
      a.center.every((coordinate, index) => Math.abs(coordinate - b.center[index]) < 1e-7) &&
      Object.keys(a.padding).every((side) => a.padding[side] === b.padding[side]);
  }

  function changed(map) {
    if (map !== active?.renderer.map) return;
    onCameraChange(map);
    candidate?.follow?.();
  }

  function showDevelopmentBoundaries() {
    const needsAreas = () => state.development[0] || state.corridor;
    if (!needsAreas()) return;
    const data = window.ATLAS_DEVELOPMENT_BOUNDARIES;
    if (data) {
      active.renderer.setDevelopmentBoundaries(data);
      return;
    }
    const entry = active;
    if (entry.waitingForBoundaries) return;
    entry.waitingForBoundaries = true;
    const request = () => {
      if (entry !== active || !needsAreas()) {
        entry.waitingForBoundaries = false;
        return;
      }
      loadDevelopmentBoundaries().then((shapes) => {
        if (shapes && needsAreas()) active.renderer.setDevelopmentBoundaries(shapes);
      }).catch(() => {
        // The map and game remain usable while a regional outline is unavailable.
      }).finally(() => { entry.waitingForBoundaries = false; });
    };
    if (entry.kind === "2d") entry.renderer.whenTilesReady(request);
    else request();
  }

  function attach(entry) {
    const previous = active;
    active = entry;
    mode = entry.kind;
    entry.host.inert = false;
    entry.host.classList.add("atlas-renderer--active");
    if (previous) {
      previous.renderer.remove();
      previous.host.remove();
    }
    showDevelopmentBoundaries();
    onViewChange(mode, "ready");
    onCameraChange(entry.renderer.map);
  }

  function switchToFlat() {
    const oldMap = active.renderer.map;
    Object.assign(perspective, {bearing: oldMap.getBearing(), pitch: oldMap.getPitch()});
    const element = host("2d");
    const renderer = createFlatAtlas(element, capture(oldMap), onSelect, changed);
    paint(renderer);
    attach({host: element, renderer, kind: "2d"});
  }

  const bottom = host("2d");
  attach({host: bottom, renderer: createFlatAtlas(bottom, initialCamera, onSelect, changed), kind: "2d"});

  async function switchToTerrain() {
    const next = {};
    candidate = next;
    onViewChange("2d", "loading");
    let attached = false;
    try {
      const assets = loadTerrainRenderer();
      next.cancel = assets.cancel;
      await assets.ready;
      if (next !== candidate) return;
      next.host = host("3d");
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => settle(reject, new Error("Terrain took too long to load")), terrainWait);
        let camera = capture(active.renderer.map);
        let tileViewReady = false;
        let settled = false;
        const settle = (callback, value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          next.follow = null;
          next.renderer?.map.off("idle", onIdle);
          callback(value);
        };
        function follow() {
          const flat = active.renderer.map;
          if (next !== candidate || !next.renderer || flat.isMoving()) return;
          const target = capture(flat);
          if (!sameCamera(camera, target)) {
            // Retarget only when the 2D movement ends. Keep that map visible while the new tiles load.
            camera = target;
            tileViewReady = false;
            next.renderer.map.jumpTo({...camera, ...perspective});
          } else if (tileViewReady && next.renderer.map.loaded()) settle(resolve);
        }
        function onIdle() {
          tileViewReady = true;
          follow();
        }
        next.follow = follow;
        next.cancel = () => settle(reject, new Error("Terrain switch cancelled"));
        const onError = (error, contextLost) => {
          if (!attached) settle(reject, error);
          else if (contextLost && active.renderer === next.renderer) {
            switchToFlat();
            onViewChange("2d", "unavailable");
          }
        };
        try {
          next.renderer = createTerrainAtlas(
            next.host, {...camera, ...perspective}, onSelect, onIdle, changed, onError,
          );
        } catch (error) {
          settle(reject, error);
        }
      });
      if (next !== candidate) return;
      paint(next.renderer);
      attach({host: next.host, renderer: next.renderer, kind: "3d"});
      attached = true;
    } catch {
      if (next === candidate) onViewChange("2d", "unavailable");
    } finally {
      if (!attached) {
        next.renderer?.remove();
        next.host?.remove();
      }
      if (candidate === next) candidate = null;
    }
  }

  return {
    get map() { return active.renderer.map; },
    get mode() { return mode; },
    get terminalVehicles() { return atlasTerminalParts(state.corridor?.terminal).vehicles; },
    fitBounds(bounds, {padding, maxZoom, center, ...options}) {
      const map = active.renderer.map;
      if (mode === "3d") {
        // MapLibre adds fit padding to the map's existing insets.
        const current = map.getPadding();
        if (Object.keys(padding).some((side) => padding[side] !== current[side])) map.setPadding(padding);
      }
      if (center) {
        const fit = map.cameraForBounds(bounds, mode === "3d" ? {bearing: options.bearing} : {padding});
        map.easeTo({...options, padding, center, zoom: Math.min(fit?.zoom ?? map.getZoom(), maxZoom ?? Infinity)});
      } else if (mode === "3d") map.fitBounds(bounds, {...options, maxZoom: maxZoom ?? map.getMaxZoom()});
      else map.fitBounds(bounds, {...options, padding, maxZoom});
    },
    toggleView() {
      if (candidate) {
        const cancelled = candidate;
        candidate = null;
        cancelled.cancel?.();
        onViewChange("2d", "ready");
      } else if (mode === "3d") switchToFlat();
      else return switchToTerrain();
    },
    setLabelLanguage() { active.renderer.setLabelLanguage(); },
    layer(...value) { state.layer = value; active.renderer.layer(...value); },
    setDevelopment(...value) {
      state.development = value;
      active.renderer.setDevelopment(...value);
      showDevelopmentBoundaries();
    },
    setCorridor(value) {
      if (value?.terminal !== state.corridor?.terminal) state.terminalVehicles = undefined;
      state.corridor = value;
      active.renderer.setCorridor(value);
      showDevelopmentBoundaries();
      showCountryShapes();
    },
    setTerminalVehicles(frame) {
      state.terminalVehicles = frame;
      active.renderer.setTerminalVehicles(frame ?? atlasTerminalParts(state.corridor?.terminal).vehicles);
    },
    setExploring(value) {
      if (state.explore === value) return;
      state.explore = value;
      showCountryShapes();
    },
    retryCountryShapes() {
      if (countryStatus !== "unavailable") return;
      countryStatus = "idle";
      showCountryShapes();
    },
    highlight(...value) { state.highlight = value; active.renderer.highlight(...value); },
    toggleGrid(enabled) { state.grid = enabled; active.renderer.toggleGrid(enabled); },
  };
}
