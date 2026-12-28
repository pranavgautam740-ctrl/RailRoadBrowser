import { terrainHeight, valley, valleyTowns } from "./valley.js";

// Fixed settlement anchors keep map labels separated across procedural seeds.
const layout = [
  [360, 455, "Grain", ""],
  [670, 380, "Flour", "Grain"],
  [490, 700, "Bread", "Flour"],
  [145, 305, "Ore", ""],
  [440, 170, "Steel", "Ore"],
  [750, 143, "Tools", "Steel"],
  [1340, 410, "Grain", ""],
  [1100, 550, "Flour", "Grain"],
  [1400, 738, "Bread", "Flour"],
  [1180, 155, "Ore", ""],
  [1460, 162, "Steel", "Ore"],
  [1040, 803, "Tools", "Steel"],
  [145, 756, "Logs", ""],
  [710, 804, "Paper", "Logs"],
  [193, 596, "Books", "Paper"],
];
const names = {
  Alpine:
    "Bellwick Millhaven Arden Rothwald Lindenfels Altsee Hafental Daverne Verona Silbach Dornau Castelle Waldorf Birken Seeburg",
  Deccan:
    "Nilapur Kalyan Rivala Dharni Belur Ellora Haripur Tulsi Junnar Raigarh Nandi Mandvi Mulshi Sagar Vidyanagar",
  Frontier:
    "Prairie Waterford Concord Redstone Ironwood Silverton Lancaster Fairview Newark Boulder Wallace Reno Greenwood Ashland Stockton",
};
const companies = [
  "Ironvale Rail",
  "Cobalt Express",
  "Marigold Lines",
  "Verdant Freight",
  "Ember Rail",
];
const presets = {
  Relaxed: [700000, 0.7, 0.7, 0.4, false, false, false],
  Balanced: [400000, 1, 1, 1, true, true, true],
  Tycoon: [320000, 1.2, 1.1, 1.5, true, true, true],
  Expert: [245000, 1.55, 1.2, 2, true, true, true],
  Creative: [1000000, 1, 1, 0, false, false, false],
};

export function check(ok, message = "Invalid game data") {
  if (!ok) throw Error(message);
}
export function integer(x, min, max) {
  return Number.isSafeInteger(x) && x >= min && x <= max;
}
export function random(s) {
  s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}
export function settings(difficulty, previous, options) {
  check(
    typeof difficulty === "string" && Object.hasOwn(presets, difficulty),
    "Unknown difficulty",
  );
  const [
    ,
    maintenance,
    construction,
    aggression,
    bankruptcy,
    recessions,
    breakdowns,
  ] = presets[difficulty];
  const rules = {
    maintenance,
    construction,
    aggression,
    bankruptcy,
    recessions,
    breakdowns,
    executive: false,
    budget: 100000,
    autoService: true,
    ...previous,
  };
  for (const key of Object.keys(rules)) {
    const val = options[key] === undefined ? rules[key] : options[key];
    check(
      typeof val === typeof rules[key] &&
        (typeof val !== "number" ||
          (key === "budget" ? integer(val, 0, 1e10) : val >= 0 && val <= 5)),
      "Invalid " + key,
    );
    rules[key] = val;
  }
  return rules;
}
export function newGame(options = {}) {
  const {
    difficulty = "Balanced",
    year = 1900,
    seed = 42,
    region = "Alpine",
    historical = false,
    scenario = "Sandbox",
    rivals = difficulty === "Creative" ? 0 : 2,
  } = options;
  const rules = settings(difficulty, {}, options);
  const capital = options.capital ?? presets[difficulty][0];
  check(
    ["Sandbox", "Breadbasket", "Continental", "Independent"].includes(
      scenario,
    ) &&
      integer(year, 1800, 2200) &&
      integer(seed, 0, 4294967295) &&
      typeof region === "string" &&
      (Object.hasOwn(names, region) || region === valley) &&
      typeof historical === "boolean" &&
      integer(rivals, 0, 4) &&
      integer(capital, 0, 1e10),
    "Invalid world options",
  );
  const s = {
    version: region === valley ? 3 : 2,
    reports: [],
    mandate: { limit: 1e10, focus: "Any", replace: false },
    day: 0,
    year,
    seed,
    region,
    difficulty,
    historical,
    scenario,
    rules,
    rng: seed,
    cycle: 1,
    nextId: 1,
    events: [],
    lines: [],
    trains: [],
  };
  s.companies = companies.slice(0, rivals + 1).map((name, i) => {
    const initial = i ? presets[difficulty][0] : capital;
    return {
      name,
      initial,
      cash: initial,
      debt: 0,
      revenue: 0,
      expenses: 0,
      capital: 0,
      dividends: 0,
      issued: 0,
      shares: Array(rivals + 1).fill(0),
      failed: false,
      grants: 0,
      equity: 0,
      earnings: 0,
    };
  });
  const jitter = () => Math.round(random(s) * 44) - 22;
  const authored = region === valley;
  const placements = authored ? valleyTowns : layout;
  s.towns = placements.map((entry, i) => {
    const [x, y] = entry;
    const [name, product, input, population] = authored
      ? entry.slice(2)
      : [names[region].split(" ")[i], ...entry.slice(2)];
    return {
      name,
      x: x + (authored ? 0 : jitter()),
      y: y + (authored ? 0 : jitter()),
      product,
      input,
      elevation: authored
        ? terrainHeight(x, y)
        : ([385, 428][i] ??
          Math.round(100 + random(s) * (region === "Alpine" ? 950 : 500))),
      population: population ?? Math.round(12000 + random(s) * 40000),
      stock: input ? 0 : 90,
      supply: 0,
      owner: -1,
      level: 1,
      profit: 0,
      stations: Array(rivals + 1).fill(0),
      waiting: placements.map((_, j) =>
        i === j
          ? 0
          : authored
            ? i + j === 3 && i > 0
              ? 48
              : 24
            : Math.round(10 + random(s) * 40),
      ),
    };
  });
  s.reports.push(snapshot(s));
  return s;
}

export function snapshot(s) {
  const { cash, revenue, expenses } = s.companies[0];
  return { day: s.day, cash, revenue, expenses };
}

export function corridor(s, a, b) {
  const start = s.towns[a],
    end = s.towns[b];
  const km = Math.round(Math.hypot(end.x - start.x, end.y - start.y) * 0.31);
  const bank = ({ x, y }) =>
    x - 870 - 135 * Math.sin(y / 132) - 35 * Math.sin(y / 49);
  const bridge = bank(start) * bank(end) < 0;
  const rise = end.elevation - start.elevation;
  const tunnel = Math.abs(rise) > km * 6;
  const grade =
    Math.round((rise / (km * 10)) * (tunnel ? 0.65 : 1) * 100) / 100;
  return { a, b, km, grade, bridge, tunnel };
}
