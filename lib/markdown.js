import { Marked } from "marked";
import katex from "katex";

function renderKatex(tex, displayMode) {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${tex}</code>`;
  }
}

function countNewlines(str) {
  let count = 0;
  for (let i = 0; i < str.length; i++) {
    if (str.charCodeAt(i) === 10) count++;
  }
  return count;
}

/**
 * Protect math ($...$ and $$...$$) outside of code blocks/inline code
 * before running marked, then swap rendered KaTeX HTML back in.
 * Tags each top-level rendered element with `data-source-line` for Studio sync.
 */
function renderMarkdownChunkWithMath(chunk, baseLine = 1) {
  const mathTokens = [];
  const mathExtraNewlines = [];
  const codeTokens = [];
  const codeExtraNewlines = [];

  // 1. Temporarily protect fenced code blocks and inline code spans
  let text = chunk.replace(/```[\s\S]*?```/g, (match) => {
    const idx = codeTokens.length;
    codeTokens.push(match);
    codeExtraNewlines.push(countNewlines(match));
    return `@@CODEBLOCK_${idx}@@`;
  });

  text = text.replace(/`[^`\n]+`/g, (match) => {
    const idx = codeTokens.length;
    codeTokens.push(match);
    codeExtraNewlines.push(0);
    return `@@INLINECODE_${idx}@@`;
  });

  // 2. Extract display math: $$ ... $$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (match, tex) => {
    const idx = mathTokens.length;
    mathTokens.push(
      `<div class="math-display">${renderKatex(tex, true)}</div>`
    );
    // Keep track of net newline difference (original minus 4 added padding newlines)
    mathExtraNewlines.push(countNewlines(match) - 4);
    return `\n\n@@MATHBLOCK_${idx}@@\n\n`;
  });

  // 3. Extract inline math: $ ... $ (avoiding currency like "$5 and $10")
  text = text.replace(
    /(^|[^\\$])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g,
    (_, prefix, tex) => {
      const idx = mathTokens.length;
      mathTokens.push(
        `<span class="math-inline">${renderKatex(tex, false)}</span>`
      );
      mathExtraNewlines.push(0);
      return `${prefix}@@MATHINLINE_${idx}@@`;
    }
  );

  // 4. Restore code spans/blocks before marked parses
  text = text.replace(
    /@@(?:CODEBLOCK|INLINECODE)_(\d+)@@/g,
    (_, idx) => codeTokens[Number(idx)]
  );

  const marked = new Marked({
    gfm: true,
    breaks: false,
  });

  const tokens = marked.lexer(text);
  let currentLine = baseLine;
  const htmlParts = [];

  for (const token of tokens) {
    const raw = token.raw || "";
    const leadingNewlines = (raw.match(/^\n+/) || [""])[0].length;
    const tokenStartLine = Math.max(1, currentLine + leadingNewlines);

    if (token.type !== "space") {
      let piece = marked.parser([token]);
      piece = piece.replace(
        /<p>@@MATHBLOCK_(\d+)@@<\/p>/g,
        (_, idx) => mathTokens[Number(idx)]
      );
      piece = piece.replace(
        /@@MATHBLOCK_(\d+)@@/g,
        (_, idx) => mathTokens[Number(idx)]
      );
      piece = piece.replace(
        /@@MATHINLINE_(\d+)@@/g,
        (_, idx) => mathTokens[Number(idx)]
      );
      piece = piece.replace(
        /^(\s*)<([a-zA-Z][a-zA-Z0-9]*)/,
        `$1<$2 data-source-line="${tokenStartLine}"`
      );
      htmlParts.push(piece);
    }

    let delta = countNewlines(raw);
    const mathMatches = raw.matchAll(/@@MATHBLOCK_(\d+)@@/g);
    for (const m of mathMatches) {
      delta += mathExtraNewlines[Number(m[1])] || 0;
    }
    currentLine += delta;
  }

  return htmlParts.join("");
}

/**
 * Split markdown into an ordered list of renderable blocks:
 * - { type: "html", html, startLine }
 * - { type: "mermaid", code, startLine }
 * - { type: "plot", raw, plotName?, startLine }
 *
 * Supports both inline ```plot / ```chart blocks AND external 1-line imports:
 *   ![plot](my-chart.json)
 * where `plotsMap` maps filename -> raw JSON string.
 */
export function parseMarkdownToBlocks(markdown, plotsMap = {}) {
  const source = markdown || "";
  const tokenRegex =
    /```(mermaid|plot|chart)[ \t]*\r?\n([\s\S]*?)```|!\[plot\]\(([^)\n]+)\)/g;
  const blocks = [];
  let lastIndex = 0;
  let match;

  while ((match = tokenRegex.exec(source)) !== null) {
    const before = source.slice(lastIndex, match.index);
    if (before.trim()) {
      const beforeLine = countNewlines(source.slice(0, lastIndex)) + 1;
      blocks.push({
        type: "html",
        html: renderMarkdownChunkWithMath(before, beforeLine),
        startLine: beforeLine,
      });
    }

    const matchLine = countNewlines(source.slice(0, match.index)) + 1;

    if (match[1]) {
      const lang = match[1];
      const body = match[2].trim();
      if (lang === "mermaid") {
        blocks.push({ type: "mermaid", code: body, startLine: matchLine });
      } else {
        blocks.push({ type: "plot", raw: body, startLine: matchLine });
      }
    } else if (match[3]) {
      const refName = match[3].trim().replace(/^content\/plots\//, "");
      const raw = plotsMap[refName];
      if (raw !== undefined) {
        blocks.push({
          type: "plot",
          raw,
          plotName: refName,
          startLine: matchLine,
        });
      } else {
        blocks.push({
          type: "plot",
          raw: `{"__missing": "${refName}"}`,
          plotName: refName,
          startLine: matchLine,
        });
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  const tail = source.slice(lastIndex);
  if (tail.trim()) {
    const tailLine = countNewlines(source.slice(0, lastIndex)) + 1;
    blocks.push({
      type: "html",
      html: renderMarkdownChunkWithMath(tail, tailLine),
      startLine: tailLine,
    });
  }

  return blocks;
}

export function estimateReadingTime(text) {
  // Strip inline plot/mermaid code blocks so raw JSON doesn't inflate read time
  const cleaned = (text || "")
    .replace(/```(?:plot|chart|mermaid)[\s\S]*?```/g, "")
    .replace(/!\[plot\]\([^)\n]+\)/g, "");
  const words = cleaned.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  return `${minutes} min read`;
}

export function formatDate(dateStr) {
  if (!dateStr) return "";
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return dateStr;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
