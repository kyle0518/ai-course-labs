"""Exact and heuristic solvers. The leftmost displayed cell is bit zero."""

import math
import random
from collections import deque
from dataclasses import dataclass

from .reference import bfs as oracle

METHODS = ("oracle", "bfs", "ids", "ida", "sweep", "anneal")
MAX_WIDTH = 24


@dataclass(frozen=True)
class Result:
    method: str
    status: str
    moves: tuple[int, ...]
    expanded: int
    generated: int
    passes: int

    @property
    def optimal(self) -> bool:
        return self.method in {"oracle", "bfs", "ids", "ida"} and self.status == "solved"


def parse(line: str) -> int:
    if not 1 <= len(line) <= MAX_WIDTH or set(line) - {"0", "1"}:
        raise ValueError(f"expected 1–{MAX_WIDTH} binary digits, e.g. 11011")
    return int(line[::-1], 2)


def bits(mask: int):
    """Yield one-hot moves from left to right."""
    while mask:
        bit = mask & -mask
        yield bit
        mask ^= bit


def step(state: int, bit: int, full: int) -> int:
    survivors = state ^ bit
    return ((survivors << 1) | (survivors >> 1)) & full


def replay(line: str, moves) -> list[str]:
    state = parse(line)
    full = (1 << len(line)) - 1
    frames = [line]
    for position in moves:
        if not 1 <= position <= len(line) or not state & (1 << (position - 1)):
            raise ValueError(f"illegal move {position} on {frames[-1]}")
        state = step(state, 1 << (position - 1), full)
        frames.append(format(state, f"0{len(line)}b")[::-1])
    return frames


def unmatched_mask(width: int) -> int:
    # In odd width a maximum path matching can leave any even index unmatched.
    return sum(1 << i for i in range(0, width, 2)) if width % 2 else 0


def lower_bound(state: int, unmatched: int) -> int:
    """Best count of occupied vertices covered by an adjacent-pair matching."""
    lost = int(bool(unmatched) and (state & unmatched) == unmatched)
    return max(int(bool(state)), state.bit_count() - lost)


def _bit_bfs(width: int, state: int, limit: int) -> Result:
    """Queue integer masks; do not allocate a new string on every transition."""
    full = (1 << width) - 1
    queue = deque([state])
    parent = {state: None}
    expanded = generated = 0
    while queue:
        current = queue.popleft()
        if not current:
            path = []
            while parent[current] is not None:
                current, move = parent[current]
                path.append(move)
            return Result("bfs", "solved", tuple(reversed(path)), expanded, generated, 1)
        if expanded >= limit:
            return Result("bfs", "budget", (), expanded, generated, 1)
        expanded += 1
        for bit in bits(current):
            child = step(current, bit, full)
            generated += 1
            if child not in parent:
                parent[child] = (current, bit.bit_length())
                queue.append(child)
    raise AssertionError("every valid line has a solution")


def _deepen(line: str, state: int, method: str, limit: int) -> Result:
    full = (1 << len(line)) - 1
    unmatched = unmatched_mask(len(line))
    estimate = method == "ida"
    bound = lower_bound(state, unmatched) if estimate else 0
    path = []
    expanded = generated = passes = 0

    class Exhausted(Exception):
        pass

    def visit(current: int, depth: int) -> bool:
        nonlocal expanded, generated, next_bound
        score = depth + (lower_bound(current, unmatched) if estimate else 0)
        if score > bound:
            next_bound = min(next_bound, score)
            return False
        if not current:
            return True
        # A shallower visit has at least the same available suffix budget.
        if seen.get(current, math.inf) <= depth:
            return False
        if expanded >= limit:
            raise Exhausted
        seen[current] = depth
        expanded += 1
        for bit in bits(current):
            path.append(bit.bit_length())
            generated += 1
            if visit(step(current, bit, full), depth + 1):
                return True
            path.pop()
        return False

    while True:
        seen = {}
        next_bound = math.inf
        passes += 1
        try:
            if visit(state, 0):
                return Result(method, "solved", tuple(path), expanded, generated, passes)
        except Exhausted:
            return Result(method, "budget", (), expanded, generated, passes)
        if next_bound == math.inf:
            raise AssertionError("no next threshold on a solvable board")
        bound = next_bound


def _sweep(width: int, state: int, limit: int) -> Result:
    full = (1 << width) - 1
    path = []
    if width <= 2:
        targets = range(width)
    else:
        targets = [*range(1, width - 1), *range(width - 2, 0, -1)]
    for index in targets:
        if not state or len(path) >= limit:
            break
        bit = 1 << index
        if not state & bit:
            # Advance time with a legal move even if the target is already vacant.
            bit = state & -state
        path.append(bit.bit_length())
        state = step(state, bit, full)
    return Result("sweep", "budget" if state else "solved", tuple(path),
                  len(path), len(path), 1)


def _anneal(width: int, state: int, limit: int, seed: int, steps: int) -> Result:
    full = (1 << width) - 1
    rng = random.Random(seed)
    path = []
    attempts = 0
    while state and attempts < min(steps, limit):
        bit = rng.choice(tuple(bits(state)))
        nxt = step(state, bit, full)
        delta = nxt.bit_count() - state.bit_count()
        temperature = max(0.05, 2.0 * (0.98 ** attempts))
        attempts += 1
        if delta <= 0 or rng.random() < math.exp(-delta / temperature):
            path.append(bit.bit_length())
            state = nxt
    status = "solved" if not state else ("budget" if limit < steps else "stopped")
    return Result("anneal", status, tuple(path), attempts, attempts, 1)


def solve(line: str, method: str = "ida", *, limit: int = 200_000,
          seed: int = 7, steps: int = 500) -> Result:
    state = parse(line)
    if limit <= 0 or steps <= 0:
        raise ValueError("limit and steps must be positive")
    if method == "bfs":
        return _bit_bfs(len(line), state, limit)
    if method == "oracle":
        path, expanded, generated = oracle(line, limit)
        return Result(method, "budget" if path is None else "solved",
                      path or (), expanded, generated, 1)
    if method in {"ids", "ida"}:
        return _deepen(line, state, method, limit)
    if method == "sweep":
        return _sweep(len(line), state, limit)
    if method == "anneal":
        return _anneal(len(line), state, limit, seed, steps)
    raise ValueError(f"unknown method: {method}")
