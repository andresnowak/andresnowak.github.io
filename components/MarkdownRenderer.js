"use client";

import MermaidBlock from "@/components/MermaidBlock";
import PlotBlock from "@/components/PlotBlock";

export default function MarkdownRenderer({ blocks }) {
  if (!blocks || blocks.length === 0) {
    return (
      <p className="text-sm italic text-[var(--muted)]">
        Start typing Markdown, LaTeX math ($...$ or $$...$$), Mermaid graphs, or
        data plots...
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {blocks.map((block, idx) => {
        if (block.type === "mermaid") {
          return (
            <div key={`m-${idx}`} data-source-line={block.startLine}>
              <MermaidBlock code={block.code} />
            </div>
          );
        }
        if (block.type === "plot") {
          return (
            <div key={`p-${idx}`} data-source-line={block.startLine}>
              <PlotBlock raw={block.raw} />
            </div>
          );
        }
        return (
          <div
            key={`h-${idx}`}
            className="prose-content"
            dangerouslySetInnerHTML={{ __html: block.html }}
          />
        );
      })}
    </div>
  );
}
