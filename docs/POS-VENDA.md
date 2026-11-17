# Pós-venda: webhook de pedido pago

Quando um pedido é confirmado como **pago** (webhook da Dotfy processado em `apps/loja/src/lib/orders.ts`), a loja envia um `POST` JSON para a URL configurada em `POSTSALE_WEBHOOK_URL`. Uma ferramenta de automação (n8n, Make, Zapier, Z-API, Evolution API...) recebe esse POST e manda a mensagem de pós-venda ao cliente por WhatsApp, e-mail ou SMS.

A loja **não** envia a mensagem em si: ela só avisa que a venda aconteceu e entrega todos os dados necessários. O texto, o canal e o momento do envio ficam na ferramenta, e você muda isso sem mexer no código.

## Ativar

```env
POSTSALE_WEBHOOK_URL="https://seu-n8n.com/webhook/pinkgo-pos-venda"
POSTSALE_WEBHOOK_SECRET="um-segredo-longo-e-aleatorio"   # opcional, mas recomendado
```

Em produção, defina as duas variáveis no painel da hospedagem (ver `docs/DEPLOY.md`). Sem `POSTSALE_WEBHOOK_URL` o recurso fica desligado e nada é gravado.

Depois de configurar, abra `/admin/pedidos`, seção **Pós-venda (webhooks enviados)**, e clique em **Enviar teste**. A ferramenta recebe um `order.paid` com `"test": true` baseado no pedido mais recente, o que facilita montar o fluxo lá do outro lado.

## O que é enviado

Headers:

| Header | Valor |
|---|---|
| `Content-Type` | `application/json` |
| `User-Agent` | `PinkGo-Webhook/1.0` |
| `X-PinkGo-Event` | `order.paid` |
| `X-PinkGo-Delivery` | id único do disparo (repete no reenvio do mesmo disparo) |
| `X-PinkGo-Signature` | `sha256=<HMAC-SHA256 hex do corpo bruto>` (só quando há segredo) |

Corpo (`order.paid`):

```json
{
  "event": "order.paid",
  "test": false,
  "sentAt": "2026-11-13T17:05:49.606Z",
  "store": { "name": "PinkGo", "url": "https://www.we-pink-rosa.com.br" },
  "order": {
    "id": "cmh...",
    "number": "PG-7K2M9Q",
    "status": "PAID",
    "createdAt": "2026-11-13T17:05:27.736Z",
    "paidAt": "2026-11-13T17:30:00.000Z",
    "trackingUrl": "https://www.we-pink-rosa.com.br/pedido/cmh...?t=<token>",
    "currency": "BRL",
    "subtotalCents": 7990, "shippingCents": 1990, "discountCents": 0, "totalCents": 9980,
    "subtotalFormatted": "R$ 79,90", "shippingFormatted": "R$ 19,90",
    "discountFormatted": "R$ 0,00", "totalFormatted": "R$ 99,80",
    "items": [
      {
        "name": "Body Butter Fatal Black For Her",
        "volume": "250g",
        "quantity": 1,
        "priceCents": 5990,
        "priceFormatted": "R$ 59,90",
        "image": "https://www.we-pink-rosa.com.br/images/id-15/id-15-foto1.webp"
      }
    ],
    "shippingAddress": {
      "zip": "01310-100", "street": "Av. Paulista", "number": "1000", "complement": null,
      "district": "Bela Vista", "city": "São Paulo", "state": "SP"
    }
  },
  "customer": {
    "name": "Maria Clara Souza",
    "firstName": "Maria",
    "email": "maria@example.com",
    "phone": "(11) 98888-7777",
    "phoneE164": "+5511988887777"
  },
  "payment": { "method": "pix", "installments": 1, "cardBrand": null, "cardLast4": null, "paidAt": "2026-11-13T17:30:00.000Z" }
}
```

Observações:

- O CPF do cliente **não** é enviado.
- `trackingUrl` é o link secreto da página do pedido. Pode ir direto na mensagem ("acompanhe aqui").
- `phoneE164` já está no formato que APIs de WhatsApp pedem (`+55DDDNÚMERO`).
- `payment` é `null` se, por algum motivo, não houver transação paga registrada.
- `*Formatted` usa o formato brasileiro (o espaço depois de `R$` é um espaço não separável, como no site).

## Conferir a assinatura (recomendado)

Calcule `HMAC-SHA256(corpo bruto, POSTSALE_WEBHOOK_SECRET)` em hex e compare com o header sem o prefixo `sha256=`. Exemplo em Node (nó "Code" do n8n ou função própria):

```js
const crypto = require("node:crypto");
const expected = "sha256=" + crypto.createHmac("sha256", SECRET).update(rawBody).digest("hex");
const ok = expected === headers["x-pinkgo-signature"];
```

No n8n, para ter o corpo bruto, marque **"Raw Body"** nas opções do nó Webhook.

## Entrega, reenvio e auditoria

- Cada disparo vira uma linha em `OutboundWebhook` (status `PENDING` → `SENT` ou `FAILED`; após 5 tentativas sem sucesso, `DEAD`).
- A entrega é tentada na hora, com timeout de 8 s. Qualquer resposta **2xx** conta como entregue. Falhas (erro de rede, timeout, 4xx/5xx) ficam registradas com o status HTTP e o começo do corpo da resposta.
- **Um disparo por pedido**: webhooks repetidos da Dotfy para o mesmo pedido não geram novo envio.
- Uma falha no pós-venda **nunca** impede a confirmação do pagamento nem a baixa de estoque.
- Reenvio manual: botão **Reenviar pendentes** (todos os `PENDING`/`FAILED`) ou **Reenviar** em uma linha específica (funciona até para `DEAD`). O reenvio usa a URL e o segredo atuais do ambiente, então corrigir a configuração e reenviar resolve a maioria dos casos.
- Reenvio automático: o Cron Job da Vercel (`apps/loja/vercel.json`) chama `GET /api/postsale/retry` a cada 15 min com `Authorization: Bearer $CRON_SECRET` (variável do projeto; no plano Hobby o cron roda só 1x/dia). Um cron externo (n8n, cron-job.org) também funciona:

  ```bash
  curl -X POST https://www.seudominio.com.br/api/postsale/retry \
       -H "Authorization: Bearer $ADMIN_TOKEN"
  ```

  A resposta é `{"retried": N, "sent": M}`. A cada 10 ou 15 minutos é suficiente.

## Montando o fluxo no n8n (exemplo)

1. Nó **Webhook**, método POST, caminho `pinkgo-pos-venda`, opção *Raw Body* ligada. Copie a URL de produção para `POSTSALE_WEBHOOK_URL`.
2. (Opcional) Nó **Code** conferindo a assinatura como acima; se falhar, pare o fluxo.
3. Nó **IF**: `{{$json.body.test}}` é `true`? Se sim, só registre; se não, siga.
4. Nó do canal (WhatsApp Cloud API, Z-API, Evolution, e-mail...). Modelo de mensagem:

   > Oi {{firstName}}! Recebemos seu pagamento do pedido {{number}} ({{totalFormatted}}). Já estamos preparando tudo com carinho 💗 Acompanhe por aqui: {{trackingUrl}}

5. Nó **Respond to Webhook** com status 200 (ou deixe o nó Webhook responder imediatamente). Responda rápido: o que demorar mais de 8 s conta como falha e será reenviado.

## Onde está no código

| Arquivo | Papel |
|---|---|
| `apps/loja/src/lib/postsale.ts` | payload, assinatura, entrega HTTP e política de reenvio (sem banco; coberto por testes em `src/lib/__tests__/`) |
| `apps/loja/src/lib/postsale-dispatch.ts` | grava/atualiza `OutboundWebhook`, disparo por pedido, reenvio, envio de teste |
| `apps/loja/src/lib/orders.ts` | chama `dispatchOrderPaid()` na primeira confirmação de pagamento |
| `apps/loja/src/app/api/postsale/retry/route.ts` | endpoint de reenvio para cron (Bearer `ADMIN_TOKEN`) |
| `apps/loja/src/app/actions/admin.ts` e `apps/loja/src/app/admin/(painel)/pedidos/page.tsx` | botões e tabela no painel |
| `apps/loja/prisma/migrations/20261113170000_outbound_webhooks/` | tabela `OutboundWebhook` |

Rodar os testes: `npm test`.
