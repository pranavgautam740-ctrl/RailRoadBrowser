import { inside } from "./track.js";
import { landHeight, tracksBetween, valleyWays, water } from "./valley.js";

// Original Alder Valley scenery. Height and track anchors come from the survey;
// crops, buildings, vegetation and rolling stock are illustrative artwork.
const reliefScale = 0.145;
export function project({ x, y, z }) {
  return { x, y: y - (z - water.surface) * reliefScale };
}
const ground = (x, y) => project({ x, y, z: landHeight(x, y) });
const pad = 310,
  width = 1600 + 2 * pad,
  height = 1000 + 2 * pad;
const blend = (a, b, t) => a + (b - a) * t;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

function pattern(rand) {
  const values = Float32Array.from({ length: 4096 }, () => rand());
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    const u = x - i,
      v = y - j;
    const k = (i & 63) + (j & 63) * 64;
    const m = ((i + 1) & 63) + (j & 63) * 64;
    return blend(
      blend(values[k], values[m], u),
      blend(values[(k + 64) & 4095], values[(m + 64) & 4095], u),
      v,
    );
  };
}

function terrain(noise) {
  const canvas = document.createElement("canvas");
  const step = 2;
  canvas.width = width / step;
  canvas.height = height / step;
  const c = canvas.getContext("2d");
  const image = c.createImageData(canvas.width, canvas.height);
  for (let col = 0; col < canvas.width; col++) {
    const x = col * step - pad;
    let row = 0;
    for (let y = -pad; row < canvas.height; y += step) {
      const z = landHeight(x, y);
      const end = Math.min(
        canvas.height,
        Math.ceil((y - (z - 160) * reliefScale + pad) / step) + 1,
      );
      if (row >= end) continue;
      // Smooth the lighting across terrain breaks while projecting the true elevations.
      const dx = (landHeight(x + 10, y) - landHeight(x - 10, y)) * 0.15;
      const dy = (landHeight(x, y + 10) - landHeight(x, y - 10)) * 0.15;
      const broad = noise(x / 130, y / 180);
      const fine = noise(x / 19, y / 13);
      const fleck = noise(x / 3.5 + 12, y / 3.5);
      const straw = broad * 28 + fine * 8 + fleck * 8;
      const shade = clamp(-dx * 1.95 - dy * 0.9, -28, 24);
      const strata = noise(x / 7.5 + y / 36 + fine * 0.62, y / 32);
      const rock = clamp(
        (z - 185) * 0.0036 +
          (Math.abs(dx) + Math.abs(dy)) * 0.012 -
          0.56 +
          strata * 0.72,
        0,
        0.86,
      );
      const r =
        blend(94 + straw * 1.48, 121 + strata * 43 + fleck * 12, rock) + shade;
      const g =
        blend(110 + straw * 1.04, 118 + strata * 36 + fleck * 15, rock) + shade;
      const b =
        blend(64 + straw * 0.72, 101 + strata * 32 + fleck * 12, rock) + shade;
      for (; row < end; row++) {
        const k = (row * canvas.width + col) * 4;
        image.data[k] = r;
        image.data[k + 1] = g;
        image.data[k + 2] = b;
        image.data[k + 3] = 255;
      }
    }
  }
  c.putImageData(image, 0, 0);
  return canvas;
}

function shape(c, points, paint) {
  c.beginPath();
  points.forEach(({ x, y }, i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (paint) {
    c.closePath();
    c.fillStyle = paint;
    c.fill();
  }
}
const poly = (c, paint, points) =>
  shape(
    c,
    points.map(([x, y]) => ({ x, y })),
    paint,
  );
function stroke(c, paint, width) {
  c.strokeStyle = paint;
  c.lineWidth = width;
  c.stroke();
}
function oval(c, paint, x, y, rx, ry) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  c.fillStyle = paint;
  c.fill();
}

const farms = [
  [90, 338, 97, 60, -14, 0],
  [107, 413, 81, 45, 18, 1],
  [107, 484, 115, 63, 25, 0],
  [234, 464, 63, 47, -14, 1],
  [226, 529, 93, 53, 22, 2],
  [381, 562, 100, 54, -15, 2],
  [397, 729, 145, 56, 12, 1],
  [537, 774, 108, 65, -20, 0],
  [703, 323, 104, 52, 10, 2],
  [771, 445, 61, 49, -10, 0],
  [976, 364, 108, 59, -17, 2],
  [1009, 456, 87, 47, 18, 1],
  [1145, 458, 125, 55, -19, 0],
  [1087, 540, 87, 70, 15, 2],
  [1279, 530, 112, 66, -18, 1],
  [1212, 781, 106, 65, -8, 2],
  [1404, 744, 116, 68, 24, 0],
  [1372, 352, 149, 74, 26, 1],
  [1047, 800, 88, 68, 19, 2],
  [932, 231, 103, 61, -23, 1],
];
function field(c, rand, [x, y, w, h, slant, crop]) {
  const points = [
    [x, y],
    [x + w, y - 9],
    [x + w + slant, y + h - 7],
    [x + slant, y + h],
  ];
  const border = points.map(([u, v]) => ground(u, v));
  c.save();
  shape(c, border, ["#bdaa70", "#8d9560", "#9c9264"][crop]);
  stroke(c, "#5f704b97", 2.5);
  c.clip();
  for (let i = 1; i < w; i += 4) {
    const u = i / w;
    const a = ground(x + i, y - u * 9);
    const b = ground(x + slant + i, y + h - u * 7);
    shape(c, [a, b]);
    stroke(c, crop === 0 ? "#e9c98c82" : "#d3c28a66", 1 + rand());
    shape(c, [
      { x: a.x + 1.6, y: a.y },
      { x: b.x + 1.6, y: b.y },
    ]);
    stroke(c, "#635e396b", 0.8);
  }
  c.restore();
  // A few short hedges anchor the parcel edges in the pasture.
  for (let i = 0; i < 6; i++) {
    const p = ground(x + 4 + i * 2.9, y - 1 - i * 0.2);
    oval(c, i % 2 ? "#66794e" : "#758352", p.x, p.y, 2.8, 1.5);
  }
}

function river(c, rand) {
  shape(c, water.polygon, "#476e6c");
  stroke(c, "#5d6140", 6);
  shape(c, water.polygon, "#4e8581");
  stroke(c, "#a9aa79", 2);
  c.save();
  c.clip();
  const channel = c.createLinearGradient(838, 0, 905, 0);
  channel.addColorStop(0, "#769489");
  channel.addColorStop(0.62, "#3b7776");
  channel.addColorStop(1, "#65a09a");
  c.fillStyle = channel;
  c.fillRect(825, -pad, 120, height);
  for (let i = 0; i < 790; i++) {
    const x = 827 + rand() * 111,
      y = -pad + rand() * height;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + 0.7, y + 7, x + 0.45, y + 6 + rand() * 14);
    stroke(c, i % 3 ? "#bbcec03d" : "#193c462c", i % 7 ? 0.7 : 1.6);
  }
  c.restore();
}

const roofs = [
  ["#a96f54", "#744c46"],
  ["#80897f", "#4d625c"],
  ["#c19065", "#885e4d"],
];
function house(c, { x, y, w, d, h, roof = 0, barn = false }) {
  const sx = d * 0.44,
    sy = -d * 0.63,
    a = -w / 2,
    b = w / 2;
  const eave = -h,
    ridge = eave - w * 0.28;
  const [sun, side] = roofs[roof];
  c.save();
  c.translate(x, y);
  poly(c, "#2637253e", [
    [a, 0],
    [b + sx, sy],
    [b + sx + h * 0.84, sy + h * 0.32],
    [b + h * 0.92, h * 0.32],
  ]);
  poly(c, barn ? "#836e60" : "#aaa184", [
    [b, 0],
    [b + sx, sy],
    [b + sx, sy + eave],
    [b, eave],
  ]);
  poly(c, barn ? "#af8469" : "#d7c5a0", [
    [a, 0],
    [a, eave],
    [0, ridge],
    [b, eave],
    [b, 0],
  ]);
  poly(c, sun, [
    [a - 1, eave],
    [0, ridge],
    [sx, ridge + sy],
    [a + sx - 1, eave + sy],
  ]);
  poly(c, side, [
    [0, ridge],
    [b + 1, eave],
    [b + sx + 1, eave + sy],
    [sx, ridge + sy],
  ]);
  shape(c, [
    { x: 0, y: ridge },
    { x: sx, y: ridge + sy },
  ]);
  stroke(c, "#dfb58d", 0.85);
  for (let p = 0.18; p < 1; p += 0.19) {
    shape(c, [
      { x: b * p, y: blend(ridge, eave, p) },
      { x: b * p + sx, y: blend(ridge, eave, p) + sy },
    ]);
    stroke(c, "#442f292d", 0.8);
  }
  c.fillStyle = "#464740";
  c.fillRect(-w * 0.11, -h * 0.46, w * 0.22, h * 0.46);
  c.fillStyle = "#615f52";
  for (const t of [-0.31, 0.24])
    c.fillRect(w * t, -h * 0.75, Math.max(1.5, w * 0.12), h * 0.23);
  c.fillRect(
    b + sx * 0.46,
    -h * 0.65 + sy * 0.46,
    Math.max(1.6, w * 0.1),
    h * 0.23,
  );
  c.restore();
}

const mill = { x: 798, y: 392 };
function millTower(c) {
  const { x, y } = mill;
  oval(c, "#35492f4a", x + 10, y + 2, 27, 9);
  poly(c, "#d5c4a1", [
    [x - 15, y],
    [x - 9, y - 40],
    [x + 8, y - 40],
    [x + 12, y],
    [x, y + 4],
  ]);
  poly(c, "#a39578", [
    [x, y + 4],
    [x + 2, y - 40],
    [x + 8, y - 40],
    [x + 12, y],
  ]);
  poly(c, "#636c60", [
    [x - 13, y - 37],
    [x - 1, y - 55],
    [x + 13, y - 37],
    [x + 2, y - 34],
  ]);
  poly(c, "#939385", [
    [x - 13, y - 37],
    [x - 1, y - 55],
    [x + 2, y - 34],
  ]);
  c.fillStyle = "#536054";
  c.fillRect(x - 5, y - 12, 6, 13);
  c.fillRect(x - 3, y - 24, 4, 4);
}
export function millSails(c, clock) {
  c.save();
  c.translate(mill.x - 3, mill.y - 33);
  c.rotate(0.52 + clock * 0.00026);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    c.fillStyle = "#564a3c";
    c.fillRect(-1, -28, 1.5, 29);
    c.fillRect(-1, -27, 7, 19);
    c.fillStyle = "#eee1bc";
    c.fillRect(0, -26, 5, 18);
    for (let j = -23; j < -9; j += 4) {
      c.fillStyle = "#a99b76";
      c.fillRect(0, j, 5, 0.6);
    }
  }
  oval(c, "#473e34", 0, 0, 2.5, 2.5);
  c.restore();
}

function tree(c, { x, y, h, pine, tone }) {
  oval(c, "#27392532", x + h * 0.33, y + h * 0.05, h * 0.53, h * 0.16);
  c.fillStyle = "#635a42";
  c.fillRect(x - 0.7, y - h * 0.5, 1.4, h * 0.52);
  if (pine) {
    for (let j = 0; j < 3; j++) {
      const base = y - h * (0.08 + j * 0.2),
        top = base - h * 0.52,
        w = h * (0.25 - j * 0.044);
      poly(c, "#365748", [
        [x - w, base],
        [x, top],
        [x + w, base],
        [x, base + h * 0.065],
      ]);
      poly(c, ["#6d8052", "#5d7854", "#71825c"][tone], [
        [x - w, base],
        [x, top],
        [x, base - h * 0.078],
      ]);
    }
  } else {
    const crown = ["#7f8c5b", "#8c9463", "#67835d"][tone];
    oval(c, "#4a654d", x + h * 0.04, y - h * 0.61, h * 0.29, h * 0.32);
    oval(c, "#5c7454", x + h * 0.22, y - h * 0.65, h * 0.17, h * 0.21);
    oval(c, crown, x - h * 0.15, y - h * 0.67, h * 0.22, h * 0.23);
    oval(c, crown, x + h * 0.014, y - h * 0.83, h * 0.19, h * 0.19);
    oval(c, "#a0a67354", x - h * 0.16, y - h * 0.75, h * 0.11, h * 0.12);
  }
}

function lanes(c) {
  const paths = [
    [
      [105, 406],
      [146, 415],
      [177, 421],
      [209, 432],
      [228, 430],
    ],
    [
      [156, 477],
      [186, 465],
      [198, 454],
      [200, 433],
    ],
    [
      [700, 382],
      [735, 394],
      [752, 428],
    ],
    [
      [741, 396],
      [781, 399],
      [813, 395],
    ],
    [
      [1074, 447],
      [1090, 426],
      [1102, 397],
      [1108, 379],
      [1177, 371],
    ],
    [
      [1108, 395],
      [1142, 390],
      [1182, 390],
      [1221, 411],
    ],
    [
      [361, 844],
      [386, 825],
      [416, 815],
      [425, 791],
    ],
    [
      [1310, 750],
      [1327, 724],
      [1360, 708],
      [1393, 689],
    ],
  ];
  c.lineCap = "round";
  c.lineJoin = "round";
  for (const path of paths) {
    shape(
      c,
      path.map(([x, y]) => ground(x, y)),
    );
    stroke(c, "#7d795a79", 4.6);
    stroke(c, "#b8a97d", 2.5);
  }
  c.lineCap = "butt";
}

function drawWays(c) {
  c.lineCap = "round";
  for (const { kind, track } of valleyWays) {
    shape(c, track.points.map(project));
    stroke(
      c,
      kind === "road" ? "#716e4e" : "#545241",
      kind === "road" ? 6 : 6.4,
    );
    stroke(
      c,
      kind === "road" ? "#b9ab83" : "#91846e",
      kind === "road" ? 3.8 : 4.2,
    );
    if (kind === "rail") {
      c.setLineDash([0.8, 2.3]);
      stroke(c, "#c4b094", 5);
      c.setLineDash([]);
      stroke(c, "#484940", 2);
    }
  }
  c.lineCap = "butt";
}

let cached;
export function valleyScenery(towns) {
  if (cached) return cached;
  const rand = random(37019),
    noise = pattern(rand);
  const canvas = document.createElement("canvas");
  const resolution = 1.6;
  canvas.width = width * resolution;
  canvas.height = height * resolution;
  const c = canvas.getContext("2d", { alpha: false });
  c.scale(resolution, resolution);
  c.drawImage(terrain(noise), 0, 0, width, height);
  c.translate(pad, pad);
  river(c, rand);
  farms.forEach((plot) => field(c, rand, plot));
  lanes(c);
  drawWays(c);

  const objects = [];
  const clear = new Set();
  const cell = (x, y) => Math.floor(x / 8) + 1024 * Math.floor(y / 8);
  for (const [a] of towns.entries()) {
    for (let b = a + 1; b < towns.length; b++) {
      for (const { geometry } of tracksBetween(a, b)) {
        for (const { x, y } of geometry.points) {
          for (let dy = -8; dy <= 8; dy += 8)
            for (let dx = -8; dx <= 8; dx += 8) clear.add(cell(x + dx, y + dy));
        }
      }
    }
  }
  const groves = [
    [95, 184, 133, 82],
    [250, 262, 109, 59],
    [492, 279, 153, 83],
    [529, 516, 155, 51],
    [353, 365, 36, 40],
    [627, 352, 48, 44],
    [668, 480, 52, 45],
    [63, 655, 125, 100],
    [277, 736, 85, 83],
    [602, 812, 152, 86],
    [755, 745, 50, 123],
    [826, 585, 20, 68],
    [918, 731, 22, 94],
    [1019, 123, 165, 91],
    [1214, 238, 169, 80],
    [1447, 231, 107, 165],
    [1092, 641, 103, 83],
    [1450, 603, 128, 69],
    [1454, 900, 144, 104],
    [590, 135, 188, 109],
    [430, 970, 194, 96],
  ];
  for (const [cx, cy, rx, ry] of groves) {
    for (let i = 0; i < (rx * ry) / 48; i++) {
      const angle = rand() * Math.PI * 2,
        radius = Math.sqrt(rand());
      const x = cx + Math.cos(angle) * rx * radius,
        y = cy + Math.sin(angle) * ry * radius;
      if (
        noise(x / 49, y / 41) < 0.21 ||
        clear.has(cell(x, y)) ||
        inside(x, y, water.polygon) ||
        towns.some((t) => Math.hypot(t.x - x, t.y - y) < 65) ||
        farms.some(
          ([fx, fy, w, h, s]) =>
            x > fx + Math.min(s, 0) - 5 &&
            x < fx + w + Math.max(s, 0) + 5 &&
            y > fy - 12 &&
            y < fy + h + 4,
        ) ||
        (Math.abs(x - 315) < 7 && y > 353 && y < 525) ||
        (Math.abs(x - 670) < 9 && y > 565 && y < 774)
      )
        continue;
      const p = ground(x, y),
        h = 6.5 + rand() ** 1.2 * 14,
        pine = landHeight(x, y) > 200 || rand() < 0.52;
      const tone = Math.floor(rand() * 3);
      objects.push({ y: p.y, paint: () => tree(c, { ...p, h, pine, tone }) });
    }
  }
  // Houses and working buildings are placed by hand; their ground anchors stay off the surveys.
  const sites = [
    [
      [-42, -11, 22, 24, 14, 0, 1],
      [-61, 5, 20, 15, 11, 1],
      [-34, 19, 14, 16, 9, 2],
      [-80, -22, 14, 16, 9, 0],
    ],
    [
      [8, -26, 29, 31, 23, 1],
      [28, -31, 18, 31, 15, 1],
      [-30, -17, 12, 18, 11, 0],
      [-17, -40, 16, 16, 11, 2],
    ],
    [
      [-31, -28, 17, 19, 14, 0],
      [-12, -37, 18, 15, 13, 1],
      [7, -26, 16, 17, 13, 0],
      [32, -35, 18, 22, 14, 1],
      [54, -39, 17, 18, 15, 0],
      [64, -20, 16, 15, 12, 2],
      [-15, -65, 15, 16, 10, 0],
      [-42, -48, 16, 15, 11, 1],
      [-37, 20, 13, 14, 10, 2],
      [-21, 18, 16, 17, 13, 0],
      [15, -57, 16, 21, 14, 2],
      [53, -11, 11, 16, 12, 0],
      [31, -58, 15, 16, 13, 0],
    ],
    [
      [-22, -22, 21, 26, 17, 1],
      [27, -15, 17, 21, 13, 1],
      [33, -36, 12, 16, 13, 0],
      [10, -41, 15, 18, 12, 2],
    ],
    [
      [19, -20, 18, 22, 12, 1],
      [-17, 17, 11, 14, 8, 0],
      [35, -43, 11, 14, 8, 2],
      [24, 10, 12, 14, 9, 0],
    ],
  ];
  sites.forEach((buildings, i) => {
    const town = towns[i];
    for (const [dx, dy, w, d, h, roof, barn] of buildings) {
      const p = ground(town.x + dx, town.y + dy);
      objects.push({
        y: p.y,
        paint: () => house(c, { ...p, w, d, h, roof, barn }),
      });
    }
  });
  objects.push({ y: mill.y, paint: () => millTower(c) });
  for (const { x, y } of towns) {
    poly(c, "#b7a8829e", [
      [x - 12, y - 3],
      [x + 11, y - 3],
      [x + 14, y + 3],
      [x - 10, y + 4],
    ]);
    for (const dx of [-8, 8]) {
      c.fillStyle = "#74664c";
      c.fillRect(x + dx, y - 4, 1.4, 4);
      c.fillStyle = "#e6d5ac";
      c.fillRect(x + dx, y - 4, 1.4, 1.8);
    }
  }
  for (const o of objects.sort((a, b) => a.y - b.y)) o.paint();
  cached = { canvas, pad, width, height };
  return cached;
}

export function waterLight(c, clock) {
  for (let i = 0; i < 31; i++) {
    const y = ((i * 91 + clock * 0.009) % 1400) - 150;
    const x = 864 + ((i * 13) % 16);
    if (!inside(x, y, water.polygon)) continue;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 0.7, y + 7 + (i % 8));
    stroke(c, "#cfdec44c", 0.8);
  }
}

export function platform(c, { x, y, angle }, platforms) {
  c.save();
  c.translate(x, y);
  // Keep the waiting side consistently on the near side of the track.
  const a = Math.cos(angle) < 0 ? angle + Math.PI : angle;
  c.rotate(a);
  const w = 21 + Math.min(3, platforms - 1) * 6;
  c.fillStyle = "#39483f66";
  c.fillRect(-w / 2 + 1, 4, w, 9);
  c.fillStyle = "#cabc96";
  c.fillRect(-w / 2, 3, w, 7);
  c.fillStyle = "#eee0b8";
  c.fillRect(-w / 2, 3, w, 1);
  c.fillStyle = "#9d8263";
  c.fillRect(-6, 7, 10, 5);
  poly(c, "#526654", [
    [-8, 8],
    [-6, 3],
    [5, 3],
    [7, 8],
  ]);
  poly(c, "#83947a", [
    [-8, 8],
    [-6, 3],
    [-2, 5],
    [0, 8],
  ]);
  c.restore();
}

const sprites = new Map();
function vehicle(kind) {
  if (sprites.has(kind)) return sprites.get(kind);
  const bitmap = document.createElement("canvas");
  bitmap.width = 108;
  bitmap.height = 72;
  const c = bitmap.getContext("2d");
  c.scale(4, 4);
  c.translate(13, 10);
  oval(c, "#27362a70", 1, 2, 12, 4.5);
  c.fillStyle = "#302f2a";
  c.fillRect(-11, 1, 23, 3);
  for (const x of [-10, 7]) {
    oval(c, "#272d2b", x, 4, 2, 1.8);
    oval(c, "#757069", x, 4, 0.8, 0.8);
  }
  if (kind === "steam") {
    c.fillStyle = "#513f36";
    c.fillRect(-10, 1, 22, 1.6);
    c.fillStyle = "#37453e";
    c.fillRect(-3, -5, 12, 5.5);
    oval(c, "#263730", 8.6, -2.3, 2.6, 2.9);
    c.fillStyle = "#839083";
    c.fillRect(-2, -5, 10, 1.1);
    c.fillStyle = "#566750";
    c.fillRect(-10, -7, 7, 8);
    c.fillStyle = "#c1b58c";
    c.fillRect(-6.4, -5.5, 2.3, 2.4);
    c.fillStyle = "#303d36";
    c.fillRect(-11.5, -8.3, 10, 2.1);
    c.fillStyle = "#755d48";
    c.fillRect(2, -6.6, 1.3, 4);
    c.fillRect(6.3, -8, 2.4, 5.3);
    c.fillStyle = "#2c322d";
    c.fillRect(5.8, -8.8, 3.4, 1.4);
    c.fillStyle = "#c8ac71";
    c.fillRect(10.6, -3, 1.3, 1.8);
    poly(c, "#47453d", [
      [9, 1],
      [11, 0.7],
      [13, 3],
      [8, 3],
    ]);
  } else if (kind === "diesel" || kind === "electric") {
    poly(c, "#465b53", [
      [-10, 2],
      [-10, -5],
      [-7, -7],
      [8, -7],
      [11, -3],
      [11, 2],
    ]);
    poly(c, "#778778", [
      [-10, -5],
      [-7, -7],
      [8, -7],
      [11, -3],
    ]);
    c.fillStyle = "#b6bda5";
    c.fillRect(7, -4, 3, 2);
    c.fillStyle = "#bb9c57";
    c.fillRect(-10, 0, 21, 1);
    if (kind === "electric") {
      poly(c, "#b8bbae", [
        [-3, -5],
        [0, -9],
        [2, -9],
        [4, -5],
        [1, -8],
      ]);
    }
  } else if (kind === "coach") {
    c.fillStyle = "#56644a";
    c.fillRect(-10, -5, 20, 7);
    poly(c, "#aaa493", [
      [-11, -5],
      [-8, -7],
      [9, -7],
      [11, -5],
    ]);
    for (let i = -8; i < 10; i += 3) {
      c.fillStyle = "#e2c99b";
      c.fillRect(i, -3.8, 1.75, 2.1);
    }
    c.fillStyle = "#a99262";
    c.fillRect(-10, 0, 20, 0.6);
  } else {
    c.fillStyle = kind === "grain" ? "#c5aa6e" : "#4c4a3c";
    c.fillRect(-9, -5, 18, 5);
    c.fillStyle = "#896d56";
    c.fillRect(-10, -1.6, 20, 3.6);
    c.fillRect(-10, -5, 1.3, 5);
    c.fillRect(8.7, -5, 1.3, 5);
    for (let x = -7; x < 8; x += 4) {
      c.fillStyle = "#574938";
      c.fillRect(x, -1.6, 0.7, 3.6);
    }
  }
  sprites.set(kind, bitmap);
  return bitmap;
}

export function drawValleyTrain(c, curve, train, position, dir, clock) {
  const steam = !train.engine;
  const wagon =
    train.cargo === "Passengers" ? "coach" : train.load ? "grain" : "wagon";
  for (let i = train.cars; i >= 0; i--) {
    const at = position - (i * 22 * dir) / curve.length;
    if (at < 0 || at > 1) continue;
    const { x, y, angle } = curve.point(at);
    c.save();
    c.translate(x, y);
    c.rotate(angle + (dir < 0 ? Math.PI : 0));
    const kind = i ? wagon : ["steam", "diesel", "electric"][train.engine];
    c.drawImage(vehicle(kind), -13, -10, 27, 18);
    if (!i && steam) {
      const angle = clock * 0.012;
      for (const wheel of [-5, 1, 6]) {
        oval(c, "#353930", wheel, 3.1, 2.15, 2.15);
        oval(c, "#a48b6d", wheel, 3.1, 1.2, 1.2);
        oval(
          c,
          "#dbbb84",
          wheel + Math.cos(angle) * 0.8,
          3.1 + Math.sin(angle) * 0.8,
          0.55,
          0.55,
        );
      }
      c.fillStyle = "#826e56";
      c.fillRect(-5.7, 3.1 + Math.sin(angle) * 0.8, 13, 0.7);
    }
    c.restore();
    if (!i && steam && train.speed > 0) {
      const a = angle + (dir < 0 ? Math.PI : 0);
      for (let p = 4; p >= 0; p--) {
        const age = (p + clock / 230) % 5;
        oval(
          c,
          `rgba(232,229,207,${0.57 - age * 0.105})`,
          x + Math.cos(a) * (7 - age * 2.6) + age * 1.4,
          y + Math.sin(a) * (7 - age * 2.6) - 8 - age * 3.4,
          1.8 + age * 1.0,
          1.65 + age * 0.85,
        );
      }
    }
  }
}
