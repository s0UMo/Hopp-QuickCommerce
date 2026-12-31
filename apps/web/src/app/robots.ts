import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/category/",
          "/products/",
          "/partner",
          "/ride",
          "/terms",
          "/cookies",
          "/privacy",
        ],
        disallow: [
          "/admin",
          "/warehouse",
          "/delivery",
          "/account",
          "/orders",
          "/auth",
          "/login",
          "/api/",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
