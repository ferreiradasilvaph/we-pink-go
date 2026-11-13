# Integração com o checkout Dotfy

O fluxo de pagamento já está completo e funcionando em **modo sandbox**. Quando a conta Dotfy existir, só é preciso configurar o `.env` e ajustar dois mapeadores.

## Como funciona hoje (sandbox)

1. O cliente preenche o `/checkout` (dados + endereço).
2. A server action `startCheckoutAction` valida tudo com Zod, recalcula os preços pelo banco e cria `Order` + `OrderItem` com status `AWAITING_PAYMENT`.
3. `createDotfyCheckout()` (em `src/lib/dotfy.ts`) devolve a URL do checkout. Em sandbox, a URL é `/checkout/sandbox/[orderId]`, uma tela que imita a Dotfy.
4. Os botões da tela sandbox enviam um webhook assinado (HMAC-SHA256 com `DOTFY_WEBHOOK_SECRET`) para `POST /api/webhooks/dotfy`.
5. O webhook grava `WebhookEvent`, faz upsert em `Payment` (por `externalId`) e atualiza o status do `Order`. Pedidos pagos baixam estoque. Na primeira confirmação de pagamento, a loja também dispara o webhook de pós-venda (`order.paid`) para a ferramenta configurada em `POSTSALE_WEBHOOK_URL` (ver `docs/POS-VENDA.md`).
6. O cliente é levado para `/pedido/[id]`, que recarrega a cada 5s enquanto o pagamento não confirma.

Tudo o que a Dotfy enviar fica guardado: `Payment.rawPayload` e `WebhookEvent.payload`. Veja em `/admin/pedidos?token=ADMIN_TOKEN`.

## Ativando a Dotfy real

### 1. Variáveis de ambiente

```env
DOTFY_MODE="live"
DOTFY_API_URL="https://api.dotfy.com.br/v1"   # base da API, conforme a doc
DOTFY_API_KEY="sua_chave"
DOTFY_CHECKOUT_PATH="/checkouts"               # endpoint que cria a sessão de checkout
DOTFY_WEBHOOK_SECRET="segredo_do_painel"
DOTFY_SIGNATURE_HEADER="x-dotfy-signature"     # header onde a assinatura chega
NEXT_PUBLIC_SITE_URL="https://sualoja.com.br"
```

Se a Dotfy fornecer apenas um **link de checkout** (sem API), preencha `DOTFY_CHECKOUT_LINK` em vez de `DOTFY_API_KEY`. O pedido será redirecionado para esse link com `name`, `email`, `document`, `phone`, `reference` e `order_id` na query string.

### 2. Cadastrar o webhook no painel da Dotfy

URL: `https://<serviço>.up.railway.app/api/webhooks/dotfy` (domínio do Railway = `LOJA_PUBLIC_URL`; o webhook não passa pelo Worker do Cloudflare)
Eventos: criação, aprovação, recusa, cancelamento, estorno e chargeback.

### 3. Ajustar os mapeadores (se o formato for diferente)

Em `src/lib/dotfy.ts`:

- `toDotfyPayload(input)` monta o corpo da requisição de criação de checkout. Ajuste nomes de campos conforme a doc.
- `createDotfyCheckout()` lê `id`/`checkout_id` e `checkout_url`/`url` da resposta. Ajuste se a Dotfy usar outros nomes.
- `fromDotfyWebhook(payload)` normaliza o webhook para `{ externalId, orderId, status, amountCents, method, ... }`. A tabela `STATUS_MAP` traduz os status da Dotfy para os nossos (`PAID`, `AWAITING_PAYMENT`, `FAILED`, `CANCELED`, `REFUNDED`).
- `verifySignature()` compara o HMAC-SHA256 do corpo bruto. Se a Dotfy assinar de outro jeito (ex.: token fixo no header), adapte aqui.

O `metadata.orderId` enviado na criação do checkout é a forma preferida de ligar o webhook ao pedido. Como fallback, o sistema procura `Order.checkoutId === externalId`.

### 4. Testar com um webhook manual

```bash
BODY='{"event":"transaction.paid","data":{"id":"tx_123","status":"paid","amount":7990,"payment_method":"pix","metadata":{"orderId":"ID_DO_PEDIDO"}}}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$DOTFY_WEBHOOK_SECRET" | sed 's/^.* //')
curl -X POST http://localhost:3002/api/webhooks/dotfy -H "Content-Type: application/json" -H "x-dotfy-signature: $SIG" -d "$BODY"
```

## Modelos no banco

| Modelo | Papel |
|---|---|
| `Order` | pedido, dados do cliente, endereço, totais, `checkoutId`/`checkoutUrl` |
| `OrderItem` | itens com preço congelado no momento da compra |
| `Payment` | cada transação Dotfy (método, parcelas, taxa, líquido, cartão, pix, boleto, payload bruto) |
| `WebhookEvent` | log de cada webhook recebido, assinatura válida ou não, erro de processamento |
