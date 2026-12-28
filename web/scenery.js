import { terrainHeight, water, valleyWays } from "./valley.js";

// Original procedural scenery for Ironvale. Terrain is rasterised once, then
// villages, vegetation and other isometric objects are painted back to front.
const pad = 360,
  width = 1600 + pad * 2,
  height = 1000 + pad * 2;
const river = (y) => 870 + 135 * Math.sin(y / 132) + 35 * Math.sin(y / 49);
const clamp = (v) => Math.max(0, Math.min(1, v));

export function valleyScenery(s) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.translate(pad, pad);
  for (let y = -pad; y < 1000 + pad; y += 5) {
    for (let x = -pad; x < 1600 + pad; x += 5) {
      const z = terrainHeight(x, y);
      const relief = Math.floor(Math.max(0, z - 160) / 45);
      const light = (terrainHeight(x - 5, y - 5) - z) * 0.22;
      ctx.fillStyle =
        z < 160
          ? "#347880"
          : `hsl(${88 - relief * 3} 24% ${51 + relief * 2 + light}%)`;
      ctx.fillRect(x, y, 5, 5);
    }
  }
  const trace = (points) => {
    ctx.beginPath();
    points.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };
  trace(water.polygon);
  ctx.closePath();
  ctx.fillStyle = "#367c87";
  ctx.fill();
  ctx.strokeStyle = "#a7c4ab";
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const [x, y, w, h] of [
    [165, 414, 45, 52],
    [205, 459, 63, 38],
    [767, 396, 76, 43],
    [1128, 449, 74, 38],
    [397, 828, 84, 47],
  ]) {
    ctx.fillStyle = "#b9ac69";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#8c814d";
    ctx.lineWidth = 1.2;
    for (let row = 4; row < h; row += 6) {
      ctx.beginPath();
      ctx.moveTo(x + 3, y + row);
      ctx.lineTo(x + w - 3, y + row);
      ctx.stroke();
    }
  }
  for (const { kind, track } of valleyWays) {
    trace(track.points);
    ctx.strokeStyle = kind === "road" ? "#d7cba0" : "#534642";
    ctx.lineWidth = kind === "road" ? 4 : 6;
    ctx.stroke();
    if (kind === "rail") {
      ctx.setLineDash([2, 4]);
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#dbcfb2";
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  for (const [i, town] of s.towns.entries()) {
    const blocks =
      i === 2
        ? [
            [-28, -18],
            [14, -8],
            [6, 20],
            [28, 12],
          ]
        : [
            [-17, 10],
            [10, 12],
            [7, -6],
          ];
    for (const [dx, dy] of blocks) {
      const x = town.x + dx,
        y = town.y + dy;
      ctx.fillStyle = "#596651";
      ctx.fillRect(x + 4, y + 3, 20, 12);
      ctx.fillStyle = "#e1ce9e";
      ctx.fillRect(x, y, 18, 11);
      ctx.fillStyle = i === 1 ? "#79554f" : "#965d42";
      ctx.fillRect(x - 2, y - 4, 22, 8);
    }
  }
  return { canvas, pad, width, height };
}

function generator(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function noiseField(rand) {
  const map = Float32Array.from({ length: 65536 }, () => rand() - 0.5);
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    const u = x - i,
      v = y - j;
    const k = i + 256 * j;
    return (
      ((1 - u) * map[k & 65535] + u * map[(k + 1) & 65535]) * (1 - v) +
      ((1 - u) * map[(k + 256) & 65535] + u * map[(k + 257) & 65535]) * v
    );
  };
}

// Ridge locations in ground coordinates. Heights are projected toward the
// back of the map. The slope determines illumination and snow retention.
const ridges = [
  [-35, 172, 218, 162],
  [138, 125, 184, 132],
  [265, 50, 148, 77],
  [515, -34, 197, 122],
  [690, -17, 150, 96],
  [1130, 14, 184, 105],
  [1340, 30, 166, 86],
  [1520, 8, 188, 135],
  [1645, 287, 215, 175],
  [1505, 303, 144, 90],
  [1200, 364, 174, 131],
  [1060, 360, 130, 85],
  [1250, 307, 123, 79],
  [530, 376, 165, 118],
  [390, 341, 134, 80],
  [617, 312, 127, 76],
  [60, 533, 150, 86],
  [-34, 616, 160, 133],
  [1290, 690, 175, 125],
  [1198, 716, 120, 71],
  [1665, 728, 216, 142],
  [1545, 652, 132, 80],
  [530, 1035, 192, 106],
  [355, 995, 216, 152],
  [160, 1045, 215, 162],
  [670, 1140, 209, 135],
  [1165, 1078, 209, 151],
  [1330, 1065, 188, 155],
  [1500, 955, 154, 96],
];

function landscape(s, rand, noise) {
  const land = document.createElement("canvas");
  land.width = width;
  land.height = height;
  const ctx = land.getContext("2d");
  const image = ctx.createImageData(width, height);
  const pixels = image.data;
  const elevations = new Float32Array(width * height);
  const alpine = s.region === "Alpine";
  const deccan = s.region === "Deccan";
  const peakScale = alpine ? 1 : deccan ? 0.68 : 0.9;

  // Restrict the expensive crag noise to the slopes of the mountains.
  for (const [x, y, r, h] of ridges) {
    for (
      let j = Math.max(0, y + pad - r);
      j < Math.min(height, y + pad + r);
      j++
    ) {
      for (
        let i = Math.max(0, x + pad - r);
        i < Math.min(width, x + pad + r);
        i++
      ) {
        const dx = i - pad - x,
          dy = (j - pad - y) * 1.34;
        const a = 1 - Math.sqrt(dx * dx + dy * dy) / r;
        const k = j * width + i;
        if (a > 0) elevations[k] = Math.max(elevations[k], a * h * peakScale);
      }
    }
  }

  const slopeAbove = new Float32Array(width),
    lastY = new Int32Array(width);
  for (let y = -pad; y < 1000 + pad; y++) {
    let left = 0;
    const rx = river(y);
    const riverWidth = 23 + 6 * Math.sin(y / 87) + 6 * noise(y / 44, 10);
    for (let x = -pad; x < 1600 + pad; x++) {
      const i = x + pad,
        j = y + pad,
        k = j * width + i;
      const riverEdge =
        Math.abs(x - rx) - riverWidth + 6 * noise(x / 16, y / 16) + 2 * rand();
      const big = noise(x / 105, y / 84),
        mid = noise(x / 27, y / 19),
        grain = rand() - 0.5;
      let z = elevations[k] * clamp((riverEdge - 8) * 0.015);
      if (z > 0) {
        const detail = noise(x / 9, y / 7);
        const streaks = noise(x / 14 + y / 28, y / 59);
        z = Math.max(
          0,
          z +
            (big * 31 +
              mid * 14 +
              streaks * 20 +
              detail * 5 +
              noise(x / 3, y / 4) * 2) *
              clamp(z / 45),
        );
      }
      const dx = z - left,
        dy = z - slopeAbove[i];
      left = z;
      slopeAbove[i] = z;
      elevations[k] = z;
      const sun =
        (dx * 0.68 + dy * 0.21 + 0.98) /
        Math.sqrt(1 + 0.48 * (dx * dx + dy * dy));
      const tint = grain * 19 + big * 32 + mid * 12;
      const shade = tint + (sun - 0.98) * 69;
      let r = (alpine ? 164 : deccan ? 193 : 172) + shade,
        g = (deccan ? 179 : 192) + shade * 0.88,
        b = (deccan ? 102 : 113) + shade * 0.62;
      if (z > 0) {
        const stone = clamp((z + 24 * mid + 8 * grain - 17) / 33);
        const snow = deccan
          ? 0
          : clamp(
              (z +
                21 * mid +
                11 * grain -
                63 -
                (alpine ? 0 : 16) -
                Math.abs(dx) * 12) /
                19,
            );
        const light = 24 + sun * 65 + tint;
        r += (73 + light - r) * stone;
        g += (84 + light - g) * stone;
        b += (96 + light * 0.8 - b) * stone;
        r += (133 + light - r) * snow;
        g += (152 + light * 0.82 - g) * snow;
        b += (175 + light * 0.58 - b) * snow;
      }
      if (riverEdge < 8) {
        if (riverEdge > 2) {
          r = 116 + tint;
          g = 155 + tint;
          b = 91 + tint;
        } else if (riverEdge > 0) {
          r = 214 + tint;
          g = 202 + tint;
          b = 153 + tint;
        } else {
          const shallows = clamp(1 + riverEdge / 14);
          const ripple = noise(x / 3, y / 12) * 14 + grain * 6 + big * 12;
          r = 36 + shallows * 74 + ripple;
          g = 151 + shallows * 51 + ripple;
          b = 172 + shallows * 18 + ripple;
        }
      }
      const py = Math.max(0, Math.round(j - z * 0.7));
      const end = lastY[i];
      for (let h = py; h === py || h > end; h--) {
        const p = (h * width + i) * 4;
        pixels[p] = r;
        pixels[p + 1] = g;
        pixels[p + 2] = b;
        pixels[p + 3] = 255;
      }
      lastY[i] = py;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { land, elevations };
}

export function scenery(s) {
  const rand = generator(s.seed),
    noise = noiseField(rand);
  const { land, elevations } = landscape(s, rand, noise);
  const canvas = document.createElement("canvas");
  const scale = 1.5;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const c = canvas.getContext("2d");
  c.scale(scale, scale);
  c.drawImage(land, 0, 0);
  c.translate(pad, pad);
  const choose = (items) => items[Math.floor(rand() * items.length)];
  const elevation = (x, y) =>
    elevations[(Math.round(y) + pad) * width + Math.round(x) + pad] || 0;
  function poly(color, ...p) {
    c.beginPath();
    c.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function oval(color, x, y, a, b) {
    c.beginPath();
    c.ellipse(x, y, a, b, 0, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  function line(color, w, x, y, X, Y) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke();
  }
  function tree(x, y, h) {
    const d = h * 0.23;
    poly(
      "rgba(34,52,33,.29)",
      x - d,
      y,
      x + d,
      y - d,
      x + h * 0.82,
      y + h * 0.22,
      x + d,
      y + d,
    );
    c.fillStyle = "#61492e";
    c.fillRect(x - 1, y - h * 0.48, 2, h * 0.52);
    if (rand() < (s.region === "Deccan" ? 0.82 : 0.24)) {
      const sun = choose([
        "#9fb84c",
        "#7fab47",
        "#a6b653",
        "#cfac51",
        "#9fbc64",
      ]);
      oval("#375d39", x, y - h * 0.52, h * 0.35, h * 0.39);
      oval("#5b863a", x - h * 0.04, y - h * 0.62, h * 0.3, h * 0.34);
      oval(sun, x - h * 0.13, y - h * 0.72, h * 0.2, h * 0.22);
    } else {
      const dark = choose(["#1e5146", "#285544", "#315b3f", "#294c44"]);
      const light = choose(["#50915b", "#51864d", "#6d9c55", "#428064"]);
      for (let i = 0; i < 3; i++) {
        const w = d * (1.15 - i * 0.21),
          bottom = y - h * (0.14 + i * 0.2),
          top = bottom - h * (0.56 - i * 0.052);
        poly(dark, x - w, bottom, x, top, x + w, bottom, x, bottom + h * 0.08);
        poly(
          light,
          x - w,
          bottom,
          x,
          top,
          x - 0.15 * w,
          bottom - h * 0.045,
          x - 0.5 * w,
          bottom - h * 0.08,
        );
      }
    }
  }

  function house(x, y, w, d, h, roof) {
    // Front gable faces the sun. Ground dimensions use a 2:1 projection.
    const t = y - h;
    poly(
      "#27392f54",
      x - w,
      y - w * 0.5,
      x + d,
      y - d * 0.5,
      x + d + h * 0.7,
      y - d * 0.5 + h * 0.27,
      x + h * 0.7,
      y + h * 0.27,
    );
    poly("#b5a080", x, y, x + d, y - d * 0.5, x + d, t - d * 0.5, x, t);
    poly(
      "#ffe7b6",
      x,
      y,
      x - w,
      y - w * 0.5,
      x - w,
      t - w * 0.5,
      x - w * 0.5,
      t - w * 0.96,
      x,
      t,
    );
    poly(
      "#573e32",
      x - w - 1,
      t - w * 0.5 + 1,
      x - w * 0.5,
      t - w * 0.89,
      x + 1,
      t + 1,
      x + d + 1,
      t - d * 0.5 + 1,
      x + d - w * 0.5,
      t - d * 0.5 - w,
    );
    poly(
      "#f4b076",
      x - w - 1,
      t - w * 0.5 - 1,
      x - w * 0.5,
      t - w,
      x + d - w * 0.5,
      t - w - d * 0.5,
      x + d - w,
      t - w * 0.5 - d * 0.5,
    );
    poly(
      roof,
      x - 1,
      t,
      x - w * 0.5,
      t - w,
      x + d - w * 0.5,
      t - w - d * 0.5,
      x + d + 1,
      t - d * 0.5,
    );
    line("#ffda93", 1, x - w * 0.5, t - w, x + d - w * 0.5, t - w - d * 0.5);
    c.fillStyle = "#413d37";
    c.fillRect(x - w * 0.6, y - w * 0.26 - 5, 2.8, 5);
    for (let j = 5; j < h; j += 5) {
      for (let i = 2; i < d - 1; i += 4)
        c.fillRect(x + i - 1, y - j - i * 0.5, 1.9, 2.8);
      if (j >= 9)
        for (let i = 2; i < w - 1; i += 4)
          c.fillRect(x - i - 1, y - j - i * 0.5, 1.9, 2.8);
    }
    if (rand() > 0.6) {
      c.fillStyle = "#703e30";
      c.fillRect(x + d * 0.54, t - d * 0.27 - w * 0.9, 2, 5);
    }
  }

  function landmark(product) {
    const dark = "#43372f",
      cream = "#fff1c4";
    if (product === "Flour" || product === "Grain") {
      // Tapered stone mill and four canvas sails.
      const x = product === "Flour" ? -14 : -20;
      c.translate(x, 0);
      poly(cream, -14, 0, -8, -37, 8, -37, 14, 0, 0, 4);
      poly("#b6966a", 0, 4, 1, -37, 8, -37, 14, 0);
      poly("#5c3840", -12, -34, 0, -49, 12, -34, 0, -31);
      poly("#bc5030", -12, -34, 0, -49, 0, -31);
      c.fillStyle = dark;
      c.fillRect(-4, -8, 5, 11);
      c.translate(-3, -28);
      c.rotate(0.64);
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        line(dark, 2, 0, 0, 0, -27);
        c.fillStyle = dark;
        c.fillRect(0, -27, 7, 19);
        c.fillStyle = cream;
        c.fillRect(1, -26, 5, 17);
        for (let j = -22; j <= -12; j += 5) line("#bba374", 1, 1, j, 6, j);
      }
      oval(dark, 0, 0, 3, 3);
    } else if (product === "Ore") {
      // Mine headframe, winding wheel and ore pile.
      for (const side of [-1, 1]) {
        line(dark, 4, side * 16, 0, side * 5, -48);
        line("#ac7845", 2, side * 15, 0, side * 4, -48);
        line(dark, 3, side * 12, -12, -side * 7, -35);
      }
      line("#263c44", 5, -12, -39, 12, -39);
      oval(dark, 0, -45, 8, 8);
      oval("#dca75b", 0, -45, 5, 5);
      line(dark, 2, -6, -45, 6, -45);
      line(dark, 2, 0, -51, 0, -39);
      poly("#54555b", 10, 1, 24, -15, 39, -2, 19, 6);
      poly("#858183", 10, 1, 24, -15, 19, 6);
    } else if (product === "Logs") {
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 5 - j; i++) {
          const x = -22 + 7 * i + 4 * j,
            y = -j * 6 + 4;
          line("#6a3824", 7, x, y, x + 17, y - 9);
          line("#b2743e", 2, x, y - 2, x + 17, y - 11);
          oval("#fdd48c", x, y, 3, 3);
          oval("#a46c36", x, y, 1, 1);
        }
    } else {
      const count = product === "Steel" ? 3 : product === "Tools" ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const x = 12 - 12 * i,
          y = -57 + i * 6;
        line("#883f32", 8, x, y, x, -11);
        line("#da8251", 3, x - 2, y, x - 2, -11);
        for (let j = 5; j <= 13; j += 8)
          line(cream, 4, x - 4, y + j, x + 4, y + j);
        oval(dark, x, y, 5, 2);
      }
    }
  }

  function village(t) {
    const x = t.x,
      y = t.y;
    const roofs = [
      "#a7472c",
      "#be532b",
      "#d96737",
      "#9f3322",
      "#814133",
      "#4a5960",
    ];
    c.save();
    c.translate(x, y);
    c.scale(1, 0.5);
    c.rotate(Math.PI * 0.25);
    for (let i = -1; i <= 1; i++) {
      line("#d1b98b", 6, 36 * i, -57, 36 * i, 57);
      line("#dfc698", 6, -57, 36 * i, 57, 36 * i);
    }
    c.restore();
    const buildings = [];
    for (let i = -2; i < 2; i++)
      for (let j = -2; j < 2; j++) {
        const X = x + (i - j) * 24,
          Y = y + (i + j + 1) * 12;
        if (Math.abs(X - river(Y)) < 37) continue;
        if (
          Math.abs(X - x) > 65 ||
          Math.abs(Y - y) > 32 ||
          rand() < (t.population > 29500 ? 0.11 : 0.32)
        ) {
          buildings.push([X, Y, 0]);
        } else {
          buildings.push([X - 5, Y, 1]);
          if (rand() > 0.21) buildings.push([X + 8, Y + 7, 1]);
        }
      }
    buildings.push([x, y + 15, 2]);
    for (const [a, b, type] of buildings.sort((p, q) => p[1] - q[1])) {
      if (!type) tree(a, b, 16 + rand() * 11);
      if (type === 1)
        house(
          a,
          b,
          8 + rand() * 6,
          10 + rand() * 5,
          7 + rand() * (t.population > 29500 ? 11 : 5),
          choose(roofs),
        );
      if (type === 2) {
        const roof = {
          Steel: "#485661",
          Ore: "#756351",
          Logs: "#527061",
          Tools: "#686a71",
          Paper: "#486673",
        };
        house(a, b, 18, 28, 17, roof[t.product] ?? "#9f3f2e");
        if (!["Books", "Bread"].includes(t.product)) {
          c.save();
          c.translate(a, b);
          landmark(t.product);
          c.restore();
        } else {
          const bx = a - 8,
            by = b - 32;
          house(bx, b, 11, 11, 32, "#5a6575");
          poly(
            "#354353",
            bx - 12,
            by - 5,
            bx,
            by - 31,
            bx + 12,
            by - 5,
            bx,
            by + 1,
          );
          poly("#647c84", bx - 12, by - 5, bx, by - 31, bx, by + 1);
          oval("#fff3cc", bx - 5, by + 4, 2.5, 2.5);
          oval("#dda33a", bx, by - 31, 1.7, 1.7);
        }
      }
    }
  }

  function fields(x, y) {
    const angle = choose([0.39, -0.52, 0.72, -0.77]);
    c.save();
    c.translate(x, y);
    c.scale(1, 0.58);
    c.rotate(angle);
    const cols = [
      "#ccbd68",
      "#c8b359",
      "#dca74d",
      "#c6cf74",
      "#9fb84e",
      "#9fab57",
      "#e4c064",
      "#b2be73",
      "#c59353",
    ];
    for (let i = -2; i < 2; i++)
      for (let j = -2; j < 2; j++) {
        const a = 72 * i,
          b = 56 * j;
        if (rand() < 0.17) continue;
        const X = x + Math.cos(angle) * (a + 36) - Math.sin(angle) * (b + 28);
        const Y =
          y + 0.58 * (Math.sin(angle) * (a + 36) + Math.cos(angle) * (b + 28));
        if (
          Math.abs(X - river(Y)) < 98 ||
          elevation(X, Y) > 3 ||
          elevation(X, Y + 40) > 14
        )
          continue;
        c.fillStyle = choose(cols);
        c.fillRect(a, b, 70, 54);
        const across = rand() > 0.5;
        for (let k = 0; k < (across ? 54 : 70); k += 4) {
          c.fillStyle = k % 8 === 0 ? "#62461625" : "#fff0a740";
          if (across) c.fillRect(a, b + k, 70, 2);
          else c.fillRect(a + k, b, 2, 54);
        }
        line("#f6dc9e", 1.5, a, b, a + 70, b);
        line("#748e45", 2, a, b, a, b + 54);
      }
    c.restore();
  }

  for (let i = 0; i < 72000; i++) {
    const x = rand() * width - pad,
      y = rand() * height - pad;
    if (Math.abs(x - river(y)) < 18) {
      if (i % 6 === 0) line("#c9fbf57d", 1, x, y, x + 2, y + 5);
    } else if (!elevation(x, y) && Math.abs(x - river(y)) > 41) {
      oval(
        i % 2 ? "#fdfab047" : "#53652522",
        x,
        y,
        1 + rand() * 3,
        0.5 + rand(),
      );
    }
  }
  for (const [x, y] of [
    [215, 401],
    [410, 548],
    [659, 472],
    [282, 825],
    [1522, 490],
    [1370, 537],
    [1464, 834],
    [1024, 634],
    [510, 642],
    [787, 214],
    [1334, 202],
    [450, 96],
    [180, 160],
    [640, 942],
    [1050, 941],
  ])
    fields(x, y);
  for (const a of s.towns) {
    for (const b of s.towns) {
      if (
        a.x >= b.x ||
        Math.hypot(a.x - b.x, a.y - b.y) > 350 ||
        (a.x - river(a.y)) * (b.x - river(b.y)) < 0
      )
        continue;
      const x1 = a.x + (b.x - a.x) * 0.35 + rand() * 95 - 55,
        y1 = a.y + (b.y - a.y) * 0.35 + rand() * 130 - 52;
      const x2 = b.x - (b.x - a.x) * 0.25 + rand() * 80 - 40,
        y2 = b.y - (b.y - a.y) * 0.25 + rand() * 120 - 60;
      c.beginPath();
      c.moveTo(a.x, a.y);
      for (let j = 1; j <= 70; j++) {
        const t = j / 70,
          u = 1 - t;
        const x =
          a.x * u ** 3 + 3 * x1 * u * u * t + 3 * x2 * u * t * t + b.x * t ** 3;
        const y =
          a.y * u ** 3 + 3 * y1 * u * u * t + 3 * y2 * u * t * t + b.y * t ** 3;
        if (
          elevation(x, y) > 7 ||
          elevation(x, y + 42) > 25 ||
          elevation(x, y + 76) > 42 ||
          Math.abs(x - river(y)) < 32
        )
          c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.strokeStyle = "#8d773b6b";
      c.lineWidth = 4;
      c.stroke();
      c.strokeStyle = "#ead69c";
      c.lineWidth = 2.5;
      c.stroke();
    }
  }
  const objects = s.towns.map((t) => ({ y: t.y + 13, t }));
  for (let i = 0; i < 54000; i++) {
    const x = rand() * width - pad,
      y = rand() * height - pad;
    const z = elevation(x, y);
    if (
      z > 47 ||
      Math.abs(x - river(y)) < 33 ||
      s.towns.some((t) => Math.abs(x - t.x) < 73 && Math.abs(y - t.y) < 34)
    )
      continue;
    const grove = noise(x / 114, y / 89) + noise(x / 35, y / 30) * 0.61;
    if (grove > 0.19 - z * 0.009 || rand() < 0.044)
      objects.push({ x, y: y - z * 0.7, h: 9 + rand() * 16 });
  }
  for (const o of objects.sort((a, b) => a.y - b.y)) {
    if (o.t) village(o.t);
    else tree(o.x, o.y, o.h);
  }
  return { canvas, pad, width, height };
}
