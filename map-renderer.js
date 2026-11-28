function loadAtlasAsset(element) {
  return new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = () => { element.remove(); reject(new Error("Unable to load " + (element.src || element.href))); };
    document.head.append(element);
  });
}

let terrainCode;
let developmentBoundaryLoad;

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
  if (!terrainCode) {
    terrainCode = (async () => {
      if (!document.getElementById("terrain-style")) {
        const stylesheet = document.createElement("link");
        stylesheet.id = "terrain-style";
        stylesheet.rel = "stylesheet";
        stylesheet.href = "vendor/maplibre-gl.css";
        await loadAtlasAsset(stylesheet);
      }
      if (!window.maplibregl) {
        const library = document.createElement("script");
        library.src = "vendor/maplibre-gl.js";
        await loadAtlasAsset(library);
      }
      if (typeof createTerrainAtlas === "undefined") {
        const renderer = document.createElement("script");
        renderer.src = "map.js";
        await loadAtlasAsset(renderer);
      }
    })().catch((error) => { terrainCode = null; throw error; });
  }
  return terrainCode;
}

const atlasWorksiteMinZoom = 9.6;

function atlasCorridorLinesAtZoom(frame, zoom) {
  return frame?.overviewLines && zoom < 3.75 ? frame.overviewLines : frame?.lines;
}

function createAtlasRenderer(root, initialCamera, onSelect, onCameraChange, onViewChange) {
  const state = {layer: ["terrain", undefined], development: [false], corridor: null, highlight: [null, []], grid: false};
  const perspective = {bearing: 0, pitch: 35};
  let mode = "2d";
  let candidate;
  let active;

  function host(kind) {
    const element = document.createElement("div");
    element.className = "atlas-renderer";
    element.dataset.renderer = kind;
    element.inert = true;
    root.append(element);
    return element;
  }

  function paint(renderer) {
    renderer.setLabelLanguage();
    renderer.layer(...state.layer);
    renderer.setDevelopment(...state.development);
    if (state.corridor) renderer.setCorridor(state.corridor);
    if (!state.development[0] && !state.corridor) renderer.highlight(...state.highlight);
    renderer.toggleGrid(state.grid);
  }

  function capture(map) {
    return {center: map.getCenter().toArray(), zoom: map.getZoom(), padding: map.getPadding()};
  }

  function changed(map) {
    if (map === active?.renderer.map) onCameraChange(map);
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
      await loadTerrainRenderer();
      if (next !== candidate) return;
      next.host = host("3d");
      await new Promise((resolve, reject) => {
        // Keep the flat map playable while the initial elevation tiles load on slower connections.
        const timer = setTimeout(() => reject(new Error("Terrain took too long to load")), 45_000);
        next.cancel = () => reject(new Error("Terrain switch cancelled"));
        const settle = (callback, value) => {
          clearTimeout(timer);
          callback(value);
        };
        const onError = (error, contextLost) => {
          if (!attached) settle(reject, error);
          else if (contextLost && active.renderer === next.renderer) {
            switchToFlat();
            onViewChange("2d", "unavailable");
          }
        };
        try {
          next.renderer = createTerrainAtlas(
            next.host, {...capture(active.renderer.map), ...perspective}, onSelect, () => settle(resolve), changed, onError,
          );
        } catch (error) {
          settle(reject, error);
        }
      });
      if (next !== candidate) return;
      next.renderer.map.jumpTo({...capture(active.renderer.map), ...perspective});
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
    fitBounds(bounds, {padding, maxZoom, ...options}) {
      const map = active.renderer.map;
      if (mode === "3d") {
        // MapLibre adds fit padding to the map's existing insets.
        const current = map.getPadding();
        if (Object.keys(padding).some((side) => padding[side] !== current[side])) map.setPadding(padding);
        map.fitBounds(bounds, {...options, maxZoom: maxZoom ?? map.getMaxZoom()});
      } else {
        map.fitBounds(bounds, {...options, padding, maxZoom});
      }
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
      state.corridor = value;
      active.renderer.setCorridor(value);
      showDevelopmentBoundaries();
    },
    highlight(...value) { state.highlight = value; active.renderer.highlight(...value); },
    toggleGrid(enabled) { state.grid = enabled; active.renderer.toggleGrid(enabled); },
  };
}
