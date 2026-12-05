import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE, COMPANY_NAME } from "@/lib/brand";

/** Needed for Add to Home Screen, which is the only way iPhones receive web push. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: APP_NAME,
    description: `${APP_TAGLINE} for ${COMPANY_NAME}`,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#319899",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
