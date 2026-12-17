# andresnowak.github.io

Personal website and technical blog of Andres Nowak — built with Next.js 16, React 19, Tailwind CSS v4, KaTeX, Mermaid, and custom SVG plots.

## Local Development

```bash
pnpm install
pnpm dev_local
```

- **Site**: `http://localhost:3000`
- **Local Studio (dev-only)**: `http://localhost:3000/studio` — split-screen Markdown + LaTeX math + SVG plots + Mermaid editor that writes directly to `content/blog/*.md`. Excluded from production static exports via `.dev.js` `pageExtensions`.

## Build & Export

```bash
pnpm lint
pnpm build
```

Static output is exported to `out/` and deployed automatically to GitHub Pages via `.github/workflows/deploy.yml` on push to `main`.
