# Plot & Mermaid Reference

## `plot` Blocks (Theme-Aware SVG Graphs)

Rendered by `components/PlotBlock.js`. All curves are clipped cleanly to `yDomain` inside the plot frame while keeping edge data-point markers unclipped.

### Preferred: External Plot Files (`content/plots/*.json`)

Keep `.md` posts clean by saving plot JSON in `content/plots/<name>.json` and importing it with a single line in Markdown:

```markdown
![plot](qwen7b-tflops.json)
```

Studio lists all `content/plots/*.json` files in the left sidebar (`PLOTS`), lets you edit them side-by-side with live SVG preview, and provides a `+` button to insert `![plot](...)` at the cursor.

### Inline Function Plot (for quick small plots)

```plot
{
  "title": "Activation Functions",
  "domain": [-4, 4],
  "yDomain": [-1.2, 2.2],
  "samples": 160,
  "xLabel": "x",
  "yLabel": "f(x)",
  "series": [
    { "label": "sigmoid(x)", "fn": "sigmoid(x)" },
    { "label": "tanh(x)", "fn": "tanh(x)" },
    { "label": "gelu(x)", "fn": "gelu(x)" }
  ]
}
```

Supported operators, constants, and functions in `fn`:
- Operators: `+`, `-`, `*`, `/`, `^`, unary `-`, parentheses
- Variables/constants: `x`, `pi`, `e`
- Functions: `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `sinh`, `cosh`, `tanh`, `exp`, `log`, `ln`, `log10`, `log2`, `sqrt`, `abs`, `floor`, `ceil`, `max`, `min`, `pow`, `sigmoid`, `relu`, `softplus`, `gelu`

### Empirical Line / Scatter Plot

Set `"type": "line"` (default) or `"type": "scatter"`:

```plot
{
  "title": "Training vs Validation Loss",
  "type": "line",
  "xLabel": "Step (k)",
  "yLabel": "Loss",
  "series": [
    {
      "label": "Train",
      "data": [{ "x": 0, "y": 4.2 }, { "x": 10, "y": 2.4 }, { "x": 20, "y": 1.6 }]
    },
    {
      "label": "Val",
      "data": [{ "x": 0, "y": 4.3 }, { "x": 10, "y": 2.6 }, { "x": 20, "y": 1.9 }]
    }
  ]
}
```

### Optional Reusable Plot Features (`vlines` & `zoom`)

Any line or scatter plot JSON supports:

- **`vlines`**: vertical dashed reference callouts (e.g., threshold or effective top-$k$ markers):
  ```json
  "vlines": [
    { "x": 0.05, "label": "p = 0.05 (~40% skipped, avg k ≈ 3.6)" }
  ]
  ```
- **`zoom`**: interactive zoom preset button + optional always-visible inset (`inset: true`, clickable to expand full-chart). Set `"insetPosition"` to `"top-right"` (default), `"top-left"`, `"bottom-right"`, or `"bottom-left"` to place the inset in an empty quadrant:
  ```json
  "zoom": {
    "label": "Zoom: decay (4.5k–6.3k)",
    "xDomain": [4500, 6300],
    "yDomain": [2.48, 2.62],
    "inset": true,
    "insetPosition": "top-right"
  }
  ```

- **`animation`**: opt-in scroll-triggered animation (off by default, respects `prefers-reduced-motion`, adds a `↻ replay` button). Supported types: `"none"`, `"draw"` (stroke left-to-right), `"stagger"` (series cascade), `"sweep"` (curtain reveal), `"rise"` (lift/grow from axis):
  ```json
  "animation": {
    "type": "sweep",
    "duration": 900
  }
  ```

### 3D Isometric Bar Grid (`"type": "iso-bars"`)

Interactive 3D isometric floor grid with extruded bars, optional translucent threshold plane slider, and preset switcher (e.g., visualizing MoE top-$k$ routing and thresholding):

```json
{
  "title": "Top-k Router Thresholding in 3D",
  "type": "iso-bars",
  "rows": 4,
  "cols": 8,
  "maxHeight": 0.45,
  "threshold": { "label": "Threshold p", "default": 0.05, "min": 0, "max": 0.25, "step": 0.01 },
  "animation": { "type": "stagger", "duration": 900 },
  "presets": [
    { "label": "Preset A", "bars": [{ "row": 0, "col": 2, "value": 0.42 }] }
  ]
}
```

### Bar Chart

```plot
{
  "title": "Latency Comparison (ms)",
  "type": "bar",
  "data": [
    { "label": "Baseline", "y": 48 },
    { "label": "Batched", "y": 19 },
    { "label": "Quantized", "y": 11 }
  ]
}
```

## `mermaid` Blocks (Architecture & Flow Diagrams)

Rendered by `components/MermaidBlock.js` with automatic Light/Dark theme switching and `JetBrains Mono`.

```mermaid
flowchart LR
  A[Request] --> B[Router]
  B --> C[Cache]
  B --> D[Model Worker]
```

Keep labels concise and quote labels containing parentheses or brackets (e.g., `id["Attention (Q, K, V)"]`).
