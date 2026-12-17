"use client";

import { useEffect, useState } from "react";

export default function BlogTableOfContents({ headings = [] }) {
  const [activeId, setActiveId] = useState(headings[0]?.id || "");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!headings || headings.length === 0) return;

    let rafId = null;

    function updateActive() {
      rafId = null;
      const offset = 128;
      let current = headings[0].id;

      for (const item of headings) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= offset) {
          current = item.id;
        } else {
          break;
        }
      }
      setActiveId(current);
    }

    function onScroll() {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(updateActive);
    }

    updateActive();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [headings]);

  if (!headings || headings.length === 0) {
    return null;
  }

  function jumpTo(e, id) {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      window.history.replaceState(null, "", `#${id}`);
      setActiveId(id);
    }
    setMobileOpen(false);
  }

  return (
    <>
      {/* Mobile / narrow viewport collapsible index */}
      <div className="border-b border-[var(--border)] bg-[var(--bg)]/45 px-5 py-3 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          className="flex w-full items-center justify-between font-mono-tech text-[0.72rem] uppercase tracking-wider text-[var(--muted)]"
        >
          <span>Index ({headings.length})</span>
          <span>{mobileOpen ? "−" : "+"}</span>
        </button>
        {mobileOpen && (
          <nav aria-label="Table of contents" className="mt-2.5 space-y-1">
            {headings.map((item) => {
              const isActive = item.id === activeId;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => jumpTo(e, item.id)}
                  className={`block rounded-md px-2 py-1 text-xs leading-snug transition-colors ${
                    item.level >= 3 ? "pl-5 text-[0.74rem]" : "font-medium"
                  } ${
                    isActive
                      ? "bg-[var(--accent-soft)] text-[var(--fg)]"
                      : "text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]"
                  }`}
                >
                  {item.text}
                </a>
              );
            })}
          </nav>
        )}
      </div>

      {/* Desktop sticky left index rail */}
      <aside className="hidden border-r border-[var(--border)] bg-[var(--bg)]/45 lg:block">
        <div className="sticky top-[74px] max-h-[calc(100vh-96px)] overflow-y-auto p-4">
          <div className="mb-2.5 flex items-center justify-between px-2 font-mono-tech text-[0.65rem] uppercase tracking-widest text-[var(--muted)]">
            <span>Index</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="normal-case transition-colors hover:text-[var(--fg)]"
            >
              ↑ top
            </button>
          </div>

          <nav aria-label="Table of contents" className="space-y-0.5">
            {headings.map((item) => {
              const isActive = item.id === activeId;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => jumpTo(e, item.id)}
                  className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs leading-snug transition-colors ${
                    item.level >= 3
                      ? "pl-5 text-[0.72rem]"
                      : "font-medium"
                  } ${
                    isActive
                      ? "bg-[var(--accent-soft)] text-[var(--fg)]"
                      : "text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]"
                  }`}
                >
                  <span
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                      isActive ? "bg-[var(--accent)]" : "bg-[var(--muted)]/35"
                    }`}
                  />
                  <span>{item.text}</span>
                </a>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
}
