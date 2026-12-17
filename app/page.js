import RexAbout from "@/components/RexAbout";
import { getAllPosts } from "@/lib/posts";

export default function AboutPage() {
  const latestPost = getAllPosts()[0] || null;
  return <RexAbout latestPost={latestPost} />;
}
