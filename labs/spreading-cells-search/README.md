# Spreading Cells Search

**[Demo instructions](../../README.md#browser-demos)** · Launch this lab from the collection or open its standalone page below.

**Remove one live cell. Every survivor spreads to its immediate neighbors. How few moves will clear the line?**

Compare five strategies and a separate reference solver. On `10111101`, exact search needs **10 moves**; a quick sweep takes **12**. The interactive replay shows where their paths diverge.

## Start here

- **Browser:** Open [site/index.html](site/index.html) from a local checkout. No build, account or data download. Enter up to 12 cells, select **Compare**, then choose a solver and play or scrub its route.
- **CLI:** Python 3.10+ with the standard library. Run the following commands from this lab directory. No installation is required. On Windows, substitute `py -3` for `python3`.

```sh
python3 -m spreading_cells solve 11011 --method ida --trace
```

```text
ida: solved | moves=5 expanded=9 generated=21
positions: 1 4 2 3 4
11011
10111
01010
00101
00010
00000
```

Positions start at **1 from the left**. A move must remove a live cell (`1`). Each remaining cell then activates its immediate neighbors **simultaneously**. A cell does not automatically persist; edges do not wrap. For instance, removing position 1 from `101` leaves a survivor at position 3, which activates only position 2.

```sh
python3 -m spreading_cells replay 101 1 2
python3 -m spreading_cells solve 10111101 --method bfs --json
python3 -m spreading_cells solve 10111101 --method sweep
python3 -m spreading_cells solve 01110 --method anneal --seed 7 --steps 500
python3 -m spreading_cells bench 10111101 1111111111 --repeat 21
```

## Choosing a method

| Method | Behavior | Guarantees on completion |
| --- | --- | --- |
| `bfs` | Queue integer masks and store one parent per state | Shortest path |
| `oracle` | Independent breadth-first search using strings and neighbor scattering | Shortest path |
| `ids` | Iterative depth limits and duplicate-state pruning within each pass | Shortest path |
| `ida` (default) | IDS with an admissible adjacent-pair lower bound | Shortest path |
| `sweep` | Traverse the interior, then reverse direction | Legal construction; not necessarily shortest |
| `anneal` | Seeded proposals, cooling and acceptance based on live-cell count | May stop without clearing the board |

The CLI accepts 1–24 cells. Exact searches can use substantial time or memory. `--limit` defaults to 200,000 expansions or attempted steps. Exit codes: **0** completed, **1** budget exhausted or annealing stopped, **2** bad input. A budget result does not mean “unsolvable.” Only accepted moves appear in an annealing path.

## Check the claims

```sh
python3 -m unittest discover -s tests -v
python3 -m spreading_cells verify --max-width 10
node tests/web.cjs
```

The first two commands need only Python. The last uses Node.js 18+ and Python to compare the browser's three paths against the CLI. With GNU Make, `make check` runs the quick suite (widths 1–8). For the optional UI test, install Playwright for Node in a development checkout, install its Chromium browser, then run `node tests/browser.cjs`. Set `CHROMIUM_PATH` to use an existing browser executable.

The full check covered **2,046 boards** of widths 1–10. On ten occupied cells, the mask BFS and reference BFS expanded the same 72 positions. In one 21-run comparison the mask version took **111 µs** versus **658 µs** median. [Algorithm notes and measurements](BENCHMARKS.md) explain what was timed and why the fastest method depends on the board.

No open-source license has been granted.
