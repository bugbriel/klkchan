import type { MetadataRoute } from "next";
import type { Community, Post } from "@/lib/api";
import { publicApi, SITE_URL } from "@/lib/site";
import { plainTitle } from "@/lib/title";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [communities, posts] = await Promise.all([
    publicApi<Community[]>("/communities?limit=100"),
    publicApi<Post[]>("/timelines/public?sort=new&limit=50"),
  ]);
  const absolute = (url: string) => new URL(url, SITE_URL).href;
  return [
    { url: SITE_URL },
    { url: `${SITE_URL}/communities` },
    { url: `${SITE_URL}/explore` },
    ...["rules", "privacy", "terms"].map(page => ({ url: `${SITE_URL}/${page}` })),
    ...(communities ?? []).map(c => ({ url: `${SITE_URL}/c/${c.slug}` })),
    ...(posts ?? []).filter(p => plainTitle(p.title) !== "[eliminado]").map(p => ({
      url: `${SITE_URL}/post/${p.id}`,
      lastModified: p.created_at,
      images: p.image_url && !p.is_spoiler ? [absolute(p.image_url)] : undefined,
    })),
  ];
}
