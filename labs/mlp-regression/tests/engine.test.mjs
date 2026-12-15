import assert from "node:assert/strict";
import test from "node:test";
import {spawnSync} from "node:child_process";
import {activations, optimizers, config, dataset, experiment, makeOptimizer, metrics, model} from "../site/engine.js";
import {tanhReference} from "../reference.mjs";

const approx = (a, b, tol = 1e-10) => assert.ok(Math.abs(a - b) <= tol, a + " vs " + b);
const sameArray = (a, b, tol) => {
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) approx(a[i], b[i], tol);
};
const train = (settings, blocks) => {
  const run = experiment(settings);
  if (blocks) for (const k of blocks) run.advance(k);
  else run.advance(10000);
  return run.snapshot();
};

test("seeded generated inputs are disjoint from validation and have known metric convention", () => {
  for (const p of ["wave", "bend", "linear", "blend"]) {
    const a = dataset(p, 19), b = dataset(p, 19);
    assert.deepEqual(a, b);
    const rows = set => Array.from({length: set.count}, (_, i) => set.x.slice(i * set.dim, (i + 1) * set.dim).join(","));
    const original = new Set(rows(a.train));
    for (const row of rows(a.valid)) assert.ok(!original.has(row));
    assert.notDeepEqual(a.train.y, dataset(p, 20).train.y);
  }
  assert.deepEqual(metrics([0, 2], [0, 2]), {mse:0, r2:1});
  assert.deepEqual(metrics([0, 2], [1, 1]), {mse:1, r2:0});
  assert.deepEqual(metrics([3, 3], [3, 3]), {mse:0, r2:null});
});

test("forward computes known two-input, two-unit linear network", () => {
  const m = model(2, 2, "linear", 0);
  m.parameters.set([1, 2, 3, 4, 0.5, -0.5, 2, -1, 0.25]);
  assert.deepEqual(Array.from(m.predict({x:new Float64Array([2, 1, -1, 3]), count:2})), [-0.25, 2.75]);
});

test("every parameter passes central differences for all five activations", () => {
  const data = dataset("blend", 33).train, rows = Uint32Array.of(2, 11, 17, 97);
  for (const name of activations) {
    const m = model(3, 5, name, 41);
    const analytic = m.gradient(data, rows).gradient.slice();
    const h = 1e-6;
    for (let j = 0; j < analytic.length; j++) {
      const value = m.parameters[j];
      m.parameters[j] = value + h;
      const plus = m.gradient(data, rows).loss;
      m.parameters[j] = value - h;
      const minus = m.gradient(data, rows).loss;
      m.parameters[j] = value;
      const estimate = (plus - minus) / (2 * h);
      approx(analytic[j], estimate, 2e-8);
    }
  }
});

test("fused gradients match the independent allocated reference in 24 variants", () => {
  for (const problem of ["wave", "blend"]) for (const width of [1, 5, 24]) for (const seed of [0, 1, 19, 456]) {
    const {train:data} = dataset(problem, seed);
    const rows = Uint32Array.from({length:40}, (_, i) => (11 * i + 3) % data.count);
    const m = model(data.dim, width, "tanh", seed);
    const a = m.gradient(data, rows), b = tanhReference(m.parameters, width, data, rows);
    approx(a.loss, b.loss, 1e-13);
    sameArray(a.gradient, b.gradient, 1e-13);
  }
});

test("SGD, RMSprop and Adam make the expected first and second steps", () => {
  for (const kind of optimizers) {
    const p = Float64Array.of(1, 2), step = makeOptimizer(kind, 2, 0.1);
    step(p, Float64Array.of(2, -4));
    if (kind === "sgd") {approx(p[0], 0.8); approx(p[1], 2.4);}
    if (kind === "rmsprop") approx(p[0], 1 - 0.2 / (Math.sqrt(0.4) + 1e-8));
    if (kind === "adam") approx(p[0], 1 - 0.2 / (2 + 1e-8));
    const past = p.slice();
    step(p, Float64Array.of(-1, 0));
    if (kind === "sgd") {approx(p[0], 0.9); approx(p[1], 2.4);}
    if (kind === "rmsprop") approx(p[0], past[0] + 0.1 / (Math.sqrt(0.46) + 1e-8));
    if (kind === "adam") {
      const correctedMean = (0.9 * 0.2 - 0.1) / (1 - 0.9 ** 2);
      const correctedVariance = (0.999 * 0.004 + 0.001) / (1 - 0.999 ** 2);
      approx(p[0], past[0] - 0.1 * correctedMean / (Math.sqrt(correctedVariance) + 1e-8));
      assert.ok(p[1] > past[1]); // Momentum persists after this coordinate's gradient reaches zero.
    }
  }
});

test("training results do not depend on whether a worker or CLI chunks the same run", () => {
  const settings = {steps:380, seed:910, problem:"bend", width:8};
  assert.deepEqual(train(settings), train(settings, [0, 6, 13, 22, 400]));
});

test("each optimizer beats the mean baseline on an independently verifiable linear target", () => {
  for (const optimizer of optimizers) {
    const r = train({problem:"linear", activation:"linear", optimizer, steps:350, width:8, rate:0.01});
    assert.ok(!r.diverged && r.history.at(-1).valid.mse < r.baseline.mse * 0.018);
    assert.ok(r.history.at(-1).valid.r2 > 0.982);
  }
});

test("MLP nonlinear fit improves over a linear network; multi-input regression is finite", () => {
  const a = train({activation:"tanh", steps:700}), b = train({activation:"linear", steps:700});
  assert.ok(a.history.at(-1).valid.mse < b.history.at(-1).valid.mse * 0.18);
  const c = train({problem:"blend", width:24, steps:1600});
  assert.equal(c.curve, null);
  assert.ok(c.history.at(-1).valid.mse < 0.1 * c.baseline.mse);
});

test("config and CLI reject malformed values; JSON fits are machine-readable", () => {
  for (const bad of [{width:0}, {steps:10001}, {seed:-1}, {batch:NaN}, {rate:0}, {rate:Infinity}, {activation:"x"}]) {
    assert.throws(() => config(bad), RangeError);
  }
  const shell = (...args) => spawnSync(process.execPath, ["cli.mjs", ...args], {encoding:"utf8"});
  assert.equal(shell("fit", "--rate", "oops").status, 2);
  assert.equal(shell("fit", "--optimizer", "none").status, 2);
  assert.equal(shell("fit", "--steps", "20", "--steps", "30").status, 2);
  const run = shell("fit", "--steps", "20", "--json");
  assert.equal(run.status, 0);
  assert.equal(JSON.parse(run.stdout).final.step, 20);
});
