import Link from "next/link";
import { formatDate } from "@/lib/markdown";
import { getAllPosts } from "@/lib/posts";

export const metadata = {
  title: "Blog",
  description: "Notes, essays, and writing by Andres Nowak.",
};

export default function BlogIndexPage() {
  const posts = getAllPosts();
  const isDev = process.env.NODE_ENV === "development";

  return (
    <div className="surface-card surface-hero overflow-hidden">
      {/* Pane header */}
      <div className="relative border-b border-[var(--border)] px-5 py-4 sm:px-6">
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[var(--accent)]"
          aria-hidden="true"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[0.7rem] text-[var(--accent)]">
              pane 0
            </span>
            <span className="text-[var(--fg)]">~/blog/</span>
            <span>·</span>
            <span className="tabular-nums">
              {posts.length} {posts.length === 1 ? "post" : "posts"}
            </span>
          </div>

          {isDev && (
            <Link
              href="/studio"
              className="btn-secondary px-3 py-1 text-xs"
            >
              + New in Studio
            </Link>
          )}
        </div>

        <div className="mt-3 space-y-1">
          <h1 className="font-display text-2xl text-[var(--fg)]">Blog</h1>
          <p className="text-xs text-[var(--muted)]">
            Writing on software engineering, AI, and systems — with math and
            interactive graphs.
          </p>
        </div>
      </div>

      {/* Flush post rows */}
      {posts.length === 0 ? (
        <div className="p-6 text-xs text-[var(--muted)]">No posts yet.</div>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {posts.map((post) => (
            <li key={post.slug}>
              <Link
                href={`/blog/${post.slug}`}
                className="group block px-5 py-4 transition-colors hover:bg-[var(--bg-elevated-hover)] sm:px-6"
              >
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[var(--accent)] opacity-75 group-hover:opacity-100">
                      $
                    </span>
                    <h2 className="font-display text-base text-[var(--fg)] transition-colors group-hover:text-[var(--accent)]">
                      {post.title}
                    </h2>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-[var(--muted)]">
                    <time dateTime={post.date}>{formatDate(post.date)}</time>
                    <span aria-hidden="true">·</span>
                    <span>{post.readingTime}</span>
                  </div>
                </div>
                {post.summary && (
                  <p className="mt-1.5 pl-4 text-xs leading-relaxed text-[var(--muted)]">
                    {post.summary}
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
