import type { MetadataRoute } from "next";

export const dynamic = "force-static";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: `${base}/`, name: "NaijaPlan: floor plans that fit your plot", short_name: "NaijaPlan",
    description: "Enter your plot and the house you want. Get floor plans that fit the land.",
    start_url: `${base}/`, scope: `${base}/`, display: "standalone", lang: "en-NG",
    background_color: "#e6ebe6", theme_color: "#e6ebe6",
    icons: [
      { src: `${base}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${base}/icons/icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${base}/icons/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "New plan", url: `${base}/design/` }, { name: "Saved plans", url: `${base}/saved/` }],
  };
}
