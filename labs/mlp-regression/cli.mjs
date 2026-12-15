#!/usr/bin/env node
import {performance} from "node:perf_hooks";
import os from "node:os";
import {activations, optimizers, defaults, experiment, dataset, model} from "./site/engine.js";
import {tanhReference} from "./reference.mjs";

const usage = [
  "MLP Regression Lab (Node.js 20+, no dependencies)",
  "  node cli.mjs fit [options]",
  "  node cli.mjs compare [--axis optimizer|activation] [options]",
  "  node cli.mjs bench [--rounds 11] [--calls 250]",
  "",
  "Fit options: --problem wave|bend|linear|blend  --activation tanh|relu|leaky-relu|sigmoid|linear",
  "             --optimizer sgd|rmsprop|adam  --width 16  --steps 500  --rate 0.015",
  "             --seed 19  --batch 24  --json",
  "Compare varies the chosen axis at the same seed, rate, architecture and mini-batch sequence."
].join("\n");

function args(raw, keys) {
  const values = {};
  for (let i = 0; i < raw.length; i++) {
    const key = raw[i].startsWith("--") ? raw[i].slice(2) : "";
    if (!keys.includes(key) || Object.hasOwn(values, key)) throw new Error("Unexpected or repeated option: " + raw[i]);
    if (key === "json") { values.json = true; continue; }
    const v = raw[++i];
    if (v === undefined || v.startsWith("--")) throw new Error("Missing value for --" + key);
    values[key] = ["width", "steps", "rate", "seed", "batch", "rounds", "calls"].includes(key) ? Number(v) : v;
  }
  return values;
}

function train(settings) {
  const run = experiment(settings);
  run.advance(settings.steps ?? defaults.steps);
  const s = run.snapshot();
  return {settings: s.settings, steps: s.step, diverged: s.diverged, parameters: s.params,
    initial: s.history[0], final: s.history.at(-1),
    baseline: s.baseline, history: s.history};
}

function short(s) {
  return {problem: s.settings.problem, activation: s.settings.activation, optimizer: s.settings.optimizer,
    steps: s.steps, parameters: s.parameters, trainMSE: fmt(s.final.train.mse), validMSE: fmt(s.final.valid.mse),
    validR2: fmt(s.final.valid.r2), baselineMSE: fmt(s.baseline.mse), diverged: s.diverged};
}
const fmt = v => v === null ? "n/a" : v.toFixed(6);

function bench({rounds = 11, calls = 250, json = false}) {
  if (!Number.isInteger(rounds) || rounds < 3 || rounds > 31 ||
      !Number.isInteger(calls) || calls < 10 || calls > 2000) {
    throw new RangeError("rounds must be 3–31 and calls must be 10–2000");
  }
  const width = 24, data = dataset("blend", 19).train;
  const rows = Uint32Array.from({length: 48}, (_, i) => (31 * i + 7) % data.count);
  const net = model(data.dim, width, "tanh", 19);
  const reference = () => tanhReference(net.parameters, width, data, rows);
  const reuse = () => net.gradient(data, rows);
  const fixed = reference(), fast = reuse();
  let maxGradientError = 0;
  for (let i = 0; i < fixed.gradient.length; i++) {
    maxGradientError = Math.max(maxGradientError, Math.abs(fixed.gradient[i] - fast.gradient[i]));
  }
  if (maxGradientError > 1e-12 || Math.abs(fixed.loss - fast.loss) > 1e-12) throw new Error("Gradient engines disagree");
  let guard = 0;
  function timed(fn, n) {
    const start = performance.now();
    for (let i = 0; i < n; i++) {
      const result = fn();
      guard += result.loss + result.gradient[i % result.gradient.length];
    }
    return 1000 * (performance.now() - start) / n;
  }
  timed(reference, 160); timed(reuse, 160);
  const a = [], b = [];
  for (let i = 0; i < rounds; i++) {
    if (i % 2) { b.push(timed(reuse, calls)); a.push(timed(reference, calls)); }
    else { a.push(timed(reference, calls)); b.push(timed(reuse, calls)); }
  }
  const median = xs => xs.sort((x, y) => x - y)[Math.floor(xs.length / 2)];
  const referenceUS = median(a), reusableUS = median(b);
  const result = {node: process.version, cpu: os.cpus()[0].model, platform: process.platform,
    rows: rows.length, features: data.dim, width, parameters: net.parameters.length, calls, rounds,
    referenceUS, reusableUS, ratio: referenceUS / reusableUS, maxGradientError, guard};
  if (json) console.log(JSON.stringify(result, null, 2));
  else console.log(result.node + " · " + result.platform + " · " + result.cpu + "\n"
    + rounds + " alternating rounds × " + calls + " calls; " + rows.length + " rows, " + width + " hidden units\n"
    + "Allocated reference: " + referenceUS.toFixed(2) + " µs/call; reused buffers: " + reusableUS.toFixed(2)
    + " µs/call (" + result.ratio.toFixed(2) + "× ratio)\n"
    + "Maximum |Δ gradient|: " + maxGradientError.toExponential(2));
}

try {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "--help") console.log(usage);
  else if (command === "bench") bench(args(rest, ["rounds", "calls", "json"]));
  else if (["fit", "compare"].includes(command)) {
    const keys = [...Object.keys(defaults), "json"];
    if (command === "compare") keys.push("axis");
    const {json, axis, ...settings} = args(rest, keys);
    if (command === "fit") {
      const result = train(settings);
      if (json) console.log(JSON.stringify(result, null, 2));
      else console.table([short(result)]);
      if (result.diverged) process.exitCode = 1;
    } else {
      const dimension = axis ?? "optimizer";
      if (!["optimizer", "activation"].includes(dimension)) throw new RangeError("axis must be optimizer or activation");
      const values = dimension === "optimizer" ? optimizers : activations;
      const results = values.map(v => train({...settings, [dimension]: v}));
      if (json) console.log(JSON.stringify(results, null, 2));
      else console.table(results.map(short));
      if (results.some(r => r.diverged)) process.exitCode = 1;
    }
  } else throw new Error("Unknown command: " + command);
} catch (e) {
  console.error(e.message || e);
  process.exitCode = 2;
}
