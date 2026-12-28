import { check, integer, corridor } from "./world.js";
import { braking, gravity, segmentIndex } from "./track.js";
import { tracksBetween, valleyTrack } from "./valley.js";

export const engines = [
  {
    name: "Pioneer",
    cost: 60000,
    speed: 82,
    year: 1800,
    electric: false,
    power: 880,
    mass: 83,
    effort: 153,
    energy: 0.31,
  },
  {
    name: "Ranger",
    cost: 97000,
    speed: 128,
    year: 1930,
    electric: false,
    power: 1760,
    mass: 107,
    effort: 272,
    energy: 0.22,
  },
  {
    name: "Meridian",
    cost: 133000,
    speed: 193,
    year: 1960,
    electric: true,
    power: 3250,
    mass: 113,
    effort: 310,
    energy: 0.105,
  },
];
export const modes = ["Auto", "Passengers", "Freight"];
export const statuses = [
  "Boarding",
  "Held",
  "Signal",
  "Running",
  "Service",
  "Repair",
  "Platform",
];
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const connects = (l, a, b) =>
  (l.a === a && l.b === b) || (l.b === a && l.a === b);
export function lineBetween(s, a, b, owner) {
  return s.lines.find((l) => l.owner === owner && connects(l, a, b));
}
export function endpoints(s, a, b) {
  check(
    integer(a, 0, s.towns.length - 1) &&
      integer(b, 0, s.towns.length - 1) &&
      a !== b,
    "Choose two different towns",
  );
}
// Dijkstra on company-owned links. Held sections remain connected for planning.
export function path(s, a, b, owner = 0) {
  endpoints(s, a, b);
  const km = s.towns.map(() => Infinity),
    paths = s.towns.map(() => []),
    seen = new Set();
  km[a] = 0;
  paths[a] = [a];
  while (true) {
    let i = -1;
    for (let j = 0; j < km.length; j++) {
      if (!seen.has(j) && km[j] < (km[i] ?? Infinity)) i = j;
    }
    if (i < 0 || i === b) return paths[b];
    seen.add(i);
    for (const l of s.lines) {
      if (l.owner !== owner || (l.a !== i && l.b !== i)) continue;
      const next = l.a === i ? l.b : l.a;
      if (km[next] > km[i] + l.km) {
        km[next] = km[i] + l.km;
        paths[next] = paths[i].concat(next);
      }
    }
  }
}

export function alignmentChoices(s, a, b, owner = 0) {
  const old = lineBetween(s, a, b, owner);
  return tracksBetween(a, b).filter((track) =>
    old
      ? track.id === old.alignment
      : track.geometry.usable &&
        !s.lines.some((line) => track.conflicts.has(line.alignment)),
  );
}

export function trackMetrics(track, a, b) {
  const { geometry } = track;
  const rise = geometry.points.at(-1).z - geometry.points[0].z;
  return {
    a,
    b,
    alignment: track.id,
    km: Number((geometry.length / 1000).toFixed(6)),
    grade: Number(
      ((a === track.a ? rise : -rise) / (geometry.length / 100)).toFixed(8),
    ),
    bridge:
      geometry.water.length > 0 ||
      geometry.junctions.some((j) => j.type === "over"),
    tunnel: false,
  };
}

export function quote(s, a, b, options = {}, owner = 0) {
  endpoints(s, a, b);
  const old = lineBetween(s, a, b, owner);
  const { double = false, electric = false, alignment } = options;
  check(typeof double === "boolean" && typeof electric === "boolean");
  let track;
  if (s.version === 3) {
    const choices = alignmentChoices(s, a, b, owner);
    track =
      alignment === undefined
        ? choices[0]
        : choices.find((t) => t.id === alignment);
    check(track, "No available surveyed alignment between these towns");
  }
  const info = track ? trackMetrics(track, a, b) : corridor(s, a, b);
  const station =
    15000 *
    (Number(!s.towns[a].stations[owner]) + Number(!s.towns[b].stations[owner]));
  const works = track
    ? 600 + track.structureCost / info.km
    : 600 +
      (info.bridge ? 250 : 0) +
      (info.tunnel ? 400 : 0) +
      Math.abs(info.grade) * 105;
  const rate =
    (old ? 0 : works) +
    (double && !old?.double ? works * 0.65 : 0) +
    (electric && !old?.electric ? 220 : 0);
  return {
    ...info,
    double: double || !!old?.double,
    electric: electric || !!old?.electric,
    cost: Math.round(station + info.km * rate * s.rules.construction),
  };
}

const prices = {
  Grain: 48,
  Flour: 96,
  Bread: 166,
  Ore: 61,
  Steel: 121,
  Tools: 200,
  Logs: 56,
  Paper: 107,
  Books: 175,
};
export function price(s, index) {
  const t = s.towns[index];
  return Math.round(
    prices[t.product] * s.cycle * (1.22 - (0.42 * t.stock) / (150 * t.level)),
  );
}
export function industryCost(t) {
  return ((60000 + prices[t.product] * 400) * (t.level + 1)) / 2;
}
export function consist(engine, cars, mode, delay) {
  check(
    integer(engine, 0, engines.length - 1) &&
      integer(cars, 1, 8) &&
      modes.includes(mode) &&
      integer(delay, 0, 20),
    "Check engine, cars (1–8), loading plan and dwell (0–20 days)",
  );
  return { cost: engines[engine].cost + 5000 * cars, capacity: 12 * cars };
}
export const upkeep = (s, l) =>
  Math.round(
    (l.km * 0.11 * (l.double ? 1.7 : 1) + (l.electric ? 6 : 0)) *
      s.rules.maintenance,
  );

export function manifest(s, a, b, mode, capacity, inbound = 0) {
  const origin = s.towns[a],
    destination = s.towns[b];
  const freight =
    origin.product === destination.input
      ? Math.min(
          origin.stock,
          capacity,
          150 * destination.level - destination.supply - inbound,
        )
      : 0;
  if (mode !== "Passengers" && freight > 0)
    return { cargo: origin.product, load: freight };
  if (mode === "Freight") return { cargo: "", load: 0 };
  const load = Math.min(capacity, origin.waiting[b]);
  return { cargo: load ? "Passengers" : "", load };
}

export function fare(s, line, b, cargo, load) {
  const t = s.towns[b];
  const demand =
    cargo === "Passengers"
      ? 0.8 + t.population / 100000
      : 1.65 + (1 - t.supply / (150 * t.level)) * 0.55;
  // Published fares use the shortest surveyed service between the stops.
  const km = line.alignment
    ? Math.min(
        ...tracksBetween(line.a, line.b).map((t) => t.geometry.length / 1000),
      )
    : line.km;
  // Diminishing distance premium models competition by other modes.
  return Math.round(
    load *
      demand *
      s.cycle *
      (8 + Math.min(km, 160) + Math.max(0, km - 160) * 0.28),
  );
}

function trainMass(t) {
  return (
    engines[t.engine].mass +
    t.cars * 20 +
    t.load * (t.cargo === "Passengers" ? 0.1 : 3)
  );
}

export function tractionFits(s, line, from, engine, cars, mode) {
  if (!line.alignment) return true;
  const track = valleyTrack(line.alignment);
  const to = line.a === from ? line.b : line.a;
  const freight =
    mode !== "Passengers" && s.towns[from].product === s.towns[to].input;
  const mass = trainMass({
    engine,
    cars,
    cargo: freight ? "" : "Passengers",
    load: cars * 12,
  });
  const e = engines[engine];
  const grade =
    from === track.a ? track.geometry.maxGrade : -track.geometry.minGrade;
  return (
    Math.min(e.mass * gravity * 0.245, e.effort) >
    mass * gravity * (0.0025 + grade)
  );
}

function moveOnTrack(t, track, stopAt) {
  const { geometry } = track;
  const e = engines[t.engine],
    mass = trainMass(t);
  const reverse = t.from !== track.a;
  const caps = geometry.caps[Number(reverse)];
  const effort = Math.min(e.mass * gravity * 0.245, e.effort);
  const target = geometry.length * stopAt;
  let position = geometry.length * t.progress,
    v = t.speed / 3.6,
    energy = 0;
  for (let elapsed = 0; elapsed < 240 && target - position > 1e-6; ) {
    const distance = reverse ? geometry.length - position - 1e-7 : position;
    const i = segmentIndex(geometry, distance);
    const segment = geometry.segments[i];
    const end = reverse
      ? geometry.length - segment.start
      : segment.start + segment.length;
    const index = reverse ? geometry.segments.length - 1 - i : i;
    const boundary = Math.min(end, target);
    const exitSpeed = boundary === target ? 0 : caps[index + 1];
    const run = boundary - position;
    const time = Math.min(5, 240 - elapsed);
    const grip =
      mass * gravity * (0.0025 + (reverse ? -segment.grade : segment.grade));
    const loss = grip + 0.003 * v * v;
    const force = Math.min(effort, e.power / Math.max(v, 1));
    const next = Math.max(
      0,
      Math.min(
        e.speed / 3.6,
        segment.speed,
        Math.sqrt(exitSpeed ** 2 + 2 * braking * run),
        Math.sqrt(2 * braking * (target - position)),
        v + ((force - loss) * time) / mass,
      ),
    );
    const average = (v + next) / 2;
    if (!average) break;
    const travel = Math.min(run, average * time);
    const arrivalSpeed = travel === run ? Math.min(next, exitSpeed) : next;
    energy += Math.max(
      0,
      (((arrivalSpeed ** 2 - v * v) * mass) / 2 + loss * travel) / 3600,
    );
    position = travel === run ? boundary : position + travel;
    v = arrivalSpeed;
    elapsed += travel / average;
  }
  t.progress = target - position <= 1e-6 ? stopAt : position / geometry.length;
  t.speed = t.progress === stopAt ? 0 : v * 3.6;
  return Math.ceil(energy * e.energy);
}

// SI mechanics, kN/t = m/s². Each game day represents 240 s of motion.
// Integrate with a conservative speed cap to prevent overshooting terminal
// speed at low speeds when using a long time step.
export function move(t, line, stopAt = 1) {
  if (line.alignment)
    return moveOnTrack(t, valleyTrack(line.alignment), stopAt);
  const e = engines[t.engine];
  const grade = ((line.a === t.from ? 1 : -1) * line.grade) / 100;
  const mass = trainMass(t);
  const curveRadius = line.km * 5;
  const limit =
    Math.min(
      e.speed,
      line.tunnel ? 88 : line.bridge ? 110 : 220,
      Math.sqrt(curveRadius) * 7,
    ) / 3.6;
  const resistance = mass * 9.81 * (0.0025 + grade);
  const effort = Math.min(e.mass * 9.81 * 0.245, e.effort);
  let v = t.speed / 3.6,
    distance = (1 - t.progress) * line.km * 1000,
    energy = 0;
  for (let i = 0; i < 8 && distance > 0; i++) {
    const loss = resistance + 0.003 * v * v;
    const acceleration =
      (Math.min(effort, e.power / Math.max(v, 1)) - loss) / mass;
    const next = Math.max(
      0,
      Math.min(
        limit,
        Math.sqrt(2 * 0.65 * distance),
        v + acceleration * 30,
        loss > 0 ? Math.max(v, e.power / loss) : Infinity,
      ),
    );
    const travel = Math.min(distance, (v + next) * 15);
    energy +=
      Math.max(0, ((next * next - v * v) * mass) / 2 + loss * travel) / 3600;
    distance -= travel;
    v = next;
  }
  t.progress = clamp(1 - distance / (line.km * 1000), 0, 1);
  t.speed = distance > 0 ? v * 3.6 : 0;
  return Math.ceil(energy * e.energy);
}
export function running(s, t) {
  return Math.round(
    20 + (20 + 5 * t.cars + 12 * t.engine) * s.rules.maintenance,
  );
}

export function forecast(
  s,
  a,
  b,
  {
    engine = 0,
    cars = 3,
    mode = "Auto",
    delay = 0,
    double = false,
    electric = false,
    alignment,
  } = {},
  owner = 0,
) {
  const line = quote(s, a, b, { double, electric, alignment }, owner);
  const { cost, capacity } = consist(engine, cars, mode, delay);
  check(
    tractionFits(s, line, a, engine, cars, mode),
    "Train too heavy for this gradient",
  );
  const { cargo, load } = manifest(s, a, b, mode, capacity);
  const t = { engine, cars, cargo, load, from: a, progress: 0, speed: 0 };
  let days = delay,
    expenses = 0;
  while (t.progress < 1 && days < 1000) {
    expenses += move(t, line);
    days++;
  }
  check(t.progress === 1, "Train too heavy for this gradient");
  const revenue = fare(s, line, b, cargo, load);
  expenses += days * (running(s, t) + upkeep(s, line));
  return {
    cost,
    days,
    revenue,
    expenses,
    profit: revenue - expenses,
    cargo,
    load,
    capacity,
  };
}

// A forced stop splits shortest-path planning into two distinct journeys.
export function itinerary(s, a, b, via = -1) {
  if (via < 0) return path(s, a, b);
  const first = path(s, a, via),
    second = path(s, via, b);
  if (!first.length || !second.length) return [];
  const stops = [...first, ...second.slice(1)];
  check(
    new Set(stops).size === stops.length,
    "This stop requires backtracking. Choose another town.",
  );
  return stops;
}

// Compare current orders under the same demand and infrastructure assumptions.
export function recommend(s, route, { mode, delay }) {
  const links = route
    .slice(1)
    .map((stop, i) => lineBetween(s, route[i], stop, 0));
  if (!links.length) return null;
  let best;
  for (const [engine, e] of engines.entries()) {
    if (s.historical && s.year + Math.floor(s.day / 365) < e.year) continue;
    if (e.electric && links.some((l) => !l.electric)) continue;
    for (let cars = 1; cars <= 8; cars++) {
      const cfg = { engine, cars, mode, delay };
      if (
        links.some((l) =>
          [l.a, l.b].some(
            (from) => !tractionFits(s, l, from, engine, cars, mode),
          ),
        )
      )
        continue;
      const trips = links.flatMap((l) => [
        forecast(s, l.a, l.b, cfg),
        forecast(s, l.b, l.a, cfg),
      ]);
      const cost = trips[0].cost;
      if (s.difficulty !== "Creative" && cost > s.companies[0].cash) continue;
      const days = trips.reduce((n, t) => n + t.days, 0);
      const profit = trips.reduce((n, t) => n + t.profit, 0);
      const load = trips.reduce((n, t) => n + t.load, 0);
      const score = profit / days / cost;
      if (!best || score > best.score)
        best = {
          engine,
          cars,
          cost,
          profit,
          days,
          score,
          utilization: Math.round((100 * load) / (trips.length * cars * 12)),
        };
    }
  }
  return best;
}
