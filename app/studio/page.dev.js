import StudioEditor from "@/components/StudioEditor";
import {
  getAllPlots,
  getAllPlotsMap,
  getAllPosts,
  getPostBySlug,
} from "@/lib/posts";

export const metadata = {
  title: "Studio (Local)",
  description: "Local-only Markdown, Math, and Graph editor.",
};

export default async function StudioPage({ searchParams }) {
  const params = await searchParams;
  const posts = getAllPosts();
  const plots = getAllPlots();
  const plotsMap = getAllPlotsMap();
  const requestedSlug = params?.slug;
  const initialPost =
    (requestedSlug && getPostBySlug(requestedSlug)) ||
    (posts[0] && getPostBySlug(posts[0].slug)) ||
    null;

  return (
    <StudioEditor
      initialPosts={posts}
      initialPost={initialPost}
      initialPlots={plots}
      initialPlotsMap={plotsMap}
    />
  );
}
