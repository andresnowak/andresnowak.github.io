---
name: blog-cowriter
description: >-
  Co-write, edit, and visually verify technical blog posts for Andres Nowak's
  website (andresnowak.github.io) using the local Studio editor, KaTeX math,
  SVG plots, and Mermaid diagrams. Use when the user asks to draft, outline,
  edit, polish, add equations or graphs to, or publish a blog post in this repo.
---

# Blog Co-Writer (andresnowak.github.io)

Workflow for collaborating with Andres on technical blog posts (Software Engineering, AI, and Systems) using plain Markdown files in `content/blog/` and the local-only `/studio` editor.

## 1. Live Studio Setup

1. Check if the local Next.js dev server is already running on `http://localhost:3000`. If not, start it as a background daemon:
   ```bash
   ./node_modules/.bin/next dev --webpack -H localhost
   ```
2. Open the local Studio editor in `terminal-browser` on the right side (if not already open):
   ```bash
   terminal-browser open http://localhost:3000/studio --split right
   ```
   To open a specific post directly, use `http://localhost:3000/studio?slug=<slug>`.
3. Studio polls `content/blog/<slug>.md` every 3 seconds. Any file edit made here syncs automatically into Andres's live preview when he has no unsaved edits (otherwise Studio offers a one-click reload).

## 2. Post Structure & Frontmatter

Every post lives in `content/blog/<slug>.md` with a lowercase hyphenated slug and YAML frontmatter:

```markdown
---
title: "Post Title"
date: "YYYY-MM-DD"
summary: "One crisp sentence shown in the blog index and latest-post pane."
---

Post body...
```

## 3. Co-Writing Guidelines

- **Read before editing**: Always re-read `content/blog/<slug>.md` immediately before making edits so you never overwrite changes Andres just saved in `/studio`.
- **Voice & tone**: Clear, direct, first-principles technical writing. Avoid generic AI filler, hype adjectives, or unnecessary meta-commentary.
- **Privacy**: Never add Andres's personal email address to posts or pages.
- **Math (KaTeX)**:
  - Inline math: `$O(n \log n)$`
  - Display math: `$$ ... $$` on its own lines.
- **Graphs & Diagrams**:
  - Use fenced `plot` blocks for mathematical curves (`sigmoid`, `tanh`, `gelu`, `relu`, `sin`, `exp`, etc.), multi-series line charts, scatter plots, and bar charts.
  - Use fenced `mermaid` blocks for system architectures, pipelines, state machines, and sequence diagrams.
  - See [Plot & Mermaid Reference](./references/plot-and-mermaid.md) for the exact schemas and supported math functions.

## 4. Visual & Build Verification

Before wrapping up or publishing a post:

1. Visually inspect the rendered post at `http://localhost:3000/blog/<slug>/` (check that LaTeX equations, clipped SVG plots, and Mermaid diagrams render cleanly in both Dark and Light mode). Always run `terminal-browser action done` after inspecting.
2. Verify lint and production static export:
   ```bash
   ./node_modules/.bin/eslint . && ./node_modules/.bin/next build --webpack
   ```
3. Confirm `out/blog/<slug>/index.html` was generated and neither `out/studio` nor `out/api` exists in `out/`.
