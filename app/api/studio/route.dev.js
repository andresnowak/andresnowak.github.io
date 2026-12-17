import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import {
  BLOG_DIR,
  PLOTS_DIR,
  getAllPlots,
  getAllPlotsMap,
  getAllPosts,
  getPlotByName,
  getPostBySlug,
  sanitizePlotName,
  sanitizeSlug,
  serializePost,
} from "@/lib/posts";

const STUDIO_STATE_PATH = path.join(process.cwd(), ".studio-state.json");

function ensureLocalDev() {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: "Studio API is only available in local development." },
      { status: 403 }
    );
  }
  return null;
}

export async function PATCH(request) {
  const denied = ensureLocalDev();
  if (denied) return denied;

  try {
    const body = await request.json();
    const kind = body.kind === "plot" ? "plot" : "post";
    const safeName =
      kind === "plot"
        ? sanitizePlotName(body.plotName)
        : sanitizeSlug(body.slug);

    const payload = {
      kind,
      slug: kind === "post" ? safeName || null : null,
      plotName: kind === "plot" ? safeName || null : null,
      file: safeName
        ? kind === "plot"
          ? `content/plots/${safeName}`
          : `content/blog/${safeName}.md`
        : null,
      title: String(body.title || ""),
      field: String(body.field || "content"),
      line: Number(body.line) || 1,
      column: Number(body.column) || 1,
      section: String(body.section || ""),
      selectedText: String(body.selectedText || "").slice(0, 2000),
      selectionRange: body.selectionRange || null,
      contextLines: Array.isArray(body.contextLines)
        ? body.contextLines.slice(0, 15)
        : [],
      dirty: Boolean(body.dirty),
      autoSave: Boolean(body.autoSave),
      updatedAt: new Date().toISOString(),
    };

    fs.writeFileSync(
      STUDIO_STATE_PATH,
      JSON.stringify(payload, null, 2) + "\n",
      "utf8"
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Failed to update studio presence" },
      { status: 500 }
    );
  }
}

export async function GET(request) {
  const denied = ensureLocalDev();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug");
  const plotName = searchParams.get("plot");

  if (plotName) {
    const plot = getPlotByName(plotName);
    if (!plot) {
      return NextResponse.json({ error: "Plot not found" }, { status: 404 });
    }
    return NextResponse.json({ plot, plotsMap: getAllPlotsMap() });
  }

  if (slug) {
    const post = getPostBySlug(slug);
    if (!post) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }
    return NextResponse.json({ post, plotsMap: getAllPlotsMap() });
  }

  return NextResponse.json({
    posts: getAllPosts(),
    plots: getAllPlots(),
    plotsMap: getAllPlotsMap(),
  });
}

export async function POST(request) {
  const denied = ensureLocalDev();
  if (denied) return denied;

  try {
    const body = await request.json();

    if (body.kind === "plot") {
      const name = sanitizePlotName(body.name);
      if (!name) {
        return NextResponse.json(
          { error: "Please provide a valid plot filename." },
          { status: 400 }
        );
      }

      if (!fs.existsSync(PLOTS_DIR)) {
        fs.mkdirSync(PLOTS_DIR, { recursive: true });
      }

      const prevName = sanitizePlotName(body.previousName);
      if (prevName && prevName !== name) {
        const prevPath = path.join(PLOTS_DIR, prevName);
        if (fs.existsSync(prevPath)) fs.unlinkSync(prevPath);
      }

      const filePath = path.join(PLOTS_DIR, name);
      let formatted = String(body.raw || "").trim();
      try {
        formatted = JSON.stringify(JSON.parse(formatted), null, 2);
      } catch {
        // save raw text even while user is mid-edit
      }
      fs.writeFileSync(filePath, formatted + "\n", "utf8");
      const saved = getPlotByName(name);
      return NextResponse.json({
        plot: saved,
        plots: getAllPlots(),
        plotsMap: getAllPlotsMap(),
      });
    }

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
    return NextResponse.json({
      post: saved,
      posts: getAllPosts(),
      plotsMap: getAllPlotsMap(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Failed to save" },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  const denied = ensureLocalDev();
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const plotName = sanitizePlotName(searchParams.get("plot"));
  if (plotName) {
    const filePath = path.join(PLOTS_DIR, plotName);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return NextResponse.json({
      ok: true,
      plots: getAllPlots(),
      plotsMap: getAllPlotsMap(),
    });
  }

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
