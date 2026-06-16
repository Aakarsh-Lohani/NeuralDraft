import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Excalidraw v0.18 uses WASM and static assets that need to be served
  // Allow transpiling the excalidraw package for proper Next.js compatibility
  transpilePackages: ["@excalidraw/excalidraw"],
  
  // Ensure static assets from Excalidraw are properly handled
  serverExternalPackages: [],
};

export default nextConfig;
