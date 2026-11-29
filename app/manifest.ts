import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Politidex",
    short_name: "Politidex",
    description: "A public record reader for current members of Congress and executive officeholders.",
    start_url: "/people",
    display: "standalone",
    background_color: "#0c1619",
    theme_color: "#1c4f58",
    icons: [
      { src: "/icons/handheld-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/handheld-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
