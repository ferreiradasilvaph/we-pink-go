import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@pinkgo/shared"],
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
