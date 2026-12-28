import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  forecast,
  newGame,
  quote,
  step,
  validate,
} from "../web/sim.js";
import {
  alignmentChoices,
  engines,
  move,
  tractionFits,
} from "../web/operations.js";
import { centerline, compileTrack, inside, trackPoint } from "../web/track.js";
import { migrate } from "../web/validate.js";
import { valley, valleyTrack, valleyWays, water } from "../web/valley.js";

const game = (options = {}) =>
  newGame({ region: valley, rivals: 0, recessions: false, ...options });
const closeTo = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) < 0.001,
    `Expected ${actual} to be within 1 mm of ${expected}`,
  );

test("equal-height stations leave a real ridge and a level road crossing", () => {
  const { geometry: g } = valleyTrack("pass");
  assert.equal(g.points[0].z, g.points.at(-1).z);
  assert.equal(Math.max(...g.points.map((p) => p.z)), 500);
  closeTo(g.length, 41619.39997513462);
  assert.ok(Math.abs(g.minGrade + 0.058) < 1e-10);
  assert.ok(Math.abs(g.maxGrade - 0.058) < 1e-10);
  assert.equal(g.water.length, 0);
  assert.equal(g.junctions.length, 1);
  const [road] = g.junctions;
  assert.equal(road.type, "level");
  closeTo(road.distance, 6800);
  assert.equal(road.clearance, 0);
  const q = quote(game(), 0, 1, { alignment: "pass" });
  assert.equal(q.bridge, false);
  assert.equal(q.tunnel, false);
  assert.equal(q.cost, 56572);
});

test("the bypass crosses the same river twice, curves, and clears the quarry railway", () => {
  const { geometry: g } = valleyTrack("river");
  for (const { x, y } of [g.points[0], g.points.at(-1)]) {
    assert.ok(x < 850);
    assert.equal(inside(x, y, water.polygon), false);
  }
  closeTo(g.length, 96561.54015507988);
  closeTo(g.minRadius, 1416.5431698976765);
  assert.equal(g.water.length, 2);
  closeTo(g.water[0].end - g.water[0].start, 2872.621593698006);
  closeTo(g.water[1].end - g.water[1].start, 3213.753246213659);
  assert.deepEqual(
    g.water.map((span) => span.clearance),
    [5, 5],
  );
  assert.equal(g.junctions.length, 1);
  const [rail] = g.junctions;
  closeTo(rail.distance, 46488.28252197398);
  assert.equal(rail.kind, "rail");
  assert.equal(rail.type, "over");
  assert.equal(rail.clearance, 8);
  assert.equal(trackPoint(g, rail.distance).z, 168);
  assert.ok(g.usable);
  assert.equal(
    compileTrack(
      g.points.map((p) => ({ ...p, z: p.z - 4 })),
      [],
      valleyWays,
    ).junctions[0].type,
    "blocked",
  );
  assert.equal(
    compileTrack(
      g.points.map((p) => ({ ...p, z: 160 })),
      [water],
      valleyWays,
    ).usable,
    false,
  );
  const sharp = compileTrack(
    centerline(
      [
        [0, 0],
        [8, 0],
        [8, 8],
      ],
      () => 160,
    ),
  );
  assert.ok(sharp.segments.some((s) => s.speed * 3.6 < 60));
});

test("quotes and service trade a fast cheap opening for heavier trains", () => {
  const s = game({ capital: 150000 });
  const pass = quote(s, 0, 1, { alignment: "pass" });
  const river = quote(s, 0, 1, { alignment: "river" });
  assert.ok(pass.cost + 75000 <= 150000 && river.cost + 75000 > 150000);
  const light = forecast(s, 0, 1, { alignment: "pass", cars: 3 });
  assert.ok(
    light.days < forecast(s, 0, 1, { alignment: "river", cars: 3 }).days,
  );
  assert.throws(
    () => forecast(s, 0, 1, { alignment: "pass", cars: 6 }),
    /too heavy/,
  );
  const heavy = forecast(s, 0, 1, { alignment: "river", cars: 6 });
  assert.ok(heavy.load === 72 && heavy.profit > light.profit);
  for (const engine of engines.keys())
    assert.equal(tractionFits(s, pass, 0, engine, 7, "Auto"), false);
  assert.equal(forecast(s, 0, 1, { alignment: "river", cars: 7 }).load, 84);
  command(s, { type: "build", a: 1, b: 0, alignment: "pass" });
  assert.throws(
    () => command(s, { type: "train", a: 0, b: 1, cars: 6 }),
    /too heavy/,
  );
  assert.throws(
    () => command(s, { type: "build", a: 0, b: 1, alignment: "river" }),
    /No available/,
  );
  command(s, { type: "train", a: 0, b: 1, cars: 3 });
  while (s.day <= light.days && !s.trains[0].revenue) step(s);
  assert.equal(s.day, light.days);
  assert.equal(s.trains[0].revenue, light.revenue);
  assert.equal(s.companies[0].expenses, light.expenses);
  validate(s);
});

test("surveyed movement stops at a signal by measured path distance in both directions", () => {
  const s = game();
  const line = quote(s, 1, 0, { alignment: "river", double: true });
  const { geometry } = valleyTrack(line.alignment);
  for (const from of [line.a, line.b]) {
    const train = {
      from,
      engine: 0,
      cars: 3,
      cargo: "Grain",
      load: 36,
      progress: 0,
      speed: 0,
    };
    const limit = 2999 / geometry.length;
    move(train, line, limit);
    assert.equal(train.progress, limit);
    assert.equal(train.speed, 0);
    const distance =
      from === 0 ? limit * geometry.length : (1 - limit) * geometry.length;
    closeTo(from === 0 ? distance : geometry.length - distance, 2999);
    move(train, line);
    assert.ok(train.progress > limit);
  }
});

test("surveyed saves validate identity and geometry without recasting legacy lines", () => {
  const s = game();
  command(s, { type: "build", a: 0, b: 1, alignment: "river" });
  command(s, { type: "train", a: 0, b: 1, cars: 6 });
  for (let day = 0; day < 5; day++) step(s);
  const restored = migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(restored, s);
  step(restored);
  step(s);
  assert.deepEqual(restored, s);
  const damaged = structuredClone(s);
  damaged.lines[0].alignment = "pass";
  assert.throws(() => validate(damaged));
  assert.throws(() => migrate({ ...s, version: 2 }));
  const legacy = newGame({ rivals: 0 });
  command(legacy, { type: "build", a: 0, b: 1 });
  assert.deepEqual(migrate(structuredClone(legacy)), legacy);
  assert.equal(legacy.version, 2);
  assert.equal(legacy.lines[0].km, 106);
  assert.equal(legacy.lines[0].alignment, undefined);
});

test("rivals book real surveyed corridors and leave incompatible paths unavailable", () => {
  const s = game({ rivals: 2 });
  for (let day = 0; day < 250; day++) step(s);
  assert.ok(s.lines.some((line) => line.owner === 1));
  assert.ok(s.lines.some((line) => line.owner === 2));
  for (const line of s.lines) {
    const track = valleyTrack(line.alignment);
    closeTo(line.km * 1000, track.geometry.length);
    assert.ok(!alignmentChoices(s, line.a, line.b).includes(track));
  }
  validate(s);
});
