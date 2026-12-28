export const metersPerUnit = 80;
export const gravity = 9.81;
export const braking = 0.65;
export const blockKm = 3;
const epsilon = 1e-8;
const lerp = (a, b, t) => a + (b - a) * t;
const cross = (ax, ay, bx, by) => ax * by - ay * bx;

function intersection(a, b, c, d) {
  const x = b.x - a.x,
    y = b.y - a.y;
  const u = d.x - c.x,
    v = d.y - c.y;
  const det = cross(x, y, u, v);
  if (Math.abs(det) < epsilon) return null;
  const dx = c.x - a.x,
    dy = c.y - a.y;
  const t = cross(dx, dy, u, v) / det;
  const q = cross(dx, dy, x, y) / det;
  if (t < -epsilon || q < -epsilon || t > 1 + epsilon || q > 1 + epsilon)
    return null;
  return { t: Math.max(0, Math.min(1, t)), q: Math.max(0, Math.min(1, q)) };
}

export function inside(x, y, polygon) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (a.y > y !== b.y > y && x < lerp(a.x, b.x, (y - a.y) / (b.y - a.y)))
      result = !result;
  }
  return result;
}

// Tessellate authored curves once. The resulting 3D centerline is the track.
export function centerline(controls, elevation) {
  const points = [];
  const add = (x, y) => points.push({ x, y, z: elevation(x, y) });
  const sample = (a, b, via) => {
    const length = via
      ? Math.hypot(a[0] - via[0], a[1] - via[1]) +
        Math.hypot(b[0] - via[0], b[1] - via[1])
      : Math.hypot(b[0] - a[0], b[1] - a[1]);
    const count = Math.max(1, Math.ceil(length / (via ? 2.5 : 5)));
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      add(
        ...b.map((v, j) =>
          via
            ? lerp(lerp(a[j], via[j], t), lerp(via[j], v, t), t)
            : lerp(a[j], v, t),
        ),
      );
    }
  };
  let start = controls[0];
  add(...start);
  for (let i = 1; i < controls.length - 1; i++) {
    const [a, b, c] = controls.slice(i - 1, i + 2);
    const before = b.map((n, j) => lerp(n, a[j], 0.28));
    const after = b.map((n, j) => lerp(n, c[j], 0.28));
    sample(start, before);
    sample(before, after, b);
    start = after;
  }
  sample(start, controls.at(-1));
  return points;
}

function radius(a, b, c) {
  if (!a || !c) return Infinity;
  const x = b.x - a.x,
    y = b.y - a.y;
  const u = c.x - a.x,
    v = c.y - a.y;
  const area = Math.abs(cross(x, y, u, v));
  if (area < epsilon) return Infinity;
  return (
    (metersPerUnit *
      Math.hypot(x, y) *
      Math.hypot(u, v) *
      Math.hypot(c.x - b.x, c.y - b.y)) /
    (2 * area)
  );
}

function waterSpans(segments, waters) {
  const spans = [];
  for (const { polygon, surface } of waters) {
    let previous;
    for (const { a, b, start, length } of segments) {
      const cuts = [0, 1];
      polygon.forEach((p, i) => {
        const hit = intersection(a, b, p, polygon[(i + 1) % polygon.length]);
        if (hit) cuts.push(hit.t);
      });
      cuts.sort((x, y) => x - y);
      for (let i = 1; i < cuts.length; i++) {
        const from = cuts[i - 1],
          to = cuts[i],
          mid = (from + to) / 2;
        if (
          to - from < epsilon ||
          !inside(lerp(a.x, b.x, mid), lerp(a.y, b.y, mid), polygon)
        )
          continue;
        const spanStart = start + length * from;
        const end = start + length * to;
        const clearance =
          Math.min(lerp(a.z, b.z, from), lerp(a.z, b.z, to)) - surface;
        if (previous && Math.abs(previous.end - spanStart) < epsilon) {
          previous.end = end;
          previous.clearance = Math.min(previous.clearance, clearance);
        } else {
          previous = { kind: "water", start: spanStart, end, clearance };
          spans.push(previous);
        }
      }
    }
  }
  return spans.sort((a, b) => a.start - b.start);
}

export function crossings(first, second) {
  const hits = [];
  for (const { a, b, start, length } of first.segments) {
    for (const {
      a: c,
      b: d,
      start: otherStart,
      length: otherLength,
    } of second.segments) {
      const hit = intersection(a, b, c, d);
      if (!hit) continue;
      const distance = start + length * hit.t;
      const otherDistance = otherStart + otherLength * hit.q;
      if (
        hits.some(
          (p) =>
            Math.abs(p.distance - distance) < epsilon &&
            Math.abs(p.otherDistance - otherDistance) < epsilon,
        )
      )
        continue;
      hits.push({
        distance,
        otherDistance,
        clearance: lerp(a.z, b.z, hit.t) - lerp(c.z, d.z, hit.q),
        sine:
          Math.abs(cross(b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y)) /
          (Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(d.x - c.x, d.y - c.y)),
      });
    }
  }
  return hits;
}

export function compileTrack(points, waters = [], ways = []) {
  const radii = points.map((b, i) => radius(points[i - 1], b, points[i + 1]));
  let length = 0;
  const segments = points.slice(1).map((b, i) => {
    const a = points[i],
      rise = b.z - a.z;
    const run = metersPerUnit * Math.hypot(b.x - a.x, b.y - a.y);
    const segment = {
      a,
      b,
      start: length,
      length: Math.hypot(run, rise),
      grade: rise / run,
      radius: Math.min(radii[i], radii[i + 1]),
    };
    length += segment.length;
    return segment;
  });
  const water = waterSpans(segments, waters);
  const junctions = ways
    .flatMap(({ kind, track }) =>
      crossings({ segments }, track).map((hit) => {
        const halfSpan = (kind === "rail" ? 12 : 9) / hit.sine;
        return {
          ...hit,
          kind,
          start: Math.max(0, hit.distance - halfSpan),
          end: Math.min(length, hit.distance + halfSpan),
          type:
            Math.abs(hit.clearance) <= 0.3 && kind === "road"
              ? "level"
              : Math.abs(hit.clearance) >= (kind === "rail" ? 6 : 5)
                ? hit.clearance > 0
                  ? "over"
                  : "under"
                : "blocked",
        };
      }),
    )
    .sort((a, b) => a.distance - b.distance);
  for (const segment of segments) {
    const limit = Math.sqrt(segment.radius * 0.65);
    const underBridge = water.some(
      ({ start, end }) =>
        segment.start < end && segment.start + segment.length > start,
    );
    segment.speed = Math.min(limit, underBridge ? 95 / 3.6 : 193 / 3.6);
  }
  // Entry braking envelopes in both directions, derived from actual limits.
  function entryLimits(parts) {
    const caps = Array(parts.length + 1).fill(Infinity);
    for (let i = parts.length - 1; i >= 0; i--) {
      const { speed, length: run } = parts[i];
      caps[i] = Math.min(
        speed,
        Math.sqrt(caps[i + 1] ** 2 + 2 * braking * run),
      );
    }
    return caps;
  }
  return {
    points,
    segments,
    length,
    water,
    junctions,
    caps: [entryLimits(segments), entryLimits(segments.toReversed())],
    minGrade: Math.min(...segments.map((s) => s.grade)),
    maxGrade: Math.max(...segments.map((s) => s.grade)),
    minRadius: Math.min(...radii),
    usable:
      water.every((s) => s.clearance >= 3) &&
      junctions.every((j) => j.type !== "blocked"),
  };
}

export function segmentIndex(track, distance) {
  let low = 0,
    high = track.segments.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (track.segments[mid].start <= distance) low = mid;
    else high = mid - 1;
  }
  return low;
}

export function trackPoint(track, distance) {
  const { a, b, start, length } = track.segments[segmentIndex(track, distance)];
  const t = Math.max(0, Math.min(1, (distance - start) / length));
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}
