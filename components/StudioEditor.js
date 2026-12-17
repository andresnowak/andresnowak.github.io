"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import PlotBlock, { PLOT_ANIMATIONS } from "@/components/PlotBlock";
import {
  estimateReadingTime,
  formatDate,
  parseMarkdownToBlocks,
} from "@/lib/markdown";

const SNIPPETS = {
  math: {
    label: "+ Math",
    text: `\n$$\n\\mathcal{L}(\\theta) = -\\frac{1}{N} \\sum_{i=1}^{N} \\log p_\\theta(y_i \\mid x_i)\n$$\n`,
  },
  mermaid: {
    label: "+ Mermaid",
    text: `\n\`\`\`mermaid\nflowchart LR\n  A[Input Tokens] --> B[Self-Attention]\n  B --> C[Feed-Forward]\n  C --> D[Logits]\n\`\`\`\n`,
  },
  code: {
    label: "+ Code",
    text: `\n\`\`\`python\ndef attention(q, k, v):\n    scores = (q @ k.T) / (k.shape[-1] ** 0.5)\n    return softmax(scores) @ v\n\`\`\`\n`,
  },
  table: {
    label: "+ Table",
    text: `\n| Model | Params | Latency |\n| --- | --- | --- |\n| Small | 1B | 12ms |\n| Medium | 8B | 45ms |\n`,
  },
};

const DEFAULT_NEW_PLOT = JSON.stringify(
  {
    title: "New Plot",
    type: "line",
    xLabel: "Step",
    yLabel: "Value",
    series: [
      {
        label: "Series A",
        data: [
          { x: 0, y: 0.2 },
          { x: 1, y: 0.55 },
          { x: 2, y: 0.8 },
        ],
      },
    ],
  },
  null,
  2
);

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function getTextareaCaretTop(textarea, pos) {
  if (!textarea || typeof window === "undefined") return null;
  const style = window.getComputedStyle(textarea);
  const mirror = document.createElement("div");
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.pointerEvents = "none";
  mirror.style.top = "0";
  mirror.style.left = "-9999px";
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.font = style.font;
  mirror.style.letterSpacing = style.letterSpacing;
  mirror.style.lineHeight = style.lineHeight;
  mirror.style.padding = style.padding;
  mirror.style.boxSizing = style.boxSizing;
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.wordWrap = "break-word";
  mirror.style.overflowWrap = "break-word";
  mirror.textContent = textarea.value.slice(0, pos);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const top = marker.offsetTop;
  document.body.removeChild(mirror);
  return top;
}

function computeCursorMeta(text, selStart, selEnd) {
  const safeStart = Math.max(0, Math.min(selStart, text.length));
  const safeEnd = Math.max(safeStart, Math.min(selEnd, text.length));

  const before = text.slice(0, safeStart);
  const beforeLines = before.split("\n");
  const line = beforeLines.length;
  const column = beforeLines[beforeLines.length - 1].length + 1;

  const endLine = text.slice(0, safeEnd).split("\n").length;
  const allLines = text.split("\n");

  let section = "(intro)";
  for (let i = line - 1; i >= 0; i--) {
    if (/^#{1,4}\s+/.test(allLines[i])) {
      section = allLines[i].trim();
      break;
    }
  }

  const startCtx = Math.max(0, line - 5);
  const endCtx = Math.min(allLines.length, line + 4);
  const contextLines = [];
  for (let i = startCtx; i < endCtx; i++) {
    const marker = i + 1 === line ? ">" : ":";
    contextLines.push(`${i + 1}${marker} ${allLines[i]}`);
  }

  const selectedText = text.slice(safeStart, safeEnd);

  return {
    line,
    column,
    section,
    selectedText,
    selectionRange:
      safeEnd > safeStart ? { startLine: line, endLine } : null,
    contextLines,
  };
}

export default function StudioEditor({
  initialPosts,
  initialPost,
  initialPlots,
  initialPlotsMap,
}) {
  // Editor mode: "post" | "plot"
  const [editorKind, setEditorKind] = useState("post");

  // Posts state
  const [posts, setPosts] = useState(initialPosts || []);
  const [activeSlug, setActiveSlug] = useState(initialPost?.slug || "");
  const [title, setTitle] = useState(initialPost?.title || "");
  const [slug, setSlug] = useState(initialPost?.slug || "");
  const [date, setDate] = useState(initialPost?.date || todayStr());
  const [summary, setSummary] = useState(initialPost?.summary || "");
  const [content, setContent] = useState(initialPost?.content || "");
  const [lastSavedAt, setLastSavedAt] = useState(initialPost?.updatedAt || 0);

  // Plots state
  const [plots, setPlots] = useState(initialPlots || []);
  const [plotsMap, setPlotsMap] = useState(initialPlotsMap || {});
  const [activePlotName, setActivePlotName] = useState("");
  const [plotNameInput, setPlotNameInput] = useState("");
  const [plotRaw, setPlotRaw] = useState("");
  const [plotSavedAt, setPlotSavedAt] = useState(0);
  const [plotReplayKey, setPlotReplayKey] = useState(0);

  // Shared UI state
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSave, setAutoSave] = useState(true);
  const [status, setStatus] = useState("Ready (local only)");
  const [diskChanged, setDiskChanged] = useState(false);
  const [viewMode, setViewMode] = useState("split");
  const [syncScroll, setSyncScroll] = useState(true);
  const [cursorInfo, setCursorInfo] = useState(() =>
    computeCursorMeta(initialPost?.content || "", 0, 0)
  );
  const [activeField, setActiveField] = useState("content");

  const textareaRef = useRef(null);
  const previewRef = useRef(null);
  const presenceTimerRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const scrollSyncRafRef = useRef(null);
  const loadSeqRef = useRef(0);

  const previewBlocks = useMemo(
    () => parseMarkdownToBlocks(content, plotsMap),
    [content, plotsMap]
  );

  const plotAnimConfig = useMemo(() => {
    try {
      const parsed = JSON.parse(plotRaw || "{}");
      const a = parsed?.animation;
      if (!a || a === "none") return { type: "none", duration: 900 };
      if (typeof a === "string") return { type: a, duration: 900 };
      return {
        type: a.type || "none",
        duration: Number(a.duration) || 900,
      };
    } catch {
      return { type: "none", duration: 900 };
    }
  }, [plotRaw]);

  const updatePlotAnimation = useCallback(
    (nextType, nextDuration = plotAnimConfig.duration) => {
      try {
        const parsed = JSON.parse(plotRaw || "{}");
        if (!nextType || nextType === "none") {
          delete parsed.animation;
        } else {
          parsed.animation = {
            type: nextType,
            duration: Number(nextDuration) || 900,
          };
        }
        const formatted = JSON.stringify(parsed, null, 2);
        setPlotRaw(formatted);
        setDirty(true);
      } catch {
        setStatus("Fix invalid JSON before changing animation");
      }
    },
    [plotAnimConfig.duration, plotRaw]
  );

  const scrollPreviewToLine = useCallback(
    (targetLine, desiredViewportY = null) => {
      if (!syncScroll || editorKind !== "post") return;
      const container = previewRef.current;
      if (!container) return;

      const nodes = Array.from(
        container.querySelectorAll("[data-source-line]")
      );
      if (nodes.length === 0) return;

      const containerRect = container.getBoundingClientRect();
      const anchors = nodes
        .map((el) => ({
          el,
          line: Number(el.getAttribute("data-source-line")) || 1,
          top:
            el.getBoundingClientRect().top -
            containerRect.top +
            container.scrollTop,
        }))
        .sort((a, b) => a.line - b.line);

      let prev = anchors[0];
      let next = null;
      for (let i = 0; i < anchors.length; i++) {
        if (anchors[i].line <= targetLine) {
          prev = anchors[i];
        } else {
          next = anchors[i];
          break;
        }
      }

      // Highlight the active block in the preview so your eye locks on immediately
      for (const a of anchors) {
        if (a.el === prev.el) {
          a.el.classList.add("studio-active-block");
        } else {
          a.el.classList.remove("studio-active-block");
        }
      }

      let targetTop = prev.top;
      if (targetLine <= anchors[0].line && anchors[0].line > 1) {
        targetTop = 0;
      } else if (next && next.line > prev.line) {
        const frac = (targetLine - prev.line) / (next.line - prev.line);
        targetTop = prev.top + frac * (next.top - prev.top);
      }

      const fallbackY = container.clientHeight * 0.25;
      const viewportY =
        desiredViewportY !== null
          ? Math.max(28, Math.min(container.clientHeight - 72, desiredViewportY))
          : fallbackY;

      container.scrollTop = Math.max(0, targetTop - viewportY);
    },
    [editorKind, syncScroll]
  );

  const handleEditorScroll = useCallback(() => {
    if (!syncScroll || editorKind !== "post" || viewMode !== "split") return;
    if (scrollSyncRafRef.current) return;
    scrollSyncRafRef.current = requestAnimationFrame(() => {
      scrollSyncRafRef.current = null;
      const el = textareaRef.current;
      if (!el) return;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 0) return;
      const totalLines = Math.max(1, content.split("\n").length);
      const frac = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
      const approxLine = Math.max(1, Math.round(1 + frac * (totalLines - 1)));
      scrollPreviewToLine(approxLine, 36);
    });
  }, [content, editorKind, scrollPreviewToLine, syncScroll, viewMode]);

  const pushPresence = useCallback(
    (meta, fieldName, isDirty) => {
      if (presenceTimerRef.current) clearTimeout(presenceTimerRef.current);
      presenceTimerRef.current = setTimeout(() => {
        fetch("/api/studio/", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: editorKind,
            slug: slug || activeSlug,
            plotName: plotNameInput || activePlotName,
            title: editorKind === "plot" ? plotNameInput : title,
            field: fieldName,
            line: meta.line,
            column: meta.column,
            section: meta.section,
            selectedText: meta.selectedText,
            selectionRange: meta.selectionRange,
            contextLines: meta.contextLines,
            dirty: isDirty,
            autoSave,
          }),
        }).catch(() => {});
      }, 280);
    },
    [
      activePlotName,
      activeSlug,
      autoSave,
      editorKind,
      plotNameInput,
      slug,
      title,
    ]
  );

  const syncCursor = useCallback(
    (
      nextText = editorKind === "plot" ? plotRaw : content,
      fieldName = "content",
      isDirty = dirty
    ) => {
      const el = textareaRef.current;
      const start = el ? el.selectionStart : 0;
      const end = el ? el.selectionEnd : 0;
      const meta = computeCursorMeta(nextText, start, end);
      setCursorInfo(meta);
      setActiveField(fieldName);
      pushPresence(meta, fieldName, isDirty);
      if (fieldName === "content" && viewMode === "split") {
        let caretViewportY = null;
        if (el) {
          const caretTop = getTextareaCaretTop(el, start);
          if (caretTop !== null) {
            caretViewportY = caretTop - el.scrollTop;
          }
        }
        scrollPreviewToLine(meta.line, caretViewportY);
      }
    },
    [
      content,
      dirty,
      editorKind,
      plotRaw,
      pushPresence,
      scrollPreviewToLine,
      viewMode,
    ]
  );

  const loadPost = useCallback(async (targetSlug, quiet = false) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const seq = ++loadSeqRef.current;
    try {
      const res = await fetch(
        `/api/studio/?slug=${encodeURIComponent(targetSlug)}`
      );
      if (!res.ok || seq !== loadSeqRef.current) return;
      const data = await res.json();
      if (!data.post || seq !== loadSeqRef.current) return;
      setEditorKind("post");
      setActiveSlug(data.post.slug);
      setTitle(data.post.title);
      setSlug(data.post.slug);
      setDate(data.post.date || todayStr());
      setSummary(data.post.summary || "");
      setContent(data.post.content || "");
      setLastSavedAt(data.post.updatedAt || Date.now());
      if (data.plotsMap) setPlotsMap(data.plotsMap);
      setDirty(false);
      setDiskChanged(false);
      setCursorInfo(computeCursorMeta(data.post.content || "", 0, 0));
      setStatus(
        quiet
          ? "Synced external edit from disk"
          : `Loaded ${data.post.slug}.md`
      );
    } catch {
      setStatus("Could not load post");
    }
  }, []);

  const loadPlot = useCallback(async (targetName, quiet = false) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const seq = ++loadSeqRef.current;
    try {
      const res = await fetch(
        `/api/studio/?plot=${encodeURIComponent(targetName)}`
      );
      if (!res.ok || seq !== loadSeqRef.current) return;
      const data = await res.json();
      if (!data.plot || seq !== loadSeqRef.current) return;
      setEditorKind("plot");
      setActivePlotName(data.plot.name);
      setPlotNameInput(data.plot.name);
      setPlotRaw(data.plot.raw || "");
      setPlotSavedAt(data.plot.updatedAt || Date.now());
      if (data.plotsMap) setPlotsMap(data.plotsMap);
      setDirty(false);
      setDiskChanged(false);
      setCursorInfo(computeCursorMeta(data.plot.raw || "", 0, 0));
      setStatus(
        quiet ? "Synced plot from disk" : `Loaded content/plots/${data.plot.name}`
      );
    } catch {
      setStatus("Could not load plot");
    }
  }, []);

  const handleSave = useCallback(
    async (isAuto = false) => {
      const seq = loadSeqRef.current;
      if (editorKind === "plot") {
        if (!plotNameInput.trim()) {
          if (!isAuto) setStatus("Enter a plot filename before saving.");
          return;
        }
        setSaving(true);
        if (!isAuto) setStatus("Saving plot...");
        try {
          const res = await fetch("/api/studio/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: "plot",
              previousName: activePlotName,
              name: plotNameInput,
              raw: plotRaw,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            setStatus(data.error || "Save failed");
            return;
          }
          setPlots(data.plots || []);
          if (data.plotsMap) setPlotsMap(data.plotsMap);
          if (seq !== loadSeqRef.current) return;
          setActivePlotName(data.plot.name);
          setPlotNameInput(data.plot.name);
          setPlotSavedAt(data.plot.updatedAt || Date.now());
          setDirty(false);
          setDiskChanged(false);
          setStatus(
            isAuto
              ? `Auto-saved ${data.plot.name}`
              : `Saved content/plots/${data.plot.name}`
          );
        } catch (err) {
          setStatus(err?.message || "Save failed");
        } finally {
          setSaving(false);
        }
        return;
      }

      const resolvedSlug = slugify(slug || title);
      if (!resolvedSlug) {
        if (!isAuto) setStatus("Enter a title or slug before saving.");
        return;
      }

      setSaving(true);
      if (!isAuto) setStatus("Saving...");
      try {
        const res = await fetch("/api/studio/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "post",
            previousSlug: activeSlug,
            slug: resolvedSlug,
            title: title || resolvedSlug,
            date: date || todayStr(),
            summary,
            content,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus(data.error || "Save failed");
          return;
        }
        setPosts(data.posts || []);
        if (data.plotsMap) setPlotsMap(data.plotsMap);
        if (seq !== loadSeqRef.current) return;
        setActiveSlug(data.post.slug);
        setSlug(data.post.slug);
        setLastSavedAt(data.post.updatedAt || Date.now());
        setDirty(false);
        setDiskChanged(false);
        setStatus(
          isAuto
            ? `Auto-saved ${data.post.slug}.md`
            : `Saved content/blog/${data.post.slug}.md`
        );
      } catch (err) {
        setStatus(err?.message || "Save failed");
      } finally {
        setSaving(false);
      }
    },
    [
      activePlotName,
      activeSlug,
      content,
      date,
      editorKind,
      plotNameInput,
      plotRaw,
      slug,
      summary,
      title,
    ]
  );

  function handleNewPost() {
    setEditorKind("post");
    setActiveSlug("");
    setTitle("Untitled Post");
    setSlug(`draft-${todayStr()}`);
    setDate(todayStr());
    setSummary("");
    const starter = `Write your introduction here.\n\nInline math works like $E = mc^2$, or import a plot file from the left sidebar with:\n\n![plot](my-plot.json)\n`;
    setContent(starter);
    setLastSavedAt(0);
    setDirty(true);
    setDiskChanged(false);
    setCursorInfo(computeCursorMeta(starter, 0, 0));
    setStatus("New draft (not yet saved)");
  }

  function handleNewPlot() {
    setEditorKind("plot");
    setActivePlotName("");
    setPlotNameInput(`plot-${Date.now().toString().slice(-4)}.json`);
    setPlotRaw(DEFAULT_NEW_PLOT);
    setPlotSavedAt(0);
    setDirty(true);
    setDiskChanged(false);
    setCursorInfo(computeCursorMeta(DEFAULT_NEW_PLOT, 0, 0));
    setStatus("New plot file (not yet saved)");
  }

  async function handleDelete() {
    if (editorKind === "plot") {
      if (!activePlotName) return;
      if (!window.confirm(`Delete content/plots/${activePlotName}?`)) return;
      const res = await fetch(
        `/api/studio/?plot=${encodeURIComponent(activePlotName)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      setPlots(data.plots || []);
      if (data.plotsMap) setPlotsMap(data.plotsMap);
      if (activeSlug) loadPost(activeSlug);
      else handleNewPost();
      setStatus(`Deleted ${activePlotName}`);
      return;
    }

    if (!activeSlug) return;
    if (!window.confirm(`Delete content/blog/${activeSlug}.md?`)) return;
    const res = await fetch(
      `/api/studio/?slug=${encodeURIComponent(activeSlug)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    const nextPosts = data.posts || [];
    setPosts(nextPosts);
    if (nextPosts.length > 0) loadPost(nextPosts[0].slug);
    else handleNewPost();
    setStatus(`Deleted ${activeSlug}.md`);
  }

  function insertIntoPost(textToInsert) {
    const el = textareaRef.current;
    if (!el || editorKind !== "post") {
      setContent((prev) => prev + textToInsert);
      setDirty(true);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = content.slice(0, start) + textToInsert + content.slice(end);
    setContent(next);
    setDirty(true);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + textToInsert.length;
      el.setSelectionRange(pos, pos);
      syncCursor(next, "content", true);
    });
  }

  // Publish presence on mount / switch
  useEffect(() => {
    pushPresence(cursorInfo, activeField, dirty);
  }, [activeField, activePlotName, activeSlug, cursorInfo, dirty, editorKind, pushPresence]);

  // Auto-save 1.2s after idle typing when enabled
  useEffect(() => {
    if (!autoSave || !dirty || saving) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      handleSave(true);
    }, 1200);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [
    autoSave,
    content,
    date,
    dirty,
    handleSave,
    plotNameInput,
    plotRaw,
    saving,
    slug,
    summary,
    title,
  ]);

  // Cmd+S / Ctrl+S to save immediately
  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSave(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  // Poll disk every 3s for external edits to current post or plot
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        if (editorKind === "plot" && activePlotName) {
          const res = await fetch(
            `/api/studio/?plot=${encodeURIComponent(activePlotName)}`
          );
          if (!res.ok) return;
          const data = await res.json();
          if ((data.plot?.updatedAt || 0) > plotSavedAt + 50) {
            if (!dirty) loadPlot(activePlotName, true);
            else setDiskChanged(true);
          }
          return;
        }
        if (editorKind === "post" && activeSlug) {
          const res = await fetch(
            `/api/studio/?slug=${encodeURIComponent(activeSlug)}`
          );
          if (!res.ok) return;
          const data = await res.json();
          if (data.plotsMap) setPlotsMap(data.plotsMap);
          if ((data.post?.updatedAt || 0) > lastSavedAt + 50) {
            if (!dirty) loadPost(activeSlug, true);
            else setDiskChanged(true);
          }
        }
      } catch {
        // ignore poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [
    activePlotName,
    activeSlug,
    dirty,
    editorKind,
    lastSavedAt,
    loadPlot,
    loadPost,
    plotSavedAt,
  ]);

  return (
    <div className="space-y-4">
      {/* Top Studio Header */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="tag-pill inline-flex items-center gap-1.5 px-2.5 py-1 font-mono-tech text-[0.72rem] text-[var(--fg)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
            STUDIO LIVE
          </span>
          <span className="font-mono-tech text-xs text-[var(--muted)]">
            {status}
          </span>
          {diskChanged && (
            <button
              type="button"
              onClick={() =>
                editorKind === "plot"
                  ? loadPlot(activePlotName, true)
                  : loadPost(activeSlug, true)
              }
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-mono-tech text-xs text-amber-400 hover:bg-amber-500/25"
            >
              File updated on disk — Reload
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoSave((v) => !v)}
            title="Automatically write edits to disk so your AI co-writer sees them live"
            className={`rounded-lg border px-2.5 py-1 font-mono-tech text-xs transition-colors ${
              autoSave
                ? "border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
            }`}
          >
            Auto-save: {autoSave ? "ON" : "OFF"}
          </button>

          <div
            className="flex items-center border border-[var(--border)] bg-[var(--bg)]/60 p-0.5 text-xs"
            style={{ borderRadius: "var(--radius-btn)" }}
          >
            {["edit", "split", "preview"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                style={{ borderRadius: "calc(var(--radius-btn) * 0.72)" }}
                className={`px-2.5 py-1 capitalize transition-colors ${
                  viewMode === mode
                    ? "bg-[var(--bg-elevated)] font-medium text-[var(--fg)] ring-1 ring-[var(--border-strong)]"
                    : "text-[var(--muted)] hover:text-[var(--fg)]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {activeSlug && (
            <Link
              href={`/blog/${activeSlug}`}
              className="btn-secondary px-3 py-1.5 font-mono-tech text-xs"
            >
              View post ↗
            </Link>
          )}

          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={saving}
            className="btn-primary px-3.5 py-1.5 text-xs font-medium disabled:opacity-60"
          >
            {saving ? "Saving..." : dirty ? "Save *" : "Save"}
          </button>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid gap-4 lg:grid-cols-[248px_1fr]">
        {/* Left Sidebar: Posts + External Plot Files */}
        <aside className="surface-card flex flex-col gap-5 p-3.5">
          {/* Posts section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                Posts ({posts.length})
              </span>
              <button
                type="button"
                onClick={handleNewPost}
                className="btn-primary px-2 py-0.5 text-[0.7rem] font-medium"
              >
                + New
              </button>
            </div>

            <ul className="space-y-1">
              {posts.map((p) => {
                const selected =
                  editorKind === "post" && p.slug === activeSlug;
                return (
                  <li key={p.slug}>
                    <button
                      type="button"
                      onClick={() => loadPost(p.slug)}
                      style={{ borderRadius: "var(--radius-btn)" }}
                      className={`w-full px-2.5 py-2 text-left transition-colors ${
                        selected
                          ? "bg-[var(--accent-soft)] text-[var(--fg)] ring-1 ring-[var(--accent)]/40"
                          : "text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated-hover)]"
                      }`}
                    >
                      <div className="truncate text-xs font-medium">
                        {p.title}
                      </div>
                      <div className="mt-0.5 font-mono-tech text-[0.66rem] text-[var(--muted)]">
                        {p.date}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Plots section */}
          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                Plots ({plots.length})
              </span>
              <button
                type="button"
                onClick={handleNewPlot}
                className="btn-secondary px-2 py-0.5 text-[0.7rem] font-medium"
              >
                + New
              </button>
            </div>

            {plots.length === 0 ? (
              <p className="px-1 text-[0.7rem] text-[var(--muted)]">
                No plot files yet.
              </p>
            ) : (
              <ul className="space-y-1">
                {plots.map((pl) => {
                  const selected =
                    editorKind === "plot" && pl.name === activePlotName;
                  return (
                    <li
                      key={pl.name}
                      className="flex items-center gap-1"
                    >
                      <button
                        type="button"
                        onClick={() => loadPlot(pl.name)}
                        title={`Edit content/plots/${pl.name}`}
                        style={{ borderRadius: "var(--radius-btn)" }}
                        className={`min-w-0 flex-1 px-2.5 py-1.5 text-left transition-colors ${
                          selected
                            ? "bg-[var(--accent-soft)] text-[var(--fg)] ring-1 ring-[var(--accent)]/40"
                            : "text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated-hover)]"
                        }`}
                      >
                        <div className="truncate font-mono-tech text-[0.72rem] font-medium">
                          {pl.name}
                        </div>
                        <div className="truncate text-[0.65rem] text-[var(--muted)]">
                          {pl.title}
                        </div>
                      </button>

                      {editorKind === "post" && (
                        <button
                          type="button"
                          onClick={() =>
                            insertIntoPost(`\n![plot](${pl.name})\n`)
                          }
                          title={`Insert ![plot](${pl.name}) at cursor`}
                          className="shrink-0 rounded-md border border-[var(--border)] px-1.5 py-1 font-mono-tech text-[0.68rem] text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        >
                          +
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {(activeSlug || activePlotName) && (
            <div className="mt-auto border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={handleDelete}
                className="w-full rounded-lg border border-red-500/25 px-2.5 py-1.5 font-mono-tech text-[0.72rem] text-red-400 transition-colors hover:bg-red-500/10"
              >
                Delete {editorKind === "plot" ? "plot" : "post"}
              </button>
            </div>
          )}
        </aside>

        {/* Right Workspace: either Plot Editor or Post Editor */}
        {editorKind === "plot" ? (
          <div className="space-y-4">
            <div className="surface-card flex flex-wrap items-end justify-between gap-3 p-4">
              <label className="min-w-[240px] flex-1 space-y-1">
                <span className="font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                  Plot File (content/plots/)
                </span>
                <input
                  type="text"
                  value={plotNameInput}
                  onChange={(e) => {
                    setPlotNameInput(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="my-chart.json"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-1.5 font-mono-tech text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                />
              </label>

              <div className="flex flex-wrap items-end gap-3">
                <label className="space-y-1">
                  <span className="block font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                    Animation
                  </span>
                  <select
                    value={plotAnimConfig.type}
                    onChange={(e) =>
                      updatePlotAnimation(e.target.value, plotAnimConfig.duration)
                    }
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-2.5 py-1.5 font-mono-tech text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                  >
                    {PLOT_ANIMATIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                {plotAnimConfig.type !== "none" && (
                  <>
                    <label className="space-y-1">
                      <span className="block font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                        Speed ({plotAnimConfig.duration}ms)
                      </span>
                      <input
                        type="range"
                        min={400}
                        max={3000}
                        step={100}
                        value={plotAnimConfig.duration}
                        onChange={(e) =>
                          updatePlotAnimation(
                            plotAnimConfig.type,
                            Number(e.target.value)
                          )
                        }
                        className="h-7 w-28 accent-[var(--accent)]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPlotReplayKey((k) => k + 1)}
                      className="btn-secondary px-3 py-1.5 font-mono-tech text-xs"
                      title="Replay animation from start"
                    >
                      ↻ Replay
                    </button>
                  </>
                )}

                <code className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono-tech text-[0.72rem] text-[var(--fg-secondary)]">
                  ![plot]({plotNameInput || "name.json"})
                </code>
                {activeSlug && (
                  <button
                    type="button"
                    onClick={() => loadPost(activeSlug)}
                    className="btn-secondary px-3 py-1.5 font-mono-tech text-xs"
                  >
                    ← Back to post
                  </button>
                )}
              </div>
            </div>

            <div
              className={`grid gap-4 ${
                viewMode === "split" ? "lg:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {viewMode !== "preview" && (
                <div className="surface-card flex flex-col overflow-hidden">
                  <div className="border-b border-[var(--border)] px-4 py-2 font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                    Plot JSON
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={plotRaw}
                    onFocus={() => syncCursor(plotRaw, "plot", dirty)}
                    onClick={() => syncCursor(plotRaw, "plot", dirty)}
                    onKeyUp={() => syncCursor(plotRaw, "plot", dirty)}
                    onSelect={() => syncCursor(plotRaw, "plot", dirty)}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPlotRaw(next);
                      setDirty(true);
                      syncCursor(next, "plot", true);
                    }}
                    spellCheck={false}
                    rows={24}
                    className="min-h-[540px] w-full flex-1 resize-y bg-transparent p-4 font-mono-tech text-[0.8rem] leading-relaxed text-[var(--fg)] outline-none"
                  />
                </div>
              )}

              {viewMode !== "edit" && (
                <div className="surface-card flex flex-col overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2 font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                    <span>Live SVG Preview</span>
                    {plotAnimConfig.type !== "none" && (
                      <button
                        type="button"
                        onClick={() => setPlotReplayKey((k) => k + 1)}
                        className="rounded border border-[var(--border)] px-2 py-0.5 text-[0.65rem] normal-case text-[var(--fg-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        ↻ Replay animation
                      </button>
                    )}
                  </div>
                  <div className="min-h-[540px] overflow-y-auto p-6">
                    <PlotBlock key={plotReplayKey} raw={plotRaw} />
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Frontmatter Fields */}
            <div className="surface-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 lg:col-span-2">
                <span className="font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                  Title
                </span>
                <input
                  type="text"
                  value={title}
                  onFocus={() => setActiveField("title")}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTitle(val);
                    if (!activeSlug) setSlug(slugify(val));
                    setDirty(true);
                  }}
                  placeholder="Post title"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-1.5 text-sm text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                  Slug (.md)
                </span>
                <input
                  type="text"
                  value={slug}
                  onFocus={() => setActiveField("slug")}
                  onChange={(e) => {
                    setSlug(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="my-post-slug"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-1.5 font-mono-tech text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                />
              </label>

              <label className="space-y-1">
                <span className="font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                  Date
                </span>
                <input
                  type="date"
                  value={date}
                  onFocus={() => setActiveField("date")}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setDirty(true);
                  }}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-1.5 font-mono-tech text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                />
              </label>

              <label className="space-y-1 sm:col-span-2 lg:col-span-4">
                <span className="font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                  Summary
                </span>
                <input
                  type="text"
                  value={summary}
                  onFocus={() => setActiveField("summary")}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="One-line summary shown in the blog index"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-1.5 text-sm text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                />
              </label>
            </div>

            {/* Snippet Insert Bar + Live Cursor Telemetry */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {Object.entries(SNIPPETS).map(([key, item]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => insertIntoPost(item.text)}
                    className="btn-secondary px-2.5 py-1 font-mono-tech text-[0.72rem]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[0.72rem] text-[var(--muted)]">
                <span
                  className="rounded border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--fg-secondary)]"
                  title="Shared live with your AI co-writer via .studio-state.json"
                >
                  L{cursorInfo.line}:{cursorInfo.column}
                  {cursorInfo.selectedText
                    ? ` · sel ${cursorInfo.selectedText.length}c`
                    : ""}
                </span>
                <span className="hidden max-w-[240px] truncate xl:inline">
                  {cursorInfo.section}
                </span>
                <span>· {estimateReadingTime(content)}</span>
              </div>
            </div>

            {/* Split Panes */}
            <div
              className={`grid gap-4 ${
                viewMode === "split" ? "lg:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {viewMode !== "preview" && (
                <div
                  className={`surface-card flex flex-col overflow-hidden ${
                    viewMode === "split"
                      ? "h-[calc(100vh-230px)] min-h-[520px]"
                      : "min-h-[540px]"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2 font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                    <span>Markdown + LaTeX + Graphs</span>
                    <span className="normal-case text-[var(--accent)]">
                      synced → .studio-state.json
                    </span>
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={content}
                    onScroll={handleEditorScroll}
                    onFocus={() => syncCursor(content, "content", dirty)}
                    onClick={() => syncCursor(content, "content", dirty)}
                    onKeyUp={() => syncCursor(content, "content", dirty)}
                    onSelect={() => syncCursor(content, "content", dirty)}
                    onChange={(e) => {
                      const next = e.target.value;
                      setContent(next);
                      setDirty(true);
                      syncCursor(next, "content", true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Tab") {
                        e.preventDefault();
                        const start = e.currentTarget.selectionStart;
                        const end = e.currentTarget.selectionEnd;
                        const next =
                          content.slice(0, start) + "  " + content.slice(end);
                        setContent(next);
                        setDirty(true);
                        requestAnimationFrame(() => {
                          e.target.setSelectionRange(start + 2, start + 2);
                          syncCursor(next, "content", true);
                        });
                      }
                    }}
                    spellCheck={false}
                    rows={24}
                    className="h-full min-h-0 w-full flex-1 resize-none bg-transparent p-4 font-mono-tech text-[0.84rem] leading-relaxed text-[var(--fg)] outline-none"
                    placeholder="Write Markdown here..."
                  />
                </div>
              )}

              {viewMode !== "edit" && (
                <div
                  className={`surface-card flex flex-col overflow-hidden ${
                    viewMode === "split"
                      ? "h-[calc(100vh-230px)] min-h-[520px]"
                      : "min-h-[540px]"
                  }`}
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2 font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                    <span>Live Preview</span>
                    {viewMode === "split" && (
                      <button
                        type="button"
                        onClick={() => setSyncScroll((s) => !s)}
                        className={`rounded border px-2 py-0.5 text-[0.65rem] normal-case transition-colors ${
                          syncScroll
                            ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
                        }`}
                        title="Keep preview aligned with your cursor & scroll position"
                      >
                        Scroll Sync: {syncScroll ? "ON" : "OFF"}
                      </button>
                    )}
                  </div>
                  <div
                    ref={previewRef}
                    className="min-h-0 flex-1 overflow-y-auto p-6"
                  >
                    <header className="mb-6 space-y-2 border-b border-[var(--border)] pb-5">
                      <div className="flex items-center gap-2 font-mono-tech text-xs tabular-nums text-[var(--muted)]">
                        <span>{formatDate(date)}</span>
                        <span>·</span>
                        <span>{estimateReadingTime(content)}</span>
                      </div>
                      <h1 className="font-display text-2xl text-[var(--fg)] sm:text-3xl">
                        {title || "Untitled Post"}
                      </h1>
                      {summary && (
                        <p className="text-sm text-[var(--fg-secondary)]">
                          {summary}
                        </p>
                      )}
                    </header>
                    <MarkdownRenderer blocks={previewBlocks} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
