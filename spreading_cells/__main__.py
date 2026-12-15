"""Command line interface for solving, replaying, checking and benchmarking."""

import argparse
import json
import statistics
import sys
from dataclasses import asdict
from time import perf_counter_ns

from .reference import next_line
from .search import METHODS, parse, replay, solve

SAMPLES = ("01110", "111111", "10111101", "11111111", "1111111111")


def independent_replay(line, result):
    for move in result.moves:
        line = next_line(line, move)
    return line


def verify(width, emit):
    checked = 0
    for n in range(1, width + 1):
        for i in range(1 << n):
            line = f"{i:0{n}b}"
            results = {m: solve(line, m) for m in ("oracle", "bfs", "ids", "ida", "sweep")}
            for method, result in results.items():
                if result.status != "solved" or "1" in independent_replay(line, result):
                    raise AssertionError((line, result))
                if method == "bfs" and result.moves != results["oracle"].moves:
                    raise AssertionError((line, "BFS path mismatch"))
                if method != "sweep" and len(result.moves) != len(results["oracle"].moves):
                    raise AssertionError((line, method, results))
            checked += 1
            if emit:
                print(json.dumps({"line": line, "paths": {
                    m: r.moves for m, r in results.items()}}))
    if not emit:
        print(f"Verified {checked} boards of widths 1–{width}: "
              "Oracle = BFS = IDS = IDA* in length; all exact and sweep paths replayed.")


def benchmark(lines, repeat, seed, limit, as_json):
    rows = []
    for line in lines:
        parse(line)
        for method in METHODS:
            args = dict(limit=limit, seed=seed)
            result = solve(line, method, **args)  # Warm-up is not timed.
            if result.status == "solved" and "1" in independent_replay(line, result):
                raise AssertionError((line, result))
            timings = []
            for _ in range(repeat):
                start = perf_counter_ns()
                trial = solve(line, method, **args)
                timings.append(perf_counter_ns() - start)
                if trial != result:
                    raise AssertionError("non-reproducible result for fixed seed")
            rows.append(dict(line=line, method=method, status=result.status,
                             moves=len(result.moves), expanded=result.expanded,
                             generated=result.generated,
                             median_us=round(statistics.median(timings) / 1000, 2)))
    if as_json:
        print(json.dumps({"repeat": repeat, "seed": seed, "limit": limit, "rows": rows}))
        return
    print(f"{'line':<24} {'method':<7} {'status':<8} moves expanded generated median_us")
    for row in rows:
        print("{line:<24} {method:<7} {status:<8} {moves:>5} {expanded:>8} "
              "{generated:>9} {median_us:>9.2f}".format(**row))


def positive(value):
    n = int(value)
    if n <= 0:
        raise argparse.ArgumentTypeError("must be positive")
    return n


def main():
    parser = argparse.ArgumentParser(description="Clear a line of spreading cells.")
    commands = parser.add_subparsers(required=True, dest="command")
    run = commands.add_parser("solve", help="find a path")
    run.add_argument("line")
    run.add_argument("--method", choices=METHODS, default="ida")
    run.add_argument("--trace", action="store_true")
    run.add_argument("--steps", type=positive, default=500, help="annealing proposals")
    rep = commands.add_parser("replay", help="validate one-based positions")
    rep.add_argument("line")
    rep.add_argument("moves", type=int, nargs="*")
    bench = commands.add_parser("bench", help="warm up, then report medians")
    bench.add_argument("lines", nargs="*", default=SAMPLES)
    bench.add_argument("--repeat", type=positive, default=7)
    for cmd in (run, bench):
        cmd.add_argument("--seed", type=int, default=7)
        cmd.add_argument("--limit", type=positive, default=200_000)
        cmd.add_argument("--json", action="store_true")
    check = commands.add_parser("verify", help="exhaustively compare to the BFS oracle")
    check.add_argument("--max-width", type=int, choices=range(1, 11), default=8)
    check.add_argument("--jsonl", action="store_true", help="one path record per board")
    args = parser.parse_args()
    try:
        if args.command == "verify":
            verify(args.max_width, args.jsonl)
        elif args.command == "bench":
            benchmark(args.lines, args.repeat, args.seed, args.limit, args.json)
        elif args.command == "replay":
            print("\n".join(replay(args.line, args.moves)))
        else:
            result = solve(args.line, args.method, seed=args.seed,
                           steps=args.steps, limit=args.limit)
            frames = replay(args.line, result.moves)
            if args.json:
                record = dict(line=args.line, **asdict(result), optimal=result.optimal)
                if args.trace:
                    record["frames"] = frames
                print(json.dumps(record))
            else:
                print(f"{result.method}: {result.status} | moves={len(result.moves)} "
                      f"expanded={result.expanded} generated={result.generated}")
                print("positions:", *result.moves)
                if args.trace:
                    print("\n".join(frames))
            return 0 if result.status == "solved" else 1
    except ValueError as exc:
        parser.error(str(exc))
    return 0


if __name__ == "__main__":
    sys.exit(main())
