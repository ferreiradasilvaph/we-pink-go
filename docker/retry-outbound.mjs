// Tarefa agendada (Coolify > Scheduled Tasks, a cada 10 min): `node /app/retry-outbound.mjs`
// Reenvia o que ficou pendente na fila de saída: pós-venda (order.paid) e Purchase da Meta.
const port = process.env.PORT || 3000;
const token = process.env.CRON_SECRET || process.env.ADMIN_TOKEN;
if (!token) {
  console.error("[retry] defina CRON_SECRET (ou ADMIN_TOKEN)");
  process.exit(1);
}
const res = await fetch(`http://127.0.0.1:${port}/api/postsale/retry`, {
  method: "POST",
  headers: { authorization: `Bearer ${token}` },
});
console.log(`[retry] ${res.status} ${await res.text()}`);
process.exit(res.ok ? 0 : 1);
