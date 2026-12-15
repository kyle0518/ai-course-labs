# MLP Regression Lab

**[Live Demo](https://kyle0518.github.io/ai-course-labs/mlp-regression/)** · Train and compare two regressors.

Train a one-hidden-layer neural network from scratch. Compare five activation functions or three optimizers on identical synthetic data, with MSE and R² measured separately from training. The browser and CLI share the same dependency-free numerical engine.

## Start here

**Browser:** Run `make serve` in the [collection root](../../README.md#browser-demos) and visit [the regression demo](http://127.0.0.1:8080/mlp-regression/). Try **Adam vs. SGD**, then **Tanh vs. linear**. The comparison runs in a cancelable Web Worker. It uses 4–24 hidden units, at most 1,200 updates per model, and three one-dimensional targets, all on this device.

**CLI:** Requires Node.js 20+. From this lab directory, no install is needed:

```sh
node cli.mjs fit --problem wave --optimizer adam --activation tanh
node cli.mjs compare --axis optimizer --steps 500 --seed 19
node cli.mjs compare --axis activation --problem bend --width 16 --rate 0.012
node cli.mjs fit --problem blend --width 24 --steps 1600 --json
node cli.mjs --help
```

The same configuration typically reproduces the same numerical results, with possible last-bit differences across JS engines. JSON includes resolved settings, parameter count, initial/final metrics, and checkpoint history. The `blend` example is a three-feature synthetic regression and is available through the CLI only.

## Read the charts

- **Predictions:** The gray dotted curve is the noise-free target; the gray points are the noisy training observations. Violet is model A; dashed teal is model B.
- **Validation loss:** Lower MSE is better. The mean baseline always predicts the training-set mean. The chart uses a log scale with a display floor of `1e-7`; metrics are computed from unclipped predictions.
- **R²:** `1` is a perfect fit; `0` matches predicting the *validation* mean and values below zero are possible. When validation targets are constant, R² is undefined.
- **Fair comparison:** The two models share points, initial numerical weights and the same seeded mini-batches sampled with replacement. Activation choice can change the predictions before training. The same rate controls the experiment, but is not necessarily equally well tuned for each optimizer.

## Algorithm

For `D` inputs and `H` hidden units, the model computes `a = φ(Wx + b)` with `W` of shape `H × D` and `b` of length `H`. The scalar prediction is `vᵀa + c`. The trainable parameter count is `H(D + 2) + 1`.

For a batch of size `B`, the prediction derivative is `2(ŷ−y)/B`. The output weights map it to the hidden units, then each activation derivative scales the local gradient. The engine accumulates these gradients for the batch and applies SGD, RMSprop, or bias-corrected Adam. A linear hidden layer makes the full model affine regardless of width. At a ReLU kink it uses the nonpositive-side slope (0 or 0.01 for leaky ReLU).

The gradient kernel still does `O(BDH)` arithmetic. Using one flat typed array for parameters and reusing the current hidden values and gradient buffer avoids allocating new per-example arrays. [Benchmark details](BENCHMARKS.md) compare the kernel against a separate allocating implementation and show optimizer settings and numerical results.

## Tests and limits

```sh
node --test tests/engine.test.mjs
node cli.mjs bench
```

Tests check known forward results, numerical gradients for all activation functions, independent reference gradients, optimizer update formulas, determinism, held-out learning and CLI validation. `make browser` in the collection root also tests the real Worker and two-model UI against CLI engine values.

The CLI bounds width at 64, steps at 10,000, and mini-batch size at 128. One-dimensional validation uses a distinct in-range grid without target noise; this tests approximation, not extrapolation or real-world generalization. The multi-feature task likewise uses synthetic held-out points. No original notebook, real dataset, external weights or third-party assets are required or included.
