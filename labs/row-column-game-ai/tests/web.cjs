"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const engine = require("../site/engine.js");
const binary = path.join(__dirname, "..", "build", "rowgame");
function run(args, input = "") {
  const result = spawnSync(binary, args, { input, encoding: "utf8" });
  if (result.error) throw result.error;
  return result;
}
const lines = [];
for (let h = 1; h <= 3; ++h)
  for (let w = 1; w <= 3; ++w)
    for (let m = 0; m < 2 ** (h*w); ++m) {
      const cells = m.toString(2).padStart(h*w, "0");
      const grid = Array.from({length:h}, (_, i) => cells.slice(i*w, (i+1)*w));
      lines.push(grid.join("/"));
    }
assert.equal(lines.length, 682);
let seed = 2161;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed >>> 31;
}
for (const n of [4, 5]) {
  for (let i = 0; i < 64; ++i)
    lines.push(Array.from({length:n}, () => Array.from({length:n}, random).join("")).join("/"));
}
lines.push("11111/11011/10111/01101/11110", "11111/11111/11111/11111/11111");
const batch = run(["batch"], lines.join("\n"));
assert.equal(batch.status, 0, batch.stderr);
const answers = batch.stdout.trim().split("\n").map(line => JSON.parse(line));
assert.equal(answers.length, lines.length);
answers.forEach((answer, i) => {
  assert.equal(answer.board, lines[i]);
  let game = engine.parse(lines[i]);
  const choice = engine.best(game);
  assert.deepEqual(choice, {move: answer.move, margin: answer.margin}, answer.board);
  let sign = 1, score = 0;
  while (game.state) {
    const turn = engine.take(game, engine.best(game).move);
    assert.ok(turn.points > 0);
    score += sign * turn.points;
    sign *= -1;
    game = turn.game;
  }
  assert.equal(score, choice.margin);
});
for (const s of ["", "0/", "10/1", "x", "111111"]) assert.throws(() => engine.parse(s));
assert.throws(() => engine.take(engine.parse("00/11"), "r1"));
assert.throws(() => engine.take(engine.parse("01"), "r9"));
assert.equal(run(["solve", "10/1"]).status, 2);
assert.equal(run(["solve", "111", "--board", "other"]).status, 2);
assert.equal(run(["new", "3", "4", "--seed", "0"]).stdout,
             run(["new", "3", "4", "--seed", "0"]).stdout);
assert.match(run(["play", "10/11", "--two"], "r0\nhint\nr1\nundo\nc1\nc2\n").stdout,
             /Final: 2 : 1 \| P1 wins/);
assert.match(run(["play", "11/11"], "hint\nr1\n").stdout, /Final: 2 : 2 \| Draw/);
console.log(answers.length + " browser positions agree with C++ on move and margin; CLI checks passed.");
