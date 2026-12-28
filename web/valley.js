import { centerline, compileTrack, crossings, inside } from "./track.js";

// Revisioned authored coordinates. Keep this catalog stable for version 3 saves.
export const valley = "Alder Valley";
export const valleyTowns = [
  [230, 430, "Bracken Farm", "Grain", "", 14000],
  [750, 430, "Alder Mill", "Flour", "Grain", 26000],
  [1120, 410, "Ferry Market", "Bread", "Flour", 46000],
  [1330, 720, "Slate End", "Tools", "Steel", 33000],
  [380, 825, "Rowan Halt", "Logs", "", 19000],
];
const west = [
  [855, -360],
  [840, 220],
  [850, 440],
  [860, 650],
  [850, 870],
  [888, 1360],
];
const east = [
  [895, -360],
  [880, 220],
  [892, 440],
  [895, 650],
  [885, 870],
  [928, 1360],
];
export const water = {
  polygon: [...west, ...east.toReversed()].map(([x, y]) => ({ x, y })),
  surface: 160,
};
export function landHeight(x, y) {
  return (
    160 +
    Math.max(
      0,
      Math.min(
        340,
        (x - 365) * 4.64,
        (645 - x) * 4.64,
        (y - 320) * 3.2,
        (545 - y) * 3.2,
      ),
    )
  );
}
export function terrainHeight(x, y) {
  return inside(x, y, water.polygon) ? 154 : landHeight(x, y);
}
const way = (kind, points) => ({
  kind,
  track: compileTrack(centerline(points, landHeight)),
});
export const valleyWays = [
  way("road", [
    [315, 365],
    [315, 515],
  ]),
  way("rail", [
    [670, 570],
    [670, 765],
  ]),
];

function deck(x, left, right, height, ramp) {
  return Math.max(
    0,
    Math.min(
      height,
      ((x - left + ramp) * height) / ramp,
      ((right + ramp - x) * height) / ramp,
    ),
  );
}
const riverDeck = (x) => deck(x, 835, 905, 5, 27);
const plans = [
  ["pass", "Ridge pass", 0, 1, [], landHeight],
  [
    "river",
    "River bypass",
    0,
    1,
    [
      [275, 610],
      [475, 677],
      [901, 677],
      [960, 596],
      [910, 520],
      [756, 505],
    ],
    (x, y) =>
      landHeight(x, y) + Math.max(riverDeck(x), deck(x, 657, 683, 8, 30)),
  ],
  [
    "market",
    "Market bridge",
    1,
    2,
    [],
    (x, y) => landHeight(x, y) + riverDeck(x),
  ],
  ["slate", "Slate branch", 2, 3, [[1225, 532]], landHeight],
  [
    "rowan",
    "Rowan branch",
    0,
    4,
    [
      [145, 570],
      [172, 763],
    ],
    landHeight,
  ],
];
const alignments = plans.map(([id, name, a, b, via, height]) => {
  const ends = [a, b].map((i) => valleyTowns[i].slice(0, 2));
  const geometry = compileTrack(
    centerline([ends[0], ...via, ends[1]], height),
    [water],
    valleyWays,
  );
  const bridgeMeters = geometry.water.reduce(
    (n, span) => n + span.end - span.start,
    0,
  );
  const structureCost =
    geometry.water.length * 4200 +
    bridgeMeters * 2.1 +
    geometry.junctions.reduce(
      (n, j) =>
        n +
        (j.type === "over"
          ? 9500 + 12.5 * (j.end - j.start)
          : j.type === "level"
            ? 1600
            : 0),
      0,
    );
  return { id, name, a, b, geometry, structureCost, conflicts: new Set([id]) };
});
for (const [i, a] of alignments.entries()) {
  for (const b of alignments.slice(i + 1)) {
    if (
      crossings(a.geometry, b.geometry).some(
        (hit) =>
          Math.min(
            hit.distance,
            a.geometry.length - hit.distance,
            hit.otherDistance,
            b.geometry.length - hit.otherDistance,
          ) > 0.001 && Math.abs(hit.clearance) < 6,
      )
    ) {
      a.conflicts.add(b.id);
      b.conflicts.add(a.id);
    }
  }
}
const catalog = new Map(alignments.map((a) => [a.id, a]));
export const valleyTrack = (id) => catalog.get(id);
export const tracksBetween = (a, b) =>
  alignments.filter(
    (t) => (t.a === a && t.b === b) || (t.b === a && t.a === b),
  );
