# Plot & Mermaid Reference

## `plot` Blocks (Theme-Aware SVG Graphs)

Rendered by `components/PlotBlock.js`. All curves are clipped cleanly to `yDomain` inside the plot frame.

### Function Plot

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
