# LMD math labs

Local preview, 2026-12-13. Author in the courses repository. Add one optional YAML field inside an existing valid LMD chart, diagram or widget block in both language sections. Keep the original data, ID, accessible label and caption. Use a stage for the companion column. No route, course or figure ID is required by the lab.

| Field            | Preset                                | Reset and checks                                                                           |
| ---------------- | ------------------------------------- | ------------------------------------------------------------------------------------------ |
| `lab: dot`       | Real 2D example with u=(1,2), v=(2,0) | 2 initially, 0 when perpendicular, −5 for v=−u                                             |
| `lab: softmax`   | Two logits (2,0)                      | Adding 1000 preserves p₁≈0.8808 and increases log-sum-exp by 1000. Equal logits yield 0.5. |
| `lab: attention` | Scalar query with two keys            | Outputs 3, 2 and 1 for ln(3), 0 and −ln(3). Swapping the initial values yields 1.          |

The three string presets above remain valid aliases for the defaults below. Unknown values produce an invalid-math-lab issue and retain the original. With JavaScript off the source figure remains visible. With JavaScript on it is available under the disclosure. The reader moves the stage inline on narrow full-mode views.

## Configuring dot product, stable softmax and attention

Use one mapping in both language sections. Each range lists minimum, maximum, increment and initial value. Match the fallback diagram and lesson text independently. All keys in each example are required. No extra keys or evaluated expressions are accepted.

```yaml
lab: { kind: dot, range: [-3, 3, 0.25, 0], u: [1, 2], vx: 2 }
```

The slider controls the second coordinate of v. The first is vx on reset. Use a nonzero pair u. The orthogonal button rotates u to (u₂, −u₁), and the opposite button sets v to −u. Both −u₁ and −u₂ must be reachable on the grid.

```yaml
lab: { kind: softmax, range: [-8, 8, 0.25, 2], base: 0, shift: 1000 }
```

The logits start at (base + gap, base). Shift adds the same positive amount to both, up to 10000. The gap grid must include zero. Use a large shift to illustrate direct exponential overflow.

```yaml
lab:
  {
    kind: attention,
    range: [-3, 3, 0.01, 1.0986122886681098],
    keys: [1, 0],
    values: [4, 0],
  }
```

Two scalar keys and two scalar values. The slider controls q. Include zero on the grid and the negated initial query in the interval. Reset uses the exact supplied number even for ln(3) between slider stops. The thumb uses the nearest stop. Dragging or pressing arrow keys uses the grid. Equal scores, output and swap explanations use the supplied values.

Except for shift, use finite numbers of magnitude at most 100. The interval must increase, have at most 10000 steps and a step of at least 0.001. The upper endpoint and initial value must align with the grid except for the attention reset described above.

## PCA and SVD

Use the following mappings on an existing diagram, chart or widget. Each range is [minimum, maximum, increment, initial]. Use finite numbers of magnitude at most 100. The interval must have a positive width, at most 10,000 increments, and a step of at least 0.001. Both endpoints and the start must align with the grid. All keys shown are required. Keep the original fallback and the worked example consistent with any changed settings.

```yaml
lab:
  {
    kind: pca,
    points: [[3, 0], [-3, 0], [0, 1], [0, -1]],
    range: [-90, 90, 1, 0],
  }
```

Provide 2–24 planar samples with nonzero spread. The panel centers the data before projecting onto a line through the origin. The angle in degrees is limited to ±90. The retained percentage is projected energy divided by centered energy. For a tied leading eigenvalue the displayed direction is one valid choice.

```yaml
lab: { kind: svd, matrix: [[0, 3], [2, 0], [0, 0]], range: [0, 2, 1, 2] }
```

Use 2–24 rows of two numbers each, with at least one nonzero entry. Keep the first three range values fixed. Start at 0, 1 or 2 components. The heatmaps compare A with its reconstruction using the selected number of components. The rank-one approximation uses the leading eigenvector of AᵀA. The error is the Frobenius norm of the difference.

```yaml
lab:
  {
    kind: tsvd,
    sigma: [1, 0.01],
    truth: [1, 1],
    noise: 0.02,
    range: [0, 1, 0.005, 0],
    cutoff: 0.05,
  }
```

This solve uses a diagonal two-dimensional system. Provide descending positive singular values of at least 0.000001 and two true solution coordinates. Noise is added to the second right-hand-side coordinate. The absolute threshold is nonnegative. Put the example cutoff on the slider grid. Only singular values strictly above the threshold survive. Compare the solution error and residual within their own pairs of bars. The original noise experiment remains available in the lesson.

## Configuring gradient labs

Put exactly one of these YAML entries next to the existing block ID. Keep the same numbers in both language sections. Each example is independent. The underlying plot or matrix remains independently authored, so check that its caption still fits.

```yaml
lab:
  {
    kind: descent,
    range: [0, 0.5, 0.025, 0.1],
    initial: 4,
    center: 2,
    curvature: 6,
    steps: 5,
  }
```

The rate controls gradient descent on curvature × (x − center)² / 2. Choose a positive curvature, 1–12 integer steps and a nonnegative rate with maximum × curvature ≤ 6. The plot rescales to the trajectory.

```yaml
lab: { kind: jacobian, range: [-0.5, 0.5, 0.05, 0.2], radius: 2 }
```

The slider sets an angle in radians within ±π. The positive radius scales the tip position and the Jacobian at zero. The reported error is the Euclidean distance from the tangent approximation.

```yaml
lab: { kind: backprop, range: [-2, 3, 0.25, 1], x2: 2, matrix: [2, 1, 0, 1] }
```

The slider controls x₁. Provide M in row-major order, before transposition. The lesson's original multiplication uses Mᵀ. The panel computes z = Mx and the input gradient of zᵀz.

```yaml
lab: { kind: chain, range: [0, 0.6, 0.05, 0.1], x: 2, y: 0, w: 0, b: 0, v: 2 }
```

The learning rate is in [0, 5]. Each change starts from the supplied parameters and performs one simultaneous update for half squared error and prediction v σ(wx + b).

All keys shown for each kind are required. The four range entries mean minimum, maximum, increment and initial slider value. The maximum and starting value must align with the increment from the minimum. Use finite numbers of magnitude at most 100, a positive span, increments of at least 0.001 and at most 10,000 increments. Extra keys and executable expressions are unsupported.

Verify with the compiler tests and the local Django/Astro preview in both locales and themes at 390 and 1440 pixels. Exercise step, core and full settings, keyboard, touch emulation and original figure disclosure. The new field is opt-in in all builds. Do not merge the course changes as part of local review because course sync can republish live lessons.
