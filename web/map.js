import { scenery, valleyScenery } from "./scenery.js";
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

function surveyedCurve(geometry) {
  return {
    length: geometry.length / metersPerUnit,
    point(t) {
      return trackPoint(geometry, geometry.length * t);
    },
    trace(c) {
      c.beginPath();
      geometry.points.forEach(({ x, y }, i) =>
        i ? c.lineTo(x, y) : c.moveTo(x, y),
      );
    },
  };
}

function structure(c, geometry, start, end) {
  c.beginPath();
  const a = trackPoint(geometry, start),
    b = trackPoint(geometry, end);
  c.moveTo(a.x, a.y);
  for (const part of geometry.segments) {
    if (part.start > start && part.start < end) c.lineTo(part.a.x, part.a.y);
  }
  c.lineTo(b.x, b.y);
  stroke(c, "#263c3e", 15);
  stroke(c, "#d6c2a0", 11, [5, 2]);
}

function engineering(c, geometry) {
  for (const { a, b, grade } of geometry.segments) {
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    stroke(c, Math.abs(grade) >= 0.025 ? "#c45129" : "#ffe18a", 4);
  }
  const marker = (distance, label, color) => {
    const { x, y } = trackPoint(geometry, distance);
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
    for (const { start, end, type } of geometry.junctions)
      if (type === "over") structure(c, geometry, start, end);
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

export function createMap(canvas, onTown, onConnect) {
  const c = canvas.getContext("2d", { alpha: false });
  const camera = { x: 800, y: 490, zoom: 1 };
  const home = () => Object.assign(camera, { x: 800, y: 490, zoom: 1 });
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
    Object.assign(camera, { x, y, zoom: Math.max(1.55, camera.zoom) });
    constrain();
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
    } = {},
  ) {
    const worldKey = s.seed + ":" + s.region;
    if (worldKey !== key) {
      map = s.version === 3 ? valleyScenery(s) : scenery(s);
      key = worldKey;
      home();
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
      cinematic,
      hovered,
      camera.x,
      camera.y,
      camera.zoom,
      s.lines
        .map((l) => [l.id, +l.closed, +l.electric, +l.double].join(":"))
        .join(),
    ].join("|");
    if (!dirty && frame === lastFrame && duration === 0) return;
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
        stroke(c, "#173c38", track === active ? 8 : 5);
        stroke(
          c,
          track === active ? "#ffcc55" : "#c4dbc7",
          track === active ? 5 : 3,
          [10, 6],
        );
      }
      if (active && overlay === "Engineering") engineering(c, active.geometry);
    } else if (s.version !== 3 && a && b && a !== b) {
      alignment(a, b, 0).trace(c);
      stroke(c, "#173c38", 8);
      stroke(c, "#ffcc55", 5, [10, 6]);
    }
    for (const town of s.towns) {
      if (!town.stations?.some(Boolean)) continue;
      c.fillStyle = "#192f37";
      c.beginPath();
      c.arc(town.x, town.y, 8, 0, Math.PI * 2);
      c.fill();
      stroke(c, "#fff8da", 2);
      c.fillStyle = "#ffce59";
      c.fillRect(town.x - 4, town.y - 4, 8, 8);
    }
    for (const { curve, train, t, dir } of moving)
      drawTrain(c, curve, train, t, dir, clock, scale);
    c.restore();
    labels = [];
    if (!cinematic)
      s.towns.forEach((town, id) => {
        const { x, y } = screen(town);
        if (x < -85 || x > width + 85 || y < -80 || y > height + 100) return;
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
        const bounds = label(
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
  return { render, zoom, home, focus };
}
