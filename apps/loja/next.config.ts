import type { NextConfig } from "next";

const ADMIN_HEADERS = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  transpilePackages: ["@pinkgo/shared"],
  // Admin e pedido: nunca indexar nem vazar a URL (que carrega o token de acesso) pelo Referer.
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
    // Fotos ja sao .webp processadas (npm run images:process): sem /_next/image no servidor.
    unoptimized: true,
  },
};

export default nextConfig;
