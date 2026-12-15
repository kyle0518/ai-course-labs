# Correctness and performance

## How the independent checks work

The reference BFS represents an entire line as a string, scatters each survivor into its valid neighboring slots and stores predecessor strings. The optimized solver instead encodes the leftmost cell as bit zero. After removing one bit from the state, it combines left and right shifts, then masks the result to the line width. Neither the transition nor the frontier is shared between the two BFS implementations.

`python3 -m spreading_cells verify --max-width 10` enumerates all 2,046 lines of widths 1 through 10, including every all-zero board. It checks that:

1. Both BFS implementations return identical paths.
2. IDS and IDA* match the independent BFS length.
3. All of these paths and the sweep legally clear the board under the independent string transition.

The unit tests also check the lower bound on every edge through width 8 and replay 40 seeded annealing runs, including partial routes. The browser test checks 510 boards × three paths against Python, plus examples through width 12.

## Why the IDA* estimate is safe

Pair adjacent positions without overlap. Every live cell in a pair, unless removed, activates its partner. Distinct paired survivors therefore activate distinct paired positions, so a move can decrease the live count inside the covered positions by at most one.

On even lengths, all cells can be paired. On odd lengths, one position must be left out; any odd **one-based** position can be omitted. Omit an empty one if possible. Otherwise subtract one live cell from the count. A nonempty board always needs at least one move. The maximum of these lower bounds is admissible and consistent. The search increases its threshold to the smallest exceeded value and resets its best-depth table each pass.

The sweep targets positions 2 through n−1 and then reverses, repeating the turning position. If a target is already empty, it removes the first live cell instead so time still advances. Widths 1 and 2 are handled separately. Unlike the exact solvers, the sweep is not an optimality certificate.

## Reproduce a comparison

```sh
python3 -m spreading_cells bench 10111101 1111111111 --repeat 21
```

Observed on Linux, CPython 3.12.16. Each board/method gets one untimed warm-up, then 21 fresh solves timed by `perf_counter_ns`. The median includes parsing and path construction; it excludes CLI startup, rendering, verification and printing. Time depends on the host. Counts use the same move order and seed 7.

| Line | Method | Moves | Expanded | Generated | Median µs |
| --- | --- | ---: | ---: | ---: | ---: |
| 10111101 | String BFS | 10 | 39 | 180 | 173.91 |
| 10111101 | Mask BFS | 10 | 39 | 180 | 44.05 |
| 10111101 | IDS | 10 | 628 | 3,312 | 1,448.22 |
| 10111101 | IDA* | 10 | 97 | 478 | 325.76 |
| 1111111111 | String BFS | 16 | 72 | 418 | 658.09 |
| 1111111111 | Mask BFS | 16 | 72 | 418 | 110.97 |
| 1111111111 | IDS | 16 | 1,526 | 10,383 | 5,711.39 |
| 1111111111 | IDA* | 16 | 300 | 2,046 | 1,875.41 |

The mask BFS was about 3.95× and 5.93× as fast as the string oracle in these runs. On the ten-cell example, IDA* expanded about 80% fewer positions than IDS, but it still retried states across thresholds. It was slower than BFS here.

An expansion means exploring the children of a nonterminal search position. Generated counts include attempted successors before duplicate pruning. For the non-search methods, the CLI counts sweep steps and annealing proposals instead; these are not comparable to search expansions. On `10111101` the sweep took 12 moves, while seeded annealing stopped after 500 proposals without solving. Neither is included in the optimal-path timing table.
