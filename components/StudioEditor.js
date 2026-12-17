"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import PlotBlock, {
  PLOT_ANIMATIONS,
  parseAnimationSpec,
} from "@/components/PlotBlock";
import {
  estimateReadingTime,
  formatDate,
  parseMarkdownWithHeadings,
  sanitizeSlug,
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

const INPUT_CLASS =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-1.5 text-[var(--fg)] outline-none focus:border-[var(--accent)]";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function getTextareaCaretTop(textarea, pos) {
  if (!textarea || typeof window === "undefined") return null;
  const style = window.getComputedStyle(textarea);
  const mirror = document.createElement("div");
  Object.assign(mirror.style, {
    position: "absolute",
    visibility: "hidden",
    pointerEvents: "none",
    top: "0",
    left: "-9999px",
    width: `${textarea.clientWidth}px`,
    font: style.font,
    letterSpacing: style.letterSpacing,
    lineHeight: style.lineHeight,
    padding: style.padding,
    boxSizing: style.boxSizing,
    whiteSpace: "pre-wrap",
    wordWrap: "break-word",
    overflowWrap: "break-word",
  });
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

  return {
    line,
    column,
    section,
    selectedText: text.slice(safeStart, safeEnd),
    selectionRange:
      safeEnd > safeStart ? { startLine: line, endLine } : null,
    contextLines,
  };
}

function Field({ label, className = "", blockLabel = false, children }) {
  return (
    <label className={`space-y-1 ${className}`}>
      <span
        className={`${blockLabel ? "block " : ""}text-[0.7rem] uppercase tracking-wider text-[var(--muted)]`}
      >
        {label}
      </span>
      {children}
    </label>
  );
}

function EditorPane({ title, headerRight, className = "", children }) {
  return (
    <div
      className={`surface-card flex flex-col overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2 text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
        <span>{title}</span>
        {headerRight}
      </div>
      {children}
    </div>
  );
}

export default function StudioEditor({
  initialPosts,
  initialPost,
  initialPlots,
  initialPlotsMap,
}) {
  const [editorKind, setEditorKind] = useState("post");
  const [posts, setPosts] = useState(initialPosts || []);
  const [plots, setPlots] = useState(initialPlots || []);
  const [plotsMap, setPlotsMap] = useState(initialPlotsMap || {});

  const [post, setPost] = useState(() => ({
    activeSlug: initialPost?.slug || "",
    title: initialPost?.title || "",
    slug: initialPost?.slug || "",
    date: initialPost?.date || todayStr(),
    summary: initialPost?.summary || "",
    content: initialPost?.content || "",
    savedAt: initialPost?.updatedAt || 0,
  }));

  const [plot, setPlot] = useState({
    activeName: "",
    nameInput: "",
    raw: "",
    savedAt: 0,
  });
  const [plotReplayKey, setPlotReplayKey] = useState(0);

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
    () => parseMarkdownWithHeadings(post.content, plotsMap).blocks,
    [post.content, plotsMap]
  );

  const readingTime = useMemo(
    () => estimateReadingTime(post.content),
    [post.content]
  );

  const plotAnimConfig = useMemo(() => {
    try {
      return parseAnimationSpec(JSON.parse(plot.raw || "{}")?.animation);
    } catch {
      return { type: "none", duration: 900 };
    }
  }, [plot.raw]);

  const updatePlotAnimation = useCallback(
    (nextType, nextDuration = plotAnimConfig.duration) => {
      try {
        const parsed = JSON.parse(plot.raw || "{}");
        if (!nextType || nextType === "none") {
          delete parsed.animation;
        } else {
          parsed.animation = {
            type: nextType,
            duration: Number(nextDuration) || 900,
          };
        }
        setPlot((prev) => ({
          ...prev,
          raw: JSON.stringify(parsed, null, 2),
        }));
        setDirty(true);
      } catch {
        setStatus("Fix invalid JSON before changing animation");
      }
    },
    [plot.raw, plotAnimConfig.duration]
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

      for (const a of anchors) {
        a.el.classList.toggle("studio-active-block", a.el === prev.el);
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
      const totalLines = Math.max(1, post.content.split("\n").length);
      const frac = Math.max(0, Math.min(1, el.scrollTop / maxScroll));
      const approxLine = Math.max(1, Math.round(1 + frac * (totalLines - 1)));
      scrollPreviewToLine(approxLine, 36);
    });
  }, [editorKind, post.content, scrollPreviewToLine, syncScroll, viewMode]);

  const pushPresence = useCallback(
    (meta, fieldName, isDirty) => {
      if (presenceTimerRef.current) clearTimeout(presenceTimerRef.current);
      presenceTimerRef.current = setTimeout(() => {
        fetch("/api/studio/", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: editorKind,
            slug: post.slug || post.activeSlug,
            plotName: plot.nameInput || plot.activeName,
            title: editorKind === "plot" ? plot.nameInput : post.title,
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
      autoSave,
      editorKind,
      plot.activeName,
      plot.nameInput,
      post.activeSlug,
      post.slug,
      post.title,
    ]
  );

  const syncCursor = useCallback(
    (
      nextText = editorKind === "plot" ? plot.raw : post.content,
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
      dirty,
      editorKind,
      plot.raw,
      post.content,
      pushPresence,
      scrollPreviewToLine,
      viewMode,
    ]
  );

  const loadItem = useCallback(async (kind, target, quiet = false) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const seq = ++loadSeqRef.current;
    const isPlot = kind === "plot";
    const param = isPlot ? "plot" : "slug";
    try {
      const res = await fetch(
        `/api/studio/?${param}=${encodeURIComponent(target)}`
      );
      if (!res.ok || seq !== loadSeqRef.current) return;
      const data = await res.json();
      const item = isPlot ? data.plot : data.post;
      if (!item || seq !== loadSeqRef.current) return;

      setEditorKind(kind);
      if (isPlot) {
        setPlot({
          activeName: item.name,
          nameInput: item.name,
          raw: item.raw || "",
          savedAt: item.updatedAt || Date.now(),
        });
      } else {
        setPost({
          activeSlug: item.slug,
          title: item.title,
          slug: item.slug,
          date: item.date || todayStr(),
          summary: item.summary || "",
          content: item.content || "",
          savedAt: item.updatedAt || Date.now(),
        });
      }
      if (data.plotsMap) setPlotsMap(data.plotsMap);
      setDirty(false);
      setDiskChanged(false);
      setCursorInfo(
        computeCursorMeta((isPlot ? item.raw : item.content) || "", 0, 0)
      );
      setStatus(
        quiet
          ? isPlot
            ? "Synced plot from disk"
            : "Synced external edit from disk"
          : isPlot
            ? `Loaded content/plots/${item.name}`
            : `Loaded ${item.slug}.md`
      );
    } catch {
      setStatus(`Could not load ${kind}`);
    }
  }, []);

  const handleSave = useCallback(
    async (isAuto = false) => {
      const seq = loadSeqRef.current;
      const isPlot = editorKind === "plot";
      let payload;

      if (isPlot) {
        if (!plot.nameInput.trim()) {
          if (!isAuto) setStatus("Enter a plot filename before saving.");
          return;
        }
        payload = {
          kind: "plot",
          previousName: plot.activeName,
          name: plot.nameInput,
          raw: plot.raw,
        };
      } else {
        const resolvedSlug = sanitizeSlug(post.slug || post.title);
        if (!resolvedSlug) {
          if (!isAuto) setStatus("Enter a title or slug before saving.");
          return;
        }
        payload = {
          kind: "post",
          previousSlug: post.activeSlug,
          slug: resolvedSlug,
          title: post.title || resolvedSlug,
          date: post.date || todayStr(),
          summary: post.summary,
          content: post.content,
        };
      }

      setSaving(true);
      if (!isAuto) setStatus(isPlot ? "Saving plot..." : "Saving...");
      try {
        const res = await fetch("/api/studio/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus(data.error || "Save failed");
          return;
        }
        if (isPlot) setPlots(data.plots || []);
        else setPosts(data.posts || []);
        if (data.plotsMap) setPlotsMap(data.plotsMap);
        if (seq !== loadSeqRef.current) return;

        if (isPlot) {
          setPlot((prev) => ({
            ...prev,
            activeName: data.plot.name,
            nameInput: data.plot.name,
            savedAt: data.plot.updatedAt || Date.now(),
          }));
          setStatus(
            isAuto
              ? `Auto-saved ${data.plot.name}`
              : `Saved content/plots/${data.plot.name}`
          );
        } else {
          setPost((prev) => ({
            ...prev,
            activeSlug: data.post.slug,
            slug: data.post.slug,
            savedAt: data.post.updatedAt || Date.now(),
          }));
          setStatus(
            isAuto
              ? `Auto-saved ${data.post.slug}.md`
              : `Saved content/blog/${data.post.slug}.md`
          );
        }
        setDirty(false);
        setDiskChanged(false);
      } catch (err) {
        setStatus(err?.message || "Save failed");
      } finally {
        setSaving(false);
      }
    },
    [editorKind, plot, post]
  );

  function handleNewPost() {
    const starter = `Write your introduction here.\n\nInline math works like $E = mc^2$, or import a plot file from the left sidebar with:\n\n![plot](my-plot.json)\n`;
    setEditorKind("post");
    setPost({
      activeSlug: "",
      title: "Untitled Post",
      slug: `draft-${todayStr()}`,
      date: todayStr(),
      summary: "",
      content: starter,
      savedAt: 0,
    });
    setDirty(true);
    setDiskChanged(false);
    setCursorInfo(computeCursorMeta(starter, 0, 0));
    setStatus("New draft (not yet saved)");
  }

  function handleNewPlot() {
    setEditorKind("plot");
    setPlot({
      activeName: "",
      nameInput: `plot-${Date.now().toString().slice(-4)}.json`,
      raw: DEFAULT_NEW_PLOT,
      savedAt: 0,
    });
    setDirty(true);
    setDiskChanged(false);
    setCursorInfo(computeCursorMeta(DEFAULT_NEW_PLOT, 0, 0));
    setStatus("New plot file (not yet saved)");
  }

  async function handleDelete() {
    const isPlot = editorKind === "plot";
    const target = isPlot ? plot.activeName : post.activeSlug;
    if (!target) return;
    const displayPath = isPlot
      ? `content/plots/${target}`
      : `content/blog/${target}.md`;
    if (!window.confirm(`Delete ${displayPath}?`)) return;

    const param = isPlot ? "plot" : "slug";
    const res = await fetch(
      `/api/studio/?${param}=${encodeURIComponent(target)}`,
      { method: "DELETE" }
    );
    const data = await res.json();

    if (isPlot) {
      setPlots(data.plots || []);
      if (data.plotsMap) setPlotsMap(data.plotsMap);
      if (post.activeSlug) loadItem("post", post.activeSlug);
      else handleNewPost();
      setStatus(`Deleted ${target}`);
    } else {
      const nextPosts = data.posts || [];
      setPosts(nextPosts);
      if (nextPosts.length > 0) loadItem("post", nextPosts[0].slug);
      else handleNewPost();
      setStatus(`Deleted ${target}.md`);
    }
  }

  function insertIntoPost(textToInsert) {
    const el = textareaRef.current;
    if (!el || editorKind !== "post") {
      setPost((prev) => ({ ...prev, content: prev.content + textToInsert }));
      setDirty(true);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next =
      post.content.slice(0, start) + textToInsert + post.content.slice(end);
    setPost((prev) => ({ ...prev, content: next }));
    setDirty(true);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + textToInsert.length;
      el.setSelectionRange(pos, pos);
      syncCursor(next, "content", true);
    });
  }

  function cursorHandlers(text, field) {
    const sync = () => syncCursor(text, field, dirty);
    return { onFocus: sync, onClick: sync, onKeyUp: sync, onSelect: sync };
  }

  // Publish presence on mount / switch
  useEffect(() => {
    pushPresence(cursorInfo, activeField, dirty);
  }, [
    activeField,
    cursorInfo,
    dirty,
    editorKind,
    plot.activeName,
    post.activeSlug,
    pushPresence,
  ]);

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
  }, [autoSave, dirty, handleSave, plot, post, saving]);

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
    const isPlot = editorKind === "plot";
    const target = isPlot ? plot.activeName : post.activeSlug;
    if (!target) return;
    const savedAt = isPlot ? plot.savedAt : post.savedAt;
    const param = isPlot ? "plot" : "slug";

    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/studio/?${param}=${encodeURIComponent(target)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!isPlot && data.plotsMap) setPlotsMap(data.plotsMap);
        const item = isPlot ? data.plot : data.post;
        if ((item?.updatedAt || 0) > savedAt + 50) {
          if (!dirty) loadItem(editorKind, target, true);
          else setDiskChanged(true);
        }
      } catch {
        // ignore poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [
    dirty,
    editorKind,
    loadItem,
    plot.activeName,
    plot.savedAt,
    post.activeSlug,
    post.savedAt,
  ]);

  const splitPaneHeight =
    viewMode === "split"
      ? "h-[calc(100vh-230px)] min-h-[520px]"
      : "min-h-[540px]";

  return (
    <div data-studio="" className="space-y-4">
      {/* Top Studio Header */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="tag-pill inline-flex items-center gap-1.5 px-2.5 py-1 text-[0.72rem] text-[var(--fg)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
            STUDIO LIVE
          </span>
          <span className="text-xs text-[var(--muted)]">{status}</span>
          {diskChanged && (
            <button
              type="button"
              onClick={() =>
                loadItem(
                  editorKind,
                  editorKind === "plot" ? plot.activeName : post.activeSlug,
                  true
                )
              }
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs text-amber-400 hover:bg-amber-500/25"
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
            className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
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

          {post.activeSlug && (
            <Link
              href={`/blog/${post.activeSlug}`}
              className="btn-secondary px-3 py-1.5 text-xs"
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
              <span className="text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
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
                  editorKind === "post" && p.slug === post.activeSlug;
                return (
                  <li key={p.slug}>
                    <button
                      type="button"
                      onClick={() => loadItem("post", p.slug)}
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
                      <div className="mt-0.5 text-[0.66rem] text-[var(--muted)]">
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
              <span className="text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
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
                    editorKind === "plot" && pl.name === plot.activeName;
                  return (
                    <li key={pl.name} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => loadItem("plot", pl.name)}
                        title={`Edit content/plots/${pl.name}`}
                        style={{ borderRadius: "var(--radius-btn)" }}
                        className={`min-w-0 flex-1 px-2.5 py-1.5 text-left transition-colors ${
                          selected
                            ? "bg-[var(--accent-soft)] text-[var(--fg)] ring-1 ring-[var(--accent)]/40"
                            : "text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated-hover)]"
                        }`}
                      >
                        <div className="truncate text-[0.72rem] font-medium">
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
                          className="shrink-0 rounded-md border border-[var(--border)] px-1.5 py-1 text-[0.68rem] text-[var(--muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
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

          {(post.activeSlug || plot.activeName) && (
            <div className="mt-auto border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={handleDelete}
                className="w-full rounded-lg border border-red-500/25 px-2.5 py-1.5 text-[0.72rem] text-red-400 transition-colors hover:bg-red-500/10"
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
              <Field
                label="Plot File (content/plots/)"
                className="min-w-[240px] flex-1"
              >
                <input
                  type="text"
                  value={plot.nameInput}
                  onChange={(e) => {
                    setPlot((prev) => ({ ...prev, nameInput: e.target.value }));
                    setDirty(true);
                  }}
                  placeholder="my-chart.json"
                  className={`${INPUT_CLASS} text-xs`}
                />
              </Field>

              <div className="flex flex-wrap items-end gap-3">
                <Field label="Animation" blockLabel>
                  <select
                    value={plotAnimConfig.type}
                    onChange={(e) =>
                      updatePlotAnimation(e.target.value, plotAnimConfig.duration)
                    }
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-2.5 py-1.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                  >
                    {PLOT_ANIMATIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </Field>

                {plotAnimConfig.type !== "none" && (
                  <>
                    <Field
                      label={`Speed (${plotAnimConfig.duration}ms)`}
                      blockLabel
                    >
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
                    </Field>
                    <button
                      type="button"
                      onClick={() => setPlotReplayKey((k) => k + 1)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                      title="Replay animation from start"
                    >
                      ↻ Replay
                    </button>
                  </>
                )}

                <code className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-[0.72rem] text-[var(--fg-secondary)]">
                  ![plot]({plot.nameInput || "name.json"})
                </code>
                {post.activeSlug && (
                  <button
                    type="button"
                    onClick={() => loadItem("post", post.activeSlug)}
                    className="btn-secondary px-3 py-1.5 text-xs"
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
                <EditorPane title="Plot JSON">
                  <textarea
                    ref={textareaRef}
                    value={plot.raw}
                    {...cursorHandlers(plot.raw, "plot")}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPlot((prev) => ({ ...prev, raw: next }));
                      setDirty(true);
                      syncCursor(next, "plot", true);
                    }}
                    spellCheck={false}
                    rows={24}
                    className="min-h-[540px] w-full flex-1 resize-y bg-transparent p-4 text-[0.8rem] leading-relaxed text-[var(--fg)] outline-none"
                  />
                </EditorPane>
              )}

              {viewMode !== "edit" && (
                <EditorPane title="Live SVG Preview">
                  <div className="min-h-[540px] overflow-y-auto p-6">
                    <PlotBlock key={plotReplayKey} raw={plot.raw} />
                  </div>
                </EditorPane>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Frontmatter Fields */}
            <div className="surface-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Title" className="lg:col-span-2">
                <input
                  type="text"
                  value={post.title}
                  onFocus={() => setActiveField("title")}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPost((prev) => ({
                      ...prev,
                      title: val,
                      ...(prev.activeSlug ? {} : { slug: sanitizeSlug(val) }),
                    }));
                    setDirty(true);
                  }}
                  placeholder="Post title"
                  className={`${INPUT_CLASS} text-sm`}
                />
              </Field>

              <Field label="Slug (.md)">
                <input
                  type="text"
                  value={post.slug}
                  onFocus={() => setActiveField("slug")}
                  onChange={(e) => {
                    setPost((prev) => ({ ...prev, slug: e.target.value }));
                    setDirty(true);
                  }}
                  placeholder="my-post-slug"
                  className={`${INPUT_CLASS} text-xs`}
                />
              </Field>

              <Field label="Date">
                <input
                  type="date"
                  value={post.date}
                  onFocus={() => setActiveField("date")}
                  onChange={(e) => {
                    setPost((prev) => ({ ...prev, date: e.target.value }));
                    setDirty(true);
                  }}
                  className={`${INPUT_CLASS} text-xs`}
                />
              </Field>

              <Field label="Summary" className="sm:col-span-2 lg:col-span-4">
                <input
                  type="text"
                  value={post.summary}
                  onFocus={() => setActiveField("summary")}
                  onChange={(e) => {
                    setPost((prev) => ({ ...prev, summary: e.target.value }));
                    setDirty(true);
                  }}
                  placeholder="One-line summary shown in the blog index"
                  className={`${INPUT_CLASS} text-sm`}
                />
              </Field>
            </div>

            {/* Snippet Insert Bar + Live Cursor Telemetry */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {Object.entries(SNIPPETS).map(([key, item]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => insertIntoPost(item.text)}
                    className="btn-secondary px-2.5 py-1 text-[0.72rem]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[0.72rem] text-[var(--muted)]">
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
                <span>· {readingTime}</span>
              </div>
            </div>

            {/* Split Panes */}
            <div
              className={`grid gap-4 ${
                viewMode === "split" ? "lg:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {viewMode !== "preview" && (
                <EditorPane
                  title="Markdown + LaTeX + Graphs"
                  className={splitPaneHeight}
                  headerRight={
                    <span className="normal-case text-[var(--accent)]">
                      synced → .studio-state.json
                    </span>
                  }
                >
                  <textarea
                    ref={textareaRef}
                    value={post.content}
                    onScroll={handleEditorScroll}
                    {...cursorHandlers(post.content, "content")}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPost((prev) => ({ ...prev, content: next }));
                      setDirty(true);
                      syncCursor(next, "content", true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Tab") {
                        e.preventDefault();
                        const start = e.currentTarget.selectionStart;
                        const end = e.currentTarget.selectionEnd;
                        const next =
                          post.content.slice(0, start) +
                          "  " +
                          post.content.slice(end);
                        setPost((prev) => ({ ...prev, content: next }));
                        setDirty(true);
                        requestAnimationFrame(() => {
                          e.target.setSelectionRange(start + 2, start + 2);
                          syncCursor(next, "content", true);
                        });
                      }
                    }}
                    spellCheck={false}
                    rows={24}
                    className="h-full min-h-0 w-full flex-1 resize-none bg-transparent p-4 text-[0.84rem] leading-relaxed text-[var(--fg)] outline-none"
                    placeholder="Write Markdown here..."
                  />
                </EditorPane>
              )}

              {viewMode !== "edit" && (
                <EditorPane
                  title="Live Preview"
                  className={splitPaneHeight}
                  headerRight={
                    viewMode === "split" && (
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
                    )
                  }
                >
                  <div
                    ref={previewRef}
                    className="min-h-0 flex-1 overflow-y-auto p-6"
                  >
                    <header className="mb-6 space-y-2 border-b border-[var(--border)] pb-5">
                      <div className="flex items-center gap-2 text-xs tabular-nums text-[var(--muted)]">
                        <span>{formatDate(post.date)}</span>
                        <span>·</span>
                        <span>{readingTime}</span>
                      </div>
                      <h1 className="font-display text-2xl text-[var(--fg)] sm:text-3xl">
                        {post.title || "Untitled Post"}
                      </h1>
                      {post.summary && (
                        <p className="text-sm text-[var(--fg-secondary)]">
                          {post.summary}
                        </p>
                      )}
                    </header>
                    <MarkdownRenderer blocks={previewBlocks} />
                  </div>
                </EditorPane>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
