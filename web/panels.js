import {
  engines,
  quote,
  forecast,
  industryCost,
  sharePrice,
  price,
} from "./sim.js";
import {
  alignmentChoices,
  upkeep,
  lineBetween,
  recommend,
} from "./operations.js";
import { valleyTrack } from "./valley.js";
import {
  esc,
  icon,
  btn,
  primary,
  secondary,
  item,
  card,
  note,
  row,
  select,
  check,
  number,
  money,
  profit,
  date,
  modes,
  levels,
  companyLines,
  fleet,
  townName,
  routeName,
  towns,
} from "./ui.js";

const lineDesc = (l) =>
  [
    (l.alignment ? l.km.toFixed(2) : l.km) + " km",
    l.double ? "Double" : "Single",
    l.electric && "Electric",
    l.bridge && "Bridge",
    l.tunnel && "Tunnel",
    l.closed && "Held",
  ]
    .filter(Boolean)
    .join(" · ");
const lineItem = (s, l) =>
  item("line " + l.id, routeName(s, [l.a, l.b]), lineDesc(l));
const trainItem = (s, t) =>
  item(
    "train " + t.id,
    "№ " + t.id + " · " + routeName(s, t.route),
    esc(t.status) + " · " + t.load + " " + esc(t.cargo || "empty"),
    profit(t.revenue - t.expenses),
  );
const enginesList = (s, current) =>
  select(
    "engine",
    "Locomotive",
    engines.map((e, i) => [
      i,
      e.name +
        " · " +
        e.speed +
        " km/h · " +
        money(e.cost) +
        (s.historical ? " · " + e.year : ""),
    ]),
    current,
  );
const stops = (s, a, b, options) =>
  select("origin", "Departure", options, a) +
  select("end", "Destination", options, b);
const service = (mode, delay) =>
  select("mode", "Priority", modes, mode) +
  number("delay", "Extra days at each stop", delay, 0, 20);
export function survey(s, a, b, opts) {
  const q = quote(s, a, b, opts),
    old = lineBetween(s, a, b, 0);
  const f = forecast(s, a, b, opts);
  const alignment = valleyTrack(q.alignment);
  const geometry = alignment?.geometry;
  const direction = a === alignment?.a ? 1 : -1;
  const grade = geometry
    ? [
        direction === 1 ? geometry.maxGrade : -geometry.minGrade,
        direction === 1 ? geometry.minGrade : -geometry.maxGrade,
      ]
    : [];
  const alternatives = alignment
    ? alignmentChoices(s, a, b).filter((t) => t !== alignment)
    : [];
  const structureShare =
    Number(!old) + (opts.double && !old?.double ? 0.65 : 0);
  return (
    card(
      row("Distance", (geometry ? q.km.toFixed(2) : q.km) + " km") +
        (geometry
          ? row(
              "Local grades",
              grade.map((g) => (g * 100).toFixed(2) + "%").join(" / "),
            ) +
            row(
              "Tightest radius",
              Number.isFinite(geometry.minRadius)
                ? Math.round(geometry.minRadius) + " m"
                : "Straight",
            ) +
            row("Water crossings", geometry.water.length) +
            geometry.water
              .map(({ start, end, clearance }) =>
                row(
                  "Water bridge",
                  `${Math.round(end - start)} m · ${clearance.toFixed(1)} m clear`,
                ),
              )
              .join("") +
            geometry.junctions
              .map(({ kind, type, clearance }) =>
                row(
                  kind === "road" ? "Road crossing" : "Rail crossing",
                  type === "level"
                    ? "Level"
                    : `${Math.abs(clearance).toFixed(1)} m clear`,
                ),
              )
              .join("") +
            row(
              "Structures in quote",
              money(
                Math.round(
                  alignment.structureCost *
                    structureShare *
                    s.rules.construction,
                ),
              ),
            )
          : row("Grade", q.grade + "%") +
            row(
              "Civil works",
              [q.bridge && "Bridge", q.tunnel && "Tunnel"]
                .filter(Boolean)
                .join(" + ") || "Standard",
            )) +
        row("Daily upkeep", money(upkeep(s, q))) +
        row("Construction", money(q.cost)),
    ) +
    primary(
      "construct",
      (old ? "Upgrade" : "Build line") + " · " + money(q.cost),
      old && q.double === old.double && q.electric === old.electric,
    ) +
    "<p>Includes missing stations. Double track permits opposing traffic. Electric engines require overhead power.</p>" +
    note(
      `Pioneer · 3 cars · ${esc(f.cargo || "No load")}<br>Estimated first leg ${profit(f.profit)} in ${f.days} days. Train costs ${money(f.cost)} extra.`,
    ) +
    (old ? secondary("line " + old.id, "Manage existing line") : "") +
    alternatives
      .map((track) => {
        const other = quote(s, a, b, { ...opts, alignment: track.id });
        return note(
          `${track.name} · ${other.km.toFixed(2)} km · ${money(other.cost)}`,
        );
      })
      .join("")
  );
}
export function orderInfo(s, a, b, opts) {
  const route = opts.route;
  if (!route.length)
    return (
      note("No railway between these towns yet.") +
      secondary("survey " + a + " " + b, "Survey this link")
    );
  const f = forecast(s, a, route[1], opts),
    e = engines[opts.engine];
  const best = recommend(s, route, opts);
  const reason =
    s.historical && s.year + Math.floor(s.day / 365) < e.year
      ? "Available in " + e.year
      : e.electric &&
          route
            .slice(1)
            .some((v, i) => !lineBetween(s, route[i], v, 0).electric)
        ? "Electrify every link first."
        : "";
  return (
    (reason
      ? note(reason)
      : primary("purchase", "Buy & dispatch · " + money(f.cost))) +
    note(
      "Stops · " +
        routeName(s, route) +
        "<br>" +
        e.power +
        " kW · " +
        e.effort +
        " kN · " +
        (e.electric ? "Electric" : opts.engine ? "Diesel" : "Steam"),
    ) +
    card(
      '<div class="kicker">First leg forecast</div>' +
        row(esc(f.cargo || "Empty"), f.load + " / " + f.capacity) +
        row("Journey", f.days + " days") +
        row("Fares", money(f.revenue)) +
        row("Running costs", money(f.expenses)) +
        row("Estimated net", profit(f.profit)),
    ) +
    (best
      ? card(
          '<div class="kicker">Dispatcher’s pick</div><b>' +
            engines[best.engine].name +
            " · " +
            best.cars +
            " cars</b>" +
            row("Estimated round trip", profit(best.profit)) +
            row("Duration", best.days + " days") +
            row("Average load", best.utilization + "%") +
            "<p>Best affordable daily return per dollar at current demand. Includes track upkeep for each leg. Does not model competing trains, future orders or queues.</p>" +
            (best.cars === opts.cars && best.engine === opts.engine
              ? "Already selected"
              : secondary(
                  "recommend " + best.engine + " " + best.cars,
                  "Use this configuration",
                )),
        )
      : "") +
    "<p>At current demand, without queues. Auto takes matching freight first, then passengers on empty legs.</p>"
  );
}
export function panel(s, p, id) {
  const c = s.companies[0],
    lines = companyLines(s),
    trains = fleet(s);
  switch (p) {
    case "towns":
      return [
        "Towns & industry",
        '<input id="search" aria-label="Filter by town or cargo" placeholder="Find a town or cargo…">' +
          "<p>Match a supplier to a nearby buyer to earn freight income.</p>" +
          s.towns
            .map((t, i) =>
              item(
                "town " + i,
                esc(t.name),
                esc((t.input ? t.input + " → " : "") + t.product) +
                  " · " +
                  t.stock +
                  " ready" +
                  (t.owner === 0 ? " · Owned" : ""),
              ),
            )
            .join(""),
      ];
    case "town": {
      const t = s.towns[id],
        cost = industryCost(t);
      return [
        esc(t.name),
        row("Population", t.population.toLocaleString("en-US")) +
          row("Elevation", t.elevation + " m") +
          primary("build " + id, icon("track") + " Build from here") +
          card(
            "<h3>" +
              esc(t.product) +
              " · Level " +
              t.level +
              "</h3>" +
              row(
                "Owner",
                t.owner < 0 ? "Independent" : esc(s.companies[t.owner].name),
              ) +
              (t.input ? row("Input · " + esc(t.input), t.supply) : "") +
              row("Ready to ship", t.stock) +
              row("Factory price", money(price(s, id))) +
              row("Lifetime profit", profit(t.profit)) +
              (t.owner < 0
                ? secondary("industry buy", "Buy industry · " + money(cost))
                : t.owner === 0
                  ? (t.level < 3
                      ? secondary(
                          "industry upgrade",
                          "Expand · " + money(cost / 2),
                        )
                      : "") +
                    secondary("industry sell", "Sell · " + money(cost * 0.75))
                  : ""),
          ) +
          "<h3>Station · " +
          t.stations[0] +
          " platforms</h3>" +
          (t.stations[0] < 4
            ? secondary(
                "platform",
                (t.stations[0] ? "Add platform" : "Build station") +
                  " · $15,000",
              )
            : "") +
          lines
            .filter((l) => l.a === id || l.b === id)
            .map((l) => lineItem(s, l))
            .join("") +
          "<h2>Direct buyers</h2>" +
          (s.towns
            .map((to, i) =>
              to.input === t.product
                ? item(
                    "survey " + id + " " + i,
                    esc(to.name),
                    to.supply +
                      " units in stock · " +
                      t.waiting[i] +
                      " passengers waiting",
                  )
                : "",
            )
            .join("") || "<p>Local consumers buy this product.</p>"),
      ];
    }
    case "lines":
      return [
        "Rail network",
        row(
          "Lines · " + lines.length,
          lines.reduce((sum, l) => sum + l.km, 0) + " km",
        ) +
          primary("build", "Survey new track") +
          lines.map((l) => lineItem(s, l)).join(""),
      ];
    case "line": {
      const l = lines.find((l) => l.id === id);
      return [
        "Line " + l.id,
        "<h3>" +
          routeName(s, [l.a, l.b]) +
          "</h3><p>" +
          lineDesc(l) +
          "</p>" +
          row("Daily upkeep", money(upkeep(s, l))) +
          primary("order " + l.a + " " + l.b, "Buy a train") +
          secondary("survey " + l.a + " " + l.b, "Review track upgrades") +
          secondary("hold", l.closed ? "Open line" : "Hold departures") +
          btn("demolish", "Remove line", "danger") +
          trains
            .filter((t) =>
              t.route.some(
                (v, i) => i && lineBetween(s, t.route[i - 1], v, 0) === l,
              ),
            )
            .map((t) => trainItem(s, t))
            .join(""),
      ];
    }
    case "fleet":
      return [
        "Fleet",
        lines.length
          ? primary("order", "Buy a train") +
            trains.map((t) => trainItem(s, t)).join("")
          : note("Connect two towns to open your first route.") +
            primary("build", "Build track"),
      ];
    case "train": {
      const t = trains.find((t) => t.id === id);
      return [
        "Train № " + id,
        "<h3>" +
          routeName(s, t.route) +
          "</h3><p>" +
          engines[t.engine].name +
          " · " +
          t.cars +
          " cars</p>" +
          '<div id="live">' +
          trainReport(s, t) +
          "</div>" +
          secondary("follow", "Follow train") +
          service(t.mode, t.delay) +
          primary("dispatch", "Update dispatch") +
          "<details><summary>Replace or retire</summary><p>Stop at a station first. Trade-in credit is half the engine price.</p>" +
          number("cars", "Cars · $5,000 each, $2,500 resale", t.cars, 1, 8) +
          secondary("refit", "Update consist") +
          secondary(
            "service",
            "Service · " + money(Math.round(650 * s.rules.maintenance)),
          ) +
          enginesList(s, t.engine) +
          secondary("replace", "Replace engine") +
          btn("retire", "Sell train", "danger") +
          "</details>",
      ];
    }
    case "finance":
      return [
        "Finance",
        '<div id="live">' +
          accounts(s) +
          "</div>" +
          '<h2>Credit line</h2><p>6% annual interest · $500,000 limit</p><div class="row">' +
          secondary("loan 50000", "Borrow $50k") +
          secondary("loan -50000", "Repay $50k") +
          "</div>" +
          "<h2>Equity</h2>" +
          row("Issued", c.issued * 10 + "%") +
          row("Price per 10%", money(sharePrice(s, 0))) +
          '<div class="row">' +
          secondary("share issue 0", "Issue 10%") +
          secondary("share repurchase 0", "Buy back") +
          "</div><p>Issues incur a 5% placement fee.</p>" +
          secondary("share dividend 0", "Pay $10,000 dividend"),
      ];
    case "firms":
      return [
        "Companies",
        s.companies
          .map((co, i) =>
            card(
              "<h3>" +
                esc(co.name) +
                "</h3>" +
                row(co.failed ? "In receivership" : "Cash", money(co.cash)) +
                row(
                  "Railways",
                  "Lines " +
                    companyLines(s, i).length +
                    " · Trains " +
                    fleet(s, i).length,
                ) +
                row("Industries", s.towns.filter((t) => t.owner === i).length) +
                row("Lifetime profit", profit(co.revenue - co.expenses)) +
                row("Value", money(sharePrice(s, i) * 10)) +
                (i
                  ? row("Your holding", c.shares[i] * 10 + "%") +
                    '<div class="row">' +
                    secondary("share buy " + i, "Buy 10%") +
                    secondary("share sell " + i, "Sell 10%") +
                    "</div>"
                  : secondary("finance", "Manage finances")) +
                "<details><summary>Network</summary>" +
                companyLines(s, i)
                  .map(
                    (l) =>
                      "<p>" +
                      routeName(s, [l.a, l.b]) +
                      " · " +
                      lineDesc(l) +
                      "</p>",
                  )
                  .join("") +
                "</details>",
            ),
          )
          .join("") +
          "<p>Sales incur a 2% fee. Holdings receive a proportion of declared dividends.</p>",
      ];
    case "events":
      return [
        "Company journal",
        s.events
          .slice()
          .sort((a, b) => b.day - a.day)
          .map((e) =>
            card(
              '<div class="kicker">' +
                date({ ...s, day: e.day }) +
                "</div>" +
                esc(e.text),
            ),
          )
          .join("") || note("Company news will appear as the world develops."),
      ];
    case "settings": {
      const r = s.rules;
      return [
        "Management",
        check("executive", "Executive mode", r.executive) +
          "<p>Delegate expansion and train purchases. Your manager aims to retain the reserve below.</p>" +
          number("budget", "Cash reserve ($)", r.budget, 0, 1e10) +
          number(
            "limit",
            "Maximum spend per decision ($)",
            s.mandate.limit,
            0,
            1e10,
          ) +
          select(
            "focus",
            "Expansion preference",
            ["Any", "Freight", "Passengers"],
            s.mandate.focus,
          ) +
          check(
            "replaceWorn",
            "Upgrade worn, profitable steam engines",
            s.mandate.replace,
          ) +
          check("autoService", "Automatic maintenance", r.autoService) +
          select("difficulty", "Economic difficulty", levels, s.difficulty) +
          check("historical", "Historical technology dates", s.historical) +
          '<details id="rules"><summary>Custom rules</summary>' +
          ["bankruptcy", "recessions", "breakdowns"]
            .map((k) => check(k, k[0].toUpperCase() + k.slice(1), r[k]))
            .join("") +
          number(
            "maintenance",
            "Maintenance multiplier",
            r.maintenance,
            0,
            5,
            0.05,
          ) +
          number(
            "construction",
            "Construction multiplier",
            r.construction,
            0,
            5,
            0.05,
          ) +
          number("aggression", "Rival aggression", r.aggression, 0, 5, 0.1) +
          "</details><p>Changing difficulty resets custom rules to its defaults.</p>" +
          primary("apply", "Apply settings"),
      ];
    }
  }
}
export function builder(s, a, b) {
  const old = lineBetween(s, a, b, 0);
  return [
    "Survey track",
    "<p>Select two towns on the map, drag between them or choose below.</p>" +
      stops(s, a, b, [[-1, "Select town"], ...towns(s)]) +
      (s.version === 3 ? '<div id="alignment-options"></div>' : "") +
      check("double", "Double track", old?.double, old?.double) +
      check("electric", "Electrify", old?.electric, old?.electric) +
      '<div id="estimate"></div>' +
      secondary("suggest", "Suggest a freight corridor"),
  ];
}
export function order(s, a, b) {
  return [
    "New service",
    stops(
      s,
      a,
      b,
      towns(s).filter(([i]) => s.towns[i].stations[0]),
    ) +
      select(
        "via",
        "Via",
        [
          [-1, "Automatic · shortest path"],
          ...towns(s).filter(([i]) => s.towns[i].stations[0]),
        ],
        -1,
      ) +
      enginesList(s, 0) +
      '<div class="row">' +
      number("cars", "Cars", 3, 1, 8) +
      number("delay", "Dwell days", 0, 0, 20) +
      "</div>" +
      select("mode", "Cargo priority", modes, "Auto") +
      '<div id="estimate"></div>',
  ];
}
export function trainReport(s, t) {
  return card(
    row(
      esc(t.status) + " → " + townName(s, t.to),
      Math.round(t.speed) + " km/h",
    ) +
      row(esc(t.cargo || "Empty"), t.load + " / " + t.capacity) +
      row("Days since service", t.wear) +
      row("Revenue", money(t.revenue)) +
      row("Expenses", money(t.expenses)) +
      row("Net", profit(t.revenue - t.expenses)),
  );
}
function periods(s) {
  const c = s.companies[0];
  const records = [...s.reports];
  if (s.day > records.at(-1).day) records.push({ ...c, day: s.day });
  const results = records.slice(1).map((end, i) => {
    const start = records[i];
    return card(
      "<b>" +
        date({ day: end.day - 1, year: s.year }) +
        " · " +
        (end.day - start.day) +
        " days</b>" +
        row("Revenue", money(end.revenue - start.revenue)) +
        row("Expenses", money(end.expenses - start.expenses)) +
        row(
          "Profit",
          profit(end.revenue - start.revenue - end.expenses + start.expenses),
        ) +
        row("Cash change", profit(end.cash - start.cash)),
    );
  });
  return (
    "<details><summary>90-day statements</summary>" +
    (results.reverse().join("") || "<p>Run a day to begin reporting.</p>") +
    "</details>"
  );
}
export function accounts(s) {
  const c = s.companies[0];
  return (
    (c.failed
      ? note("In receivership. Borrow or issue shares to recover.")
      : "") +
    card(
      '<div class="kicker">Since founding</div>' +
        row("Revenue", money(c.revenue)) +
        row("Expenses", money(c.expenses)) +
        row("Net income", profit(c.revenue - c.expenses)) +
        row("Market index", Math.round(100 * s.cycle) + "%"),
    ) +
    periods(s) +
    card(
      row("Starting cash", money(c.initial)) +
        row("Operating cash flow", profit(c.revenue - c.expenses)) +
        row("Net investments", money(-c.capital)) +
        row("Loans outstanding", money(c.debt)) +
        row("Net share financing", money(c.equity)) +
        row("Dividends", money(-c.dividends)) +
        row("Creative grants", money(c.grants)) +
        "<hr>" +
        row("Treasury", money(c.cash)) +
        row("Book equity", money(c.cash + c.capital - c.debt)),
    )
  );
}
