import json
import subprocess
import sys
import unittest

from spreading_cells.reference import next_line
from spreading_cells.search import (METHODS, bits, lower_bound, parse, replay, solve,
                                    step, unmatched_mask)


class Rules(unittest.TestCase):
    def test_nonwrapping(self):
        self.assertEqual(replay("101", [1, 2]), ["101", "010", "000"])
        self.assertEqual(replay("111", [2]), ["111", "010"])

    def test_invalid(self):
        for line in ("", "010 11", "x", "1" * 25):
            with self.assertRaises(ValueError):
                solve(line)
        for move in (0, 2, 4):
            with self.assertRaises(ValueError):
                replay("101", [move])
        with self.assertRaises(ValueError):
            solve("101", "made-up")

    def test_bound_and_transition(self):
        for width in range(1, 9):
            unmatched = unmatched_mask(width)
            for mask in range(1 << width):
                line = f"{mask:0{width}b}"[::-1]
                self.assertEqual(parse(line), mask)
                for bit in bits(mask):
                    child = step(mask, bit, (1 << width) - 1)
                    self.assertEqual(child, parse(next_line(line, bit.bit_length())))
                    self.assertLessEqual(lower_bound(mask, unmatched),
                                         1 + lower_bound(child, unmatched))


class Search(unittest.TestCase):
    def test_empty_and_single(self):
        for method in METHODS:
            self.assertEqual(solve("000", method).moves, ())
            self.assertEqual(solve("1", method).moves, (1,))
            self.assertEqual(len(solve("11", method).moves), 2)

    def test_budget(self):
        for method in METHODS:
            result = solve("11111", method, limit=1)
            self.assertEqual(result.status, "budget")
            self.assertFalse(result.optimal)
            self.assertEqual(result.expanded, 1)

    def test_annealing_replay(self):
        line = "111001011"
        for seed in range(40):
            result = solve(line, "anneal", steps=120, seed=seed)
            self.assertEqual(result, solve(line, "anneal", steps=120, seed=seed))
            state = line
            for move in result.moves:
                state = next_line(state, move)
            self.assertEqual(result.status == "solved", "1" not in state)
            self.assertLessEqual(len(result.moves), result.generated)

    def test_exhaustive_small(self):
        for n in range(1, 8):
            for i in range(1 << n):
                line = f"{i:0{n}b}"
                oracle = solve(line, "oracle")
                self.assertEqual(oracle.moves, solve(line, "bfs").moves)
                for method in ("ids", "ida", "sweep"):
                    with self.subTest(line=line, method=method):
                        result = solve(line, method)
                        self.assertEqual(result.status, "solved")
                        self.assertNotIn("1", replay(line, result.moves)[-1])
                        if method != "sweep":
                            self.assertEqual(len(oracle.moves), len(result.moves))


class CLI(unittest.TestCase):
    def invoke(self, *args):
        return subprocess.run([sys.executable, "-B", "-m", "spreading_cells", *args],
                              capture_output=True, text=True)

    def test_entrypoint(self):
        run = self.invoke("solve", "111", "--json", "--trace")
        self.assertEqual(run.returncode, 0)
        self.assertEqual(json.loads(run.stdout)["frames"], ["111", "010", "000"])
        self.assertEqual(self.invoke("solve", "11", "--limit", "1").returncode, 1)
        self.assertEqual(self.invoke("replay", "101", "2").returncode, 2)
        self.assertEqual(self.invoke("solve", "10x").returncode, 2)
        bench = self.invoke("bench", "101", "--repeat", "1", "--json")
        self.assertEqual(len(json.loads(bench.stdout)["rows"]), len(METHODS))


if __name__ == "__main__":
    unittest.main()
