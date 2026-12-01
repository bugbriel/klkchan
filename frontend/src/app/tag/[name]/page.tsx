"use client";
import { useParams } from "next/navigation";
import Feed from "@/components/Feed";

export default function TagPage() {
  const { name } = useParams<{ name: string }>();
  return (
    <div>
      <h1 className="mb-4 font-display text-2xl">#{decodeURIComponent(name)}</h1>
      <Feed path={`/tags/${name}/posts`} defaultSort="new" />
    </div>
  );
}
