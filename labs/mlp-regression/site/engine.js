/** One-hidden-layer MLP with explicit reverse-mode derivatives and no dependencies. */
export const activations = Object.freeze(["tanh", "relu", "leaky-relu", "sigmoid", "linear"]);
export const optimizers = Object.freeze(["sgd", "rmsprop", "adam"]);
export const problems = Object.freeze(["wave", "bend", "linear", "blend"]);
export const defaults = Object.freeze({
  problem: "wave", activation: "tanh", optimizer: "adam",
  width: 16, steps: 500, rate: 0.015, seed: 19, batch: 24
});

export function rng(seed) {
  let word = seed >>> 0;
  return () => {
    word = (word + 0x6d2b79f5) >>> 0;
    let z = Math.imul(word ^ (word >>> 15), word | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

function sigmoid(x) {
  const e = Math.exp(-Math.abs(x));
  return x < 0 ? e / (1 + e) : 1 / (1 + e);
}

const rules = {
  tanh: [Math.tanh, (a, z) => 1 - a * a],
  relu: [z => Math.max(z, 0), (a, z) => z > 0 ? 1 : 0],
  "leaky-relu": [z => z > 0 ? z : 0.01 * z, (a, z) => z > 0 ? 1 : 0.01],
  sigmoid: [sigmoid, (a, z) => a * (1 - a)],
  linear: [z => z, (a, z) => 1]
};

const targets = {
  wave: ([x]) => 0.78 * Math.sin(4 * x) + 0.21 * x,
  bend: ([x]) => 0.15 - 0.5 * x + 0.92 * Math.abs(x + 0.19),
  linear: ([x]) => 0.7 * x - 0.14,
  blend: ([x, y, z]) => 0.62 * Math.sin(2.7 * x) + 0.54 * y * z + 0.3 * z * z - 0.22 * y
};

function makeSet(count, dim, source, fn, noise, spread) {
  const x = new Float64Array(count * dim), y = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const row = x.subarray(i * dim, (i + 1) * dim);
    for (let d = 0; d < dim; d++) {
      row[d] = spread && dim === 1 ? -1 + 2 * (i + spread) / count : source() * 2 - 1;
    }
    y[i] = fn(row) + (noise ? noise * (2 * source() - 1) : 0);
  }
  return {x, y, dim, count};
}

export function dataset(problem, seed) {
  if (!problems.includes(problem)) throw new RangeError("Unknown problem: " + problem);
  const dim = problem === "blend" ? 3 : 1, fn = targets[problem];
  const train = makeSet(dim === 1 ? 60 : 128, dim, rng(seed ^ 0x52bc0019), fn, 0.035, 0.27);
  const valid = makeSet(dim === 1 ? 44 : 96, dim, rng(seed ^ 0x7aab0ecb), fn, 0, 0.73);
  const curve = dim === 1 ? makeSet(121, 1, rng(0), fn, 0, 0.5) : null;
  return {train, valid, curve};
}

export function config(input = {}) {
  const c = {...defaults, ...input};
  for (const [key, items] of [["problem", problems], ["activation", activations], ["optimizer", optimizers]]) {
    if (!items.includes(c[key])) throw new RangeError(key + " must be one of: " + items.join(", "));
  }
  for (const [key, lo, hi] of [["width", 1, 64], ["steps", 1, 10000], ["seed", 0, 0xffffffff], ["batch", 1, 128]]) {
    if (!Number.isInteger(c[key]) || c[key] < lo || c[key] > hi) throw new RangeError(key + " must be an integer from " + lo + " to " + hi);
  }
  if (!Number.isFinite(c.rate) || c.rate <= 0 || c.rate > 0.25) throw new RangeError("rate must be > 0 and ≤ 0.25");
  return c;
}

export function metrics(y, predicted) {
  let mean = 0, residual = 0, variance = 0;
  for (const expected of y) mean += expected;
  mean /= y.length;
  for (let i = 0; i < y.length; i++) {
    const r = predicted[i] - y[i], delta = y[i] - mean;
    residual += r * r;
    variance += delta * delta;
  }
  return {mse: residual / y.length, r2: variance > 0 ? 1 - residual / variance : null};
}

export function meanBaseline(train, valid) {
  const mean = train.y.reduce((a, b) => a + b, 0) / train.count;
  return {mean, ...metrics(valid.y, new Float64Array(valid.count).fill(mean))};
}

/** Parameters are [input weights by unit, hidden biases, output weights, output bias]. */
export function model(dim, width, activation, seed) {
  const [activate, derivative] = rules[activation];
  const hiddenBias = dim * width, out = hiddenBias + width, bias = out + width;
  const p = new Float64Array(bias + 1), a = new Float64Array(width);
  const slope = new Float64Array(width), g = new Float64Array(p.length);
  const random = rng(seed ^ 0x31f74d2b);
  const inputLimit = Math.sqrt(6 / (dim + width)), outputLimit = Math.sqrt(6 / (width + 1));
  for (let i = 0; i < hiddenBias; i++) p[i] = (2 * random() - 1) * inputLimit;
  for (let i = out; i < bias; i++) p[i] = (2 * random() - 1) * outputLimit;

  function forward(x, at, record) {
    let result = p[bias];
    for (let h = 0, j = 0; h < width; h++) {
      let z = p[hiddenBias + h];
      for (let d = 0; d < dim; d++) z += p[j++] * x[at + d];
      const v = activate(z);
      if (record) {
        a[h] = v;
        slope[h] = derivative(v, z);
      }
      result += p[out + h] * v;
    }
    return result;
  }

  function predict(data) {
    const pred = new Float64Array(data.count);
    for (let r = 0; r < data.count; r++) pred[r] = forward(data.x, r * dim, false);
    return pred;
  }

  // The returned gradient aliases reusable scratch memory. Consume it before the next call.
  function gradient(data, rows) {
    g.fill(0);
    let loss = 0;
    for (const r of rows) {
      const at = r * dim;
      const residual = forward(data.x, at, true) - data.y[r];
      const signal = 2 * residual;
      loss += residual * residual;
      for (let h = 0, j = 0; h < width; h++) {
        g[out + h] += signal * a[h];
        const delta = signal * p[out + h] * slope[h];
        g[hiddenBias + h] += delta;
        for (let d = 0; d < dim; d++) g[j++] += delta * data.x[at + d];
      }
      g[bias] += signal;
    }
    const scale = 1 / rows.length;
    for (let i = 0; i < g.length; i++) g[i] *= scale;
    return {loss: loss * scale, gradient: g};
  }

  return {parameters: p, predict, gradient};
}

/** Each call applies one optimizer step; Adam's bias correction uses 1-indexed time. */
export function makeOptimizer(kind, count, rate) {
  let t = 0;
  const first = kind === "adam" ? new Float64Array(count) : null;
  const second = kind !== "sgd" ? new Float64Array(count) : null;
  return (params, grad) => {
    t++;
    if (kind === "sgd") {
      for (let j = 0; j < count; j++) params[j] -= rate * grad[j];
      return;
    }
    if (kind === "rmsprop") {
      for (let j = 0; j < count; j++) {
        const x = grad[j];
        second[j] = 0.9 * second[j] + 0.1 * x * x;
        params[j] -= rate * x / (Math.sqrt(second[j]) + 1e-8);
      }
      return;
    }
    const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t;
    for (let j = 0; j < count; j++) {
      const x = grad[j];
      first[j] = 0.9 * first[j] + 0.1 * x;
      second[j] = 0.999 * second[j] + 0.001 * x * x;
      params[j] -= rate * (first[j] / c1) / (Math.sqrt(second[j] / c2) + 1e-8);
    }
  };
}

export function experiment(input) {
  const c = config(input), data = dataset(c.problem, c.seed);
  const net = model(data.train.dim, c.width, c.activation, c.seed);
  const update = makeOptimizer(c.optimizer, net.parameters.length, c.rate);
  const random = rng(c.seed ^ 0xa9d77c35), rows = new Uint32Array(c.batch), history = [];
  const stride = Math.ceil(c.steps / 75);
  let step = 0;
  let diverged = false;

  function measure() {
    history.push({step, train: metrics(data.train.y, net.predict(data.train)),
      valid: metrics(data.valid.y, net.predict(data.valid))});
  }

  function advance(block = 1) {
    if (!Number.isInteger(block) || block < 0) throw new RangeError("block must be a nonnegative integer");
    const stop = Math.min(step + block, c.steps);
    while (step < stop && !diverged) {
      for (let i = 0; i < rows.length; i++) rows[i] = Math.floor(random() * data.train.count);
      const stats = net.gradient(data.train, rows);
      if (!Number.isFinite(stats.loss)) { diverged = true; break; }
      update(net.parameters, stats.gradient);
      step++;
      if (step % stride === 0 || step === c.steps) {
        measure();
        if (!Number.isFinite(history.at(-1).valid.mse)) diverged = true;
      }
    }
    return {step, done: step === c.steps || diverged, diverged};
  }

  function snapshot() {
    const {train, valid, curve} = data;
    return {
      settings: c, step, diverged, history, params: net.parameters.length,
      train: {x: train.x, y: train.y},
      valid: {x: valid.x, y: valid.y, predicted: net.predict(valid)},
      curve: curve && {x: curve.x, y: curve.y, predicted: net.predict(curve)},
      baseline: meanBaseline(train, valid)
    };
  }

  measure();
  return {advance, snapshot};
}
