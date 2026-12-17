"use client";

import { useEffect, useId, useState } from "react";

export default function MermaidBlock({ code }) {
  const reactId = useId().replace(/:/g, "");
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function renderDiagram() {
      try {
        const mermaid = (await import("mermaid")).default;
        const themeAttr =
          document.documentElement.getAttribute("data-theme") || "dark";
        const isDark = themeAttr === "dark";

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "default",
          fontFamily: "JetBrains Mono Variable, ui-monospace, monospace",
        });

        const uniqueId = `mmd-${reactId}-${Date.now()}`;
        const { svg: rendered } = await mermaid.render(uniqueId, code);
        if (!cancelled) {
          setSvg(rendered);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.message || "Invalid Mermaid diagram");
        }
      }
    }

    renderDiagram();

    const observer = new MutationObserver(() => {
      renderDiagram();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [code, reactId]);

  if (error) {
    return (
      <div className="my-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 font-mono-tech text-xs text-amber-400">
        Mermaid syntax note: {error}
      </div>
    );
  }

  return (
    <div
      className="surface-card my-6 flex items-center justify-center overflow-x-auto p-5 [&>svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
