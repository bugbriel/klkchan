"use client";
import { useI18n } from "@/lib/i18n-client";
import { useParams } from "next/navigation";
import PostCard from "@/components/PostCard";
import { getPreview } from "@/lib/prefetch";

// Se pinta al instante con lo que ya mostraba la tarjeta, sin esperar al servidor.
export default function LoadingPost() {
  const { id } = useParams<{ id: string }>();
  const { t } = useI18n();
  const post = getPreview(Number(id));
  if (!post) return <div className="h-40 animate-pulse rounded-2xl border border-line bg-white" role="status" aria-label={t("Cargando publicación")} />;
  return <PostCard post={post} full />;
}
