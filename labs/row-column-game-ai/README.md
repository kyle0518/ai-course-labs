# Row / Column Game AI

**[Demo instructions](../../README.md#browser-demos)** · Launch this lab from the collection or open its standalone page below.

Take every disc in a **nonempty row or column**. Each disc scores one point. Players alternate until the board is clear, and the higher score wins. This project includes a playable browser game and a C++20 solver that finds the best move under perfect play.

## Play first

Open [site/index.html](site/index.html) from a local checkout. No server or dependencies are needed. Pick a row or column label, ask for a **Hint**, or choose **Two players**. Undo rewinds your last turn and the computer's response. A custom board can have up to 5 rows and 5 columns.

Try `110/001/011`. The first move recommended by the solver is **r1**, worth two points immediately. With perfect follow-up play, the first player wins **3–2**. The reported margin is the *future point difference*, not the number of discs on the selected line.

## Build the CLI

Use a C++20 compiler with `std::popcount` support and GNU Make. No third-party C++ libraries or downloads are required. From this lab directory:

```sh
make
./build/rowgame solve 110/001/011
./build/rowgame play 110/001/011
```

```text
Move: r1 | margin: 1 | nodes: 38 | cache hits: 12 | cutoffs: 10
```

Without Make: `c++ -std=c++20 -O3 -Isrc src/main.cpp -o rowgame`. Use `./rowgame` in place of `./build/rowgame` below. On Windows, use WSL or a C++20 toolchain and run the resulting executable from the repository root.

- Write each row with `1` for a disc and `0` for a gap. Separate equal-length rows with `/`. The CLI supports **1×1 through 8×8**, including rectangular boards.
- Use `r1` for the first row or `c2` for the second column. During play, type `hint`, `undo` or `quit`. Empty lines and invalid coordinates do not consume a turn.
- Ties in move value favor the first row, then later rows, then columns in increasing order. An empty board returns move `-` and margin zero.

```sh
./build/rowgame play 10/11 --two
./build/rowgame new 4 5 --seed 42
./build/rowgame solve 110/001/011 --board array --plain
./build/rowgame solve 110/001/011 --json
printf '110/001/011\n00/00\n' | ./build/rowgame batch
./build/rowgame bench --repeat 21
```

The default solver uses a 64-bit bitboard, alpha-beta pruning and a transposition table. `--board array` uses a separate array transition. `--plain` disables the cache and is limited to at most ten nonempty rows and columns combined. The benchmark compares all four combinations and uses that same limit.

## Test and compare

```sh
make test
make web-test
node tests/exhaustive4.cjs
```

`make test` compares all four native variants to independent exhaustive minimax on 682 boards plus three larger fixtures. `make web-test` needs Node.js 18+ and checks the CLI and 812 browser positions. `make check` runs both. The separate exhaustive script checks every 4×4 position. For an optional UI test, install Playwright for Node and its Chromium browser in a development checkout, then run `node tests/browser.cjs`. Set `CHROMIUM_PATH` to use a local Chromium executable.

On the included 5×5 example, caching cut search visits from **5,075 to 1,114** while preserving the move and margin. The array version did not always get faster. See [algorithm, timing and limitations](BENCHMARKS.md).

No open-source license has been granted.
