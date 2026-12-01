import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OneMind — Platform AI Workspace",
    short_name: "OneMind",
    description:
      "Platform AI workspace terpadu untuk multi-model chat, asisten koding, penjadwalan pintar, catatan kerja, dan alur kreatif.",
    start_url: "/",
    display: "standalone",
    background_color: "#0e0e11",
    orientation: "portrait",
    icons: [
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
