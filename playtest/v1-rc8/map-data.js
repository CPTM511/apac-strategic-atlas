function unpackAtlasGeography(data) {
  const depths = {LineString: 0, MultiLineString: 1, Polygon: 1, MultiPolygon: 2};

  function decodeLine(encoded) {
    let index = 0;
    function offset() {
      let value = 0;
      let shift = 0;
      let chunk;
      do {
        chunk = encoded.charCodeAt(index++) - 63;
        value |= (chunk & 31) << shift;
        shift += 5;
      } while (chunk >= 32);
      return (value & 1) === 0 ? value >>> 1 : ~(value >>> 1);
    }
    const coordinates = [];
    let longitude = 0;
    let latitude = 0;
    while (index < encoded.length) {
      longitude += offset();
      latitude += offset();
      coordinates.push([longitude / 100000, latitude / 100000]);
    }
    return coordinates;
  }

  function decode(coordinates, depth) {
    return depth === 0 ? decodeLine(coordinates) : coordinates.map(part => decode(part, depth - 1));
  }

  for (const {features} of Object.values(data)) {
    for (const {geometry} of features) {
      const depth = depths[geometry.type];
      if (depth !== undefined) geometry.coordinates = decode(geometry.coordinates, depth);
    }
  }
  return data;
}

const geography = window.ATLAS_GEOGRAPHY ?? unpackAtlasGeography(window.ATLAS_GEOGRAPHY_PACKED);
const fieldwork = window.ATLAS_FIELDWORK;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
const overviewBounds = [[44, -52.8], [227, 76.3]];
const gamePickerBounds = [[86, -3.0], [124, 37.5]];
const collection = (features) => ({type: "FeatureCollection", features});
const point = (coordinates, properties) => ({type: "Feature", geometry: {type: "Point", coordinates}, properties});
const line = (coordinates, properties = {}) => ({type: "Feature", geometry: {type: "LineString", coordinates}, properties});

const labels = geography.labels.features;
labels.push(point(fieldwork.farEast.point, {id: "RFE", name: fieldwork.farEast.name, en: fieldwork.farEast.en, scope: true, rank: 1}));

const portSource = collection(fieldwork.ports.map((port) => point(port.point, {
  id: port.id, name: port.name, en: port.en, rank: port.id === "singapore" ? 0 : 1,
})));
const neighboringCities = new Set(geography.cities.features.filter((city) => fieldwork.ports.some((port) => Math.hypot(
  city.geometry.coordinates[0] - port.point[0], city.geometry.coordinates[1] - port.point[1],
) < 0.19)).map((city) => city.properties.id));

const tileReleases = new Map();
const tileIndex = window.ATLAS_TILE_INDEX;
for (const {release, keys} of [tileIndex, ...(tileIndex.packs ?? [])]) {
  for (const key of keys) tileReleases.set(key, release);
}
const detailIndex = window.ATLAS_DETAIL_INDEX ?? {coast: window.ATLAS_COAST_INDEX};
const coastIndex = detailIndex.coast;
const surfaceIndex = detailIndex.surface;
const lakeIndex = detailIndex.lakes;
const places = collection([
  ...fieldwork.placeNames.map(([name, lon, lat, min, max, kind]) => point([lon, lat], {name, en: englishFeatures[name], min, max, kind})),
  ...(lakeIndex?.labels ?? []),
]);
const atlasSurfacePacks = surfaceIndex?.packs ?? [];
const atlasSurfaceById = new Map(atlasSurfacePacks.map((pack) => [pack.id, pack]));
const atlasSurfaceByNode = new Map(atlasSurfacePacks.flatMap((pack) => pack.facilities.map(({id}) => [id, pack])));
const atlasCloseupZoom = 15.3;
const atlasSurfaceFacilities = collection(atlasSurfacePacks.flatMap(({facilities}) =>
  facilities.map(({id, point: coordinate, label: [name, en]}) => point(coordinate, {id, name, en}))));
const atlasColorMaxZoom = Math.max(10, coastIndex?.maxZoom ?? 10, surfaceIndex?.maxZoom ?? 10);
const detailTiles = new Map();
const portReliefIndex = detailIndex["port-relief"];
const portReliefTiles = new Set(portReliefIndex?.packs.flatMap(({keys}) => keys) ?? []);
const atlasWorksiteFootprints = detailIndex.worksiteFootprints ?? {};
for (const [kind, index] of [["coast", coastIndex], ["surface", surfaceIndex], ["worksites", detailIndex.worksites]]) {
  for (const {keys} of index?.packs ?? []) {
    for (const key of keys) detailTiles.set(key, {kind, release: index.release});
  }
}
const inFlightTiles = new Map();
const tilePayloads = new Map();

function receiveAtlasTile(key, payload) {
  if (inFlightTiles.has(key)) tilePayloads.set(key, payload);
}

function readAtlasTile(key, release) {
  if (tilePayloads.has(key)) {
    const payload = tilePayloads.get(key);
    tilePayloads.delete(key);
    tilePayloads.set(key, payload);
    return Promise.resolve(payload);
  }
  if (inFlightTiles.has(key)) return inFlightTiles.get(key);
  const asset = document.createElement("script");
  asset.src = `assets/tiles/${release}/${key}.js`;
  const result = new Promise((resolve, reject) => {
    asset.onload = () => {
      const payload = tilePayloads.get(key);
      if (payload) resolve(payload);
      else reject(new Error(`Missing tile payload ${key}`));
    };
    asset.onerror = () => reject(new Error(`Cannot load tile ${key}`));
  }).finally(() => {
    asset.remove();
    inFlightTiles.delete(key);
    while (tilePayloads.size > 150) tilePayloads.delete(tilePayloads.keys().next().value);
  });
  inFlightTiles.set(key, result);
  document.head.append(asset);
  return result;
}

function createAtlasLakeLayer(show) {
  let activeView;
  let drawn = geography.lakes;
  return {
    update(bounds, zoom) {
      if (!lakeIndex) return;
      const selected = zoom < lakeIndex.minZoom ? [] : lakeIndex.packs.filter(({bounds: [west, south, east, north]}) =>
        south <= bounds.getNorth() && north >= bounds.getSouth()
        && Math.ceil((bounds.getWest() - east) / 360) <= Math.floor((bounds.getEast() - west) / 360));
      const level = Math.floor(zoom * 10) / 10;
      const view = selected.length ? level + "/" + selected.map(({id}) => id).join(",") : "";
      if (view === activeView) return;
      activeView = view;
      if (!selected.length) {
        if (drawn !== geography.lakes) show(drawn = geography.lakes);
        return;
      }

      Promise.all(selected.map(({id}) => readAtlasTile("lakes/" + id, lakeIndex.release).catch(() => null))).then((packs) => {
        if (view !== activeView) return;
        const lakes = packs.flatMap((pack) => pack?.features ?? []).filter(({properties}) => properties.min <= level);
        const replaced = new Set(lakes.map(({properties}) => properties.id));
        const fallback = geography.lakes.features.filter(({properties}) => !replaced.has(properties.id));
        const features = lakes.flatMap((lake) => {
          if (level < lakeIndex.closeupZoom || lake.closeup === undefined) return [lake];
          return lake.closeup ? [{...lake, geometry: lake.closeup}] : [];
        });
        show(drawn = collection([...fallback, ...features]));
      });
    },
    dispose() { activeView = null; },
  };
}

function decodeAtlasTile(encoded) {
  return Uint8Array.from(atob(encoded), (byte) => byte.charCodeAt(0)).buffer;
}

function resampleAtlasElevation(context, bitmap, left, top, size) {
  const width = bitmap.width;
  context.drawImage(bitmap, 0, 0);
  const input = context.getImageData(0, 0, width, width).data;
  const output = context.createImageData(width, width);
  // Terrarium bytes are digits of one elevation. Interpolate the value across channel carries.
  const elevation = (offset) => (input[offset] << 16) + (input[offset + 1] << 8) + input[offset + 2];
  const axes = (offset) => Array.from({length: width}, (_, index) => {
    const position = Math.max(0, Math.min(width - 1, offset + (index + 0.5) * size / width - 0.5));
    const first = Math.floor(position);
    return {first, second: Math.min(first + 1, width - 1), fraction: position - first};
  });
  const columns = axes(left);
  for (const [row, y] of axes(top).entries()) {
    const upper = y.first * width;
    const lower = y.second * width;
    for (const [column, x] of columns.entries()) {
      const a = elevation((upper + x.first) * 4);
      const b = elevation((lower + x.first) * 4);
      const u = a + (elevation((upper + x.second) * 4) - a) * x.fraction;
      const v = b + (elevation((lower + x.second) * 4) - b) * x.fraction;
      const height = Math.round(u + (v - u) * y.fraction);
      const pixel = (row * width + column) * 4;
      output.data[pixel] = height >> 16;
      output.data[pixel + 1] = (height >> 8) & 255;
      output.data[pixel + 2] = height & 255;
      output.data[pixel + 3] = 255;
    }
  }
  context.putImageData(output, 0, 0);
}

async function atlasTileImage(kind, z, x, y) {
  const world = 2 ** z;
  x = ((x % world) + world) % world;
  const type = kind === "dem" ? "image/png" : "image/webp";
  for (let parent = z; parent >= 0; parent--) {
    const scale = 2 ** (z - parent);
    const key = `${parent}/${Math.floor(x / scale)}/${Math.floor(y / scale)}`;
    const release = tileReleases.get(key);
    // Port textures use the same tile grid. On failure, try the existing relief at that coordinate.
    const port = kind === "color" && scale === 1 && portReliefTiles.has(key);
    let encoded = port ? await readAtlasTile(`port-relief/${key}`, portReliefIndex.release).catch(() => null) : null;
    const detail = kind === "color" && detailTiles.get(key);
    if (!encoded && detail) encoded = await readAtlasTile(`${detail.kind}/${key}`, detail.release).catch(() => null);
    if (!encoded && release) encoded = await readAtlasTile(`${kind}/${key}`, release).catch(() => null);
    if (!encoded) continue;
    const bytes = decodeAtlasTile(encoded);
    if (scale === 1) return {data: bytes, type};

    const bitmap = await createImageBitmap(new Blob([bytes], {type}));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d");
    const size = bitmap.width / scale;
    const left = x % scale * size;
    const top = y % scale * size;
    if (kind === "dem") resampleAtlasElevation(context, bitmap, left, top, size);
    else context.drawImage(bitmap, left, top, size, size, 0, 0, 256, 256);
    bitmap.close();
    return {data: await createImageBitmap(canvas), type};
  }
  throw new Error(`Outside the tile index ${z}/${x}/${y}`);
}

function atlasHexGrid(bounds, zoom) {
  const mercatorY = (latitude) => (1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2;
  const xmin = (bounds.getWest() + 180) / 360;
  const xmax = (bounds.getEast() + 180) / 360;
  const ymin = mercatorY(bounds.getNorth());
  const ymax = mercatorY(bounds.getSouth());
  const radius = 0.098 / 2 ** Math.floor(zoom);
  const height = Math.sqrt(3) * radius;
  const step = 1.5 * radius;
  const items = [];
  for (let col = Math.floor(xmin / step) - 1; col <= Math.ceil(xmax / step) + 1; col++) {
    for (let row = Math.max(0, Math.floor(ymin / height) - 1); row <= Math.min(Math.ceil(1 / height), Math.ceil(ymax / height) + 1); row++) {
      const coordinates = Array.from({length: 7}, (_, index) => {
        const angle = index * Math.PI / 3;
        const x = (col * step + Math.cos(angle) * radius) * 360 - 180;
        const y = (row + Math.abs(col % 2) / 2) * height + Math.sin(angle) * radius;
        return [x, Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI];
      });
      items.push(line(coordinates));
    }
  }
  return collection(items);
}

function positionCorridorLabels(markers, host) {
  if (!host.isConnected) return;
  const viewport = host.getBoundingClientRect();
  const overlaps = (a, b, gap = 3) => a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
  const fits = (box) => box.left >= viewport.left + 4 && box.right <= viewport.right - 4
    && box.top >= viewport.top + 4 && box.bottom <= viewport.bottom - 4;
  const moveBox = (box, x, y) => ({left: box.left + x, top: box.top + y, right: box.right + x, bottom: box.bottom + y});
  const blockers = [...document.querySelectorAll(
    "#inspector, #corridor-turn-overview-panel, #development-dock, #corridor-layers, .camera, #legend, #scale, #view-status")]
    .filter((element) => getComputedStyle(element).visibility === "visible")
    .map((element) => element.getBoundingClientRect()).filter(({width, height}) => width > 0 && height > 0);
  const pins = [...markers.values()].map((entry) => {
    const {button, text, displacement, priority} = entry;
    const box = moveBox(button.getBoundingClientRect(), -displacement[0], -displacement[1]);
    return {entry, box, priority, width: text.offsetWidth, height: text.offsetHeight};
  }).sort((a, b) => b.priority - a.priority);

  const offsets = [[0, 0], [34, 0], [0, -34], [-34, 0], [0, 34], [34, -34], [-34, -34], [34, 34], [-34, 34]];
  const icons = [];
  for (const pin of pins) {
    const offset = offsets.find(([x, y]) => {
      const box = moveBox(pin.box, x, y);
      return fits(box) && !blockers.some((obstacle) => overlaps(box, obstacle)) && !icons.some((icon) => overlaps(box, icon, 1));
    }) ?? offsets[0];
    const [x, y] = offset;
    pin.box = moveBox(pin.box, x, y);
    pin.offset = offset;
    if (overlaps(pin.box, viewport, 0)) icons.push(pin.box);
  }
  const occupied = [...blockers, ...icons];
  for (const {entry, box, width, height, offset} of pins) {
    const x = (box.left + box.right - width) / 2;
    const y = (box.top + box.bottom - height) / 2;
    const positions = [["above", x, box.top - height - 4], ["right", box.right + 4, y],
      ["below", x, box.bottom + 4], ["left", box.left - width - 4, y]];
    let direction = "hidden";
    if (overlaps(box, viewport, 0) && !blockers.some((obstacle) => overlaps(box, obstacle, 0))) {
      for (const [side, left, top] of positions) {
        const label = {left, top, right: left + width, bottom: top + height};
        if (!fits(label) || occupied.some((obstacle) => overlaps(label, obstacle, 2))) continue;
        occupied.push(label);
        direction = side;
        break;
      }
    }
    const [dx, dy] = offset;
    entry.displacement = offset;
    entry.button.dataset.pinLabelSide = direction;
    entry.button.style.translate = `${dx}px ${dy}px`;
    entry.button.toggleAttribute("data-pin-offset", Boolean(dx || dy));
    if (dx || dy) {
      entry.button.style.setProperty("--pin-stem-length", `${Math.hypot(dx, dy)}px`);
      entry.button.style.setProperty("--pin-stem-angle", `${Math.atan2(-dy, -dx)}rad`);
    }
  }
}

function createDevelopmentPins(mount, onSelect, zoom, host) {
  const markers = new Map();
  let layoutFrame;
  return (enabled, run, selectedSite, corridor) => {
    if (layoutFrame !== undefined) cancelAnimationFrame(layoutFrame);
    const region = run && developmentRegions[run.regionId];
    const mapZoom = corridor ? zoom() : null;
    const worksiteFacility = corridor?.worksites && mapZoom >= atlasWorksiteMinZoom ? corridor.selected : null;
    const items = corridor ? corridor.pins.filter((pin) => pin.id !== worksiteFacility &&
      (pin.minZoom == null || pin.minZoom <= mapZoom || pin.id === corridor.selected))
      : !enabled ? [] : region ? region.sites : Object.entries(developmentRegions).map(([id, entry]) => ({id, ...entry}));
    const type = corridor ? corridor.markerType ?? "corridor-node" : region ? "dev-site" : "dev-region";
    const plot = mapZoom >= atlasWorksiteShoreZoom ? corridor?.plotTarget : null;
    if (plot) items.push(plot);
    const targetType = (item) => item.operation ? "corridor-terminal" : item === plot ? "corridor-worksite" : type;
    const markerKey = (item) => targetType(item) + "/" + item.id;
    const picker = type === "corridor-region" || type === "corridor-theater";
    const activeIds = new Set(items.map(markerKey));
    for (const [key, entry] of markers) {
      if (activeIds.has(key)) continue;
      entry.marker.remove();
      markers.delete(key);
    }
    for (const item of items) {
      const key = markerKey(item);
      const firstPlot = item === plot;
      if (!markers.has(key)) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = corridor ? "development-pin corridor-pin" : "development-pin";
        button.classList.toggle("corridor-picker-pin", picker);
        button.classList.toggle("corridor-decluttered", Boolean(corridor?.declutter));
        button.dataset.mapMarker = item.id;
        button.innerHTML = '<span class="pin-glyph" aria-hidden="true"></span><span class="pin-name"></span>';
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          const {operation} = item;
          onSelect({type: targetType(item), id: operation?.site ?? item.id, stage: operation?.stage,
            terminalRoute: operation?.route, feeder: operation?.feeder});
        });
        const offset = firstPlot ? [0, -44]
          : !picker && !region && item.id === "singapore" ? [12, 24] : !picker && !region && item.id === "johor" ? [-14, -16] : [0, 0];
        markers.set(key, {button, text: button.querySelector(".pin-name"), marker: mount(button, item.point, offset), displacement: [0, 0]});
      }
      const entry = markers.get(key);
      const {button, text, marker} = entry;
      const orders = run?.projects.filter((order) => order.site === item.id) || [];
      const name = localized(item.label);
      const voyage = item.operation?.route && item.operation;
      text.textContent = voyage ? "" : !item.openingBase && item.overviewLabel && mapZoom < 4 ? localized(item.overviewLabel) : name;
      if (voyage) {
        button.dataset.terminalVoyage = voyage.route;
        button.dataset.voyageLots = voyage.lots;
        button.dataset.voyageYear = voyage.year;
        button.querySelector(".pin-glyph").textContent = corridorBatches(voyage.lots);
      }
      const handling = item.handling;
      const slots = handling && `${format(handling.used)}/${format(handling.capacity)}`;
      if (handling) {
        button.dataset.terminalHandling = handling.state;
        button.dataset.handlingYear = handling.year;
        const glyph = button.querySelector(".pin-glyph");
        glyph.textContent = slots;
        glyph.dataset.handlingCaption = name;
      }
      if (firstPlot) {
        button.dataset.firstPlot = item.phase;
        button.querySelector(".pin-glyph").textContent = item.receiptPhase === "before" ? "−"
          : item.phase === "available" ? "+" : item.phase === "operating" ? "✓" : "↑";
        if (item.receiptPhase) button.dataset.receiptPhase = item.receiptPhase;
        else delete button.dataset.receiptPhase;
      }
      const capacityChange = item.planningDelta;
      if (capacityChange) {
        if (!entry.capacityBadge) {
          entry.capacityBadge = document.createElement("span");
          entry.capacityBadge.className = "pin-capacity-change";
          entry.capacityBadge.setAttribute("aria-hidden", "true");
          button.append(entry.capacityBadge);
        }
        entry.capacityBadge.textContent = signedIndex(capacityChange);
        entry.capacityBadge.dataset.direction = capacityChange > 0 ? "up" : "down";
      } else if (entry.capacityBadge) {
        entry.capacityBadge.remove();
        entry.capacityBadge = null;
      }
      const label = voyage ? `${tr("追踪航线", "Trace route")} · ${name} · ${corridorYearLabel(voyage.year)} · ${corridorBatches(voyage.lots)}`
        : item.receiptPhase ? `${name} · ${item.receiptPhase === "before" ? tr("看投运后", "Show after opening") : tr("看投运前", "Show before opening")}`
          : item.openingBase ? tr(`${name} · 打开首建地块`, `${name} · Open your first worksite`)
        : item.count ? tr(`${name}，${item.count} 个地区`, `${name}, ${item.count} regions`) : name;
      const changes = capacityChange ? tr("运力变化", "Capacity change") + " " + signedIndex(capacityChange) : "";
      const handlingPeriod = handling && `${corridorYearLabel(handling.year)} · ${handling.settled ? tr("已结算", "Settled") : tr("预计", "Forecast")}`;
      const handlingLabel = handling && (handling.rail ? tr(`口岸换装 ${slots} 批 · ${handlingPeriod}`, `Rail transfer ${slots} lots · ${handlingPeriod}`)
        : tr(`港区总装卸 ${slots} 批 · ${handlingPeriod}`, `Total terminal handling ${slots} lots · ${handlingPeriod}`));
      const handlingReference = handling && handling.reference > handling.capacity &&
        tr(`参照上限 ${corridorBatches(handling.reference)}`, `Reference capacity ${corridorBatches(handling.reference)}`);
      const accessible = [label, item.hazardRiskLabel, item.hazardLabel, item.routeCapacityLabel,
        item.commissioningLabel, item.infrastructureLabel, changes, handlingLabel, handlingReference].filter(Boolean).join(" · ");
      button.setAttribute("aria-label", accessible);
      button.toggleAttribute("data-opening-base", Boolean(item.openingBase));
      button.toggleAttribute("data-worksite-opened", Boolean(firstPlot && item.commissioned));
      button.toggleAttribute("data-route-capacity", Boolean(item.routeCapacityLabel));
      button.toggleAttribute("data-commissioning", Boolean(item.commissioningLabel));
      if (item.hazardStage) button.dataset.hazardStage = item.hazardStage;
      else delete button.dataset.hazardStage;
      if (item.hazardRisk) button.dataset.hazardRisk = item.hazardRisk;
      else delete button.dataset.hazardRisk;
      const hazardKind = item.hazardKind ?? item.hazardRisk;
      if (hazardKind) button.dataset.hazardKind = hazardKind;
      else delete button.dataset.hazardKind;
      if (item.infrastructure) button.dataset.infrastructureState = item.infrastructure;
      else delete button.dataset.infrastructureState;
      const selected = item.operation?.selected ?? ((corridor ? corridor.selected : selectedSite) === item.id);
      if (item.operation?.stage) {
        button.dataset.mapOperation = item.operation.stage;
        button.setAttribute("aria-pressed", String(selected));
      }
      button.classList.toggle("start-pin", !corridor && !region);
      button.classList.toggle("selected-pin", selected);
      button.classList.toggle("corridor-decluttered", Boolean(corridor?.declutter));
      button.classList.toggle("building-pin", corridor ? Boolean(item.building) : orders.some((order) => projectFinish(order) > run.completedYears));
      button.classList.toggle("live-pin", corridor ? Boolean(item.live) : orders.some((order) => projectFinish(order) <= run.completedYears));
      if (corridor) button.classList.toggle("corridor-bottleneck", Boolean(item.bottleneck));
      button.style.setProperty("--pin", item.color ?? (item.type ? developmentTypes[item.type].color : "#f0ca80"));
      button.dataset.siteType = item.type || "region";
      if (picker) {
        if (item.count) {
          button.setAttribute("data-picker-group", "");
          button.querySelector(".pin-glyph").textContent = item.count;
        }
        if (type === "corridor-region") button.setAttribute("aria-pressed", String(selected));
      }
      if (corridor?.declutter) {
        button.title = accessible;
        entry.priority = item.operation ? (selected ? 140 : 120) : firstPlot ? 110 : selected || item.openingBase ? 100
          : (item.planningDelta ? 25 : 0) + (item.local ? 20 : 0) +
          (item.bottleneck || item.building ? 10 : 0) + (item.overviewLabel ? 5 : 0) + (item.live ? 1 : 0) +
          (item.hazardStage ? 30 : 0) + (item.routeCapacityLabel || item.commissioningLabel ? 50 : 0) +
          (item.infrastructure === "opened" ? 30 : item.infrastructure === "building" ? 15 : 0);
      } else {
        button.removeAttribute("title");
        delete button.dataset.pinLabelSide;
        button.removeAttribute("data-pin-offset");
        button.style.translate = "";
        entry.displacement = [0, 0];
      }
      marker.updatePosition?.();
    }
    if (corridor?.declutter) layoutFrame = requestAnimationFrame(() => {
      // The dock's ResizeObserver updates camera controls after rendering the dock.
      layoutFrame = requestAnimationFrame(() => {
        layoutFrame = undefined;
        positionCorridorLabels(markers, host);
      });
    });
  };
}
