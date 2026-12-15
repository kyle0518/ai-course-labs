# Regression benchmarks

Run from this lab directory. Inputs are seeded, generated examples. Timing is descriptive for this machine, not a benchmark claim against NumPy or an ML framework.

## Same math, less allocation

```sh
node cli.mjs bench
```

Node 24.24.0, Linux, Intel Xeon Platinum 8573C. One gradient calculation, 48 examples × 3 features, 24 tanh units (121 parameters). After warming each engine with 160 calls, the CLI alternates execution order over 11 rounds of 250 calls per implementation and reports the median time per call within a round.

| Kernel | Median per gradient |
| --- | ---: |
| Independent allocated reference (nested arrays) | 128.24 µs |
| Flat typed weights and reused scratch | 33.87 µs |

The measured ratio was **3.79×**. The greatest absolute gradient difference on this fixture was `1.67e-16`; tests also compare 24 other configurations and use central finite differences for every parameter under all five activations. This timing covers the forward/gradient kernel, not training, plotting, or browser performance.

## Same starting weights, different update rule

```sh
node cli.mjs compare --axis optimizer --problem wave --activation tanh --width 16 --steps 500 --rate 0.015 --seed 19 --batch 24
```

All three arms share 60 noisy observations, a separate grid of 44 validation positions, identical initial weights and identical batches. The mean predictor's validation MSE is `0.319401`.

| Optimizer | Validation MSE after 500 updates | Validation R² |
| --- | ---: | ---: |
| SGD | 0.225587 | 0.293403 |
| RMSprop | 0.003317 | 0.989612 |
| Adam | 0.002210 | 0.993078 |

This is one rate, target and seed. It illustrates the difference in learning behavior, not a general optimizer ranking or a comparison at optimal rates.

`node cli.mjs fit --problem blend --width 24 --steps 1600` is a separate three-feature example. Its default Adam model reaches validation MSE `0.001438` versus `0.315693` for the mean baseline on that seeded split.
