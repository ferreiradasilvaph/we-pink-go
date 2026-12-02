# Pagamento com a Dotfy (PIX)

A loja cobra por **PIX** pela API da Dotfy. O QR Code aparece na própria página do pedido, que confirma o pagamento sozinha. Cartão e boleto não estão habilitados na conta Dotfy; a integração trata só PIX.

> **Não existe ambiente de teste na Dotfy.** Toda cobrança criada em modo `live` é real, e a chave de API também autoriza saques. Guarde-a como senha: só no `.env` local e em `wrangler secret put`, nunca no repositório.

## Fluxo

1. O cliente preenche o `/checkout` (dados + endereço).
2. `startCheckoutAction` valida com Zod, recalcula os preços pelo banco e cria `Order` + `OrderItem`.
3. `createDotfyCheckout()` (`apps/loja/src/lib/dotfy.ts`) chama `POST https://app.dotfy.com.br/api/charges` com o valor em **reais**, a descrição `Pedido PG-XXXX · PinkGo` e os dados do pagador.
4. A resposta traz `id`, `qrCode` (copia-e-cola), `qrCodeImage` e `paymentLink`. A loja grava um `Payment` (`AWAITING_PAYMENT`, método `pix`) e leva o cliente para `/pedido/[id]`, que mostra o QR e o botão de copiar.
5. A confirmação chega por dois caminhos, que passam pelo mesmo `processWebhookEvent()`:
   - **Webhook** `EVENT:CHARGE_PAID` em `POST /api/webhooks/dotfy`;
   - **Consulta**: enquanto o pedido aguarda pagamento, a página do pedido (que recarrega a cada 5 s) confere `GET /api/charges/detail/{id}` no máximo a cada 8 s por pedido. É o que faz o ambiente local funcionar sem webhook e cobre um webhook atrasado.
6. Pedido pago baixa estoque e dispara o pós-venda (`docs/POS-VENDA.md`). A passagem para `PAID` é atômica, então webhook, reenvio e consulta juntos não duplicam nada.

Se o cliente fechar a página antes de pagar, só o webhook confirma o pedido. Por isso o endpoint de webhook precisa estar cadastrado em produção.

## Variáveis

| Nome | Valor | Onde em produção |
|---|---|---|
| `DOTFY_MODE` | `live` (ou `sandbox`) | `wrangler.jsonc` |
| `DOTFY_API_URL` | `https://app.dotfy.com.br` | `wrangler.jsonc` |
| `DOTFY_CHECKOUT_PATH` | `/api/charges` | `wrangler.jsonc` |
| `DOTFY_SIGNATURE_HEADER` | `x-webhook-signature` | `wrangler.jsonc` |
| `DOTFY_API_KEY` | chave `vk_live_...` do painel | `npx wrangler secret put DOTFY_API_KEY` |
| `DOTFY_WEBHOOK_SECRET` | `whsec_...` do endpoint de webhook | `npx wrangler secret put DOTFY_WEBHOOK_SECRET` |
| `DOTFY_CHARGE_EXPIRES_SECONDS` | validade do QR, 60 a 86400 (padrão 3600) | opcional |

`DOTFY_MODE=live` sem `DOTFY_API_KEY` cai no sandbox. A chave precisa do escopo `charges:write` (e `charges:read` para a consulta).

## Webhook

Cadastre no painel da Dotfy (ou por `POST /api/webhook-endpoints`):

- **URL:** `https://loja.pinkgo.workers.dev/api/webhooks/dotfy`
- **Eventos:** `EVENT:CHARGE_CREATED`, `EVENT:CHARGE_PAID`, `EVENT:CHARGE_EXPIRED`

O `secret` aparece **uma única vez** na criação; ele vai em `DOTFY_WEBHOOK_SECRET`. A URL precisa ser pública (a Dotfy recusa endereços internos), então não dá para apontar para `localhost`.

Assinatura: header `X-Webhook-Signature: t=<epoch_ms>,v1=<hex>`, onde `v1 = HMAC-SHA256(secret, "<t>.<corpo bruto>")`. A loja recusa assinaturas com mais de 5 minutos. A Dotfy tenta 5 vezes (60 s, 5 min, 15 min, 1 h).

Como o webhook liga ao pedido: a Dotfy descarta qualquer identificador nosso, então o vínculo é `data.id` do evento = `Order.checkoutId` (o `id` devolvido na criação). Eventos de cobranças que não são desta loja (a conta pode ter outros sistemas) e eventos de saque, disputa ou split recebem `200` e são ignorados.

| Evento | Efeito no pedido |
|---|---|
| `EVENT:CHARGE_CREATED` (`ACTIVE`) | continua `AWAITING_PAYMENT` |
| `EVENT:CHARGE_PAID` | `PAID` |
| `EVENT:CHARGE_EXPIRED`, pedido não pago | `CANCELED` |
| `EVENT:CHARGE_EXPIRED` depois do pagamento | `REFUNDED` (a Dotfy não tem evento de estorno; é assim que ele chega) |

Valores dos webhooks vêm em **centavos**; a consulta de detalhe devolve em **reais**. Campo sem valor chega como a string `"unavailable"`.

## Sandbox

Com `DOTFY_MODE=sandbox`, o checkout vai para `/checkout/sandbox/[orderId]`, uma tela interna que simula pago, recusado e pendente sem falar com a Dotfy.

## Testar um webhook manualmente

```bash
BODY='{"event":"EVENT:CHARGE_PAID","timestamp":"2026-12-01T12:00:00.000Z","data":{"id":"ID_DA_COBRANCA","status":"PAID","amount":4980,"paymentMethod":"PIX","paidAt":"2026-12-01T12:00:00.000Z"}}'
T=$(date +%s%3N)
SIG=$(printf '%s' "$T.$BODY" | openssl dgst -sha256 -hmac "$DOTFY_WEBHOOK_SECRET" | sed 's/^.* //')
curl -X POST http://localhost:3002/api/webhooks/dotfy -H "Content-Type: application/json" -H "x-webhook-signature: t=$T,v1=$SIG" -d "$BODY"
```

`ID_DA_COBRANCA` é o `checkoutId` do pedido (visível em `/admin/pedidos`, coluna da transação).

## Modelos no banco

| Modelo | Papel |
|---|---|
| `Order` | pedido, dados do cliente, endereço, totais, `checkoutId` (id da cobrança) e `checkoutUrl` (página de pagamento da Dotfy) |
| `OrderItem` | itens com preço congelado no momento da compra |
| `Payment` | a cobrança PIX: copia-e-cola, status, taxa, líquido, payload bruto |
| `WebhookEvent` | log de cada evento recebido ou gerado pela consulta (`source: "consulta"`), assinatura válida ou não, erro |
