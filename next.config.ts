import type { NextConfig } from "next";

// Every page in OneField shows one firm's data, so pages are rendered fresh on
// each request and never cached (see CLAUDE.md, Security).
const nextConfig: NextConfig = {};

export default nextConfig;
