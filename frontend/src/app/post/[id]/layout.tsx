import type { Metadata } from "next";
import type { Post } from "@/lib/api";
import { excerpt, publicApi } from "@/lib/site";
import { plainTitle } from "@/lib/title";

// Vista previa al compartir (WhatsApp, redes) e información para buscadores.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const post = /^\d+$/.test(id) ? await publicApi<Post>(`/posts/${id}`) : null;
  if (!post || post.title === "[eliminado]") return { title: "Publicación — KLKChan", robots: { index: false } };
  const title = plainTitle(post.title);
  // Lo marcado como spoiler no se adelanta al compartir el enlace.
  const description = post.is_spoiler ? "Publicación marcada como spoiler" : excerpt(post.body) || `Publicación en c/${post.community}`;
  const images = post.image_url && !post.is_spoiler ? [{ url: post.image_url, alt: title }] : undefined;
  return {
    title: `${title} — KLKChan`,
    description,
    alternates: { canonical: `/post/${post.id}` },
    openGraph: { type: "article", title, description, url: `/post/${post.id}`, siteName: "KLKChan", locale: "es_DO", images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images: images?.map(i => i.url) },
  };
}

export default function PostLayout({ children }: { children: React.ReactNode }) {
  return children;
}
