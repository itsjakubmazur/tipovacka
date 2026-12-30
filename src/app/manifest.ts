import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OKTAGON GARÁŽ Tipovačka",
    short_name: "Tipovačka",
    description: "Tipovačka na galavečery OKTAGON MMA",
    start_url: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    // The query is only there so an installed app notices the picture changed.
    icons: [
      { src: "/icon?v=2", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon?v=2", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon?v=2", sizes: "180x180", type: "image/png" },
    ],
  };
}
