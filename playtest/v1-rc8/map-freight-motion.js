function clipAtlasFreightSegment(from, to, bounds) {
  let first = 0, last = 1;
  const dx = to.x - from.x, dy = to.y - from.y;
  for (const [origin, delta, lower, upper] of [[from.x, dx, bounds.left, bounds.right], [from.y, dy, bounds.top, bounds.bottom]]) {
    if (delta === 0) {
      if (origin < lower || origin > upper) return null;
      continue;
    }
    const a = (lower - origin) / delta, b = (upper - origin) / delta;
    first = Math.max(first, Math.min(a, b));
    last = Math.min(last, Math.max(a, b));
    if (last <= first) return null;
  }
  const length = Math.hypot(dx, dy) * (last - first);
  if (!length || !Number.isFinite(length)) return null;
  const at = (fraction) => ({x: from.x + dx * fraction, y: from.y + dy * fraction});
  return {from: at(first), to: at(last), length, first, last};
}

function visibleAtlasFreightPath(points, bounds) {
  let best = null;
  let path = null;
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1], to = points[index];
    if (from.x === to.x && from.y === to.y) continue;
    const leg = clipAtlasFreightSegment(from, to, bounds);
    if (!leg) {
      path = null;
      continue;
    }
    if (!path || leg.first > 0) path = {legs: [], distance: 0};
    path.legs.push(leg);
    path.distance += leg.length;
    if (!best || path.distance > best.distance) best = path;
    if (leg.last < 1) path = null;
  }
  return best?.distance >= 24 ? best : null;
}

function atlasFreightPosition(path, distance) {
  for (const leg of path.legs) {
    if (distance <= leg.length) {
      const fraction = distance / leg.length;
      const dx = leg.to.x - leg.from.x, dy = leg.to.y - leg.from.y;
      return {x: leg.from.x + dx * fraction, y: leg.from.y + dy * fraction, angle: Math.atan2(dy, dx)};
    }
    distance -= leg.length;
  }
  const {from, to} = path.legs.at(-1);
  return {...to, angle: Math.atan2(to.y - from.y, to.x - from.x)};
}

function drawAtlasFreight(context, frame, fraction, alpha, bounds) {
  const {color, path, label} = frame;
  const {x, y, angle} = atlasFreightPosition(path, path.distance * fraction);
  const tailStart = Math.max(0, path.distance * fraction - 56);
  const tailEnd = path.distance * fraction;
  let traversed = 0;
  context.beginPath();
  for (const leg of path.legs) {
    const end = traversed + leg.length;
    const first = Math.max(tailStart, traversed), last = Math.min(tailEnd, end);
    if (first < last) {
      const a = (first - traversed) / leg.length, b = (last - traversed) / leg.length;
      const dx = leg.to.x - leg.from.x, dy = leg.to.y - leg.from.y;
      context.moveTo(leg.from.x + dx * a, leg.from.y + dy * a);
      context.lineTo(leg.from.x + dx * b, leg.from.y + dy * b);
    }
    traversed = end;
    if (end >= tailEnd) break;
  }
  context.globalAlpha = alpha * .32;
  context.lineWidth = 9;
  context.lineCap = "round";
  context.strokeStyle = color;
  context.stroke();
  context.globalAlpha = alpha * .91;
  context.lineWidth = 3;
  context.stroke();

  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.beginPath();
  context.moveTo(9, 0);
  context.lineTo(-6, -6);
  context.lineTo(-3, 0);
  context.lineTo(-6, 6);
  context.closePath();
  context.lineWidth = 2;
  context.strokeStyle = "#12313a";
  context.stroke();
  context.fillStyle = "#fff0c5";
  context.fill();
  context.restore();

  context.font = "700 13px system-ui, sans-serif";
  context.textBaseline = "middle";
  const width = Math.ceil(context.measureText(label).width) + 12;
  const labelX = Math.max(bounds.left, Math.min(bounds.right - width, x - width / 2));
  const labelY = y - 27 >= bounds.top ? y - 27 : Math.min(bounds.bottom - 21, y + 8);
  context.fillStyle = "#102c32";
  context.fillRect(labelX, labelY, width, 21);
  context.lineWidth = 1;
  context.strokeStyle = color;
  context.strokeRect(labelX + .5, labelY + .5, width - 1, 20);
  context.fillStyle = "#fff0c5";
  context.fillText(label, labelX + 6, labelY + 11);
}

function animateAtlasFreight(root, engine, routes, {insets, current, year, selected, reduced, release}) {
  const canvas = document.createElement("canvas");
  canvas.className = "corridor-freight-motion";
  canvas.dataset.freightYear = year;
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");
  if (!context) return release();
  root.append(canvas);
  const requested = performance.now();
  const scale = Math.min(window.devicePixelRatio || 1, 1.5);
  const lifetime = selected ? 2750 : 1750;
  let started, frame, projection, lastFrame = -Infinity;

  function cancel() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    canvas.remove();
    document.removeEventListener("visibilitychange", visibility);
    release();
  }

  function visibility() {
    if (document.hidden) cancel();
  }

  function paint(time) {
    if (!current() || document.hidden) {
      cancel();
      return;
    }
    const map = engine.map;
    const moving = map.isMoving();
    if (started === undefined && selected && moving && time - requested < 800) {
      frame = requestAnimationFrame(paint);
      return;
    }
    started ??= time;
    const elapsed = time - started;
    if (elapsed >= lifetime) {
      cancel();
      return;
    }
    frame = requestAnimationFrame(paint);
    if (time - lastFrame < 31) return;
    lastFrame = time;
    const width = root.clientWidth, height = root.clientHeight;
    if (!projection || projection.map !== map || moving || projection.moving ||
        projection.width !== width || projection.height !== height) {
      const {top, left, right, bottom} = insets();
      const bounds = {left: left + 5, top: top + 5, right: width - right - 5, bottom: height - bottom - 5};
      const paths = bounds.right > bounds.left && bounds.bottom > bounds.top
        ? routes.map((route) => ({...route, path: visibleAtlasFreightPath(route.points.map((point) => map.project(point)), bounds)}))
          .filter(({path}) => path) : [];
      projection = {map, width, height, moving, paths, bounds};
    }
    const pixelsWide = Math.round(width * scale), pixelsHigh = Math.round(height * scale);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
      context.setTransform(scale, 0, 0, scale, 0, 0);
    }
    context.clearRect(0, 0, width, height);
    const alpha = Math.min(1, selected ? 1 : elapsed / 120, (lifetime - elapsed) / 230);
    for (const [index, item] of projection.paths.entries()) {
      const progress = reduced() ? .56 : Math.min(.96, .12 + .76 * elapsed / lifetime + index * .055);
      drawAtlasFreight(context, item, progress, alpha, projection.bounds);
    }
  }

  document.addEventListener("visibilitychange", visibility);
  frame = requestAnimationFrame(paint);
  return cancel;
}
