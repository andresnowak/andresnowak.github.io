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

/**
 * Protect math ($...$ and $$...$$) outside of code blocks/inline code
 * before running marked, then swap rendered KaTeX HTML back in.
 */
function renderMarkdownChunkWithMath(chunk) {
  const mathTokens = [];
  const codeTokens = [];

  // 1. Temporarily protect fenced code blocks and inline code spans
  let text = chunk.replace(/```[\s\S]*?```/g, (match) => {
    const id = `@@CODEBLOCK_${codeTokens.length}@@`;
    codeTokens.push(match);
    return id;
  });

  text = text.replace(/`[^`\n]+`/g, (match) => {
    const id = `@@INLINECODE_${codeTokens.length}@@`;
    codeTokens.push(match);
    return id;
  });

  // 2. Extract display math: $$ ... $$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
    const id = `@@MATHBLOCK_${mathTokens.length}@@`;
    mathTokens.push(
      `<div class="math-display">${renderKatex(tex, true)}</div>`
    );
    return `\n\n${id}\n\n`;
  });

  // 3. Extract inline math: $ ... $ (avoiding currency like "$5 and $10")
  text = text.replace(
    /(^|[^\\$])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g,
    (_, prefix, tex) => {
      const id = `@@MATHINLINE_${mathTokens.length}@@`;
      mathTokens.push(
        `<span class="math-inline">${renderKatex(tex, false)}</span>`
      );
      return `${prefix}${id}`;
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

  let html = marked.parse(text);

  // 5. Restore rendered KaTeX HTML
  html = html.replace(
    /<p>@@MATHBLOCK_(\d+)@@<\/p>/g,
    (_, idx) => mathTokens[Number(idx)]
  );
  html = html.replace(
    /@@MATHBLOCK_(\d+)@@/g,
    (_, idx) => mathTokens[Number(idx)]
  );
  html = html.replace(
    /@@MATHINLINE_(\d+)@@/g,
    (_, idx) => mathTokens[Number(idx)]
  );

  return html;
}

/**
 * Split markdown into an ordered list of renderable blocks:
 * - { type: "html", html }
 * - { type: "mermaid", code }
 * - { type: "plot", raw }
 */
export function parseMarkdownToBlocks(markdown) {
  const source = markdown || "";
  const fenceRegex = /```(mermaid|plot|chart)[ \t]*\r?\n([\s\S]*?)```/g;
  const blocks = [];
  let lastIndex = 0;
  let match;

  while ((match = fenceRegex.exec(source)) !== null) {
    const before = source.slice(lastIndex, match.index);
    if (before.trim()) {
      blocks.push({
        type: "html",
        html: renderMarkdownChunkWithMath(before),
      });
    }

    const lang = match[1];
    const body = match[2].trim();
    if (lang === "mermaid") {
      blocks.push({ type: "mermaid", code: body });
    } else {
      blocks.push({ type: "plot", raw: body });
    }

    lastIndex = fenceRegex.lastIndex;
  }

  const tail = source.slice(lastIndex);
  if (tail.trim()) {
    blocks.push({
      type: "html",
      html: renderMarkdownChunkWithMath(tail),
    });
  }

  return blocks;
}

export function estimateReadingTime(text) {
  const words = (text || "").trim().split(/\s+/).filter(Boolean).length;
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
