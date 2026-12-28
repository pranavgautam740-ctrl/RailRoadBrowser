import { newGame, step, command, forecast, quote } from "./sim.js";
import {
  alignmentChoices,
  lineBetween,
  path,
  itinerary,
} from "./operations.js";
import { valley } from "./valley.js";
import { createMap } from "./map.js";
import * as db from "./storage.js";
import {
  esc,
  icon,
  btn,
  glyph,
  heading,
  primary,
  secondary,
  note,
  money,
  date,
  companyLines,
  fleet,
  select,
  townName,
} from "./ui.js";
import {
  panel,
  builder,
  order,
  survey,
  orderInfo,
  trainReport,
  accounts,
} from "./panels.js";
import { newWorld, menu, saves, guide } from "./dialogs.js";

const $ = (q) => document.querySelector(q);
const aside = $("aside"),
  modal = $("dialog");
const value = (id) => $("#" + id).value;
const num = (id) => $("#" + id).valueAsNumber;

const fields = (...ids) =>
  Object.fromEntries(
    ids.map((id) => {
      const el = $("#" + id);
      if (el.type === "number" && (!el.checkValidity() || !el.value))
        throw Error("Check " + el.parentNode.textContent.trim() + " limits.");
      return [
        id,
        el.type === "checkbox"
          ? el.checked
          : el.type === "number"
            ? num(id)
            : el.value,
      ];
    }),
  );
let s = newGame({ region: valley }),
  screen = "",
  id = null,
  a = -1,
  b = -1,
  speed = 0,
  lastSpeed = 1;
let overlay = "Terrain",
  follow = null,
  cinematic = false,
  quality = "High",
  audio = false,
  sound;
let undo = null,
  redo = null,
  dirty = false,
  tips = true,
  lastTime = 0,
  acc = 0,
  toastTimeout,
  slots = [];
let initialized = false,
  saveTimer;
const map = createMap(
  $("canvas"),
  (i) => {
    if (screen === "build" && a >= 0 && b < 0 && i !== a) open("survey", a, i);
    else if (screen === "build") open("build", i);
    else open("town", i);
  },
  (i, j) => open("survey", i, j),
);
function message(text) {
  const output = modal.open ? $("#alert") : $("#toast");
  $("#toast").textContent = "";
  output.textContent = text;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    output.textContent = "";
  }, 3600);
}
function chime() {
  if (!audio || !window.AudioContext) return;
  sound ??= new AudioContext();
  const osc = sound.createOscillator(),
    gain = sound.createGain();
  osc.frequency.value = 680;
  gain.gain.value = 0.05;
  gain.gain.exponentialRampToValueAtTime(0.0001, sound.currentTime + 0.09);
  osc.connect(gain).connect(sound.destination);
  osc.start();
  osc.stop(sound.currentTime + 0.1);
}
function pace(n) {
  speed = n;
  if (n) {
    if (
      s.version === 3 &&
      $("#toast").textContent === "Train ready · Press Play to depart"
    )
      $("#toast").textContent = "";
    if (undo && screen === "line")
      aside.querySelector("[data-do=undo]")?.remove();
    lastSpeed = n;
    undo = redo = null;
    if (
      [
        "finance",
        "firms",
        "order",
        "build",
        "town",
        "towns",
        "settings",
      ].includes(screen)
    )
      close();
  }
  acc = 0;
  $("#pace").innerHTML =
    glyph("toggle", n ? "pause" : "play", n ? "Pause" : "Play", !n) +
    [1, 2, 4]
      .map((k) =>
        btn(
          "speed " + k,
          k + "×",
          speed === k ? "active" : "",
          "Speed " + k + "×",
        ),
      )
      .join("");
}
const tabs = [
  ["build", "track", "Build track"],
  ["lines", "route", "Lines"],
  ["fleet", "train", "Trains"],
  ["towns", "mill", "Industry"],
  ["finance", "bank", "Finance"],
  ["firms", "firms", "Companies"],
];
function toolbar() {
  const isValley = s.version === 3;
  document.body.classList.toggle("valley", isValley);
  $("nav").innerHTML = tabs
    .map(([name, svg, text]) => {
      const active = screen === name;
      if (!isValley) return btn(name, icon(svg) + text, active ? "active" : "");
      if (name === "build") {
        const opening =
          !companyLines(s).length && alignmentChoices(s, 0, 1).length;
        return btn(
          active ? "close" : opening ? "survey 0 1" : "build",
          icon(svg) + (active ? "Exit survey" : "Survey track"),
          "survey-tool" + (active ? " active" : ""),
          active ? "Exit survey" : "Survey track",
        );
      }
      return btn(
        name,
        icon(svg) + '<span class="nav-label">' + text + "</span>",
        active ? "active" : "",
        text,
      );
    })
    .join("");
  $("#menu").innerHTML =
    glyph("saves", "save", "Save & load") + glyph("menu", "menu", "Game menu");
  $("#tools").innerHTML =
    glyph("layers", "layers", "Map layers", overlay !== "Terrain") +
    glyph("home", "home", "Reset view") +
    glyph("in", "plus", "Zoom in") +
    glyph("out", "minus", "Zoom out");
  $("#region").innerHTML =
    icon("mountain") +
    {
      Alpine: "Alpine Valley",
      Deccan: "Deccan Plains",
      Frontier: "Frontier Range",
      [valley]: valley,
    }[s.region];
}
const challenges = {
  Breadbasket: [
    "Build a food chain. Operate a grain farm, mill and bakery with positive lifetime profits.",
    "Deccan",
    1880,
  ],
  Continental: [
    "Link ten towns by rail and run at least four trains.",
    "Frontier",
    1940,
  ],
  Independent: [
    "Earn $1 million in net profit without outstanding debt or issued shares.",
    "Alpine",
    1900,
  ],
};
function challenge(lines, trains) {
  const c = s.companies[0];
  let progress, done;
  if (s.scenario === "Breadbasket") {
    const sites = ["Grain", "Flour", "Bread"].filter((item) =>
      s.towns.some((t) => t.product === item && t.owner === 0 && t.profit > 0),
    );
    progress = sites.length + " / 3 profitable sectors";
    done = sites.length === 3;
  } else if (s.scenario === "Continental") {
    const connected = new Set();
    for (const l of lines) connected.add(l.a).add(l.b);
    const largest = Math.max(
      0,
      ...[...connected].map(
        (i) =>
          [...connected].filter((j) => i === j || path(s, i, j).length).length,
      ),
    );
    progress = largest + " connected · " + trains.length + " trains";
    done = largest >= 10 && trains.length >= 4;
  } else {
    progress =
      money(c.revenue - c.expenses) +
      " net · " +
      money(c.debt) +
      " debt · " +
      c.issued * 10 +
      "% issued";
    done = c.revenue - c.expenses >= 1e6 && !c.debt && !c.issued;
  }
  return (
    '<div class="spread"><span class="kicker">' +
    icon(done ? "check" : "flag") +
    (done ? "Goal met" : "Optional challenge") +
    "</span>" +
    glyph("dismiss", "close", "Hide goal") +
    "</div><h2>" +
    s.scenario +
    "</h2><p>" +
    challenges[s.scenario][0] +
    "</p><b>" +
    progress +
    "</b>"
  );
}
function objective() {
  const lines = companyLines(s),
    trains = fleet(s);
  if (screen || cinematic) return "";
  if (follow != null) return secondary("home", "Stop following");
  if (s.companies[0].failed)
    return primary("finance", "Receivership · Review finances");
  if (redo) return secondary("redo", "Redo construction");
  if (tips && s.scenario !== "Sandbox" && !undo)
    return challenge(lines, trains);
  if (!tips || trains.some((t) => t.revenue))
    return undo ? secondary("undo", "Undo construction") : "";
  if (s.version === 3) {
    if (!lines.length) return "";
    if (!trains.length) return secondary("order", "Choose train");
    return speed ? "" : secondary("toggle", "Start service");
  }
  const [title, text, action, label] = trains.length
    ? [
        "First departure",
        speed
          ? "Watch the train deliver its first load."
          : "Start the clock to send your train out on the line.",
        speed ? "fleet" : "toggle",
        speed ? "View trains" : "Start service",
      ]
    : lines.length
      ? [
          "Buy your first train",
          "Choose an engine and cars for your new line.",
          "order",
          "Choose train",
        ]
      : [
          "Your first railway",
          "Connect " +
            townName(s, 0) +
            " to " +
            townName(s, 1) +
            " to deliver grain to the flour mill.",
          "survey 0 1",
          "Plan this route",
        ];
  return (
    '<div class="spread"><span class="kicker">' +
    icon("flag") +
    " Getting started</span>" +
    glyph("dismiss", "close", "Dismiss guide") +
    "</div><h2>" +
    title +
    "</h2><p>" +
    text +
    "</p>" +
    btn(action, label + icon("arrow"), "link") +
    (undo ? secondary("undo", "Undo construction") : "")
  );
}
const previous = new WeakMap();
function update(el, html) {
  if (previous.get(el) !== html) {
    el.innerHTML = html;
    previous.set(el, html);
  }
}
function hud() {
  const c = s.companies[0],
    total = c.revenue - c.expenses;
  const stat = (target, svg, label, text, cls = "") =>
    btn(
      target,
      icon(svg) + "<span><small>" + label + "</small>" + text + "</span>",
      "stat " + cls,
    );
  update(
    $("#stats"),
    stat(
      "finance",
      "wallet",
      "Cash",
      s.difficulty === "Creative" ? "Unlimited" : money(c.cash),
      c.cash < 0 ? "loss" : "",
    ) +
      stat(
        "finance",
        "chart",
        "Net profit",
        money(total),
        total < 0 ? "loss" : "",
      ) +
      stat("fleet", "train", "Trains", fleet(s).length),
  );
  update($("#date"), icon("calendar") + date(s));
  update($("#objective"), objective());
  if (screen === "train") {
    const t = s.trains.find((t) => t.id === id);
    if (t) $("#live").innerHTML = trainReport(s, t);
  }
  if (screen === "finance") $("#live").innerHTML = accounts(s);
  if (
    ["fleet", "lines", "events", "line"].includes(screen) &&
    (!speed || s.day % 5 === 0) &&
    s.day !== Number(aside.dataset.day)
  ) {
    const [title, content] = panel(s, screen, id);
    const scroll = aside.scrollTop;
    aside.innerHTML = heading(title) + content;
    aside.scrollTop = scroll;
    aside.dataset.day = s.day;
  }
}
function close() {
  if (modal.open) {
    modal.close();
    return;
  }
  screen = "";
  id = null;
  a = b = -1;
  aside.hidden = true;
  aside.innerHTML = "";
  toolbar();
  hud();
}
function dialog(title, body) {
  pace(0);
  close();
  modal.innerHTML =
    heading(title) + '<div id="alert" role="alert"></div>' + body;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function open(name, i, j) {
  if (modal.open) modal.close();
  follow = null;
  cinematic = false;
  if (
    [
      "survey",
      "build",
      "order",
      "towns",
      "town",
      "finance",
      "firms",
      "settings",
    ].includes(name) &&
    speed
  ) {
    pace(0);
    message("Paused for planning · Play to resume");
  }
  let view;
  if (name === "survey" || name === "build") {
    a = i ?? -1;
    b = j ?? -1;
    name = "build";
    view = builder(s, a, b);
  } else if (name === "order") {
    const line = companyLines(s)[0];
    if (!line) return open("build");
    a = i ?? line.a;
    b = j ?? line.b;
    view = order(s, a, b);
  } else view = panel(s, name, i);
  screen = name;
  id = i;
  aside.dataset.day = s.day;
  aside.innerHTML = heading(view[0]) + view[1];
  aside.hidden = false;
  aside.scrollTop = 0;
  if ($("#estimate")) estimate();
  if (name === "build" && s.version === 3)
    map.survey(alignmentChoices(s, a, b));
  toolbar();
  hud();
}
function options() {
  return screen === "build"
    ? { ...fields("double", "electric"), alignment: $("#alignment")?.value }
    : {
        engine: Number(value("engine")),
        route: itinerary(s, a, b, Number(value("via"))),
        ...fields("cars", "mode", "delay"),
      };
}
function estimate() {
  a = Number(value("origin"));
  b = Number(value("end"));
  const slot = $("#alignment-options");
  if (slot) {
    const choices = alignmentChoices(s, a, b);
    const key = choices.map((track) => track.id).join();
    if (slot.dataset.key !== key) {
      slot.dataset.key = key;
      slot.innerHTML = choices.length
        ? select(
            "alignment",
            "Surveyed alignment",
            choices.map((track) => [track.id, track.name]),
            choices[0].id,
          )
        : "";
    }
  }
  try {
    $("#estimate").innerHTML =
      a < 0 || b < 0
        ? note(
            "Choose " +
              (a < 0 ? "a starting town" : "a destination") +
              " to see the cost.",
          )
        : (screen === "build" ? survey : orderInfo)(s, a, b, options());
  } catch (e) {
    $("#estimate").innerHTML = note(esc(e.message));
  }
}
function mutate(action) {
  const before =
    ["build", "station"].includes(action.type) && !speed
      ? structuredClone(s)
      : null;
  command(s, action);
  undo = before;
  redo = null;
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(autosave, 300);
  hud();
}
function reset(next) {
  $("#toast").textContent = "";
  pace(0);
  s = next;
  undo = redo = follow = null;
  dirty = false;
  tips = true;
  overlay = "Terrain";
  if (modal.open) modal.close();
  close();
  map.home();
}
async function autosave() {
  if (!dirty || !initialized) return;
  dirty = false;
  try {
    await db.save("auto", s);
  } catch {
    dirty = true;
    message("Autosave unavailable. Download a backup from Save & load.");
  }
}
function suggest() {
  let best = -Infinity,
    pair;
  for (const [i, t] of s.towns.entries())
    for (const [j, u] of s.towns.entries()) {
      if (t.product !== u.input || lineBetween(s, i, j, 0)) continue;
      if (s.version === 3 && !alignmentChoices(s, i, j).length) continue;
      const f = forecast(s, i, j),
        cost = quote(s, i, j).cost + f.cost;
      const score = f.profit / f.days / cost;
      if (score > best) {
        best = score;
        pair = [i, j];
      }
    }
  if (pair) open("survey", ...pair);
  else message("All matching freight links are built.");
}
function restore(which) {
  if (speed || !(which === "undo" ? undo : redo)) return;
  if (which === "undo") {
    redo = s;
    s = undo;
    undo = null;
  } else {
    undo = s;
    s = redo;
    redo = null;
  }
  dirty = true;
  autosave();
  close();
}
async function act(action, ...args) {
  const [arg, other] = args,
    i = Number(arg),
    j = Number(other);
  const train = s.trains.find((t) => t.id === id);
  switch (action) {
    case "close":
      close();
      break;
    case "toggle":
      pace(speed ? 0 : lastSpeed);
      hud();
      break;
    case "speed":
      pace(i);
      hud();
      break;
    case "tips":
      tips = true;
      cinematic = false;
      close();
      hud();
      break;
    case "dismiss":
      tips = false;
      hud();
      break;
    case "in":
      map.zoom(1.3);
      break;
    case "out":
      map.zoom(1 / 1.3);
      break;
    case "home":
      follow = null;
      cinematic = false;
      map.home();
      hud();
      break;
    case "layers":
      dialog(
        "Map layers",
        (s.version === 3
          ? ["Terrain", "Supply", "Traffic", "Engineering"]
          : ["Terrain", "Supply", "Traffic"]
        )
          .map((layer) =>
            secondary(
              "layer " + layer,
              layer + (overlay === layer ? " ✓" : ""),
            ),
          )
          .join("") +
          "<p>Supply shows local cargo. Traffic shows station activity and colors lines by use.</p>" +
          (s.version === 3
            ? "<p>Engineering marks steep grades, 3 km reference points and crossing clearances.</p>"
            : ""),
      );
      break;
    case "layer":
      overlay = arg;
      cinematic = false;
      close();
      toolbar();
      break;
    case "cinema":
      cinematic = true;
      close();
      hud();
      message("Home restores labels");
      break;
    case "follow":
      follow = s.trains.indexOf(train);
      if (s.version === 3) map.followZoom();
      else map.zoom(1.6);
      close();
      break;
    case "suggest":
      suggest();
      break;
    case "undo":
    case "redo":
      restore(action);
      break;
    case "construct": {
      const wasBuilt = lineBetween(s, a, b, 0);
      mutate({ type: "build", a, b, ...options() });
      const l = lineBetween(s, a, b, 0);
      open("line", l.id);
      if (undo)
        aside.insertAdjacentHTML(
          "beforeend",
          secondary("undo", "Undo construction"),
        );
      message(wasBuilt ? "Line upgraded" : "Track laid · Ready for service");
      break;
    }
    case "recommend":
      $("#engine").value = arg;
      $("#cars").value = other;
      estimate();
      break;
    case "purchase":
      mutate({ type: "train", a, b, ...options() });
      close();
      message(
        speed ? "Train dispatched" : "Train ready · Press Play to depart",
      );
      break;
    case "hold":
      mutate({ type: "hold", id });
      open("line", id);
      break;
    case "demolish":
      if (confirm("Remove this line without a refund? Stations will remain.")) {
        const target = id;
        close();
        mutate({ type: "remove", id: target });
        open("lines");
      }
      break;
    case "platform":
      mutate({ type: "station", town: id });
      open("town", id);
      break;
    case "industry":
      if (arg === "sell" && !confirm("Sell this industry?")) return;
      mutate({ type: "industry", town: id, op: arg });
      open("town", id);
      break;
    case "dispatch":
      mutate({ type: "dispatch", id, ...fields("mode", "delay") });
      message("Dispatch updated");
      break;
    case "service":
      mutate({ type: "service", id });
      open("train", id);
      message("Maintenance booked");
      break;
    case "refit":
      mutate({ type: "refit", id, ...fields("cars") });
      open("train", id);
      message("Cars updated");
      break;
    case "replace":
      mutate({ type: "replace", id, engine: Number(value("engine")) });
      open("train", id);
      break;
    case "retire":
      if (confirm("Sell this train and its cars?")) {
        mutate({ type: "sellTrain", id });
        open("fleet");
      }
      break;
    case "loan":
      mutate({ type: "loan", amount: i });
      open("finance");
      break;
    case "share":
      mutate({ type: "share", company: j, op: arg });
      open(screen);
      break;
    case "apply":
      mutate({
        type: "settings",
        mandate: {
          ...fields("limit", "focus"),
          replace: $("#replaceWorn").checked,
        },
        ...fields(
          "difficulty",
          "historical",
          "executive",
          "budget",
          "autoService",
        ),
        ...(value("difficulty") === s.difficulty
          ? fields(
              "maintenance",
              "construction",
              "aggression",
              "bankruptcy",
              "breakdowns",
              "recessions",
            )
          : {}),
      });
      close();
      message("Management settings saved");
      break;
    case "menu":
      dialog("Railway office", menu(s, audio, quality));
      break;
    case "guide":
      dialog("Player guide", guide);
      break;
    case "new":
      dialog("New railway", newWorld());
      break;
    case "start":
      if (
        (s.day || s.lines.length || dirty) &&
        !confirm("Replace this railway and its autosave?")
      )
        return;
      {
        const next = newGame({
          ...fields(
            "difficulty",
            "year",
            "seed",
            "historical",
            "rivals",
            "capital",
            "scenario",
          ),
          region: value("regionChoice"),
        });
        let saved = true;
        try {
          await db.save("auto", next);
        } catch {
          saved = false;
        }
        reset(next);
        if (!saved) {
          dirty = true;
          message("Autosave unavailable. Download a backup before closing.");
        }
      }
      break;
    case "saves":
      dialog("Save & load", "Reading local saves…");
      try {
        slots = await db.list();
        if (modal.open) dialog("Save & load", saves(slots));
      } catch {
        dialog(
          "Save & load",
          note("Browser storage unavailable.") +
            primary("export", "Download backup") +
            secondary("import", "Import backup"),
        );
      }
      break;
    case "save":
      if (
        slots.some((slot) => slot.slot === arg) &&
        !confirm("Overwrite slot " + arg + "?")
      )
        return;
      await db.save(arg, s);
      close();
      message("Saved to slot " + arg);
      break;
    case "load":
      if (!confirm("Replace this session with the selected save?")) return;
      reset(await db.load(arg));
      dirty = true;
      autosave();
      message("Restored · " + date(s) + " · " + money(s.companies[0].cash));
      break;
    case "delete":
      if (confirm("Permanently delete this slot and its backup?")) {
        await db.remove(arg);
        await act("saves");
      }
      break;
    case "export":
      db.download(s);
      break;
    case "import":
      $("#file").click();
      break;
    default:
      open(action, ...args.map(Number));
  }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-do]");
  if (!el || !initialized) return;
  act(...el.dataset.do.split(" ")).catch((e) => message(e.message));
  chime();
});
document.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.id === "file") {
    try {
      const next = await db.readFile(el.files[0]);
      if (confirm("Replace this session with your imported railway?")) {
        reset(next);
        dirty = true;
        message("Backup loaded");
      }
    } catch (err) {
      message(err.message);
    }
    el.value = "";
    return;
  }
  if (el.id === "sound") {
    audio = el.checked;
    chime();
  }
  if (el.id === "quality") quality = el.checked ? "Low" : "High";
  if (el.id === "scenario") {
    const [description, region, year] = challenges[el.value] ?? [
      "Play at your own pace without a fixed objective.",
      valley,
      1900,
    ];
    $("#brief").textContent = description;
    $("#regionChoice").value = region;
    $("#year").value = year;
  }
  if (el.id === "difficulty" && modal.open) {
    $("#capital").value = newGame({ difficulty: el.value }).companies[0].cash;
    $("#rivals").value = el.value === "Creative" ? 0 : 2;
  }
  // Number inputs already refresh the estimate as they are edited. Replacing
  // Buy & dispatch again on blur can swallow the click that moved focus.
  if ($("#estimate") && el.type !== "number") {
    if (screen === "build" && ["origin", "end"].includes(el.id)) {
      const old = lineBetween(
        s,
        Number(value("origin")),
        Number(value("end")),
        0,
      );
      for (const prop of ["electric", "double"])
        $("#" + prop).checked = $("#" + prop).disabled = !!old?.[prop];
    }
    estimate();
    if (
      s.version === 3 &&
      screen === "build" &&
      ["origin", "end"].includes(el.id)
    )
      map.survey(alignmentChoices(s, a, b));
  }
});
aside.addEventListener("input", (e) => {
  if (e.target.id === "search")
    for (const el of aside.querySelectorAll(".item"))
      el.hidden = !el.textContent
        .toLowerCase()
        .includes(e.target.value.toLowerCase());
  if ($("#estimate") && e.target.type === "number") estimate();
});
document.addEventListener("keydown", (e) => {
  if (
    !initialized ||
    modal.open ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.repeat
  )
    return;
  if (e.key === "Escape") {
    close();
    follow = null;
    cinematic = false;
    hud();
    return;
  }
  if (
    e.target.matches("input,select") ||
    (e.key === " " && e.target.matches("button:focus-visible"))
  )
    return;
  const action = {
    " ": "toggle",
    1: "speed 1",
    2: "speed 2",
    4: "speed 4",
    b: "build",
    f: "fleet",
    t: "towns",
    m: "menu",
    s: "saves",
    home: "home",
    "+": "in",
    "-": "out",
  }[e.key.toLowerCase()];
  if (action) {
    e.preventDefault();
    act(...action.split(" ")).catch((e) => message(e.message));
  }
});
function frame(now) {
  const elapsed = Math.min(500, now - (lastTime || now));
  lastTime = now;
  if (speed && !document.hidden) {
    acc += elapsed * speed;
    if (acc >= 200) {
      undo = redo = null;
      dirty = true;
      while (acc >= 200) {
        acc -= 200;
        const failed = s.companies[0].failed,
          earned = s.companies[0].revenue;
        step(s);
        if (!failed && s.companies[0].failed) {
          pace(0);
          message("Receivership · Review your finances");
        }
        if (!earned && s.companies[0].revenue)
          message("First revenue · " + money(s.companies[0].revenue));
      }
      hud();
    }
  }
  map.render(s, {
    selected: screen === "town" ? id : null,
    from: screen === "build" ? a : null,
    hover: screen === "build" && b >= 0 ? b : null,
    draft: screen === "build" ? $("#alignment")?.value : undefined,
    playing: !!speed,
    overlay,
    follow,
    cinematic,
    quality,
  });
  requestAnimationFrame(frame);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pace(0);
    autosave();
  }
});
window.addEventListener("pagehide", () => {
  pace(0);
  autosave();
});
setInterval(autosave, 10000);
async function boot() {
  let warning = "";
  try {
    const slot = (await db.list()).find((x) => x.slot === "auto");
    if (slot) {
      s = await db.load("auto");
      warning =
        (slot.recovered ? "Backup recovered" : "Welcome back") +
        " · " +
        fleet(s).length +
        " trains · " +
        money(s.companies[0].cash) +
        " · Paused";
    }
  } catch {
    warning = "Save unavailable. Import a backup or start a new railway.";
  }
  initialized = true;
  pace(0);
  toolbar();
  hud();
  if (warning) message(warning);
  requestAnimationFrame(frame);
}
boot();
/* SW */
