# AI Course Labs

**[Live Demos](https://kyle0518.github.io/ai-course-labs/)** · [Regression](https://kyle0518.github.io/ai-course-labs/mlp-regression/) · [Spreading Cells](https://kyle0518.github.io/ai-course-labs/search/) · [Row / Column](https://kyle0518.github.io/ai-course-labs/row-column-game-ai/)

Three hands-on experiments in neural regression, exact search, and adversarial game solving. Each lab runs independently, with a command-line tool, reproducible tests, and an interactive browser demo.

| Lab | What to try | Tools |
| --- | --- | --- |
| [MLP Regression](labs/mlp-regression/README.md) | Train Adam and SGD on identical data, then compare the fits and loss curves. | Node.js CLI, browser |
| [Spreading Cells Search](labs/spreading-cells-search/README.md) | Compare the shortest clear with a quick sweep, and replay the moves. | Python CLI, browser |
| [Row / Column Game AI](labs/row-column-game-ai/README.md) | Play against an exact opponent, ask for a hint, or challenge a friend. | C++ CLI, browser |

## Browser demos

From the repository root, use Python 3.10+ and GNU Make:

```sh
make serve
```

Open [the local home page](http://127.0.0.1:8080/) and choose a lab. Direct routes are [MLP Regression](http://127.0.0.1:8080/mlp-regression/), [Spreading Cells](http://127.0.0.1:8080/search/), and [Row / Column](http://127.0.0.1:8080/row-column-game-ai/). The demos require no account, network calls, model downloads or external dataset. Use a current browser with JavaScript enabled. Use `make serve PORT=8081` if port 8080 is already in use.

## Run the command-line tools

- **MLP Regression:** Node.js 20+.
- **Spreading Cells:** Python 3.10+; standard library only.
- **Row / Column:** GNU Make and a C++20 compiler (for example, GCC or Clang).

Run each set of commands from its lab directory, or start from the root:

```sh
(cd labs/mlp-regression && node cli.mjs compare --axis optimizer)
(cd labs/spreading-cells-search && python3 -m spreading_cells solve 11011 --method ida --trace)
make -C labs/row-column-game-ai
./labs/row-column-game-ai/build/rowgame solve 110/001/011
```

Each lab README describes the rules, algorithms, examples and limitations, and links its benchmark notes.

## Verify and build

```sh
make check            # CLI, gradient, search and solver parity tests
make site             # builds the allowlisted static artifact into _site/
```

Run the full browser smoke test separately with Playwright and Chromium:

```sh
npm install --no-save --no-package-lock playwright@1.62.1
npx playwright install chromium
make browser
```

If using a system browser, pass `CHROMIUM_PATH=/absolute/path/to/chromium make browser`. The test serves the artifact at `/ai-course-labs/` to catch errors that only appear on project Pages sites. GitHub Actions runs checks on pushes and pull requests; an explicit main-branch dispatch can publish the same verified artifact after Pages is configured.

## Scope

These are independent educational implementations and synthetic examples, not an archive of a course, original submissions, datasets or assignment handouts. No open-source license has been granted.
