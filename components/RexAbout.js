"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import InteractiveTerminal from "@/components/InteractiveTerminal";
import { formatDate } from "@/lib/markdown";

const FOCUS_DOMAINS = [
  { id: "swe", index: "01", label: "Software Engineering" },
  { id: "ai", index: "02", label: "AI" },
  { id: "systems", index: "03", label: "Systems" },
];

function GithubIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.54-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export default function RexAbout({ latestPost }) {
  const [focusedPane, setFocusedPane] = useState("profile");

  return (
    <div className="surface-card surface-hero overflow-hidden">
      <div className="grid md:min-h-[min(700px,calc(100vh-165px))] md:grid-cols-[260px_1fr]">
        {/* Left Sidebar Rail */}
        <aside className="flex flex-col justify-between border-b border-[var(--border)] bg-[var(--bg)]/55 p-5 md:border-b-0 md:border-r">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] shadow-sm">
                <Image
                  src="/avatar.png"
                  alt="Andres Nowak NK emblem"
                  fill
                  sizes="44px"
                  className="object-cover"
                  priority
                />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-[var(--fg)]">
                  Andres Nowak
                </div>
                <div className="text-[0.7rem] text-[var(--muted)]">
                  @andresnowak
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="px-2 text-[0.64rem] uppercase tracking-widest text-[var(--muted)]">
                Sessions
              </div>
              <div className="space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setFocusedPane("profile")}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 transition-colors ${
                    focusedPane === "profile"
                      ? "bg-[var(--accent-soft)] text-[var(--fg)]"
                      : "text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                    about
                  </span>
                  <span className="text-[0.65rem] text-[var(--muted)]">1</span>
                </button>
                <Link
                  href="/blog"
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[var(--fg-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]"
                >
                  <span className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--muted)]/50" />
                    blog
                  </span>
                  <span className="text-[0.65rem] text-[var(--muted)]">→</span>
                </Link>
                <a
                  href="https://github.com/andresnowak"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[var(--fg-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--fg)]"
                >
                  <span className="flex items-center gap-2">
                    <GithubIcon />
                    github
                  </span>
                  <span className="text-[0.65rem] text-[var(--muted)]">↗</span>
                </a>
              </div>
            </div>

            <div className="space-y-1">
              <div className="px-2 text-[0.64rem] uppercase tracking-widest text-[var(--muted)]">
                Focus
              </div>
              <div className="space-y-1 px-1">
                {FOCUS_DOMAINS.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)]/70 px-2.5 py-1.5 text-xs text-[var(--fg-secondary)]"
                  >
                    <span className="text-[0.65rem] text-[var(--accent)]">
                      {d.index}
                    </span>
                    <span className="font-medium text-[var(--fg)]">
                      {d.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3 text-[0.66rem] text-[var(--muted)]">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#28c840]" />
              attached
            </span>
            <span>3 panes</span>
          </div>
        </aside>

        {/* Right Split-Pane Workspace */}
        <div className="flex flex-col divide-y divide-[var(--border)]">
          {/* Pane 0: Profile / About */}
          <section
            onClick={() => setFocusedPane("profile")}
            className="relative flex flex-[1.2] flex-col justify-between p-6 transition-colors sm:p-8 lg:p-9"
          >
            {focusedPane === "profile" && (
              <span
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--accent)]"
                aria-hidden="true"
              />
            )}
            <div className="mb-4 flex items-center justify-between text-[0.7rem] text-[var(--muted)]">
              <span className="flex items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    focusedPane === "profile"
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "bg-[var(--bg)]/70 text-[var(--muted)]"
                  }`}
                >
                  pane 0
                </span>
                <span
                  className={
                    focusedPane === "profile" ? "text-[var(--fg)]" : ""
                  }
                >
                  ~/about.md
                </span>
              </span>
              <span>utf-8 · md</span>
            </div>

            <div className="my-auto space-y-5 py-3">
              <h1 className="font-display text-3xl text-[var(--fg)] sm:text-[2.15rem]">
                Hi, I&apos;m Andres Nowak.
              </h1>
              <p className="max-w-2xl text-[0.98rem] leading-[1.8] text-[var(--fg-secondary)]">
                I work in{" "}
                <span className="font-medium text-[var(--fg)]">AI</span>{" "}
                (mostly LLM pretraining),{" "}
                <span className="font-medium text-[var(--fg)]">
                  software engineering
                </span>
                , and{" "}
                <span className="font-medium text-[var(--fg)]">systems</span>{" "}
                for LLM pretraining, post-training, and inference. Currently,
                I&apos;m doing this work at{" "}
                <a
                  href="https://www.swiss-ai.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--fg)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)]"
                >
                  SwissAI
                </a>{" "}
                and{" "}
                <a
                  href="https://www.cscs.ch/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--fg)] underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)]"
                >
                  CSCS
                </a>
                .
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link
                  href="/blog"
                  className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold"
                >
                  <span>Read Blog</span>
                  <span aria-hidden="true">→</span>
                </Link>
                <a
                  href="https://github.com/andresnowak"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium"
                >
                  <GithubIcon />
                  <span>github.com/andresnowak</span>
                </a>
              </div>
            </div>
          </section>

          {/* Bottom Split: Pane 1 (zsh) + Pane 2 (latest-post) */}
          <div className="grid flex-1 divide-y divide-[var(--border)] lg:grid-cols-[1.35fr_1fr] lg:divide-x lg:divide-y-0">
            <section
              onClick={() => setFocusedPane("shell")}
              className="relative flex flex-col bg-[var(--bg)]/45 p-6"
            >
              {focusedPane === "shell" && (
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--accent)]"
                  aria-hidden="true"
                />
              )}
              <div className="mb-3 flex items-center justify-between text-[0.7rem] text-[var(--muted)]">
                <span className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 transition-colors ${
                      focusedPane === "shell"
                        ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "bg-[var(--bg-elevated)] text-[var(--muted)]"
                    }`}
                  >
                    pane 1
                  </span>
                  <span
                    className={
                      focusedPane === "shell" ? "text-[var(--fg)]" : ""
                    }
                  >
                    zsh
                  </span>
                </span>
                <span>interactive</span>
              </div>
              <InteractiveTerminal latestPost={latestPost} bare />
            </section>

            <section
              onClick={() => setFocusedPane("latest")}
              className="relative flex flex-col justify-between p-6"
            >
              {focusedPane === "latest" && (
                <span
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--accent)]"
                  aria-hidden="true"
                />
              )}
              <div className="mb-3 flex items-center justify-between text-[0.7rem] text-[var(--muted)]">
                <span className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 transition-colors ${
                      focusedPane === "latest"
                        ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "bg-[var(--bg)]/70 text-[var(--muted)]"
                    }`}
                  >
                    pane 2
                  </span>
                  <span
                    className={
                      focusedPane === "latest" ? "text-[var(--fg)]" : ""
                    }
                  >
                    latest-post
                  </span>
                </span>
                {latestPost && <span>{formatDate(latestPost.date)}</span>}
              </div>

              {latestPost ? (
                <Link
                  href={`/blog/${latestPost.slug}`}
                  className="group flex flex-1 flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="font-display text-base leading-snug text-[var(--fg)] transition-colors group-hover:text-[var(--accent)]">
                      {latestPost.title}
                    </div>
                    {latestPost.summary && (
                      <p className="text-xs leading-relaxed text-[var(--muted)]">
                        {latestPost.summary}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--fg-secondary)] transition-colors group-hover:text-[var(--accent)]">
                    <span>open ~/blog/{latestPost.slug}.md</span>
                    <span className="transition-transform group-hover:translate-x-0.5">
                      →
                    </span>
                  </div>
                </Link>
              ) : (
                <p className="text-xs text-[var(--muted)]">No posts yet.</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
