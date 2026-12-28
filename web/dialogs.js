import {
  btn,
  primary,
  secondary,
  item,
  check,
  number,
  select,
  note,
  card,
  levels,
  date,
  money,
  esc,
  icon,
} from "./ui.js";
import { valley } from "./valley.js";
export function newWorld() {
  return (
    "<p>Start a sandbox with all technologies available. Every map has its own towns and industries.</p>" +
    select(
      "scenario",
      "Optional challenge",
      ["Sandbox", "Breadbasket", "Continental", "Independent"],
      "Sandbox",
    ) +
    '<p id="brief">Play at your own pace without a fixed objective.</p>' +
    select(
      "regionChoice",
      "Landscape",
      [
        [valley, "Alder Valley · Authored survey region"],
        ["Alpine", "Alpine valleys · Europe"],
        ["Deccan", "Deccan plains · India"],
        ["Frontier", "Frontier range · North America"],
      ],
      valley,
    ) +
    select("difficulty", "Difficulty", levels, "Balanced") +
    '<div class="row">' +
    number("year", "Starting year", 1900, 1800, 2200) +
    number("rivals", "Competitors", 2, 0, 4) +
    "</div>" +
    check("historical", "Historical engine availability", false) +
    "<details><summary>World settings</summary>" +
    number("seed", "Map seed", 42, 0, 4294967295) +
    number("capital", "Starting cash ($)", 400000, 0, 1e10) +
    "</details>" +
    primary("start", "Found railway") +
    "<p>Replaces the autosave. Keep a manual slot to revisit this world.</p>"
  );
}
export function menu(s, audio, quality) {
  return (
    '<div class="kicker">' +
    esc(s.region) +
    " · " +
    s.scenario +
    " · " +
    s.difficulty +
    " · Seed " +
    s.seed +
    "</div>" +
    item(
      "saves",
      "Save & load",
      "Local slots and portable backups",
      icon("save"),
    ) +
    item(
      "new",
      "New game",
      "Choose a region, year and difficulty",
      icon("mountain"),
    ) +
    item(
      "settings",
      "Management",
      "Executive mode and game rules",
      icon("gear"),
    ) +
    item("events", "Journal", "News from across the railway", icon("bell")) +
    item(
      "guide",
      "Player guide",
      "First steps and keyboard shortcuts",
      icon("help"),
    ) +
    check("sound", "Interface sounds", audio) +
    check("quality", "Reduced resolution", quality === "Low") +
    secondary("tips", "Show guidance & objectives") +
    secondary("cinema", "Hide map labels & tips") +
    "<p>Ironvale · Original artwork and code · MIT license</p>"
  );
}
export function saves(list) {
  return (
    "<p>Stored in this browser. Download backups before clearing site data or moving devices.</p>" +
    ["auto", "1", "2", "3"]
      .map((key) => {
        const entry = list.find((e) => e.slot === key);
        return card(
          "<b>" +
            (key === "auto" ? "Autosave" : "Slot " + key) +
            "</b><p>" +
            (!entry
              ? "Empty"
              : entry.corrupt
                ? "Damaged save"
                : (entry.recovered ? "Recovered · " : "") +
                  esc(entry.region) +
                  " · " +
                  date(entry) +
                  " · " +
                  money(entry.cash) +
                  "<br>" +
                  new Date(entry.time).toLocaleString()) +
            '</p><div class="row">' +
            (entry && !entry.corrupt ? secondary("load " + key, "Load") : "") +
            (key !== "auto"
              ? secondary("save " + key, entry ? "Overwrite" : "Save")
              : "") +
            (entry ? btn("delete " + key, "Delete", "danger") : "") +
            "</div>",
        );
      })
      .join("") +
    '<div class="row">' +
    secondary("export", "Download") +
    secondary("import", "Import file") +
    "</div>"
  );
}
export const guide =
  `
<h2>Connect a supply chain</h2>
<p>Drag from a grain farm to a flour mill. Or open Build track and choose two towns. The survey includes stations. Keep enough cash for the train.</p>
<h2>Run a service</h2>
<p>Buy a Pioneer with three cars and Auto priority. Press Play. Each train shuttles between its endpoints, stopping along the shortest path. Extend the mill to a bakery to move flour. Buy productive industries to collect their earnings.</p>
<h2>Read the signals</h2>
<p>Amber in the traffic layer means a line has trains assigned to its current leg. Red means departures are held. A train waiting at a signal needs a free section. Double track separates directions. More platforms let more trains leave on the same day.</p>
<h2>Stay solvent</h2>
<p>Line upkeep, engines and debt cost money daily. Check the Finance panel for lifetime totals. Borrow or issue equity to recover from receivership. In Management, set a cash reserve before delegating expansion.</p>
<h2>Controls</h2>
<p>Space pauses or resumes. 1, 2 and 4 change speed. B builds, F opens the fleet, T lists towns, S saves, M opens the menu and Escape closes panels. Drag empty land to pan. Scroll or use + and − to zoom. Home resets the camera.</p>
` +
  note(
    "Time stops when this tab is hidden. Your railway resumes paused. Manual slots stay separate from autosave.",
  );
