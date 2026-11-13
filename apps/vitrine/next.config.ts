import type { NextConfig } from "next";

const STATIC_EXPORT = process.env.STATIC_EXPORT === "1";
/** Em dev a vitrine imita o Worker: estes prefixos vão para a loja local (3002). */
const LOJA_PREFIXES = ["checkout", "pedido", "admin", "api", "loja-assets"];
const LOJA_DEV_ORIGIN = process.env.LOJA_DEV_ORIGIN ?? "http://localhost:3002";

const nextConfig: NextConfig = {
  output: STATIC_EXPORT ? "export" : undefined,
  trailingSlash: false,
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
    // Export estático não tem otimizador; as fotos já são .webp processadas.
    unoptimized: true,
  },
  ...(STATIC_EXPORT
    ? {}
    : {
        async rewrites() {
          return LOJA_PREFIXES.flatMap((p) => [
            { source: `/${p}`, destination: `${LOJA_DEV_ORIGIN}/${p}` },
            { source: `/${p}/:path*`, destination: `${LOJA_DEV_ORIGIN}/${p}/:path*` },
          ]);
        },
      }),
};

export default nextConfig;
