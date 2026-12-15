"use strict";
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const engine = require("../site/engine.js");
const raw = execFileSync(process.env.PYTHON || "python3", [
  "-B", "-m", "spreading_cells", "verify", "--max-width", "8", "--jsonl"
], {encoding: "utf8", cwd: require("node:path").join(__dirname, "..")});
const cases = raw.trim().split("\n").map(s => JSON.parse(s));
assert.equal(cases.length, 510);
for (const {line, paths} of cases) {
  for (const method of ["bfs", "ida", "sweep"]) {
    const result = engine.solve(line, method);
    assert.deepEqual(result.path, paths[method], method + " " + line);
    assert.equal(result.frames.at(-1), "0".repeat(line.length));
  }
}
for (const line of ["010101011", "1011111011", "11111111111", "111111111111"]) {
  const options = ["bfs", "ida", "sweep"].map(method => engine.solve(line, method));
  assert.equal(options[0].path.length, options[1].path.length);
  for (const r of options) assert.equal(r.frames.at(-1), "0".repeat(line.length));
}
for (const line of ["", "10a", "1".repeat(13)]) assert.throws(() => engine.parse(line));
assert.throws(() => engine.replay("001", [1]));
console.log("Browser engine: 510 Python positions × 3 paths, widths 9–12 and invalid input passed.");
