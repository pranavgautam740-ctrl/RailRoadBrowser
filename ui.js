import { icon } from "./icons.js";
export { icon };
export const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const money = (n) =>
  (n < 0 ? "−" : "") + "$" + Math.round(Math.abs(n)).toLocaleString("en-US");
export const profit = (n) =>
  `<span class="${n < 0 ? "loss" : "gain"}">${money(n)}</span>`;
export const date = ({ day, year }) => {
  const d = new Date(Date.UTC(2001, 0, (day % 365) + 1));
  return (
    d.toLocaleDateString("en-GB", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }) +
    " " +
    (year + Math.floor(day / 365))
  );
};
export const btn = (action, label, cls = "", title = "", disabled = false) =>
  `<button data-do="${action}" class="${cls}" ${title ? 'aria-label="' + title + '" title="' + title + '"' : ""} ${disabled ? "disabled" : ""}>${label}</button>`;
export const glyph = (action, name, title, active = false) =>
  btn(action, icon(name), active ? "active" : "", title);
export const primary = (action, label, disabled = false) =>
  btn(action, label, "primary", "", disabled);
export const secondary = (action, label) => btn(action, label, "secondary");
export const item = (action, title, sub, right = icon("arrow")) =>
  btn(action, `<span>${title}<small>${sub}</small></span>${right}`, "item");
export const heading = (title) =>
  `<div class="heading"><h1>${title}</h1>${glyph("close", "close", "Close")}</div>`;
export const row = (a, b) =>
  `<div class="spread"><span>${a}</span><b>${b}</b></div>`;
export const card = (content) => `<div class="card">${content}</div>`;
export const note = (content) => `<div class="note">${content}</div>`;
export const check = (id, label, checked, disabled = false) =>
  `<label><input type="checkbox" id="${id}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}>${label}</label>`;
export const number = (id, label, n, min, max, step = 1) =>
  `<label>${label}<input type="number" id="${id}" value="${n}" min="${min}" max="${max}" step="${step}"></label>`;
export const select = (id, label, choices, current) =>
  `<label>${label}<select id="${id}">${choices
    .map((choice) => {
      const [v, text] = Array.isArray(choice) ? choice : [choice, choice];
      return `<option value="${v}" ${current === v ? "selected" : ""}>${text}</option>`;
    })
    .join("")}</select></label>`;
export const modes = ["Auto", "Passengers", "Freight"];
export const levels = ["Relaxed", "Balanced", "Tycoon", "Expert", "Creative"];
export const companyLines = (s, i = 0) => s.lines.filter((l) => l.owner === i);
export const fleet = (s, i = 0) => s.trains.filter((t) => t.owner === i);
export const townName = (s, i) => esc(s.towns[i].name);
export const routeName = (s, ids) =>
  ids.map((i) => townName(s, i)).join(" ↔ ");
export const towns = (s) =>
  s.towns.map((t, i) => [i, esc(t.name) + " · " + esc(t.product)]);
