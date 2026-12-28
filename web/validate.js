import { check, integer, newGame, corridor, snapshot } from "./world.js";
import {
  consist,
  statuses,
  lineBetween,
  engines,
  endpoints,
  trackMetrics,
  tractionFits,
} from "./operations.js";
import { blockKm } from "./track.js";
import { valleyTrack, tracksBetween } from "./valley.js";

function fields(object, keys) {
  check(object && typeof object === "object" && !Array.isArray(object));
  const names = typeof keys === "string" ? keys.split(" ") : Object.keys(keys);
  check(
    Object.keys(object).length === names.length &&
      names.every((n) => Object.hasOwn(object, n)),
  );
}
function array(a, min, max = min) {
  check(Array.isArray(a) && integer(a.length, min, max));
}
function money(...amounts) {
  check(amounts.every((x) => integer(x, -1e14, 1e14)));
}

// Both live dispatch and import validation use the same movement authority.
// At 193 km/h and 0.65 m/s² the longest braking distance is 2.22 km.
// Leave a full 3 km section behind a leader to cover this plus its length.
export function signalLimits(line, trains, limits) {
  let limit = 1;
  trains.sort((a, b) => b.progress - a.progress);
  for (const t of trains) {
    check(t.progress <= limit, "Overlapping train reservations");
    limits?.set(t, limit);
    const section = Math.floor((t.progress * line.km) / blockKm);
    // Stop one metre shy of the signal to keep boundary membership unambiguous.
    limit = line.double
      ? Math.max(0, ((section - 1) * blockKm - 0.001) / line.km)
      : 0;
  }
  return limit;
}

// Only storage/import may upgrade an earlier state. Verify its full old
// shape before supplying fields which did not exist at the time.
export function migrate(s) {
  if (s?.version !== 1) return validate(s);
  const keys = Object.keys(newGame()).filter(
    (k) => !["mandate", "reports"].includes(k),
  );
  fields(s, keys.join(" "));
  const upgraded = {
    ...s,
    version: 2,
    reports: [snapshot(s)],
    mandate: newGame().mandate,
  };
  return validate(upgraded);
}
export function validate(s) {
  check(
    [2, 3].includes(s?.version) &&
      integer(s.day, 0, 1e8) &&
      integer(s.rng, 0, 4294967295),
  );
  array(s.companies, 1, 5);
  const n = s.companies.length;
  const base = newGame({
    difficulty: s.difficulty,
    seed: s.seed,
    year: s.year,
    historical: s.historical,
    region: s.region,
    scenario: s.scenario,
    rivals: n - 1,
    ...Object.fromEntries(Object.entries(s.rules)),
  });
  fields(s, base);
  check(s.version === base.version, "Save version does not match its region");
  fields(s.mandate, base.mandate);
  check(
    integer(s.mandate.limit, 0, 1e10) &&
      ["Any", "Freight", "Passengers"].includes(s.mandate.focus) &&
      typeof s.mandate.replace === "boolean",
  );
  array(s.reports, 1, 9);
  let previous;
  for (const record of s.reports) {
    fields(record, "day cash revenue expenses");
    money(record.cash, record.revenue, record.expenses);
    check(
      integer(record.day, 0, s.day) &&
        record.revenue >= 0 &&
        record.expenses >= 0,
    );
    if (previous)
      check(
        previous.day < record.day &&
          record.day - previous.day <= 90 &&
          record.revenue >= previous.revenue &&
          record.expenses >= previous.expenses,
      );
    previous = record;
  }
  check(
    s.day - previous.day < 90 &&
      previous.revenue <= s.companies[0].revenue &&
      previous.expenses <= s.companies[0].expenses,
  );

  fields(s.rules, base.rules);
  for (const key of [
    "seed",
    "year",
    "historical",
    "difficulty",
    "region",
    "scenario",
  ])
    check(s[key] === base[key]);
  check(Number.isFinite(s.cycle) && s.cycle >= 0.65 && s.cycle <= 1.35);
  const owner = (i) => integer(i, 0, n - 1);
  for (const [i, c] of s.companies.entries()) {
    fields(c, base.companies[i]);
    check(
      c.name === base.companies[i].name &&
        typeof c.failed === "boolean" &&
        integer(c.issued, 0, 8),
    );
    array(c.shares, n);
    check(c.shares.every((x, j) => integer(x, 0, !i && j ? 8 : 0)));
    money(
      c.cash,
      c.debt,
      c.revenue,
      c.expenses,
      c.capital,
      c.dividends,
      c.grants,
      c.equity,
      c.earnings,
    );
    check(
      integer(c.initial, 0, 1e10) &&
        integer(c.debt, 0, 500000) &&
        !(c.debt % 50000) &&
        Math.min(c.grants, c.dividends, c.revenue, c.expenses) >= 0,
    );
    check(
      c.cash ===
        c.initial +
          c.grants +
          c.debt +
          c.equity +
          c.revenue -
          c.expenses -
          c.capital -
          c.dividends,
      "Company books do not balance",
    );
  }
  array(s.towns, base.towns.length);
  for (const [i, t] of s.towns.entries()) {
    const original = base.towns[i];
    fields(t, original);
    for (const key of ["x", "y", "product", "input", "name", "elevation"])
      check(t[key] === original[key]);
    check(
      integer(t.owner, -1, n - 1) &&
        integer(t.level, 1, 3) &&
        integer(t.population, 1, 1e11),
    );
    money(t.profit);
    check(
      integer(t.stock, 0, t.level * 150) && integer(t.supply, 0, t.level * 150),
    );
    array(t.waiting, s.towns.length);
    array(t.stations, n);
    check(
      t.waiting.every((x) => integer(x, 0, 144)) &&
        t.stations.every((x) => integer(x, 0, 4)),
    );
  }
  const links = new Set(),
    alignments = new Set(),
    ids = new Set(),
    lanes = new Map(),
    inbound = s.towns.map((t) => t.supply);
  check(integer(s.nextId, 1, 1e11));
  function entity({ id, owner: i }) {
    check(owner(i) && integer(id, 1, s.nextId - 1) && !ids.has(id));
    ids.add(id);
  }
  array(s.lines, 0, (n * s.towns.length * (s.towns.length - 1)) / 2);
  for (const l of s.lines) {
    fields(
      l,
      "a b km grade bridge tunnel double electric cost owner id closed" +
        (s.version === 3 ? " alignment" : ""),
    );
    entity(l);
    const { a, b, owner: i } = l;
    endpoints(s, a, b);
    const key = [i, Math.min(a, b), Math.max(a, b)].join("/");
    check(!links.has(key) && s.towns[a].stations[i] && s.towns[b].stations[i]);
    links.add(key);
    let info;
    if (s.version === 3) {
      const track = valleyTrack(l.alignment);
      check(
        track?.geometry.usable && tracksBetween(a, b).includes(track),
        "Unknown surveyed alignment",
      );
      check(
        ![...alignments].some((id) => track.conflicts.has(id)),
        "Conflicting surveyed alignments",
      );
      alignments.add(track.id);
      info = trackMetrics(track, a, b);
    } else info = corridor(s, a, b);
    for (const [k, v] of Object.entries(info)) check(l[k] === v);
    check(
      [l.closed, l.double, l.electric].every((x) => typeof x === "boolean") &&
        integer(l.cost, 0, 1e8),
    );
  }
  array(s.trains, 0, 5000);
  for (const t of s.trains) {
    fields(
      t,
      "id owner route from to dir engine cars capacity mode delay cargo load speed progress status revenue expenses ready wear",
    );
    entity(t);
    const { engine, cars, mode, delay, route, from, to, progress } = t;
    array(route, 2, s.towns.length);
    check(
      new Set(route).size === route.length && (t.dir === 1 || t.dir === -1),
    );
    const stop = route.indexOf(from);
    check(stop >= 0 && route[stop + t.dir] === to);
    check(consist(engine, cars, mode, delay).capacity === t.capacity);
    for (let j = 1; j < route.length; j++) {
      const l = lineBetween(s, route[j - 1], route[j], t.owner);
      check(l && (l.electric || !engines[engine].electric));
      check(
        [l.a, l.b].every((from) =>
          tractionFits(s, l, from, engine, cars, mode),
        ),
        "Fully loaded consist is too heavy for this alignment",
      );
    }
    check(integer(t.load, 0, t.capacity) && statuses.includes(t.status));
    money(t.revenue, t.expenses);
    check(
      Math.min(t.revenue, t.expenses) >= 0 &&
        integer(t.ready, 0, s.day + 23) &&
        integer(t.wear, 0, s.day),
    );
    check(
      Number.isFinite(t.speed) &&
        t.speed >= 0 &&
        t.speed <= engines[engine].speed + 0.001 &&
        Number.isFinite(progress) &&
        progress >= 0 &&
        progress < 1,
    );
    check(
      t.status === "Signal"
        ? t.speed === 0
        : progress > 0 === (t.status === "Running" || t.status === "Repair"),
    );
    if (progress) {
      const l = lineBetween(s, from, to, t.owner);
      const block = l.double && l.a !== from ? -l.id : l.id;
      if (!lanes.has(block)) lanes.set(block, { line: l, trains: [] });
      lanes.get(block).trains.push(t);
    } else check(t.speed === 0 && !t.load);
    if (!t.load) check(t.cargo === "");
    else if (t.cargo !== "Passengers") {
      check(t.cargo === s.towns[from].product && t.cargo === s.towns[to].input);
      inbound[to] += t.load;
      check(inbound[to] <= s.towns[to].level * 150);
    }
  }
  for (const { line, trains } of lanes.values()) signalLimits(line, trains);
  array(s.events, 0, 30);
  for (const e of s.events) {
    fields(e, "day text");
    check(
      integer(e.day, 0, s.day) &&
        typeof e.text === "string" &&
        /^[A-Za-z ]{1,150}$/.test(e.text),
    );
  }
  return s;
}
