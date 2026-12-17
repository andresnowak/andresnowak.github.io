"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MarkdownRenderer from "@/components/MarkdownRenderer";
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
  plot: {
    label: "+ Plot",
    text: `\n\`\`\`plot\n{\n  "title": "Activation Functions",\n  "domain": [-5, 5],\n  "xLabel": "x",\n  "yLabel": "f(x)",\n  "series": [\n    { "label": "sigmoid(x)", "fn": "sigmoid(x)" },\n    { "label": "tanh(x)", "fn": "tanh(x)" },\n    { "label": "gelu(x)", "fn": "gelu(x)" }\n  ]\n}\n\`\`\`\n`,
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

export default function StudioEditor({ initialPosts, initialPost }) {
  const [posts, setPosts] = useState(initialPosts || []);
  const [activeSlug, setActiveSlug] = useState(initialPost?.slug || "");
  const [title, setTitle] = useState(initialPost?.title || "");
  const [slug, setSlug] = useState(initialPost?.slug || "");
  const [date, setDate] = useState(initialPost?.date || todayStr());
  const [summary, setSummary] = useState(initialPost?.summary || "");
  const [content, setContent] = useState(initialPost?.content || "");
  const [lastSavedAt, setLastSavedAt] = useState(initialPost?.updatedAt || 0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("Ready (local only)");
  const [diskChanged, setDiskChanged] = useState(false);
  const [viewMode, setViewMode] = useState("split"); // "split" | "edit" | "preview"

  const textareaRef = useRef(null);

  const previewBlocks = useMemo(
    () => parseMarkdownToBlocks(content),
    [content]
  );

  const loadPost = useCallback(async (targetSlug, quiet = false) => {
    try {
      const res = await fetch(
        `/api/studio/?slug=${encodeURIComponent(targetSlug)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!data.post) return;
      setActiveSlug(data.post.slug);
      setTitle(data.post.title);
      setSlug(data.post.slug);
      setDate(data.post.date || todayStr());
      setSummary(data.post.summary || "");
      setContent(data.post.content || "");
      setLastSavedAt(data.post.updatedAt || Date.now());
      setDirty(false);
      setDiskChanged(false);
      setStatus(quiet ? "Synced external edit from disk" : `Loaded ${data.post.slug}.md`);
    } catch {
      setStatus("Could not load post");
    }
  }, []);

  const handleSave = useCallback(async () => {
    const resolvedSlug = slugify(slug || title);
    if (!resolvedSlug) {
      setStatus("Enter a title or slug before saving.");
      return;
    }

    setSaving(true);
    setStatus("Saving...");
    try {
      const res = await fetch("/api/studio/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
      setActiveSlug(data.post.slug);
      setSlug(data.post.slug);
      setLastSavedAt(data.post.updatedAt || Date.now());
      setDirty(false);
      setDiskChanged(false);
      setStatus(`Saved to content/blog/${data.post.slug}.md`);
    } catch (err) {
      setStatus(err?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  }, [activeSlug, content, date, slug, summary, title]);

  function handleNewPost() {
    setActiveSlug("");
    setTitle("Untitled Post");
    setSlug(`draft-${todayStr()}`);
    setDate(todayStr());
    setSummary("");
    setContent(
      `Write your introduction here.\n\nInline math works like $E = mc^2$, or display equations:\n\n$$\n\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V\n$$\n`
    );
    setLastSavedAt(0);
    setDirty(true);
    setDiskChanged(false);
    setStatus("New draft (not yet saved)");
  }

  async function handleDelete() {
    if (!activeSlug) return;
    if (!window.confirm(`Delete content/blog/${activeSlug}.md?`)) return;
    try {
      const res = await fetch(
        `/api/studio/?slug=${encodeURIComponent(activeSlug)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      const nextPosts = data.posts || [];
      setPosts(nextPosts);
      if (nextPosts.length > 0) {
        loadPost(nextPosts[0].slug);
      } else {
        handleNewPost();
      }
      setStatus(`Deleted ${activeSlug}.md`);
    } catch {
      setStatus("Delete failed");
    }
  }

  function insertSnippet(snippetKey) {
    const snippet = SNIPPETS[snippetKey]?.text;
    if (!snippet) return;
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => prev + snippet);
      setDirty(true);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = content.slice(0, start) + snippet + content.slice(end);
    setContent(next);
    setDirty(true);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  // Cmd+S / Ctrl+S to save
  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSave();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave]);

  // Poll disk every 3s so edits made by the AI assistant sync smoothly!
  useEffect(() => {
    if (!activeSlug) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/studio/?slug=${encodeURIComponent(activeSlug)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        const remoteUpdated = data.post?.updatedAt || 0;
        if (remoteUpdated > lastSavedAt + 50) {
          if (!dirty) {
            loadPost(activeSlug, true);
          } else {
            setDiskChanged(true);
          }
        }
      } catch {
        // ignore poll errors
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [activeSlug, dirty, lastSavedAt, loadPost]);

  return (
    <div className="space-y-4">
      {/* Top Studio Header */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="tag-pill inline-flex items-center gap-1.5 px-2.5 py-1 font-mono-tech text-[0.72rem] text-[var(--fg)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            LOCAL STUDIO
          </span>
          <span className="font-mono-tech text-xs text-[var(--muted)]">
            {status}
          </span>
          {diskChanged && (
            <button
              type="button"
              onClick={() => loadPost(activeSlug, true)}
              className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-mono-tech text-xs text-amber-300 hover:bg-amber-500/25"
            >
              File updated on disk — Reload
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={handleSave}
            disabled={saving}
            className="btn-primary px-3.5 py-1.5 text-xs font-medium disabled:opacity-60"
          >
            {saving ? "Saving..." : dirty ? "Save *" : "Save"}
          </button>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        {/* Posts Sidebar */}
        <aside className="surface-card flex flex-col gap-3 p-3.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-[0.72rem] uppercase tracking-wider text-[var(--muted)]">
              Posts ({posts.length})
            </span>
            <button
              type="button"
              onClick={handleNewPost}
              className="btn-primary px-2.5 py-1 text-xs font-medium"
            >
              + New
            </button>
          </div>

          <ul className="space-y-1">
            {posts.map((p) => {
              const selected = p.slug === activeSlug;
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
                    <div className="truncate text-xs font-medium">{p.title}</div>
                    <div className="mt-0.5 font-mono-tech text-[0.68rem] text-[var(--muted)]">
                      {p.date}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {activeSlug && (
            <div className="mt-auto border-t border-[var(--border)] pt-3">
              <button
                type="button"
                onClick={handleDelete}
                className="w-full rounded-lg border border-red-500/25 px-2.5 py-1.5 font-mono-tech text-[0.72rem] text-red-400 transition-colors hover:bg-red-500/10"
              >
                Delete post
              </button>
            </div>
          )}
        </aside>

        {/* Editor + Live Preview */}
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
                onChange={(e) => {
                  setSummary(e.target.value);
                  setDirty(true);
                }}
                placeholder="One-line summary shown in the blog index"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-1.5 text-sm text-[var(--fg)] outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          {/* Snippet Insert Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {Object.entries(SNIPPETS).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => insertSnippet(key)}
                  className="btn-secondary px-2.5 py-1 font-mono-tech text-[0.72rem]"
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="font-mono-tech text-[0.72rem] text-[var(--muted)]">
              {estimateReadingTime(content)} · ⌘S to save
            </span>
          </div>

          {/* Split Panes */}
          <div
            className={`grid gap-4 ${
              viewMode === "split" ? "lg:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {viewMode !== "preview" && (
              <div className="surface-card flex flex-col overflow-hidden">
                <div className="border-b border-[var(--border)] px-4 py-2 font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                  Markdown + LaTeX + Graphs
                </div>
                <textarea
                  ref={textareaRef}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    setDirty(true);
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
                      });
                    }
                  }}
                  spellCheck={false}
                  rows={24}
                  className="min-h-[540px] w-full flex-1 resize-y bg-transparent p-4 font-mono-tech text-[0.84rem] leading-relaxed text-[var(--fg)] outline-none"
                  placeholder="Write Markdown here..."
                />
              </div>
            )}

            {viewMode !== "edit" && (
              <div className="surface-card flex flex-col overflow-hidden">
                <div className="border-b border-[var(--border)] px-4 py-2 font-mono-tech text-[0.7rem] uppercase tracking-wider text-[var(--muted)]">
                  Live Preview
                </div>
                <div className="min-h-[540px] overflow-y-auto p-6">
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
      </div>
    </div>
  );
}
