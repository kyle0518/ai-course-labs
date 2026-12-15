"""Slow, independent string-based oracle. No bitboard or search code is shared."""

from collections import deque


def next_line(line: str, position: int) -> str:
    """Remove the selected cell, then scatter every survivor to its neighbors."""
    if not 1 <= position <= len(line) or line[position - 1] != "1":
        raise ValueError("move must select an occupied position")
    result = ["0"] * len(line)
    for index, cell in enumerate(line):
        if cell == "0" or index + 1 == position:
            continue
        if index > 0:
            result[index - 1] = "1"
        if index + 1 < len(line):
            result[index + 1] = "1"
    return "".join(result)


def bfs(line: str, limit: int) -> tuple[tuple[int, ...] | None, int, int]:
    """First path at minimum depth; None means the expansion budget was reached."""
    queue = deque([line])
    parent = {line: None}
    expanded = generated = 0
    while queue:
        current = queue.popleft()
        if "1" not in current:
            moves = []
            while parent[current] is not None:
                current, move = parent[current]
                moves.append(move)
            return tuple(reversed(moves)), expanded, generated
        if expanded >= limit:
            return None, expanded, generated
        expanded += 1
        for pos, cell in enumerate(current, start=1):
            if cell == "0":
                continue
            nxt = next_line(current, pos)
            generated += 1
            if nxt not in parent:
                queue.append(nxt)
                parent[nxt] = (current, pos)
    raise AssertionError("every valid board has a constructive sweep")
