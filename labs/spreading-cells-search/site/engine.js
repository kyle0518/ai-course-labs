"use strict";
// Pure engine used by the browser and by the Node/Python parity test.
const Cells = (() => {
  function parse(line) {
    if (!/^[01]{1,12}$/.test(line)) throw new Error("Enter 1 to 12 zeros or ones.");
    return Number.parseInt([...line].reverse().join(""), 2);
  }
  function format(mask, n) {
    return [...mask.toString(2).padStart(n, "0")].reverse().join("");
  }
  function step(state, bit, full) {
    const rest = state ^ bit;
    return ((rest << 1) | (rest >>> 1)) & full;
  }
  function replay(line, path) {
    let state = parse(line);
    const frames = [line], full = (1 << line.length) - 1;
    for (const pos of path) {
      const bit = 1 << (pos - 1);
      if (!Number.isInteger(pos) || pos < 1 || pos > line.length || !(state & bit))
        throw new Error("Illegal move");
      state = step(state, bit, full);
      frames.push(format(state, line.length));
    }
    return frames;
  }
  function solve(line, method) {
    const initial = parse(line), n = line.length, full = (1 << n) - 1;
    const path = [];
    let expanded = 0;
    if (method === "bfs") {
      const queue = [initial], parent = new Map([[initial, null]]);
      for (let i = 0; i < queue.length; i++) {
        const state = queue[i];
        if (!state) break;
        expanded++;
        for (let b = 1, pos = 1; b <= full; b *= 2, pos++) {
          if (!(state & b)) continue;
          const next = step(state, b, full);
          if (parent.has(next)) continue;
          parent.set(next, [state, pos]);
          queue.push(next);
        }
      }
      for (let s = 0; s !== initial;) {
        const [p, a] = parent.get(s);
        path.unshift(a);
        s = p;
      }
    } else if (method === "ida") {
      const unmatched = n % 2 ? (full & 0x5555) : 0;
      function heuristic(s) {
        let count = 0;
        for (let m = s; m; m &= m - 1) count++;
        const lost = unmatched && (s & unmatched) === unmatched ? 1 : 0;
        return Math.max(s ? 1 : 0, count - lost);
      }
      let threshold = heuristic(initial);
      while (true) {
        const seen = new Map();
        let next = Infinity;
        function visit(s, depth) {
          const f = depth + heuristic(s);
          if (f > threshold) { next = Math.min(next, f); return false; }
          if (!s) return true;
          if (seen.has(s) && seen.get(s) <= depth) return false;
          seen.set(s, depth);
          expanded++;
          for (let b = 1, pos = 1; b <= full; b *= 2, pos++) {
            if (!(s & b)) continue;
            path.push(pos);
            if (visit(step(s, b, full), depth + 1)) return true;
            path.pop();
          }
          return false;
        }
        if (visit(initial, 0)) break;
        if (!Number.isFinite(next)) throw new Error("No next threshold");
        threshold = next;
      }
    } else if (method === "sweep") {
      const targets = [];
      if (n <= 2) {
        for (let i = 0; i < n; ++i) targets.push(i);
      } else {
        for (let i = 1; i < n - 1; ++i) targets.push(i);
        for (let i = n - 2; i > 0; --i) targets.push(i);
      }
      let state = initial;
      for (const i of targets) {
        if (!state) break;
        const target = 1 << i;
        const b = state & target ? target : state & -state;
        path.push(32 - Math.clz32(b));
        state = step(state, b, full);
        expanded++;
      }
    } else throw new Error("Unknown solver");
    return { path, expanded, frames: replay(line, path) };
  }
  return { parse, replay, solve };
})();
if (typeof module !== "undefined") module.exports = Cells;
