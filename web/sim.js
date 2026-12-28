import {
  newGame,
  check,
  integer,
  settings,
  random,
  snapshot,
} from "./world.js";
import {
  engines,
  path,
  quote,
  forecast,
  consist,
  industryCost,
  price,
  lineBetween,
  connects,
  manifest,
  fare,
  running,
  move,
  upkeep,
  alignmentChoices,
  tractionFits,
} from "./operations.js";
export { newGame, engines, path, quote, forecast, industryCost, price };
import { signalLimits } from "./validate.js";
export { validate } from "./validate.js";

function log(s, text) {
  s.events.unshift({ day: s.day, text });
  if (s.events.length > 30) s.events.pop();
}
function post(c, amount) {
  c.cash += amount;
  if (amount > 0) c.revenue += amount;
  else c.expenses -= amount;
  c.earnings += amount;
}
function creative(s, i) {
  return i === 0 && s.difficulty === "Creative";
}
function spend(s, i, cost) {
  const c = s.companies[i];
  const grant = Math.max(0, cost - c.cash);
  check(
    cost <= 0 || !grant || creative(s, i),
    "Insufficient funds. Borrow or issue shares in Finance.",
  );
  if (grant && creative(s, i) && cost >= 0) {
    c.grants += grant;
    c.cash += grant;
  }
  c.cash -= cost;
  c.capital += cost;
}
export function sharePrice(s, i) {
  const c = s.companies[i];
  return Math.max(
    1000,
    Math.round((c.cash - c.debt + 0.75 * c.capital + 3 * c.earnings) / 10),
  );
}
function distribute(s, i, payment) {
  const c = s.companies[i];
  c.cash -= payment;
  c.dividends += payment;
  for (const investor of s.companies) {
    post(investor, Math.floor((payment * investor.shares[i]) / 10));
  }
}
function available(s, engine) {
  return (
    !s.historical || s.year + Math.floor(s.day / 365) >= engines[engine].year
  );
}
function eligible(s, i, route, engine, cars, mode) {
  check(available(s, engine), "Engine is not yet available");
  check(
    Array.isArray(route) &&
      route.length >= 2 &&
      route.length <= s.towns.length &&
      new Set(route).size === route.length,
    "Provide at least two distinct connected stops",
  );
  for (let j = 1; j < route.length; j++) {
    const l = lineBetween(s, route[j - 1], route[j], i);
    check(l, "Connect these towns by rail first");
    check(
      l.electric || !engines[engine].electric,
      "Electrify the entire route first",
    );
    check(
      [l.a, l.b].every((from) => tractionFits(s, l, from, engine, cars, mode)),
      "Fully loaded consist is too heavy for this alignment",
    );
  }
}

export function command(s, action) {
  act(s, action, 0);
}

function act(s, action, i) {
  const {
    type,
    a,
    b,
    id,
    town,
    op,
    amount,
    company,
    engine = 0,
    cars = 3,
    delay = 0,
    mode = "Auto",
  } = action;
  const c = s.companies[i];
  const target = s.towns[town];
  switch (type) {
    case "build": {
      const q = quote(s, a, b, action, i);
      const l = lineBetween(s, a, b, i);
      check(
        !l || q.double !== l.double || q.electric !== l.electric,
        "Line already built",
      );
      spend(s, i, q.cost);
      if (l) {
        l.cost += q.cost;
        l.double = q.double;
        l.electric = q.electric;
      } else {
        for (const j of [a, b]) s.towns[j].stations[i] ||= 1;
        s.lines.push({ ...q, owner: i, id: s.nextId++, closed: false });
      }
      break;
    }
    case "hold":
    case "remove": {
      const l = s.lines.find((l) => l.id === id && l.owner === i);
      check(l, "Unknown line");
      if (type === "hold") l.closed = !l.closed;
      else {
        check(
          !s.trains.some(
            (t) =>
              t.owner === i &&
              t.route.some((x, j) => j && connects(l, x, t.route[j - 1])),
          ),
          "Sell trains on this route first",
        );
        // Platforms remain. Separate construction from land salvage to avoid a
        // cycle of selling free infrastructure after a difficulty change.
        s.lines.splice(s.lines.indexOf(l), 1);
      }
      break;
    }
    case "station":
      check(
        integer(town, 0, s.towns.length - 1) && target.stations[i] < 4,
        "Choose a town with fewer than four platforms",
      );
      spend(s, i, 15000);
      target.stations[i]++;
      break;
    case "train": {
      const route = action.route ?? path(s, a, b, i);
      const { cost, capacity } = consist(engine, cars, mode, delay);
      eligible(s, i, route, engine, cars, mode);
      check(s.trains.length < 5000, "Fleet limit reached");
      spend(s, i, cost);
      s.trains.push({
        id: s.nextId++,
        owner: i,
        route: [...route],
        from: route[0],
        to: route[1],
        dir: 1,
        engine,
        cars,
        capacity,
        mode,
        delay,
        cargo: "",
        load: 0,
        speed: 0,
        progress: 0,
        status: "Boarding",
        revenue: 0,
        expenses: 0,
        ready: s.day + delay + 1,
        wear: 0,
      });
      break;
    }
    case "service":
    case "refit":
    case "replace":
    case "dispatch":
    case "sellTrain": {
      const t = s.trains.find((t) => t.id === id && t.owner === i);
      check(t, "Unknown train");
      if (type === "dispatch") {
        consist(
          t.engine,
          t.cars,
          action.mode ?? t.mode,
          action.delay ?? t.delay,
        );
        if (s.version === 3)
          eligible(s, i, t.route, t.engine, t.cars, action.mode ?? t.mode);
        t.mode = action.mode ?? t.mode;
        t.delay = action.delay ?? t.delay;
        break;
      }
      check(!t.progress, "Wait until the train is at a station");
      if (type === "refit") {
        const { capacity } = consist(t.engine, cars, t.mode, t.delay);
        if (s.version === 3) eligible(s, i, t.route, t.engine, cars, t.mode);
        spend(s, i, (cars - t.cars) * (cars > t.cars ? 5000 : 2500));
        t.cars = cars;
        t.capacity = capacity;
        break;
      }
      if (type === "service") {
        check(t.wear > 0, "No service needed");
        const fee = Math.round(650 * s.rules.maintenance);
        check(
          c.cash >= fee || creative(s, i),
          "Insufficient funds for maintenance",
        );
        expense(c, t, fee);
        t.wear = 0;
        t.ready = Math.max(t.ready, s.day + 3);
        t.status = "Service";
        break;
      }
      const credit = Math.floor(engines[t.engine].cost / 2);
      if (type === "replace") {
        consist(engine, t.cars, t.mode, t.delay);
        eligible(s, i, t.route, engine, t.cars, t.mode);
        spend(s, i, engines[engine].cost - credit);
        t.engine = engine;
        t.wear = 0;
      } else {
        spend(s, i, -credit - 2500 * t.cars);
        s.trains.splice(s.trains.indexOf(t), 1);
      }
      break;
    }
    case "industry": {
      check(integer(town, 0, s.towns.length - 1), "Choose an industry");
      const cost = industryCost(target);
      if (op === "buy") {
        check(target.owner === -1, "Industry already owned");
        spend(s, i, cost);
        target.owner = i;
      } else if (op === "upgrade") {
        check(
          target.owner === i && target.level < 3,
          "Requires owned industry below level 3",
        );
        spend(s, i, cost / 2);
        target.level++;
      } else {
        check(op === "sell" && target.owner === i, "Only the owner can sell");
        spend(s, i, -cost * 0.75);
        target.owner = -1;
      }
      break;
    }
    case "loan":
      check(
        integer(amount, -500000, 500000) &&
          amount &&
          amount % 50000 === 0 &&
          c.debt + amount >= 0 &&
          c.debt + amount <= 500000 &&
          (amount > 0 || c.cash >= -amount),
        "Loans adjust in $50,000 steps up to $500,000. Repay with available cash.",
      );
      c.debt += amount;
      c.cash += amount;
      break;
    case "share": {
      check(integer(company, 0, s.companies.length - 1), "Choose a company");
      const market = sharePrice(s, company);
      if (company === i) {
        if (op === "dividend") {
          check(c.cash >= 10000, "Requires $10,000 cash");
          distribute(s, i, 10000);
        } else {
          const issue = op === "issue";
          check(
            issue
              ? c.issued < 8
              : op === "repurchase" && c.issued > 0 && c.cash >= market,
            "Share limit or insufficient cash",
          );
          // Spread and the premium on repurchases offset the change in cash.
          const receipt = issue ? Math.floor(market * 0.95) : -market;
          c.cash += receipt;
          c.equity += receipt;
          c.issued += issue ? 1 : -1;
        }
      } else {
        const buy = op === "buy";
        check(
          buy ? c.shares[company] < 8 : op === "sell" && c.shares[company] > 0,
          "Share limit reached",
        );
        spend(s, i, buy ? market : -Math.floor(market * 0.98));
        c.shares[company] += buy ? 1 : -1;
      }
      break;
    }
    case "settings": {
      check(
        action.historical === undefined ||
          typeof action.historical === "boolean",
      );
      const previous = s.rules;
      const reset = action.difficulty && action.difficulty !== s.difficulty;
      const { executive, budget, autoService } = previous;
      const rules = settings(
        action.difficulty ?? s.difficulty,
        reset ? { executive, budget, autoService } : previous,
        action,
      );
      if (action.mandate) {
        const { limit, focus, replace } = action.mandate;
        check(
          integer(limit, 0, 1e10) &&
            ["Any", "Freight", "Passengers"].includes(focus) &&
            typeof replace === "boolean",
          "Check your executive mandate",
        );
        s.mandate = { limit, focus, replace };
      }
      s.historical = action.historical ?? s.historical;
      s.difficulty = action.difficulty ?? s.difficulty;
      s.rules = rules;
      break;
    }
    default:
      throw Error("Unknown command");
  }
  c.failed = s.rules.bankruptcy && !creative(s, i) && c.cash < -50000;
}

function factory(s, t, amount) {
  t.profit += amount;
  if (t.owner !== -1) post(s.companies[t.owner], amount);
}

function produce(s) {
  s.cycle = s.rules.recessions
    ? 1 + 0.23 * Math.sin(s.day * 0.006) + 0.11 * Math.sin(s.day * 0.0185)
    : 1;
  for (const [i, t] of s.towns.entries()) {
    const made = Math.min(
      t.level * (t.input ? 1 : 2),
      150 * t.level - t.stock,
      t.input ? t.supply : Infinity,
    );
    if (t.input) t.supply -= made;
    t.stock += made;
    factory(s, t, -12 * t.level - 11 * made);
    const retail = ["Bread", "Tools", "Books"].includes(t.product);
    if (
      retail &&
      t.stock &&
      random(s) < Math.min(1, (s.cycle * t.population) / 30000)
    ) {
      const bought = Math.min(t.stock, t.level);
      factory(s, t, price(s, i) * bought);
      t.stock -= bought;
      t.population += bought;
    }
    for (let j = 0; j < s.towns.length; j++) {
      if (i === j || t.waiting[j] >= 144) continue;
      if (
        random(s) <
        (s.cycle * (t.population + s.towns[j].population)) / 110000
      )
        t.waiting[j]++;
    }
  }
}

function expense(c, t, amount) {
  post(c, -amount);
  t.expenses += amount;
}
function depart(s, t, inbound) {
  const a = s.towns[t.from],
    b = s.towns[t.to];
  const { cargo, load } = manifest(
    s,
    t.from,
    t.to,
    t.mode,
    t.capacity,
    inbound[t.to],
  );
  t.cargo = cargo;
  t.load = load;
  if (cargo === "Passengers") a.waiting[t.to] -= load;
  else if (load) {
    const payment = price(s, t.from) * load;
    factory(s, a, payment);
    factory(s, b, -payment);
    a.stock -= load;
    inbound[t.to] += load;
  }
  t.status = "Running";
}
function arrive(s, t, c, l) {
  const b = s.towns[t.to];
  const payment = fare(s, l, t.to, t.cargo, t.load);
  t.revenue += payment;
  post(c, payment);
  if (t.cargo !== "Passengers") b.supply += t.load;
  b.population += Math.ceil(t.load * 0.2);
  t.load = 0;
  t.cargo = "";
  t.from = t.to;
  const index = t.route.indexOf(t.from);
  if (!index || index === t.route.length - 1) t.dir *= -1;
  t.to = t.route[index + t.dir];
  t.progress = 0;
  t.status = "Boarding";
  t.ready = s.day + 1 + t.delay;
  if (t.wear >= 160 && (t.owner || s.rules.autoService)) {
    expense(c, t, Math.round(650 * s.rules.maintenance));
    t.status = "Service";
    t.ready += 2;
    t.wear = 0;
  }
}

function operate(s) {
  // Occupancy is derived each day, so loading a save needs no lock recovery.
  const lines = new Map(),
    lanes = new Map(),
    limits = new Map(),
    entries = new Map(),
    inbound = s.towns.map(() => 0);
  const platforms = s.towns.map((t) => t.stations.slice());
  const key = (i, a, b) => i * 10000 + a * 100 + b;
  for (const l of s.lines) {
    lines.set(key(l.owner, l.a, l.b), l);
    lines.set(key(l.owner, l.b, l.a), l);
    post(s.companies[l.owner], -upkeep(s, l));
  }
  const section = (l, t) => (l.double && l.a !== t.from ? -l.id : l.id);
  for (const t of s.trains) {
    if (t.progress) {
      const line = lines.get(key(t.owner, t.from, t.to));
      const lane = section(line, t);
      if (!lanes.has(lane)) lanes.set(lane, { line, trains: [] });
      lanes.get(lane).trains.push(t);
      if (t.cargo !== "Passengers") inbound[t.to] += t.load;
    }
  }
  // Use start-of-day positions, including repairing trains. Occupied
  // sections stay protected through this tick, regardless of dispatch order.
  for (const [lane, { line, trains }] of lanes) {
    entries.set(lane, signalLimits(line, trains, limits));
  }
  // Earlier ready date wins. Trains clear into a yard before taking a
  // platform, so no train holds a block while waiting for the next one.
  const queue = s.trains
    .slice()
    .sort((a, b) => a.ready - b.ready || a.id - b.id);
  for (const t of queue) {
    const i = t.owner,
      c = s.companies[i];
    if (c.failed && !t.progress) continue;
    const l = lines.get(key(i, t.from, t.to));
    expense(c, t, running(s, t));
    if (t.ready > s.day) continue;
    let limit = limits.get(t);
    if (!t.progress) {
      if (l.closed) {
        t.status = "Held";
        continue;
      }
      const block = section(l, t);
      limit = entries.get(block) ?? 1;
      if (!limit) {
        t.status = "Signal";
        continue;
      }
      if (platforms[t.from][i] <= 0) {
        t.status = "Platform";
        continue;
      }
      platforms[t.from][i]--;
      entries.set(block, 0);
      depart(s, t, inbound);
    }
    if (
      t.progress &&
      s.rules.breakdowns &&
      t.wear > 80 &&
      random(s) < (t.wear - 80) / 25000
    ) {
      t.status = "Repair";
      t.speed = 0;
      t.ready = s.day + 5;
      t.wear = 0;
      expense(c, t, Math.round(2300 * s.rules.maintenance));
      continue;
    }
    if (limit <= t.progress) {
      t.status = "Signal";
      t.speed = 0;
      continue;
    }
    t.status = "Running";
    t.wear++;
    if (limit === 1 || l.alignment) {
      expense(c, t, move(t, l, limit));
      if (limit < 1 && t.progress === limit) t.status = "Signal";
    } else {
      // Use the regular integrator with the red signal as its stopping
      // point. Preserve the original line geometry and speed restrictions.
      const start = t.progress;
      t.progress = 1 - (limit - start);
      expense(c, t, move(t, l));
      t.progress = Math.max(start, limit - (1 - t.progress));
      if (t.progress === limit) t.status = "Signal";
    }
    if (t.progress === 1) {
      if (t.cargo !== "Passengers") inbound[t.to] -= t.load;
      arrive(s, t, c, l);
    }
  }
}

function plan(s, i) {
  const c = s.companies[i],
    aggression = s.rules.aggression;
  if (c.failed || (i && !aggression) || (!i && !s.rules.executive)) return;
  const reserve = i
    ? Math.round((25000 + 8000 * i) / aggression)
    : s.rules.budget;
  if (!i && s.mandate.replace && available(s, 1)) {
    const credit = Math.floor(engines[0].cost / 2);
    const cost = engines[1].cost - credit;
    const candidate = s.trains.find(
      (t) =>
        !t.owner &&
        !t.engine &&
        !t.progress &&
        t.revenue > t.expenses &&
        t.wear >= 80,
    );
    if (
      candidate &&
      cost <= Math.min(c.cash - reserve, s.mandate.limit) &&
      candidate.route.slice(1).every((b, j) => {
        const a = candidate.route[j],
          l = lineBetween(s, a, b, i);
        return [a, b].every((from) =>
          tractionFits(s, l, from, 1, candidate.cars, candidate.mode),
        );
      })
    ) {
      act(s, { type: "replace", id: candidate.id, engine: 1 }, 0);
      log(s, "Ironvale Rail replaced a worn Pioneer with a Ranger");
      return;
    }
  }
  if (c.cash - reserve < 60000 || s.trains.length >= 5000) return;
  let best,
    score = 0;
  const own = s.lines.filter((l) => l.owner === i);
  if (own.length < 10 + i) {
    for (const [a, town] of s.towns.entries()) {
      for (const [b, dest] of s.towns.entries()) {
        if (a === b || (town.product !== dest.input && (a > b || i % 2 === 1)))
          continue;
        if (
          !i &&
          s.mandate.focus !== "Any" &&
          (town.product === dest.input) !== (s.mandate.focus === "Freight")
        )
          continue;
        const competitors = s.lines.filter((l) => connects(l, a, b));
        if (competitors.some((l) => l.owner === i)) continue;
        for (const track of s.version === 3
          ? alignmentChoices(s, a, b, i)
          : [null]) {
          const alignment = track?.id;
          const line = quote(s, a, b, { alignment }, i);
          const { cost } = line;
          const engine =
            available(s, 1) &&
            Math.min(c.cash - reserve, i ? Infinity : s.mandate.limit) >=
              cost + 112000
              ? 1
              : 0;
          if (
            ![a, b].every((from) =>
              tractionFits(s, line, from, engine, 3, "Auto"),
            )
          )
            continue;
          const outward = forecast(s, a, b, { engine, alignment }, i);
          if (
            cost + outward.cost >
            Math.min(c.cash - reserve, i ? Infinity : s.mandate.limit)
          )
            continue;
          const back = forecast(s, b, a, { engine, alignment }, i);
          const annual =
            ((outward.profit + back.profit) * 365) / (outward.days + back.days);
          const synergy =
            1 +
            0.2 * Number(town.stations[i] > 0) +
            0.2 * Number(dest.stations[i] > 0);
          const value =
            (annual * synergy) /
            ((cost + outward.cost) *
              (1 + (competitors.length * 3) / Math.max(0.1, aggression)));
          if (value > score && value > 0.08) {
            score = value;
            best = { a, b, engine, alignment };
          }
        }
      }
    }
  }
  if (best) {
    act(s, { type: "build", ...best }, i);
    act(s, { type: "train", ...best }, i);
    log(
      s,
      c.name +
        " linked " +
        s.towns[best.a].name +
        " to " +
        s.towns[best.b].name +
        " for projected returns",
    );
  } else if (i) {
    const town = s.towns.findIndex(
      (t) =>
        t.owner === -1 &&
        t.stations[i] &&
        t.profit > 0 &&
        industryCost(t) < c.cash - reserve,
    );
    if (town !== -1) {
      act(s, { type: "industry", town, op: "buy" }, i);
      log(
        s,
        c.name +
          " acquired " +
          s.towns[town].name +
          " " +
          s.towns[town].product,
      );
    }
  }
}

export function step(s) {
  s.day++;
  produce(s);
  operate(s);
  for (const [i, c] of s.companies.entries()) {
    post(c, -Math.round((c.debt * 0.06) / 365));
    c.earnings = Math.round((c.earnings * 364) / 365);
    if (creative(s, i) && c.cash < 0) {
      c.grants -= c.cash;
      c.cash = 0;
    }
    const failed = s.rules.bankruptcy && c.cash < -50000;
    if (failed && !c.failed) log(s, c.name + " entered receivership");
    c.failed = failed;
    if (i && s.day % 365 === 0 && c.cash > 200000 && c.earnings > 0) {
      distribute(s, i, Math.floor(Math.min(c.cash - 200000, c.earnings / 2)));
    }
    const interval = i
      ? Math.max(
          30,
          Math.round((125 + i * 25) / Math.max(s.rules.aggression, 0.1)),
        )
      : 90;
    if (s.day >= i * 45 + 1 && (s.day - i * 45 - 1) % interval === 0)
      plan(s, i);
  }
  if (s.day % 90 === 0) {
    s.reports.push(snapshot(s));
    if (s.reports.length > 9) s.reports.shift();
  }
}
