import Link from "next/link";
import { notFound } from "next/navigation";
import BlogTableOfContents from "@/components/BlogTableOfContents";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import { formatDate } from "@/lib/markdown";
import { getAllPosts, getPostBySlug } from "@/lib/posts";

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);
  if (!post) return { title: "Post not found" };

  return {
    title: post.title,
    description: post.summary || "Post by Andres Nowak",
  };
}

export default async function BlogPostPage({ params }) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const isDev = process.env.NODE_ENV === "development";

  const hasIndex = post.headings && post.headings.length > 0;

  return (
    <article className="surface-card surface-hero overflow-x-clip">
      {/* Pane header bar */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 rounded-t-[inherit] border-b border-[var(--border)] bg-[var(--bg)]/45 px-5 py-3 text-xs text-[var(--muted)] sm:px-6">
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] rounded-t-[inherit] bg-[var(--accent)]"
          aria-hidden="true"
        />
        <div className="flex items-center gap-2">
          <Link
            href="/blog"
            className="rounded border border-[var(--border)] px-2 py-0.5 text-[0.72rem] text-[var(--fg-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
          >
            ← blog
          </Link>
          <span className="text-[var(--fg)]">~/blog/{post.slug}.md</span>
        </div>

        <div className="flex items-center gap-3">
          <span className="tabular-nums">
            {formatDate(post.date)} · {post.readingTime}
          </span>
          {isDev && (
            <Link
              href={`/studio?slug=${encodeURIComponent(post.slug)}`}
              className="rounded border border-[var(--border)] px-2 py-0.5 text-[0.72rem] text-[var(--accent)] transition-colors hover:border-[var(--accent)]"
            >
              edit
            </Link>
          )}
        </div>
      </div>

      {/* Left Index Rail + Article Body */}
      <div className={hasIndex ? "grid lg:grid-cols-[248px_minmax(0,1fr)]" : ""}>
        {hasIndex && <BlogTableOfContents headings={post.headings} />}

        <div className="min-w-0 p-6 sm:p-8">
          <header className="space-y-2 border-b border-[var(--border)] pb-5">
            <h1 className="blog-title font-display text-2xl text-[var(--fg)] sm:text-3xl">
              {post.title}
            </h1>
            {post.summary && (
              <p className="blog-summary text-sm leading-relaxed text-[var(--muted)]">
                {post.summary}
              </p>
            )}
          </header>

          <div className="pt-6">
            <MarkdownRenderer blocks={post.blocks} />
          </div>
        </div>
      </div>
    </article>
  );
}
