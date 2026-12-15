// Transparent allocation-heavy oracle for the benchmark, independently expressed.
export function tanhReference(p, width, data, rows) {
  const d = data.dim;
  const offset = d * width;
  const input = Array.from({length: width}, (_, h) => Array.from(p.slice(h * d, (h + 1) * d)));
  const hidden = Array.from(p.slice(offset, offset + width));
  const output = Array.from(p.slice(offset + width, offset + 2 * width));
  const predictionBias = p.at(-1);
  let errors = 0;
  const grad = new Float64Array(p.length);
  for (const index of rows) {
    const v = Array.from(data.x.slice(index * d, (index + 1) * d));
    const a = input.map((weights, h) =>
      Math.tanh(weights.reduce((total, weight, j) => total + weight * v[j], hidden[h])));
    const prediction = a.reduce((total, z, j) => total + output[j] * z, predictionBias);
    const error = prediction - data.y[index];
    errors += error ** 2;
    const dy = (2 / rows.length) * error;
    const dz = a.map((z, j) => dy * output[j] * (1 - z * z));
    for (let h = 0; h < width; h++) {
      for (let j = 0; j < d; j++) grad[h * d + j] += v[j] * dz[h];
      grad[offset + h] += dz[h];
      grad[offset + width + h] += a[h] * dy;
    }
    grad[grad.length - 1] += dy;
  }
  return {loss: errors / rows.length, gradient: grad};
}
