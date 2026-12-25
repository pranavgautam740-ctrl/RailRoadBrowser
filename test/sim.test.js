import test from "node:test";
import assert from "node:assert/strict";
import {
  newGame,
  quote,
  forecast,
  path,
  command,
  step,
  validate,
  engines,
} from "../web/sim.js";

function run(s, n) {
  for (let i = 0; i < n; i++) step(s);
  return validate(s);
}
function rail(s, a = 0, b = 1, options = {}) {
  command(s, { type: "build", a, b, ...options });
}
function train(s, options = {}) {
  command(s, { type: "train", a: 0, b: 1, ...options });
  return s.trains.at(-1);
}
test("construction and equipment errors leave the state untouched", () => {
  const s = newGame({ capital: 0 });
  const initial = structuredClone(s);
  for (const f of [
    () => rail(s),
    () => rail(s, -1),
    () => rail(s, 2, 2),
    () => train(s),
  ])
    assert.throws(f);
  assert.deepEqual(s, initial);
  command(s, { type: "loan", amount: 300000 });
  const cost = quote(s, 0, 1).cost;
  rail(s);
  assert.equal(s.companies[0].cash, 300000 - cost);
  assert.throws(() => rail(s));
  assert.throws(() => train(s, { engine: 2 }));
  rail(s, 1, 0, { electric: true });
  command(s, { type: "settings", historical: true });
  assert.throws(() => train(s, { engine: 2 }));
  command(s, { type: "settings", historical: false });
  train(s, { engine: 2 });
  assert.throws(() => command(s, { type: "remove", id: s.lines[0].id }));
  validate(s);
});
test("pathfinding respects ownership, shuttles handle intermediate stops", () => {
  const s = newGame({ difficulty: "Creative" });
  rail(s);
  rail(s, 1, 2);
  assert.deepEqual(path(s, 0, 2), [0, 1, 2]);
  assert.deepEqual(path(s, 0, 2, 1), []);
  const t = train(s, { b: 2 });
  assert.deepEqual(t.route, [0, 1, 2]);
  run(s, 365);
  assert.ok(t.revenue > 0 && s.towns[2].profit > 0);
  rail(s, 2, 0);
  assert.deepEqual(path(s, 0, 2), [0, 2]);
  assert.deepEqual(t.route, [0, 1, 2]);
});
test("forecast predicts unopposed run and first delivery, including loaded weight", () => {
  const s = newGame({ rivals: 0, recessions: false });
  rail(s);
  const f = forecast(s, 0, 1);
  const t = train(s);
  run(s, 1);
  assert.equal(t.load, f.load);
  assert.equal(t.cargo, "Grain");
  assert.equal(s.towns[1].supply, 0);
  run(s, f.days - 2);
  assert.equal(t.revenue, 0);
  run(s, 1);
  assert.equal(t.revenue, f.revenue);
  assert.equal(s.companies[0].expenses, f.expenses);
  assert.equal(s.towns[1].supply, f.load);
  assert.equal(t.progress, 0);
  run(s, 1);
  assert.equal(s.towns[1].stock, 1);
  assert.equal(t.cargo, "Passengers");
  assert.ok(forecast(s, 0, 1, { engine: 2 }).days < f.days);
  assert.ok(forecast(s, 0, 1, { cars: 7 }).expenses > f.expenses);
});
test("signals, hold, platform and fair dispatch prevent block overlap and starvation", () => {
  const s = newGame({ difficulty: "Creative" });
  rail(s);
  rail(s, 0, 3);
  const one = train(s),
    two = train(s),
    other = train(s, { b: 3 });
  run(s, 1);
  assert.equal(two.status, "Signal");
  assert.equal(other.status, "Platform");
  const hold = () => command(s, { type: "hold", id: s.lines[0].id });
  hold();
  run(s, 30);
  assert.ok(one.revenue > 0);
  assert.equal(two.status, "Held");
  hold();
  rail(s, 0, 1, { double: true });
  run(s, 1);
  assert.ok(one.progress > 0 && two.progress > 0);
  run(s, 365);
  assert.ok(two.revenue > 0 && other.revenue > 0);
});
test("factory requires inputs, responds to shipments, ownership affects cash", () => {
  const s = newGame({ rivals: 0, capital: 1e6 });
  const buy = (town) => command(s, { type: "industry", town, op: "buy" });
  buy(1);
  run(s, 50);
  assert.equal(s.towns[1].stock, 0);
  assert.equal(s.companies[0].expenses, -s.towns[1].profit);
  buy(0);
  rail(s);
  train(s);
  run(s, 90);
  assert.ok(s.companies[0].revenue > s.trains[0].revenue);
  assert.ok(s.towns[1].stock > 0);
  command(s, { type: "industry", town: 0, op: "upgrade" });
  command(s, { type: "industry", town: 0, op: "sell" });
  validate(s);
});
test("cash identity, debt interest, shares, receivership and recovery", () => {
  const s = newGame({ capital: 200000 });
  const player = s.companies[0];
  for (const [company, op] of [
    [0, "issue"],
    [0, "repurchase"],
    [1, "buy"],
    [1, "sell"],
    [0, "dividend"],
  ]) {
    command(s, { type: "share", company, op });
    validate(s);
  }
  command(s, { type: "loan", amount: 50000 });
  run(s, 1);
  assert.equal(player.expenses, 8);
  command(s, { type: "loan", amount: -50000 });
  const low = newGame({ capital: 150000, rivals: 0 });
  rail(low);
  run(low, 10000);
  assert.ok(low.companies[0].failed);
  command(low, { type: "loan", amount: 150000 });
  assert.ok(!low.companies[0].failed);
  validate(low);
});
test("save replay deterministic through markets, maintenance and competition", () => {
  const s = run(newGame({ executive: true, rivals: 3, seed: 161 }), 800);
  const restored = validate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(run(s, 1200), run(restored, 1200));
  assert.ok(s.companies.every((c) => c.revenue > 0));
});
test("save rejects malformed geometry, ids, HTML, money and corrupted positions", () => {
  const s = newGame();
  rail(s);
  train(s);
  run(s, 10);
  for (const mutate of [
    (x) => x.towns[0].x++,
    (x) => x.companies[0].cash++,
    (x) => (x.lines[0].id = x.trains[0].id),
    (x) => (x.trains[0].progress = 1.1),
    (x) => x.events.push({ day: 0, text: "<b>oops</b>" }),
    (x) => (x.trains[0].route[1] = 4),
    (x) => (x.trains[0].engine = engines.length),
    (x) => (x.difficulty = ["Expert"]),
    (x) => (x.rules.executive = "yes"),
    (x) => (x.lines[0].a = 100),
  ]) {
    const bad = structuredClone(s);
    mutate(bad);
    assert.throws(() => validate(bad));
  }
});
test("100 years, 4 AI companies, no subsidies, each still trading", () => {
  const s = run(newGame({ rivals: 4, executive: true }), 36500);
  assert.ok(
    s.companies.every(
      (c) => c.revenue > c.expenses && c.grants === 0 && !c.failed,
    ),
  );
  assert.ok(s.towns.some((t) => t.owner > 0));
  assert.ok(
    s.companies.every(
      (_, i) => s.lines.filter((l) => l.owner === i).length >= 2,
    ),
  );
});

test("double-track signals enforce separation, including during repairs and reload", () => {
  const s = newGame({ difficulty: "Creative" });
  rail(s, 0, 1, { double: true, electric: true });
  const lead = train(s);
  const fast = train(s, { engine: 2 });
  train(s, { engine: 1 });
  const opposing = train(s, { a: 1, b: 0 });
  const km = s.lines[0].km;
  run(s, 1);
  assert.ok(lead.progress > 0 && opposing.progress > 0 && fast.progress === 0);
  run(s, 4);
  assert.ok(lead.progress > fast.progress && fast.progress > 0);
  const bad = structuredClone(s);
  bad.trains[1].progress = lead.progress - 2.9 / km;
  assert.throws(() => validate(bad), /Overlapping/);
  lead.status = "Repair";
  lead.ready = s.day + 5;
  lead.speed = 0;
  const stoppedAt = lead.progress;
  run(s, 4);
  assert.equal(lead.progress, stoppedAt);
  assert.equal(fast.status, "Signal");
  assert.ok((lead.progress - fast.progress) * km >= 3);
  const copy = validate(JSON.parse(JSON.stringify(s)));
  for (let day = 0; day < 365; day++) {
    const positions = s.trains.map((t) =>
      t.from === 0 ? t.progress : 1 - t.progress,
    );
    run(s, 1);
    for (const [i, t] of s.trains.entries()) {
      const distance =
        Math.abs(positions[i] - (t.from === 0 ? t.progress : 1 - t.progress)) *
        km;
      assert.ok(distance <= engines[t.engine].speed / 15 + 1e-8);
      for (const other of s.trains.slice(i + 1)) {
        if (other.from === t.from && t.progress && other.progress) {
          assert.ok(Math.abs(other.progress - t.progress) * km >= 3);
        }
      }
    }
  }
  assert.deepEqual(s, run(copy, 365));
  assert.ok(s.trains.every((t) => t.revenue > 0));
});

import { itinerary, recommend } from "../web/operations.js";
import { migrate } from "../web/validate.js";
test("mandatory stop, affordable consist and safe servicing", () => {
  const s = newGame({ capital: 1e6, historical: true, rivals: 0 });
  rail(s);
  rail(s, 1, 2);
  rail(s, 0, 2);
  const route = itinerary(s, 0, 2, 1);
  assert.deepEqual(route, [0, 1, 2]);
  const offer = recommend(s, route, { mode: "Auto", delay: 0 });
  assert.equal(offer.engine, 0);
  assert.ok(offer.profit > 0 && offer.utilization <= 100);
  const t = train(s, { route, engine: offer.engine, cars: offer.cars });
  const id = t.id;
  run(s, 1);
  assert.throws(() => command(s, { type: "refit", id, cars: 2 }));
  assert.throws(() => command(s, { type: "service", id }));
  run(s, forecast(s, 0, 1, { cars: offer.cars }).days - 1);
  const before = s.companies[0].cash;
  command(s, { type: "service", id });
  assert.equal(t.wear, 0);
  assert.equal(before - s.companies[0].cash, 650);
  command(s, { type: "refit", id, cars: 2 });
  assert.equal(t.capacity, 24);
  run(s, 2);
  assert.equal(t.progress, 0);
  run(s, 1);
  assert.ok(t.progress > 0);
});
test("executive respects cap and freight focus, statements are bounded", () => {
  const s = newGame({ executive: true, rivals: 0, capital: 800000 });
  const mandate = { focus: "Freight", limit: 30000, replace: false };
  command(s, { type: "settings", mandate });
  run(s, 90);
  assert.equal(s.lines.length, 0);
  command(s, { type: "settings", mandate: { ...mandate, limit: 300000 } });
  run(s, 1);
  assert.equal(s.lines.length, 1);
  const { a, b } = s.lines[0];
  assert.equal(s.towns[a].product, s.towns[b].input);
  assert.ok(s.companies[0].capital <= 300000);
  run(s, 1000);
  assert.equal(s.reports.length, 9);
  assert.equal(s.reports.at(-1).day, 1080);
});
test("upgrade version 1 without inventing financial history or mutating the source", () => {
  const s = newGame();
  rail(s);
  train(s);
  run(s, 50);
  const { reports, mandate, ...legacy } = structuredClone(s);
  legacy.version = 1;
  const upgraded = migrate(legacy);
  assert.equal(legacy.version, 1);
  assert.equal(upgraded.reports.length, 1);
  assert.equal(upgraded.reports[0].day, 50);
  assert.deepEqual(upgraded.companies, s.companies);
  assert.throws(() => migrate({ ...legacy, day: -1 }));
  assert.throws(() => migrate({ ...legacy, version: 3 }));
  assert.deepEqual(run(upgraded, 999), run(s, 999));
});
