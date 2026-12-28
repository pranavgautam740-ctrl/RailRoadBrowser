# Ironvale Railway Company

[Play in your browser](https://pranavgautam740-ctrl.github.io/RailRoadBrowser/) · [Development status](docs/PROGRESS.md) · [Simulation](docs/SIM.md) · [Saves](docs/SAVES.md) · [Provenance](docs/AUDIT.md) · [MIT license](LICENSE)

Ironvale is a single-player regional railway and business sandbox. Build a freight chain, run passenger shuttles, own factories, invest in rivals or put a manager in charge. The game starts paused. No accounts, paid features, analytics, server-side saves or progression while closed.

## First ten minutes

On the redesign branch, a fresh game opens in **Alder Valley**. Choose **Survey track** to frame both Bracken Farm–Alder Mill surveys. The ridge pass is cheaper and faster with a light train. The river bypass can handle a heavier consist. Use **Map layers → Engineering** to see grades, crossing clearances and distance references. Buy a train for the selected alignment and press Play. In **Trains**, open your service and select **Follow train** for a close view. A passenger shuttle between Alder Mill and Ferry Market or an extension toward Slate End or Rowan Halt can follow whenever you choose.

The opening below describes the released Alpine game. It is also available through **Game menu → New game**.

1. **Connect two towns.** Choose **Plan this route** or drag from Bellwick to Millhaven. Check the price, then build. New stations are included. You can undo the last construction while paused until another transaction changes the company.
2. **Buy a train.** The Pioneer with three cars fits the default budget. Auto loads grain outbound and takes passengers on the return journey. Choose **Buy & dispatch**, then Play. The train continues to shuttle. The dispatcher compares equipment using current orders.
3. **Follow the money.** Open Trains to follow a service. Check operating costs in Finance. Extend the railway to Arden to move flour from the mill to a bakery. A factory without inputs can lose money. Check Industry before buying.
4. **Expand deliberately.** Look for trains waiting at signals or platforms. Double track separates directions and opens more signal sections. To refit, hold departures on the line and wait for the train to arrive. Reopen the line afterward.
5. **Play your way.** Under the menu, choose New game to change the region, year, seed, opponents or optional objective. Management lets you change rules or delegate purchases. A reserve limits investment decisions, not daily expenses.

Space toggles time. Keys 1, 2 and 4 change speed. B builds, T lists towns, F shows trains, S opens saves, M opens the menu, Escape closes a panel and Home resets the view. Pan by dragging open ground. Zoom with the wheel or + and −. Planning panels pause time. Play resumes.

The game autosaves locally. Use a manual slot before starting another world, use one tab and download a backup before clearing browser data. After a successful online visit and cache installation, the same site can reload offline. Close old tabs to activate an update.

## Development

Use Node 24 and Python 3. The game itself needs no package install. For source development run this from the checkout, then visit the server root on the chosen loopback port.

```sh
python3 -m http.server 8123 --bind 127.0.0.1 --directory web
```

For verification use the locked formatter and built-in Node tests. The Python browser tests require Playwright and system Chromium. See the pinned Chrome runner in [.github/workflows/play.yml](.github/workflows/play.yml).

```sh
npm ci --ignore-scripts
npm run lint
npm test
npm run build
python3 test/storage.py
python3 test/offline.py
python3 test/game.py
node test/benchmark.js
python3 test/render.py
python3 tools/audit.py
```

The release build is a static directory named `dist`. See [release instructions and test evidence](docs/PROGRESS.md). The browser code is original, with no requirement for another game's files. Ironvale is playable and still in development.
