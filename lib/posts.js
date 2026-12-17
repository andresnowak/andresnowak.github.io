import fs from "fs";
import path from "path";
import {
  estimateReadingTime,
  formatDate,
  parseMarkdownToBlocks,
} from "@/lib/markdown";

export { estimateReadingTime, formatDate };

export const BLOG_DIR = path.join(process.cwd(), "content", "blog");

export function sanitizeSlug(slug) {
  return String(slug || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { data: {}, content: raw };
  }

  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    data[key] = value;
  }

  return { data, content: match[2].trim() };
}

export function serializePost({ title, date, summary, content }) {
  const esc = (val) => String(val || "").replace(/"/g, '\\"');
  const lines = [
    "---",
    `title: "${esc(title)}"`,
    `date: "${esc(date)}"`,
    `summary: "${esc(summary)}"`,
    "---",
    "",
    (content || "").trim(),
    "",
  ];
  return lines.join("\n");
}

export function getAllPosts() {
  if (!fs.existsSync(BLOG_DIR)) return [];

  const files = fs
    .readdirSync(BLOG_DIR)
    .filter((file) => file.endsWith(".md"));

  const posts = files.map((file) => {
    const slug = file.replace(/\.md$/, "");
    const fullPath = path.join(BLOG_DIR, file);
    const raw = fs.readFileSync(fullPath, "utf8");
    const stat = fs.statSync(fullPath);
    const { data, content } = parseFrontmatter(raw);

    return {
      slug,
      title: data.title || slug,
      date: data.date || "",
      summary: data.summary || "",
      readingTime: estimateReadingTime(content),
      updatedAt: stat.mtimeMs,
    };
  });

  return posts.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getPostBySlug(slug) {
  const safe = sanitizeSlug(slug);
  if (!safe) return null;

  const filePath = path.join(BLOG_DIR, `${safe}.md`);
  if (!fs.existsSync(filePath)) return null;

  const raw = fs.readFileSync(filePath, "utf8");
  const stat = fs.statSync(filePath);
  const { data, content } = parseFrontmatter(raw);

  return {
    slug: safe,
    title: data.title || safe,
    date: data.date || "",
    summary: data.summary || "",
    content,
    readingTime: estimateReadingTime(content),
    updatedAt: stat.mtimeMs,
    blocks: parseMarkdownToBlocks(content),
  };
}
