# Exact search, checks and benchmarks

## Why the score changes sign

Let V(S) be the optimal final margin from the perspective of the player about to move. The empty board is worth 0. If a move takes k discs and leaves T, its value to the current player is k − V(T). The solver maximizes that quantity over legal rows and columns.

The C++ search passes the transformed window [k − beta, k − alpha] to the opponent. It stores exact scores, lower bounds and upper bounds separately so a cutoff is never reused as an unqualified exact value. Each solve starts with a fresh table. For a fixed starting position every reachable state is determined by some subset of removed rows and columns: at most 2^(height + width) subsets, often with duplicate outcomes.

The 64-bit version assigns eight slots to each row and uses a mask plus population count. The array backend clears the selected cells in a copied array and constructs a key only in cached mode. Both visit rows before columns. Only a strict score improvement changes the chosen move.

## Independent verification

- `make test`: a separate, unpruned alternating max/min evaluator uses strings and loops over individual cells. It verifies the move and margin of both representations with caching on and off for every board whose height and width are independently 1–3 (**682** boards), plus three fixtures at 4×4, 5×5 and 8×8. Validation covers invalid input, empty lines, bit 63 and a full 8×8 backend cross-check.
- `make web-test`: the browser's exact dynamic program uses compact masks and no alpha-beta pruning. It agrees with the C++ CLI on 682 small boards, 128 seeded larger boards and two hand-picked cases. Self-play must reproduce the predicted margin. Interactive CLI tests cover hints, undo, bad input, two-player scoring and a draw.
- `node tests/exhaustive4.cjs`: run after `make`. All **65,536** 4×4 positions are compared between the default native solver and the browser solver, including the tie-broken move. This is a cross-implementation check, not a claim that the naive minimax oracle was run over all 4×4 boards.
- The browser caps each dimension at five for touch targets and small integer masks. Its state values and move rules match the CLI; its work count is not a C++ timing estimate.

## Reproduce a comparison

```sh
make
./build/rowgame bench 11111/11011/10111/01101/11110 --repeat 21
```

Example: Linux, GCC 14.2.0, `-std=c++20 -O3`. One untimed warm-up per configuration, then 21 independent solves using a monotonic clock. The median includes search, table allocation and destruction, not CLI startup, parsing, rendering or printing. Every timed run checks the move, score and visit count against its warm-up. The four configurations all chose **r1**, with margin **+2**.

| Board representation | Cache | Visits | Table hits | Cutoffs | Median µs |
| --- | --- | ---: | ---: | ---: | ---: |
| Array | Off | 5,075 | 0 | 2,149 | 109.77 |
| Array | On | 1,114 | 667 | 319 | 119.12 |
| Bitboard | Off | 5,075 | 0 | 2,149 | 73.21 |
| Bitboard | On | 1,114 | 667 | 319 | 50.42 |

Visits include terminal positions and table hits. A hit means a stored exact score or bound was found; not all hits end the search. Cutoffs count early exits from move loops, excluding table returns. Caching reduced visits by 78.0% in this fixture. With the array representation, key construction and hashing outweighed that saving in this run. Time varies with the host, board and move order. No timing threshold is required to pass the tests.
