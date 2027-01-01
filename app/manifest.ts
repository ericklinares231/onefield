import type { MetadataRoute } from "next";

// Installable to the phone's home screen (opens like an app, full screen). No firm data.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OneField",
    short_name: "OneField",
    description: "Field data and reports for environmental consulting firms",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#be5103",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
