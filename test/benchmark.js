// Run explicitly with node test/benchmark.js. Includes yard queues, so report
// simultaneously moving trains separately from the active fleet size.
import { newGame, step, command, validate } from "../web/sim.js";
for (const mixed of [true, false])
  for (const count of [50, 500, 1000, 2000]) {
    const s = newGame({
      difficulty: "Creative",
      rivals: 4,
      aggression: 1,
      breakdowns: true,
      recessions: true,
    });
    const routes = [];
    for (let a = 0; a < s.towns.length; a++) {
      for (let b = 0; b < a; b++) {
        command(s, { type: "build", a, b, double: true });
        routes.push([a, b]);
      }
      for (let n = 1; n < 4; n++) command(s, { type: "station", town: a });
    }
    for (let i = 0; i < count; i++) {
      const [a, b] = routes[i % routes.length];
      command(s, { type: "train", a, b, engine: mixed ? i % 2 : 0 });
    }
    for (let n = 0; n < 365; n++) step(s);
    let moving = 0;
    const start = performance.now();
    for (let n = 0; n < 365; n++) {
      step(s);
      moving += s.trains.filter(
        (t) => t.progress > 0 && t.status === "Running",
      ).length;
    }
    const elapsed = performance.now() - start;
    validate(s);
    console.log({
      mixed,
      fleet: count,
      totalWithAI: s.trains.length,
      lines: s.lines.length,
      avgMoving: Math.round(moving / 365),
      msPerDay: +(elapsed / 365).toFixed(3),
      stateKB: Math.round(JSON.stringify(s).length / 1000),
    });
  }
