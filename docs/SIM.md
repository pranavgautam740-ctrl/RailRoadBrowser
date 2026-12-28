# Simulation notebook

## Alder Valley surveyed track

Alder Valley is one fixed region with five settlements. Seed affects simulation randomness. The hill profile, river polygon and water level, local road, quarry railway and surveyed control points are authored in `web/valley.js`. Each survey compiles once to a tessellated 3D centerline. The canvas, costs, route length, train progress and 3 km signal spacing consume that survey. The saved alignment references its catalog ID. Persisted distance is rounded to the nearest millimetre.

One map unit is 80 m horizontally. Local grades use rise over horizontal run. The track distance sums the 3D segments. The radius comes from three consecutive plan-view points, and bend speed uses 0.65 m/s² lateral acceleration. The foreground simulation integrates traction, signed grade, rolling resistance and braking along those segments in both directions. A red signal substitutes its path distance as the target. A fully laden consist must be able to restart on the steepest climb for its cargo mode. Rival planners compare available surveys using the same quotes and train forecasts. The transport fare uses the shortest surveyed corridor between the stops so selecting a detour does not raise the fare.

Water spans are clipped against the river polygon and checked at the lowest rail elevation on each span. Road and railway intersections use the vertical difference at the crossing centerline. The road level crossing and the bridge above the static quarry railway are survey features. Road traffic, railway junction interlocking, freeform surveying, tunnelling and structural loading are outside this fixture. The Engineering layer shows sampled grade, 3 km distance marks and the crossing measurements. Earlier Alpine, Deccan and Frontier saves continue to use the original model described below.

A day is one call to `step(state)`. The calendar has 365 days per year. The caller chooses how quickly to request days. The engine has no real-time input, UI, disk access, remote services or offline accrual. Calls to `command(state, action)` take effect immediately, including during pause. Only the engine should change state. A fixed seed, initial options and sequence of day and command inputs reproduce play within the same runtime. Native floating-point math can vary between engines.

## Geography and rail operations

- Fifteen settlement anchors with seed-dependent elevation, population, travel demand and coordinate variation. Regions change names and mountain relief. This regional scale keeps decisions visible, though repeat worlds have similar geography.
- Each pair can support one corridor per company. Distance uses the chord at 0.31 km per map unit. Grade is elevation difference over distance. Opposite banks require a bridge. Above 0.6% absolute average slope a tunnel reduces grade by 35%. Local terrain undulations and intermediate river crossings are abstracted. Bridges and tunnels raise construction costs and limit speed. Quotes include new station platforms, $15,000 each.
- Dijkstra chooses shortest distance on company tracks, including held lines. A purchased route is a fixed shuttle reversing at the ends. Trains make a new loading decision on every leg. Automatic mode takes matching factory cargo first, otherwise passengers for the next town. No through tickets or transshipment.
- Each single track is one exclusive block. Double track separates directions and uses automatic 3 km signal sections. A train can approach to within one clear section of the section occupied by the preceding train at the start of the day. This gap covers 2.22 km braking at 193 km/h plus a consist length allowance. A blocked train approaches the signal as a temporary stopping point. Import validation checks the same spacing. This conservative daily dispatch avoids relying on the leader moving, even during repairs. Normal running and breakdowns reserve a block until arrival. Incoming trains clear into a yard. Each platform allows one departure per day. Ready date and then train ID break ties. This limits contention without chained locks. Yards have no capacity limit. Demand for more trains can exceed track capacity.
- Each day models four minutes of motion, in eight 30-second steps. Tractive force in kN is bounded by engine effort, 0.245 adhesion times engine weight and available kW divided by speed in m/s. Resistance includes 0.0025 rolling coefficient, signed grade and quadratic drag. Mass includes engine, cars and load. The curve-speed proxy scales with square root of link length under similar bends. Braking follows a 0.65 m/s² stopping envelope with final distance clamped at the station. Energy expense uses positive kinetic and resistance work in kWh times the traction-specific rate. These coarse design approximations support engineering tradeoffs. They do not model precise timetables or individual wheelsets.
- First-leg projections use actual motion, current stocks, fare and recurring train and line expenses. Queues, other trains' loads, repairs, later price movements and financing can change actual results. Wear increases on moving days. Automatic service at a station after 160 days removes wear at a cost and adds two days of dwell. Failures become more likely after 80 days of wear.

## Industry and treasury

Grain → Flour → Bread, Ore → Steel → Tools and Logs → Paper → Books. A raw site produces two units per level per day. A processor converts one input per level per day. Each side of each factory stores 150 units per level. Orders reserve receiving capacity while in transit. The destination buys goods at dispatch from the sender at a price reflecting stock and the market cycle. Final products sell to local consumers with probability based on population and cycle. Labor, material conversion and overhead create operating costs. Independent factories are external counterparties. Buying a plant transfers future operating flows. Its lifetime report includes activity before the purchase.

The transport market pays carriers upon delivery, separately from factory invoices. This external source represents customers' transport spending. Freight rates rise as destination inputs run short. Passenger arrivals depend on both cities' populations and the business cycle. The distance premium tapers after 160 km. Deliveries and local consumption support population growth. Population has no modeled outmigration, and the cycle is deterministic.

All company money is in whole dollars. Save validation checks the identity

```
cash = initial + grants + debt + equity + revenue - expenses - capital - dividends
```

Capital tracks net investment including train trade-ins, securities and asset disposals. Demolition has no refund and retains platforms. The resulting investment measure is historical net spending. It does not mark assets to market or depreciate them. Operating receipts include rival dividends and owned factory sales. Operating expenses include line and train costs, input purchases, repairs, plant costs and interest rounded daily at 6% annually. Banks, contractors, public investors and passengers are external sources and sinks. Creative subsidies appear explicitly as grants.

The indicative share quote uses cash less debt, 75% of net capital spending and three times exponentially smoothed annualized earnings, subject to a minimum. New issues and buybacks adjust outside financing. Holdings are in 10% units up to 80%, with no voting control. Healthy AI companies can distribute year-end dividends. Receivership at cash below −$50,000 suspends departures when bankruptcy rules apply. Financing can restore operations. There is no forced liquidation or restructuring process.

## Managers and difficulty

AI enters at 45-day intervals beginning on day 46. Aggression controls replanning frequency, cash reserves and competitive overlap tolerance. Odd-numbered competitors favor industry corridors. Others consider passenger opportunities too. They score round-trip projected annual net over capital cost, weighted for network synergy and competition. Purchases use the same prices, command validation, physical operation and limited shared stock as the player. Surplus capital can buy profitable factories. Managers cap expansion at 10 plus company index lines. They lack portfolio rebalancing, takeovers and rescue financing. The player can delegate expansion at a 90-day cadence with a cash reserve. The manager never borrows or disposes of assets.

The preset multipliers and starting capitals are in `web/world.js`. Custom starting cash applies only to the player. Rivals receive their preset capital. Steam is always available as the baseline abstraction. Historical mode introduces the diesel and electric classes in 1930 and 1960 respectively, without confiscating existing equipment.

## Reproduction and limits

Run `node --test test/sim.test.js` and `node test/benchmark.js`. The tests cover save replay and rejection, disconnected and invalid operations, electrification, forecast versus actual delivery, multistop processing, competition, signalling, station pressure, deficit recovery and a century of operation. In the Balanced seed 42 century run, four rivals plus the player manager remained cumulatively profitable without grants. This is one regression fixture. In a separate Expert experiment the player manager and one competitor entered receivership.

Observed Node 24.22.3 on Linux x86-64 AMD EPYC 7763 cloud instance with 4 CPU quota, 32 GiB memory. Single process, headless simulation only, no rendering. Alpine seed 42, 15 towns, 105 player links all doubled, four platforms per town, four rivals, Creative subsidies with failures and market cycles enabled. One year warm-up followed by one year unthrottled including a moving-train count per day.

Moving counts are end-of-day snapshots of running trains between stations. Trains stopped at signals, loading in yards or being serviced are excluded. The mixed player fleet alternates steam and diesel. The uniform player fleet uses only steam. Both runs include the same four AI competitors at setup.

| Engines | Player trains | Total at end | Total links | Mean in motion | ms/day | State kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mixed | 50 | 64 | 119 | 58 | 0.124 | 41 |
| Mixed | 500 | 510 | 115 | 274 | 0.472 | 155 |
| Mixed | 1,000 | 1,006 | 111 | 516 | 0.972 | 283 |
| Mixed | 2,000 | 2,006 | 111 | 880 | 1.345 | 538 |
| Steam | 50 | 64 | 119 | 58 | 0.072 | 41 |
| Steam | 500 | 509 | 114 | 478 | 0.340 | 156 |
| Steam | 1,000 | 1,007 | 112 | 935 | 0.816 | 285 |
| Steam | 2,000 | 2,005 | 110 | 1,630 | 1.767 | 540 |

The earlier single-block-per-direction implementation averaged 202 moving trains in the mixed 2,000 case. Multiple sections raised this to 880 without skipping train physics. Faster locomotives catch slower trains, then repeatedly stop for signals. Uniform speed reduces these queues. This benchmark exercised 2,000 active player trains but did not sustain 2,000 simultaneously moving trains. It excludes browser rendering and does not establish frame rate.

## Dispatch and accounting update

A player may specify an intermediate stop. The planner joins two shortest paths, rejecting backtracking or missing links. The dispatcher tests all compatible, affordable engine and car combinations on both directions of each leg. It ranks by estimated net per day divided by purchase price. This projection holds current orders fixed, ignores congestion and includes the line cost for each leg traversed. It is a comparison, not a guarantee. At stations, cars can be added at list price or sold for half, and paid maintenance can be ordered manually.

Executive decisions use both the cash reserve and a per-decision spending limit. Managers can favor production links or non-production passenger corridors. If authorized, a manager can substitute a Ranger for a profitable, worn Pioneer at a station, subject to the same spending policy and historical availability. Executive decisions occur once per 90 days. The reserve limits purchases and cannot prevent later operating losses. The Finance panel uses nine cumulative snapshots to calculate up to eight completed 90-day statements plus the current partial period.
