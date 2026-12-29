import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/server/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/manage-store", "/api"] },
    sitemap: new URL("/sitemap.xml", getSiteUrl()).href,
  };
}
