import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import {
  BLOG_DIR,
  getAllPosts,
  getPostBySlug,
  sanitizeSlug,
  serializePost,
} from "@/lib/posts";

function ensureLocalDev() {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: "Studio API is only available in local development." },
      { status: 403 }
    );
  }
  return null;
}

export async function GET(request) {
  const denied = ensureLocalDev();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug");

  if (slug) {
    const post = getPostBySlug(slug);
    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }
    return NextResponse.json({ post });
  }

  return NextResponse.json({ posts: getAllPosts() });
}

export async function POST(request) {
  const denied = ensureLocalDev();
  if (denied) return denied;

  try {
    const body = await request.json();
    const slug = sanitizeSlug(body.slug || body.title);
    if (!slug) {
      return NextResponse.json(
        { error: "Please provide a valid title or slug." },
        { status: 400 }
      );
    }

    if (!fs.existsSync(BLOG_DIR)) {
      fs.mkdirSync(BLOG_DIR, { recursive: true });
    }

    // Handle rename if previousSlug differs
    const prevSlug = sanitizeSlug(body.previousSlug);
    if (prevSlug && prevSlug !== slug) {
      const prevPath = path.join(BLOG_DIR, `${prevSlug}.md`);
      if (fs.existsSync(prevPath)) {
        fs.unlinkSync(prevPath);
      }
    }

    const filePath = path.join(BLOG_DIR, `${slug}.md`);
    const today = new Date().toISOString().slice(0, 10);
    const markdown = serializePost({
      title: body.title || slug,
      date: body.date || today,
      summary: body.summary || "",
      content: body.content || "",
    });

    fs.writeFileSync(filePath, markdown, "utf8");
    const saved = getPostBySlug(slug);
    return NextResponse.json({ post: saved, posts: getAllPosts() });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Failed to save post" },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  const denied = ensureLocalDev();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const slug = sanitizeSlug(searchParams.get("slug"));
  if (!slug) {
    return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
  }

  const filePath = path.join(BLOG_DIR, `${slug}.md`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  return NextResponse.json({ ok: true, posts: getAllPosts() });
}
