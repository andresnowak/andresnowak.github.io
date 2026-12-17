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
          return <MermaidBlock key={`m-${idx}`} code={block.code} />;
        }
        if (block.type === "plot") {
          return <PlotBlock key={`p-${idx}`} raw={block.raw} />;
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
