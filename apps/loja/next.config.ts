import path from "node:path";
import type { NextConfig } from "next";

const ADMIN_HEADERS = [
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  // Servidor Node autocontido em .next/standalone (Docker/Coolify: `node apps/loja/server.js`). O OpenNext
  // (Cloudflare) também parte desse mesmo formato. A raiz do rastreamento é a do monorepo, para levar
  // junto packages/shared e o node_modules da raiz.
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../../"),
  transpilePackages: ["@pinkgo/shared"],
  // Cloudflare Workers (OpenNext): o cliente do Prisma fica fora do bundle do Next para o OpenNext
  // aplicar o patch do engine WASM. https://opennext.js.org/cloudflare/howtos/db
  serverExternalPackages: ["@prisma/client", ".prisma/client"],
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
