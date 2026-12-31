import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/media/"], disallow: ["/admin", "/mod", "/chat", "/saved", "/notifications", "/change-password", "/settings", "/auth", "/reset-password"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
