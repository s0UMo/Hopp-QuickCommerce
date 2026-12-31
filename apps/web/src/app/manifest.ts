import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hopp — Groceries & Daily Essentials in Minutes",
    short_name: "Hopp",
    description:
      "Fresh groceries, dairy, snacks, and daily essentials delivered from your nearest Hopp dark store.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ff385c",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
