"use strict";
// Optional full 4×4 cross-check. Batch invocations keep memory bounded.
const assert = require("node:assert/strict");
const {spawnSync} = require("node:child_process");
const engine = require("../site/engine.js");
const binary = require("node:path").join(__dirname, "..", "build", "rowgame");
let count = 0;
for (let block = 0; block < 65536; block += 1024) {
  const boards = Array.from({length:1024}, (_, i) =>
    (i + block).toString(2).padStart(16, "0").match(/.{4}/g).join("/"));
  const run = spawnSync(binary, ["batch"], {input: boards.join("\n"), encoding:"utf8"});
  if (run.error) throw run.error;
  assert.equal(run.status, 0, run.stderr);
  const rows = run.stdout.trim().split("\n");
  assert.equal(rows.length, boards.length);
  rows.forEach((row, i) => {
    const answer = JSON.parse(row);
    assert.equal(answer.board, boards[i]);
    assert.deepEqual(engine.best(engine.parse(boards[i])),
      {move: answer.move, margin: answer.margin}, boards[i]);
    count++;
  });
}
assert.equal(count, 65536);
console.log(count + " of 65536 4×4 boards: native and browser move and margin agree.");
