import type { NextConfig } from "next";

const ADMIN_HEADERS = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  transpilePackages: ["@pinkgo/shared"],
  // A loja vive atras do Worker do Cloudflare no mesmo dominio da vitrine; os assets precisam de um
  // prefixo proprio para nao colidir com o /_next/static da vitrine.
  assetPrefix: "/loja-assets",
  experimental: {
    serverActions: {
      allowedOrigins: ["www.we-pink-rosa.com.br", "localhost:8787", "localhost:3004", "localhost:3002"],
    },
  },
  async headers() {
    return [
      { source: "/admin/:path*", headers: ADMIN_HEADERS },
      { source: "/pedido/:path*", headers: ADMIN_HEADERS },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Fotos ja sao .webp processadas e moram na vitrine (Cloudflare): sem otimizacao no servidor.
    unoptimized: true,
  },
};

export default nextConfig;
