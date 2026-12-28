# Ironvale implementation and review

[Play](https://pranavgautam740-ctrl.github.io/RailRoadBrowser/) · [Source](https://github.com/pranavgautam740-ctrl/RailRoadBrowser) · [Player guide](../README.md)

This is a playable regional release. The complete studio brief remains open. Milestones 1–3 have a working foundation, 4–8 have partial coverage, 9 has a public deployment, and 10 has automated and agent review. No human playtest findings are claimed.

## Player-first redesign (01–30)

Task 01 set up `redesign/player-first` for a fresh design of the same original game. The user found the earlier release unsatisfactory across track building, trains, map, visual identity, economy, rivals and interface. The technical baseline below is a regression reference. The release design and assumptions in the remaining sections are open for reconsideration.

**Protected baseline.** At setup, remote `main` and `feature/ironvale` both pointed to `06f72c7345ca0f8870d555b9ec19bd2a86d59c00`. The redesign starts at that commit. Remote `gh-pages` pointed to `acc2bccb889c0c20d63854d1c7808e7e29603c97`, whose commit names `470f0d0` as its source. That source is an ancestor of the redesign base. The published tree matches its web files apart from the service worker registration in `main.js` and the generated release additions. The release and its history stay in place.

**Code and tests to carry forward where they fit.**

- `web/main.js` and `web/sim.js` separate the foreground clock from deterministic day steps. Preserve pause on hide and load, zero progression while away, and tests for invalid commands and deterministic replay. The day scale and pacing are open.
- `web/validate.js` checks integer cash reconciliation for each company's books, along with topology and block separation. `test/sim.test.js` provides fixtures for those invariants, railway operations and independently financed rivals. Prices, traffic, geometry and opponent behavior can change with the design.
- `web/storage.js` bounds UTF-8 JSON imports, checks shape, migrates and validates state, and saves to IndexedDB with two generations in one transaction. Retain synthetic coverage for rejected imports, interrupted writes, recovery, and exact restoration. Decide redesign compatibility before changing formats. A hard kill can lose uncommitted progress, and concurrent tabs can overwrite saves.
- `tools/build.js` enforces a static file allowlist and JavaScript syntax checks. `tools/offline.js` caches a complete release, and `tools/audit.py` screens the project and reachable history. Keep build, offline and release preflight checks with the regression suite.

**Task 01 verification.** On Node 24, the static build and all 13 simulation tests passed. The three storage tests, offline subdirectory test and browser playthrough passed in isolated local Chrome using generated saves. The playthrough covered construction and upgrade, dispatch and earnings, and restoration of the exact saved cash and day, including offline reload. The local release preflight passed and npm audit reported zero known vulnerabilities. The Windows checkout uses CRLF for files stored as LF in Git. Default lint flagged 18 files, and `npm run lint -- --end-of-line auto` passed without changing them. The local harness mapped the tests' Chromium lookup to installed Chrome.

The renderer benchmark recorded 60.0 animation callbacks per second with a 17 ms p95 interval at 1440 × 900 in its one-train fixture. The 2,000-train simulation benchmark took 0.74–0.85 ms per day. These checks leave first-session usability, longer-session enjoyment, economy balance, rival behavior and more demanding rendering workloads to be evaluated during the redesign.

**Resume.** Wait for prompt 02. Verify the exact origin, clean checkout, current remote refs and branch ancestry as described in [AGENTS.md](../AGENTS.md). On a clean checkout with the branch verified, use `git switch redesign/player-first` if needed. Review any new remote commits before resuming. Use local builds and synthetic saves for verification. The release procedure below is historical context for this sequence.

### 02 · Opening diagnosis and design choice

Reviewed the published Task 01 checkpoint at `1844014`. The [player-first design brief](REDESIGN.md) traces the current opening from its suggested town pair through construction, dispatch, delivery and reinvestment. It selects an oblique relief miniature with understated controls, legible track engineering and a delivery result the player can understand in context.

Inspected regional, survey and train-follow views in isolated Chrome at 1440 × 900 using a fresh default Alpine game. The browser and deterministic simulation agreed on the first delivery of 36 grain on day 20, with $9,637 gross and $8,195 operating income after train costs and track upkeep. The model also showed both rivals serving their own lines by day 95. The Node 24 build, CRLF-compatible lint, 13 simulation tests, 3 storage tests, offline test, browser playthrough and local audit passed. Screenshots stayed local. The visual comparison is a design judgment based on the current build. Comparative rendering costs, first-time usability and long-session enjoyment remain untested.

### 03 · Alder Valley and its first two surveys

A fresh browser game opens on one authored district. Bracken Farm supplies Alder Mill across a ridge from its foothills. Ferry Market offers a two-way passenger service and flour demand, with room to extend to Slate End and Rowan Halt. The survey, quote, train movement, signals, rival budgets and map share the sampled track centerline. Regional geometry is fixed. See [simulation details](SIM.md) and [save compatibility](SAVES.md).

| Bracken Farm to Alder Mill | Ridge pass | River bypass |
| --- | ---: | ---: |
| Track distance | 41,619.400 m | 96,561.540 m |
| Local grade range | −5.800% to +5.800% | −0.333% to +0.333% |
| Minimum plan-view radius | Straight | 1,416.543 m |
| Construction including stations | $56,572 | $118,918 |
| Three-car Pioneer forecast | 11 days | 18 days |

Both stations are at 160 m. The pass reaches 500 m and crosses the road at kilometre 6.800 with zero vertical separation. The bypass starts and ends west of the river. Its two water spans are 2,872.622 m and 3,213.753 m, each with 5.0 m minimum clearance. The quarry railway crossing is at kilometre 46.488 with 8.0 m centerline separation. The bypass quote includes $30,981 of structures. The pass plus a three-car Pioneer fits a $150,000 budget. For a full seven-car grain load, every engine in the current roster fails the pass's restart check, while a Pioneer can take 84 units over the bypass.

The Engineering layer marks steep segments, crossing clearances and 3 km references. Local Chrome at 1440 × 900 showed both surveys and a seven-car bypass service earning $9,727 on its first delivery. The screenshots stayed local. The Node 24 build, line-ending-aware lint, 19 simulation tests, three storage tests, offline test and browser playthrough passed. The one-train headless benchmark measured 60.0 frame callbacks per second with a 16.9 ms p95 interval. Regression coverage includes the measured ridge, both same-bank crossings, curve speed limit, road and railway clearance, both directions of a surveyed signal stop, rival construction and exact save replay. The storage fixture verified the original autosave was untouched and an explicitly imported original backup kept its track model. The region uses fixed surveys, schematic scenery and a static quarry railway. Road traffic, arbitrary surveying and interactive rail junctions remain future work.

### 04 · The railway landscape

The default view is now a miniature of the authored Alder Valley. A shared relief projection places the terrain, surveyed track, structures and moving trains. Bracken Farm's barn and furrows identify the producer, Alder Mill's tower and sails identify the buyer, and shaded slopes and the river show the transport obstacles. The landscape and vehicle sprites are original canvas artwork cached locally. Steam, wheels, mill sails and water highlights animate during play. Survey view frames the two routes together. Follow view brings the consist and the track beneath it closer.

Inspected the released Pages snapshot `acc2bcc` and the redesign locally in fresh Chrome profiles at 1366 × 768 and 1920 × 1080, at device pixel ratio 1. The released view had a 76 px header, a guide card, prominent station labels and a wide tool dock. The redesign uses a 43 px cash and time strip, a single survey tool with compact management controls, and smaller map labels. The canvas now measures 1366 × 725 and 1920 × 1037 at those viewports, 33 px taller in both cases. Review corrected hard-edged slope lighting, repetitive tree shapes, a lingering departure message and a bridge symbol that was hard to distinguish from a level crossing. Screenshots stayed local.

In 4.5-second samples while following a three-car service at 1×, both builds averaged 60.0 callbacks per second with a 17.0 ms p95 interval at 1366 × 768 and 17.1 ms at 1920 × 1080. These are two different playable scenes. GPU presentation, busy districts and other devices remain unmeasured. The Node 24 build, line-ending-aware lint, 19 simulation tests, three storage tests, offline reload and browser playthrough passed. The scenery is an initial art pass. Platform, bridge and rolling-stock proportions are illustrative. Survey measurements and simulation rules still use Task 03 geometry.

## Design and architecture

The aim is to fit a first operating railway into a short session and let the player grow into a network, factory owner or investor. Use readable paper-and-ink panels, gold selection highlights and detailed, oblique miniature scenery. Make costs explicit before a purchase. Keep initial orders easy and make advanced management optional. Nothing is earned by leaving the tab closed.

- **World and simulation** — plain objects in world.js. Commands and fixed-day transitions in sim.js. operations.js handles shortest paths, engineering, service projections and motion. Validation checks typed fields, topology, financial identities and block separation. The same simulation runs in Node and the browser. [Model, assumptions and benchmarks](SIM.md).
- **Client** — main.js coordinates the clock, commands, camera and UI. Panels and dialogs use native controls and compact SVG icons. Map.js caches and composites original scenery from scenery.js and interpolates trains independently of simulation days. Performance work must preserve simulation fidelity. No backend, native binaries or multiplayer.
- **Persistence** — bounded JSON import, two generations per IndexedDB slot and in-memory migration. [Recovery and offline behavior](SAVES.md).
- **Distribution** — tools/build.js verifies the static allowlist and JS syntax. Only the emitted files are released on the site. No third-party runtime packages, web fonts, telemetry or paid APIs. GitHub infrastructure receives normal HTTPS requests. No save is sent to the host by the game.

## Coverage against the project brief

| Sections | State | Delivered and outstanding |
| --- | --- | --- |
| 1–4 Mission and audience | Partial | Independent browser game, optional guidance, no account, timers or monetization. Long-session enjoyment and onboarding need human review. |
| 5–7 Freedom and difficulty | Implemented at regional scale | Five editable presets, custom capital and rules, Creative subsidies, default unrestricted and optional historical rosters, three optional challenges, open-ended play. No artificial content unlocks. Historical dates are broad class approximations. |
| 8 Engineering | Partial | Drag or select endpoints, freight suggestion, exact quotes, upgrades, line holds, demolition and paused single-step undo/redo. Grade, energy, weight, braking, speed limits, bridges, tunnels, electrification and blocks affect decisions. No freeform earthworks, explicit switches, sidings, depot buildings, manual block placement or detailed vertical curves. Artwork is illustrative. |
| 9 Operations | Partial | Shortest paths with a specified via town, consists, dwell, refit, maintenance, priorities, block reservations, platform limits, service results and comparisons. Missing through cargo transfers, detailed timetables, wagon classes and frequency optimization. |
| 10–11 Markets and industry | Partial | Nine products in three input chains, stocks, spot prices, growth, passenger pairs, industrial profit, ownership, sale and expansion. No greenfield industry siting, international trade, energy sector, independent warehousing or demographic decline. |
| 12 Finance | Partial | Cash reconciliation, recurring statements, credit, interest, repriced equity, dividends, public issuance, investments and receivership recovery. Historical spending is not fair value. No bond ladder, voting control, mergers, restructuring or liquidation. |
| 13–14 Rivals and delegation | Partial | Up to four independently financed planners, demand competition, industry purchases, dispatch, maintenance and optional budgeted expansion and replacement. Managers use limited horizons and link caps. No access agreements, shared ownership, takeovers or sophisticated rescue strategy. |
| 15–16 Geography and art | Partial | Three regional themes, seeded terrain and settlement variation, towns, industrial landmarks, trains, scenery, overlays, camera tracking and reduced resolution. One underlying 15-town layout. No continent-scale geography, detailed weather or lighting cycles. |
| 17 UX | Partial | Keyboard shortcuts, town search, financial breakdowns, guide, resumption notice, optional generated interface sound and camera controls. Needs assistive technology and color-vision review, larger type options, deeper filtering and configurable notifications. |
| 18 Saves | Implemented with caveats | Autosave, three manual slots, import/export, validation, v1 migration and rollback. A hard kill can lose activity since the last committed snapshot. No cross-tab coordination or cloud sync. |
| 19–25 Technical and legal | Reviewed | [Audit](AUDIT.md). No proprietary inputs, optional legacy importer, extra plugins, paid tools or custom skills. Prettier is the sole npm development dependency. Built-in Cloud skills, shell, Git, Node, Python and Playwright support development. No spending authorized or incurred by this work. |
| 26–29 Process and testing | Ongoing | Checkpoints, public CI, benchmark and regression tests below. No Rust or WebAssembly layer requiring native integration tests. Independent agent review found a train sale crash, stale company prices and a hard-to-find construction button. The fix protects the live report, pauses planning, and moves actions up. |
| 30 Performance | Partially measured | Seeded headless simulation up to 2,000 active player trains and a 100-year test. Rendering measured separately. No direct evidence for the reference laptop, total browser memory ceiling, simultaneous 2,000 moving trains or human time-to-first-service. |
| 31–35 Release and review | Ongoing | Static GitHub Pages release, public smoke workflow, source, guide, license, known gaps and maintenance process. Further releases need cross-browser, human usability and long-run balance review. |

## Verification

- Node 24.22.3, 13 simulation tests passing. Includes invalid transactions, deterministic continuation, congestion, repair, priority stops, manager limits, accounting and a century of operation. Additional migration check created a day-777 world with four rivals using the actual first release, verified trains and company accounts after conversion and ran two more years.
- Three Chromium storage tests passed. Offline subdirectory test and game flow passed locally. Chrome production checks run in the public repository because the development environment's egress policy excludes the Pages hostname. An early timing failure compared cash before asynchronous restore completed. Tests now wait for restoration, then compare exact day and cash.
- Headless Chromium 156, Debian 13 cloud instance described in AUDIT.md, DPR 1, 1440×900 default detail, Alpine seed 42, 15 towns, one track, one train, two rivals before their first expansions. First release reached the survey click in 2.12 seconds. Over six seconds at 1× (30 game days), animation callbacks averaged 59.7 FPS with 16.8 ms p95 frame interval. This measures callback cadence, not GPU presentation. JS heap sampling is not total memory. See test/render.py and the separate [simulation benchmark](SIM.md).
- npm audit reported zero known vulnerabilities for the lockfile. Reviewed game requests, manifest, origin and license. tools/audit.py checks tracked and nonignored project files, the index, build and reachable Git blobs, commits and tags for high-risk patterns. This is a heuristic, not a guarantee. The Content Security Policy limits resources and connections to the same origin. Check for unexpected files, personal data, ownership and credentials manually before pushing.

## Release process

The official public repository uses a standard hosted Linux runner. [GitHub Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) apply. Pages is for this noncommercial static game. The 1 GB site limit and soft limits of 100 GB/month and ten builds per hour far exceed the current build and release cadence. No paid fallback or billing integration. Recheck terms before changing delivery.

1. Start on current main, use a feature branch, run the README checks and inspect actual browser output. Review scripts and assets, check the manifest and run the audit before pushing. Preserve any previous work.
2. Commit and integrate tested changes to main without forcing. Check the Verify Ironvale job. Fetch origin before preparing a clean release. Run `python3 tools/pages.py` at the checkout root. This rebuilds, lists files and prepares a separate local pages-candidate commit on the remote gh-pages history. No source branch checkout change is required.
3. Review that tree and push with `git push origin pages-candidate:gh-pages`. Pages serves the branch root with HTTPS and no Jekyll transformations. A rejection requires checking intervening changes. Never force a release. To roll back, rebuild previously reviewed source as a new forward commit and preserve save compatibility.
4. Check the Pages deployment result, then run Play deployed Ironvale from Actions if it did not start automatically. Alternatively run `python3 test/game.py https://pranavgautam740-ctrl.github.io/RailRoadBrowser/` from an authorized machine with Playwright and Chrome. Confirm there are no runtime errors, then close old tabs to activate a new worker.

## Next engineering work

Prioritize terrain-aware alignment and transfers with conservation tests, then corporate control and refinancing with balance-sheet invariants. Validate a larger network's dispatch fairness and AI insolvency recovery before raising the map size. Profile rendering on real hardware, test Firefox, Edge and Safari, and have first-time players try to connect a railway in five minutes and earn revenue within ten. Revisit controls and pacing based on that evidence.

The second release was built from source [470f0d0](https://github.com/pranavgautam740-ctrl/RailRoadBrowser/commit/470f0d0). [Pages deployment](https://github.com/pranavgautam740-ctrl/RailRoadBrowser/actions/runs/51754697219), [build verification](https://github.com/pranavgautam740-ctrl/RailRoadBrowser/actions/runs/51754808469) and [live Chrome playtest](https://github.com/pranavgautam740-ctrl/RailRoadBrowser/actions/runs/51754808432) succeeded. The latest test covers the dispatcher comparison, 90-day statement, real earnings, competitor activity, manual restoration, executive settings and offline restart.
