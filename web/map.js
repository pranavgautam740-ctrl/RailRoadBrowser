import { scenery } from "./scenery.js";
import {
  drawValleyTrain,
  millSails,
  platform,
  project,
  valleyScenery,
  waterLight,
} from "./valley-art.js";
import { alignmentChoices } from "./operations.js";
import { blockKm, metersPerUnit, trackPoint } from "./track.js";
import { valleyTrack } from "./valley.js";

const colors = ["#007e74", "#c2562d", "#7042aa", "#38578b", "#ab3b63"];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const riverDistance = (x, y) =>
  x - 870 - 135 * Math.sin(y / 132) - 35 * Math.sin(y / 49);

function alignment(a, b, owner) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const bend = 0.12 + owner * 0.037;
  return {
    length,
    point(t) {
      const d = 2 * t * (1 - t) * bend;
      return {
        x: a.x + t * dx - d * dy,
        y: a.y + t * dy + d * dx,
        angle: Math.atan2(dy, dx) + Math.atan(2 * bend * (1 - 2 * t)),
      };
    },
    trace(c) {
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.quadraticCurveTo(
        a.x + 0.5 * dx - dy * bend,
        a.y + 0.5 * dy + dx * bend,
        b.x,
        b.y,
      );
    },
  };
}

function stroke(c, color, w, dash = []) {
  c.setLineDash(dash);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}

const projectedCurves = new WeakMap();
function surveyedCurve(geometry) {
  if (projectedCurves.has(geometry)) return projectedCurves.get(geometry);
  const points = geometry.points.map(project);
  const curve = {
    length: geometry.length / metersPerUnit,
    point(t) {
      const distance = geometry.length * t;
      const a = project(trackPoint(geometry, distance - 4));
      const b = project(trackPoint(geometry, distance + 4));
      return {
        ...project(trackPoint(geometry, distance)),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    },
    trace(c) {
      c.beginPath();
      points.forEach(({ x, y }, i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    },
  };
  projectedCurves.set(geometry, curve);
  return curve;
}

function structure(c, geometry, start, end) {
  c.beginPath();
  const a = project(trackPoint(geometry, start)),
    b = project(trackPoint(geometry, end));
  c.moveTo(a.x, a.y);
  for (const part of geometry.segments) {
    if (part.start > start && part.start < end) {
      const { x, y } = project(part.a);
      c.lineTo(x, y);
    }
  }
  c.lineTo(b.x, b.y);
  stroke(c, "#263c3e", 15);
  stroke(c, "#d6c2a0", 11, [5, 2]);
}

function engineering(c, geometry) {
  for (const { a, b, grade } of geometry.segments) {
    c.beginPath();
    const p = project(a),
      q = project(b);
    c.moveTo(p.x, p.y);
    c.lineTo(q.x, q.y);
    stroke(c, Math.abs(grade) >= 0.025 ? "#ce7246" : "#ead197", 3);
  }
  const marker = (distance, label, color) => {
    const { x, y } = project(trackPoint(geometry, distance));
    c.fillStyle = color;
    c.fillRect(x - 4, y - 4, 8, 8);
    if (!label) return;
    c.font = "bold 12px sans-serif";
    c.strokeStyle = "#173334";
    c.lineWidth = 3;
    c.strokeText(label, x + 7, y - 7);
    c.fillStyle = "#fff5d2";
    c.fillText(label, x + 7, y - 7);
  };
  for (
    let mark = blockKm * 1000;
    mark < geometry.length;
    mark += blockKm * 1000
  )
    marker(mark, "", "#284654");
  for (const { start, end, clearance } of geometry.water)
    marker((start + end) / 2, `Water +${clearance.toFixed(1)} m`, "#70d8de");
  for (const { distance, kind, type, clearance } of geometry.junctions)
    marker(
      distance,
      type === "level"
        ? "Road · level"
        : `${kind === "rail" ? "Rail" : "Road"} ${clearance.toFixed(1)} m`,
      "#f1ad80",
    );
}

function rails(c, curve, l, traffic, count) {
  if (l.alignment) {
    const { geometry } = valleyTrack(l.alignment);
    for (const { start, end } of geometry.water)
      structure(c, geometry, start, end);
    for (const junction of geometry.junctions) {
      if (junction.type !== "over") continue;
      // Give the deck room for the exaggerated width of the lower track symbol.
      const margin = (5 * metersPerUnit) / junction.sine;
      structure(
        c,
        geometry,
        Math.min(junction.start, junction.distance - margin),
        Math.max(junction.end, junction.distance + margin),
      );
    }
    curve.trace(c);
    const gauge = l.double ? 10 : 6.5;
    stroke(
      c,
      traffic
        ? l.closed
          ? "#9c4837"
          : count
            ? "#e0ac61"
            : "#4f675a"
        : "#5b5946",
      gauge + 3,
    );
    stroke(c, "#a09479", gauge + 1);
    stroke(c, "#584d3e", gauge + 1.2, [1.25, 2.8]);
    stroke(c, "#e0d5ba", gauge - 1.4);
    stroke(c, "#524d43", gauge - 3.2);
    if (l.double) {
      stroke(c, "#dcd3bc", 3.8);
      stroke(c, "#504d40", 1.7);
    }
    return;
  } else if (l.bridge) {
    c.beginPath();
    let bridge = false;
    for (let i = 0; i <= curve.length; i += 5) {
      const { x, y } = curve.point(i / curve.length);
      const water = Math.abs(riverDistance(x, y)) < 38;
      if (water && !bridge) c.moveTo(x, y);
      if (water) c.lineTo(x, y);
      bridge = water;
    }
    stroke(c, "#344644aa", 19);
    stroke(c, "#66564b", 16);
    stroke(c, "#e5cc9d", 14, [4, 2]);
  }
  curve.trace(c);
  const w = l.double ? 13 : 8;
  stroke(
    c,
    traffic
      ? l.closed
        ? "#af3020"
        : count
          ? "#ef9e31"
          : "#104956"
      : "#54422cd1",
    w + 3,
  );
  stroke(c, "#968471", w);
  stroke(c, "#362e26", w + 1, [2, 3]);
  stroke(c, "#ebe1cd", w - 2);
  stroke(c, "#534434", w - 4);
  if (l.double) {
    stroke(c, "#ebe1cd", 5);
    stroke(c, "#534434", 2.5);
  }
  stroke(c, l.closed ? "#fd4c30" : colors[l.owner], 2, [10, 3]);
  if (l.electric) {
    for (let i = 22; i < curve.length; i += 37) {
      const { x, y } = curve.point(i / curve.length);
      c.fillStyle = "#26343b";
      c.fillRect(x - 1, y - 13, 2, 13);
      c.fillRect(x - 4, y - 13, 8, 2);
    }
  }
  if (l.tunnel) {
    const { x, y, angle } = curve.point(0.5);
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = "#867e73";
    c.fillRect(-12, -10, 24, 20);
    c.fillStyle = "#343634";
    c.fillRect(-15, -6, 30, 12);
    c.fillStyle = "#bdb3a4";
    c.fillRect(-9, -9, 18, 16);
    c.restore();
  }
}

function drawTrain(c, curve, train, t, dir, clock, scale) {
  const { cars, owner, engine } = train;
  const size = clamp(1 / scale, 0.8, 1.35);
  const n = scale < 0.55 ? 1 : cars;
  for (let i = n; i >= 0; i--) {
    const at = t - (i * dir * size * 17) / curve.length;
    if (at < 0 || at > 1) continue;
    const { x, y, angle } = curve.point(at);
    c.save();
    c.translate(x, y);
    c.rotate(angle + (dir < 0 ? Math.PI : 0));
    c.scale(size, size);
    c.fillStyle = "#071c27aa";
    c.fillRect(-7, -4, 16, 11);
    c.fillStyle = "#202b31";
    c.fillRect(-8, -5, 16, 10);
    c.fillStyle = colors[owner];
    c.fillRect(-7, -4, 14, 8);
    c.fillStyle = i
      ? train.cargo === "Passengers"
        ? "#fff2d8"
        : train.load
          ? "#c27643"
          : "#716453"
      : "#23353c";
    c.fillRect(-6, -3, 12, 6);
    c.fillStyle = "#fff1d0";
    c.fillRect(-6, -4, 12, 1);
    if (!i) {
      c.fillStyle = engine ? "#f6e3b0" : "#c53c21";
      c.fillRect(-8, -5, 7, 10);
      c.fillStyle = "#f8d471";
      c.fillRect(7, -4, 2, 8);
      c.fillStyle = "#0d1419";
      c.fillRect(3, -3, 3, 6);
    }
    c.restore();
    if (!i && !engine && train.speed > 0) {
      for (let p = 0; p < 5; p++) {
        const age = (p + clock / 260) % 5;
        c.beginPath();
        c.arc(x - age * 4, y - age * 6 - 3, 2 + age * 1.5, 0, Math.PI * 2);
        c.fillStyle = "rgba(255,250,228," + (0.88 - age * 0.156) + ")";
        c.fill();
      }
    }
  }
}

function emblem(c, product, x, y, ink) {
  c.save();
  c.translate(x, y);
  c.fillStyle = c.strokeStyle = ink;
  c.lineWidth = 1.5;
  c.setLineDash([]);
  if (["Grain", "Flour", "Bread"].includes(product)) {
    c.fillRect(-0.7, -3, 1.4, 10);
    for (let j = 0; j < 2; j++)
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(
          2.7 * side,
          j * 4 - 2,
          3.4,
          1.55,
          -side * 0.8,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    c.beginPath();
    c.ellipse(0, -5, 1.5, 2.6, 0, 0, Math.PI * 2);
    c.fill();
  } else if (["Logs", "Paper", "Books"].includes(product)) {
    c.beginPath();
    for (let i = 0; i < 2; i++) {
      const y = -8 + i * 4;
      c.moveTo(0, y);
      c.lineTo(6, y + 8);
      c.lineTo(-6, y + 8);
    }
    c.fill();
    c.fillRect(-1, 3, 2, 4);
  } else {
    c.beginPath();
    c.moveTo(-7, 5);
    c.lineTo(-7, -1);
    c.lineTo(-2, -4);
    c.lineTo(-2, -1);
    c.lineTo(3, -4);
    c.lineTo(3, 0);
    c.lineTo(4, -7);
    c.lineTo(6, -7);
    c.lineTo(7, 5);
    c.fill();
    c.fillStyle = "#fff6e6";
    c.fillRect(-5, 1, 2, 2);
    c.fillRect(-1, 1, 2, 2);
    c.fillRect(3, 1, 2, 2);
  }
  c.restore();
}

function label(c, t, x, y, active, hover, overlay, traffic, compact, nearby) {
  const supply = overlay === "Supply",
    trafficMode = overlay === "Traffic";
  const caption = supply
    ? t.product + " · " + t.stock
    : trafficMode
      ? traffic + " trains"
      : null;
  const font = (compact ? 12 : 14) + "px system-ui, sans-serif";
  c.font = "bold " + font;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const w = Math.ceil(
    Math.max(
      c.measureText(t.name).width + 37,
      caption ? c.measureText(caption).width + 12 : 0,
    ),
  );
  const h = (compact ? 24 : 28) + (caption ? 17 : 0);
  const left = Math.round(x - w / 2),
    top = Math.round(y - h);
  if (
    !active &&
    !hover &&
    nearby.some(
      (b) =>
        left < b.left + b.w + 3 &&
        left + w + 3 > b.left &&
        top < b.top + b.h + 3 &&
        top + h + 3 > b.top,
    )
  )
    return null;
  c.beginPath();
  c.roundRect(left, top, w, h, 8);
  c.shadowColor = "#17271375";
  c.shadowBlur = 5;
  c.shadowOffsetY = 2;
  c.fillStyle = active ? "#ffc653" : hover ? "#fff" : "#fff8e7";
  c.fill();
  c.shadowBlur = c.shadowOffsetY = 0;
  c.shadowColor = "transparent";
  const outline = active || hover ? "#183339" : "#907b55";
  stroke(c, outline, active || hover ? 2 : 1);
  const mid = top + (compact ? 12 : 14);
  emblem(c, t.product, left + 14, mid, active ? "#734522" : "#396356");
  c.fillStyle = "#1c3536";
  c.fillText(t.name, x + 9, mid);
  if (caption) {
    c.font = "600 12px system-ui, sans-serif";
    c.fillStyle = "#446457";
    c.fillText(caption, x, mid + 17);
  }
  return { left, top, w, h };
}

function landscapeLabel(c, town, id, x, y, active, overlay, traffic, nearby) {
  const role = [
    "Grain farm",
    "Flour mill",
    "Market town",
    "Workshops",
    "Timber halt",
  ][id];
  const caption =
    overlay === "Supply"
      ? town.product + " · " + town.stock
      : overlay === "Traffic"
        ? traffic + " trains"
        : role;
  c.font = (active ? "700 " : "600 ") + "15px Georgia, serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const w = Math.max(78, c.measureText(town.name).width + 14);
  const bounds = { left: x - w / 2, top: y - 11, w, h: 32 };
  if (
    !active &&
    nearby.some(
      (b) =>
        bounds.left < b.left + b.w &&
        bounds.left + w > b.left &&
        bounds.top < b.top + b.h &&
        bounds.top + bounds.h > b.top,
    )
  )
    return null;
  c.lineJoin = "round";
  c.lineWidth = 2.5;
  c.strokeStyle = active ? "#ead5a5" : "#d9d7b9";
  c.fillStyle = "#273a32";
  c.strokeText(town.name, x, y);
  c.fillText(town.name, x, y);
  c.font = "600 10.5px system-ui,sans-serif";
  c.lineWidth = 2.5;
  c.strokeText(caption, x, y + 16);
  c.fillText(caption, x, y + 16);
  return bounds;
}

export function createMap(canvas, onTown, onConnect) {
  const c = canvas.getContext("2d", { alpha: false });
  const camera = { x: 800, y: 490, zoom: 1 };
  let transition;
  const valleyHome = { x: 785, y: 480, zoom: 1.06 };
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function go(next, smooth = true) {
    if (smooth && world?.version === 3 && !reducedMotion.matches)
      transition = { from: { ...camera }, to: next, start: performance.now() };
    else {
      transition = null;
      Object.assign(camera, next);
    }
    dirty = true;
  }
  const home = () =>
    go(world?.version === 3 ? valleyHome : { x: 800, y: 490, zoom: 1 });
  let map,
    world,
    key,
    width,
    height,
    scale,
    labels = [],
    drag,
    hovered,
    mouse;
  const pointers = new Map();
  let dirty = true,
    lastFrame = "",
    dayTime = 0,
    lastDay = -1,
    previous = new Map(),
    trains = new Map(),
    duration = 0;
  function constrain() {
    if (!map) return;
    const fit = Math.min(width / 1610, height / 941);
    scale = Math.max(width / map.width, height / map.height, fit * camera.zoom);
    const dx = width / (2 * scale),
      dy = height / (2 * scale);
    camera.x = clamp(camera.x, dx - map.pad, 1600 + map.pad - dx);
    camera.y = clamp(camera.y, dy - map.pad, 1000 + map.pad - dy);
  }
  function screen({ x, y }) {
    return {
      x: width / 2 + (x - camera.x) * scale,
      y: height / 2 + (y - camera.y) * scale,
    };
  }
  function location({ x, y }) {
    return {
      x: (x - width / 2) / scale + camera.x,
      y: (y - height / 2) / scale + camera.y,
    };
  }
  function zoom(factor, at = { x: width / 2, y: height / 2 }) {
    if (!map) return;
    if (world?.version === 3 && pointers.size !== 2) {
      const p = location(at);
      const zoom = clamp(
        (transition?.to.zoom ?? camera.zoom) * factor,
        0.8,
        4.9,
      );
      const after = Math.max(
        width / map.width,
        height / map.height,
        Math.min(width / 1610, height / 941) * zoom,
      );
      go({
        x: p.x - (at.x - width / 2) / after,
        y: p.y - (at.y - height / 2) / after,
        zoom,
      });
      return;
    }
    transition = null;
    const p = location(at);
    camera.zoom = clamp(camera.zoom * factor, 0.75, 4.5);
    constrain();
    const q = location(at);
    camera.x += p.x - q.x;
    camera.y += p.y - q.y;
    constrain();
  }
  function focus(id) {
    if (!world?.towns[id]) return;
    const { x, y } = world.towns[id];
    go({ x, y, zoom: Math.max(1.55, camera.zoom) });
    constrain();
  }
  function survey(choices) {
    if (!choices.length || !width || !height) return;
    const points = choices.flatMap(({ geometry }) =>
      geometry.points.map(project),
    );
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y);
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys);
    const occupied = Math.min(350, width * 0.36);
    const usable = Math.max(140, width - occupied - 72);
    const fit = Math.min(width / 1610, height / 941);
    const zoom = clamp(
      Math.min(
        usable / (right - left + 155),
        (height - 150) / (bottom - top + 135),
      ) / fit,
      1,
      3.2,
    );
    go({
      x: (left + right) / 2 + occupied / (2 * fit * zoom),
      y: (top + bottom) / 2 - 18,
      zoom,
    });
  }
  function followZoom() {
    go({ x: camera.x, y: camera.y, zoom: 2.52 });
  }
  function hit(point) {
    if (!world) return null;
    for (let i = labels.length - 1; i >= 0; i--) {
      const { left, top, w, h, id } = labels[i];
      if (
        point.x >= left &&
        point.x <= left + w &&
        point.y >= top &&
        point.y <= top + h
      )
        return id;
    }
    const i = world.towns.findIndex((t) => {
      const { x, y } = screen(t);
      return (
        Math.hypot(point.x - x, (point.y - y) * 1.4) < Math.max(17, 63 * scale)
      );
    });
    return i < 0 ? null : i;
  }
  const eventPoint = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const start = eventPoint(e);
    pointers.set(e.pointerId, start);
    drag = pointers.size === 1 ? { id: hit(start), start, moved: false } : null;
    dirty = true;
  });
  canvas.addEventListener("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    mouse = eventPoint(e);
    if (last) {
      pointers.set(e.pointerId, mouse);
      if (pointers.size === 2) {
        const second = [...pointers.values()].find((p) => p !== mouse);
        const distance = (p) =>
          Math.max(1, Math.hypot(p.x - second.x, p.y - second.y));
        zoom(distance(mouse) / distance(last), second);
      } else if (drag) {
        drag.moved ||=
          Math.hypot(mouse.x - drag.start.x, mouse.y - drag.start.y) > 5;
        if (drag.id === null && drag.moved) {
          transition = null;
          camera.x -= (mouse.x - last.x) / scale;
          camera.y -= (mouse.y - last.y) / scale;
          constrain();
        }
        dirty = true;
      }
    }
    hovered = hit(mouse);
    canvas.style.cursor = drag?.moved
      ? "grabbing"
      : hovered != null
        ? "pointer"
        : "grab";
  });
  canvas.addEventListener("pointerleave", () => {
    if (!drag) hovered = mouse = null;
  });
  function release(e) {
    pointers.delete(e.pointerId);
    drag = null;
    dirty = true;
  }
  canvas.addEventListener("pointerup", (e) => {
    const dest = hit(eventPoint(e)),
      start = drag;
    release(e);
    if (start?.id == null) return;
    if (dest === start.id) onTown(dest);
    else if (dest !== null) onConnect(start.id, dest);
  });
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.0015), eventPoint(e));
    },
    { passive: false },
  );

  function render(
    s,
    {
      selected,
      from,
      hover,
      overlay,
      follow,
      cinematic = false,
      quality,
      draft,
      playing = false,
    } = {},
  ) {
    const isValley = s.version === 3;
    const worldKey = isValley ? s.region : s.seed + ":" + s.region;
    if (worldKey !== key) {
      map = isValley ? valleyScenery(s.towns) : scenery(s);
      key = worldKey;
      go(isValley ? valleyHome : { x: 800, y: 490, zoom: 1 }, false);
      dirty = true;
    }
    if (world !== s) {
      lastDay = -1;
      dirty = true;
    }
    world = s;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = quality === "Low" ? 1 : Math.min(2, devicePixelRatio);
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      dirty = true;
    }
    const clock = performance.now();
    const animate = isValley && playing && !reducedMotion.matches;
    const sceneTime = animate ? clock : dayTime;
    if (transition) {
      const progress = clamp((clock - transition.start) / 255, 0, 1);
      const ease = 1 - (1 - progress) ** 3;
      for (const key of ["x", "y", "zoom"])
        camera[key] =
          transition.from[key] +
          (transition.to[key] - transition.from[key]) * ease;
      if (progress === 1) transition = null;
    }
    if (lastDay !== s.day) {
      duration =
        lastDay === s.day - 1 && s.trains.length
          ? Math.min(250, clock - dayTime)
          : 0;
      dayTime = clock;
      lastDay = s.day;
      previous = trains;
      trains = new Map(
        s.trains.map((t) => [
          t.id,
          { from: t.from, to: t.to, progress: t.progress },
        ]),
      );
    }
    const frame = [
      s.day,
      s.lines.length,
      s.trains.length,
      quality,
      selected,
      from,
      hover,
      draft,
      overlay,
      follow,
      playing,
      cinematic,
      hovered,
      camera.x,
      camera.y,
      camera.zoom,
      s.lines
        .map((l) => [l.id, +l.closed, +l.electric, +l.double].join(":"))
        .join(),
    ].join("|");
    if (
      !dirty &&
      frame === lastFrame &&
      duration === 0 &&
      !animate &&
      !transition
    )
      return;
    lastFrame = frame;
    dirty = false;
    constrain();
    const routes = new Map();
    for (const l of s.lines) {
      const surveyed = valleyTrack(l.alignment);
      const curve = surveyed
        ? surveyedCurve(surveyed.geometry)
        : alignment(s.towns[l.a], s.towns[l.b], l.owner);
      const dir = surveyed && l.a !== surveyed.a ? -1 : 1;
      routes.set(l, curve);
      routes.set([l.a, l.b, l.owner].join(), { curve, dir, l });
      routes.set([l.b, l.a, l.owner].join(), { curve, dir: -dir, l });
    }
    const traffic = new Map(),
      moving = [];
    s.trains.forEach((train, i) => {
      const route = routes.get([train.from, train.to, train.owner].join());
      if (!route) return;
      const { curve, dir, l } = route;
      traffic.set(l, (traffic.get(l) || 0) + 1);
      const before = previous.get(train.id);
      let progress = train.progress;
      if (duration && before?.from === train.from && before.to === train.to)
        progress =
          before.progress +
          (progress - before.progress) *
            Math.min(1, (clock - dayTime) / duration);
      const t = dir === 1 ? progress : 1 - progress;
      if (follow === i) {
        const { x, y } = curve.point(t);
        camera.x = x;
        camera.y = y;
        constrain();
      }
      moving.push({ curve, train, t, dir });
    });
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.save();
    c.translate(width / 2, height / 2);
    c.scale(scale, scale);
    c.translate(-camera.x, -camera.y);
    c.drawImage(map.canvas, -map.pad, -map.pad, map.width, map.height);
    if (isValley) {
      if (animate) waterLight(c, sceneTime);
      millSails(c, sceneTime);
    }
    for (const l of s.lines) {
      rails(c, routes.get(l), l, overlay === "Traffic", traffic.get(l));
      if (overlay === "Engineering" && l.alignment)
        engineering(c, valleyTrack(l.alignment).geometry);
    }
    const dragging = drag?.moved && drag.id != null;
    const origin = dragging ? drag.id : from;
    const destination = dragging ? hovered : (hover ?? hovered);
    const a = s.towns[origin],
      b = s.towns[destination] ?? (dragging && mouse ? location(mouse) : null);
    if (
      s.version === 3 &&
      a &&
      s.towns[destination] &&
      origin !== destination
    ) {
      const choices = alignmentChoices(s, origin, destination);
      const active = choices.find((t) => t.id === draft) ?? choices[0];
      for (const track of choices) {
        const curve = surveyedCurve(track.geometry);
        curve.trace(c);
        stroke(c, "#263c34", track === active ? 5.4 : 3.9);
        stroke(
          c,
          track === active ? "#edcd8f" : "#ced0ad",
          track === active ? 2.9 : 1.9,
          [7, 5],
        );
      }
      if (active && overlay === "Engineering") engineering(c, active.geometry);
    } else if (s.version !== 3 && a && b && a !== b) {
      alignment(a, b, 0).trace(c);
      stroke(c, "#173c38", 8);
      stroke(c, "#ffcc55", 5, [10, 6]);
    }
    for (const [i, town] of s.towns.entries()) {
      if (!town.stations?.some(Boolean)) continue;
      if (isValley) {
        const line = s.lines.find((l) => l.a === i || l.b === i);
        if (line) {
          const survey = valleyTrack(line.alignment),
            curve = routes.get(line);
          platform(
            c,
            curve.point(survey.a === i ? 0 : 1),
            town.stations[line.owner],
          );
        }
        continue;
      }
      c.fillStyle = "#192f37";
      c.beginPath();
      c.arc(town.x, town.y, 8, 0, Math.PI * 2);
      c.fill();
      stroke(c, "#fff8da", 2);
      c.fillStyle = "#ffce59";
      c.fillRect(town.x - 4, town.y - 4, 8, 8);
    }
    for (const { curve, train, t, dir } of moving)
      if (isValley) drawValleyTrain(c, curve, train, t, dir, sceneTime);
      else drawTrain(c, curve, train, t, dir, clock, scale);
    c.restore();
    labels = [];
    if (!cinematic)
      s.towns.forEach((town, id) => {
        const { x, y } = screen(town);
        if (x < -85 || x > width + 85 || y < -80 || y > height + 100) return;
        if (isValley && (x < 33 || x > width - (from == null ? 38 : 365)))
          return;
        const active = selected === id || origin === id;
        const highlight = hovered === id || hover === id;
        const count =
          overlay === "Traffic"
            ? s.trains.filter((t) => t.from === id || t.to === id).length
            : 0;
        const yOffset = clamp(scale * 52, 21, 84);
        let top = y - yOffset;
        const tall = overlay === "Traffic" || overlay === "Supply";
        // Save the upper-left corner for the starter objective on the home view.
        if (
          top < (tall ? 48 : 30) ||
          (top < 205 && x < 340 && town.x < 220 && town.y < 350)
        )
          top = y + yOffset + (tall ? 46 : 29);
        const bounds = isValley
          ? landscapeLabel(
              c,
              town,
              id,
              x,
              y - clamp(scale * (id === 1 ? 74 : 57), 40, 135),
              active || highlight,
              overlay,
              count,
              labels,
            )
          : label(
              c,
              town,
              x,
              top,
              active,
              highlight,
              overlay,
              count,
              scale < 0.68,
              labels,
            );
        if (bounds) labels.push({ ...bounds, id });
      });
    if (clock - dayTime >= duration) duration = 0;
  }
  return { render, zoom, home, focus, survey, followZoom };
}
