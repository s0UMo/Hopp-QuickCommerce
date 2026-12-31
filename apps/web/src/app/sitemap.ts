import type { MetadataRoute } from "next";

const CATEGORY_SLUGS = [
  "all",
  "fruits-vegetables",
  "dairy-bread-eggs",
  "atta-rice-oil-dals",
  "meats-fish-eggs",
  "masala-dry-fruits",
  "breakfast-sauces",
  "packaged-food",
  "tea-coffee-more",
  "ice-creams-more",
  "frozen-food",
  "sweet-cravings",
  "cold-drinks-juices",
  "munchies",
  "biscuits",
  "apparel-lifestyle",
  "jewellery",
  "beauty-personal-care",
  "skincare",
  "makeup-beauty",
  "home-and-kitchen",
  "puja-store",
  "cleaners-and-repellents",
  "toys-and-stationery",
  "electronics-and-appliances",
  "fashion",
  "pet-supplies",
  "sports-and-fitness",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1,
    },
    {
      url: `${siteUrl}/partner`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/ride`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/cookies`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = CATEGORY_SLUGS.map((slug) => ({
    url: `${siteUrl}/category/${slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  return [...staticRoutes, ...categoryRoutes];
}
