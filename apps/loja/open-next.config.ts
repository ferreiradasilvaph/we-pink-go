import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

/**
 * Cache incremental somente leitura, servido dos Static Assets do Worker: basta para esta app, que só tem
 * páginas estáticas geradas no build (catálogo) e páginas force-dynamic (checkout, pedido, admin, APIs).
 * Não há ISR/revalidate, então não precisa de R2, KV, D1 nem fila. Tudo dentro do plano Free.
 */
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
