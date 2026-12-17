---
title: "Hello, world — Math & Graphs"
date: "2026-12-17"
summary: "A starter post demonstrating Markdown, LaTeX math, interactive plots, and Mermaid diagrams."
---

I wanted a quiet, straightforward place on the web — an about page and a space to write about **software engineering, AI, and systems**.

## LaTeX Math

Inline math like $O(n \log n)$ or $E = mc^2$ renders directly with KaTeX, and display equations sit cleanly in their own block:

$$
\text{Attention}(Q, K, V) = \text{softmax}\!\left(\frac{QK^T}{\sqrt{d_k}}\right)V
$$

## Mathematical & Data Plots

Fenced `plot` blocks render responsive, theme-aware SVG graphs for functions (`sigmoid`, `tanh`, `gelu`, `relu`, `sin`, `exp`, etc.), line series, scatter plots, and bar charts:

```plot
{
  "title": "Common Neural Activation Functions",
  "domain": [-4, 4],
  "yDomain": [-1.2, 2.2],
  "xLabel": "x",
  "yLabel": "f(x)",
  "series": [
    { "label": "sigmoid(x)", "fn": "sigmoid(x)" },
    { "label": "tanh(x)", "fn": "tanh(x)" },
    { "label": "gelu(x)", "fn": "gelu(x)" }
  ]
}
```

## Architecture & Flow Diagrams

Fenced `mermaid` blocks let you sketch system architectures, request flows, or neural pipelines directly in Markdown:

```mermaid
flowchart LR
  A[Markdown .md] --> B[KaTeX Math]
  A --> C[SVG Plots]
  A --> D[Mermaid Graphs]
  B --> E[Static GitHub Pages]
  C --> E
  D --> E
```

> Every post lives as a plain Markdown file in `content/blog/`, so we can edit posts either in the local `/studio` editor or right here in the repo together.
