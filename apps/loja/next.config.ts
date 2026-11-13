import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Imagens locais em /public/images. Adicione domínios remotos aqui se precisar.
    remotePatterns: [],
  },
};

export default nextConfig;
