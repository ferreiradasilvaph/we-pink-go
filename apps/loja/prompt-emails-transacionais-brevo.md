# Tarefa: e-mails transacionais pela Brevo (confirmação de pedido + rastreio)

Implemente no projeto da loja o envio de e-mails transacionais pela **Brevo** (https://www.brevo.com/pt/). Assim que finalizar a compra, o cliente deve receber o resumo do pedido e, quando houver, o link para acompanhar a entrega.

## Regras que não podem ser quebradas

- **Não altere o comportamento do checkout.** Se o envio de e-mail falhar, a compra continua válida e salva.
- **Preserve toda a configuração existente do Pixel da Meta** (eventos, IDs, scripts, Conversions API, deduplicação). Não remova, renomeie ou mova nada relacionado a ele.
- **A chave da Brevo nunca entra** no frontend, no Git, nos logs, nos exemplos de configuração (`.env.example` só com o nome da variável e valor vazio) nem nas mensagens de erro.
- **Nenhum e-mail real pode ser disparado em testes.** Use um provedor simulado (mock).

## Antes de codar: investigue e planeje

1. Mapeie a stack, a estrutura de pastas, o ORM ou banco, o painel administrativo e como o deploy é feito no Coolify.
2. Encontre o ponto exato do backend em que o checkout **salva o pedido com sucesso**.
3. Descubra como o status de pagamento é atualizado (gateway, webhook do Pix, polling).
4. Descubra **de onde vem o rastreio hoje**: integração com SuperFrete, outro serviço de frete, campo manual ou nada.
5. Verifique se já existe alguma integração com a Brevo ou outro provedor de e-mail, uma fila ou jobs, e um template HTML de referência.
6. Verifique se a loja oferece **retirada na loja**.
7. Levante os dados reais da loja (nome, logo, cores) a partir do código, do tema ou da configuração.

Apresente um plano curto com os arquivos que serão alterados ou criados e só então implemente. Se algo crítico for ambíguo, pergunte antes.

---

## 1. Confirmação assim que o pedido for criado

- Dispare a partir do evento de **pedido salvo com sucesso no backend**, nunca do frontend. O e-mail precisa sair mesmo que o cliente feche a página.
- O envio não pode bloquear nem quebrar a resposta do checkout. Faça de forma assíncrona (fila ou job, ou após o commit da transação), conforme o que o projeto já usa.
- Destinatário: o e-mail informado pelo cliente no pedido.
- **Assunto:** `Recebemos seu pedido #{{numero_pedido}} | {{nome_loja}}`
- **Conteúdo** (sempre com os dados **salvos no pedido**, incluindo os preços praticados naquela compra, e não os preços atuais do catálogo):
  - primeiro nome do cliente;
  - número do pedido;
  - produtos, variações escolhidas, quantidades e valores;
  - frete;
  - descontos aplicáveis (cupom, desconto no Pix etc.);
  - total.
- **Status real do pagamento:**
  - Pix pendente: mostrar **"Aguardando pagamento"** e o rótulo **"Total do pedido"**.
  - Pagamento confirmado pelo gateway: mostrar **"Pagamento confirmado"** e o rótulo **"Total pago"**. Use esse estado **somente** quando o gateway tiver confirmado.

## 2. Rastreio na hora certa

- Se o pedido **já tiver uma URL de rastreio válida**, inclua na confirmação o botão **"Rastrear meu pedido"**, a transportadora e o código, quando disponíveis.
- Se **não tiver**, envie a confirmação imediatamente com a frase:
  > Assim que o rastreio estiver disponível, enviaremos o link por e-mail.
- Quando o rastreio for adicionado (pela transportadora, pela integração de frete ou pelo administrador), envie um **segundo e-mail**:
  - **Assunto:** `Rastreio disponível para o pedido #{{numero_pedido}}`
  - Conteúdo: o botão **"Rastrear meu pedido"** com o link real, a transportadora e o código.
- **A criação da etiqueta, por si só, não significa que o pacote foi despachado.** Não envie o e-mail de rastreio só porque a etiqueta foi gerada.

### Particularidade da SuperFrete (atenção)

Os links de rastreio têm o formato `https://rastreamento.superfrete.com/#<CODIGO>`. Comportamento observado em produção:

- Ao finalizar a compra o link aparece assim: `http://rastreamento.superfrete.com/#AE255796045BR`
- Cerca de 2 dias depois o código **muda**, e o link passa a ser: `http://rastreamento.superfrete.com/#AP853972375BR`

Ou seja, o código inicial é provisório (ligado à etiqueta), e o código definitivo surge quando o objeto é postado. Portanto:

- Não trate o primeiro código da SuperFrete como "rastreio disponível". O segundo e-mail deve sair quando houver o código definitivo ou um status de postagem/despacho. Verifique na integração ou na API da SuperFrete qual campo ou status indica isso (por exemplo, status do pedido, evento de postagem ou webhook).
- Se não houver como distinguir automaticamente, use a URL salva manualmente pelo administrador como gatilho.
- Grave sempre a URL em `https://`.
- Se o código mudar **depois** que o e-mail de rastreio já tiver sido enviado, atualize o pedido, mas não reenvie o mesmo tipo de e-mail. Registre o fato em log (sem dados sensíveis) e documente essa decisão.

### Se não houver integração nem campo de rastreio

- Acrescente ao pedido, no **painel administrativo**, os campos de **URL de rastreio** (com validação de URL `http(s)`), transportadora e código, estes dois opcionais.
- O **primeiro salvamento de uma URL válida** aciona o e-mail de rastreio. Salvar a mesma URL de novo não reenvia.

### Retirada na loja

Se o projeto oferecer retirada, adapte a mensagem: sem botão nem promessa de rastreio, e com instruções de retirada (endereço e horário, se existirem na configuração).

## 3. Configuração da Brevo no servidor

- Reaproveite a integração existente, se houver. Caso contrário, use a **API transacional da Brevo** (`POST https://api.brevo.com/v3/smtp/email`, header `api-key`) pelo backend.
- Variáveis de ambiente (configuradas no Coolify):
  - `BREVO_API_KEY`
  - `BREVO_SENDER_NAME`
  - `BREVO_SENDER_EMAIL`
- Isole o envio atrás de uma interface de provedor (ex.: `EmailProvider`) com uma implementação Brevo e uma implementação **mock** para testes e desenvolvimento.
- **Idempotência:** crie um registro de envio por **pedido + tipo de mensagem** (`order_confirmation`, `tracking_available`) com restrição de unicidade no banco e com status (`pending`, `sent`, `failed`), número de tentativas, último erro (sem a chave) e `message_id` da Brevo. Nenhuma destas situações pode duplicar e-mail:
  - atualizar a página de obrigado;
  - receber o mesmo webhook duas vezes;
  - salvar o mesmo rastreio novamente.
- **Falhas:** se a Brevo estiver indisponível, a compra é preservada, o envio fica `failed` ou `pending` e pode ser reenviado (retry automático com backoff e/ou botão ou comando para reenviar no admin).

## 4. Visual dos e-mails e prévias

- Se houver um HTML de referência no projeto, use-o como base. Aplique o **logo, as cores e o nome reais** da loja.
- No celular, o cliente precisa identificar **de imediato** o número do pedido, o status do pagamento e o botão de rastreio.
- HTML compatível com clientes de e-mail: layout em tabelas, CSS inline, largura máxima de cerca de 600px, botão "à prova de balas" (feito com tabela e link, não com imagem).
- As informações principais precisam continuar legíveis **com imagens bloqueadas**: `alt` no logo, textos sem depender de imagem, bom contraste.
- Inclua uma versão em texto puro.
- Gere **prévias HTML locais** com os **mesmos templates** que o sistema envia, usando dados fictícios, para três situações:
  1. Pedido recebido, Pix pendente e rastreio ainda indisponível.
  2. Pedido pago com link de rastreio já disponível.
  3. Segundo e-mail avisando que o rastreio ficou disponível.
- Crie um script ou comando para regenerar as prévias (ex.: `npm run email:preview` ou equivalente na stack) e salve-as em uma pasta como `previews/emails/`, ignorada pelo Git se fizer sentido.

## 5. Validação e documentação

Testes automatizados com o provedor **mock**, cobrindo no mínimo:

- os três cenários acima (conteúdo, assunto, status e rótulo do total corretos);
- reprocessamento do mesmo webhook de pagamento ou de frete sem duplicar e-mail;
- salvar o mesmo rastreio duas vezes sem duplicar;
- código provisório da SuperFrete não disparando o e-mail de rastreio;
- Brevo fora do ar: pedido preservado e envio disponível para nova tentativa;
- preços vindos do pedido salvo, não do catálogo atual.

Rode também a suíte de testes já existente para garantir que checkout e Pixel da Meta não quebraram.

No **guia de deploy do Coolify** (crie-o se não existir), adicione uma seção curta explicando:

1. como cadastrar `BREVO_API_KEY`, `BREVO_SENDER_NAME` e `BREVO_SENDER_EMAIL` como variáveis de ambiente (marcadas como secretas) no Coolify;
2. como cadastrar e verificar o remetente/domínio na Brevo (Senders, Domains, SPF/DKIM/DMARC);
3. como fazer um envio de teste para um endereço controlado por mim (ex.: um comando ou endpoint protegido de admin que recebe o e-mail de destino).

## Entrega final

Ao terminar, responda com:

- resumo do que foi alterado e por quê (lista de arquivos);
- onde o checkout salva o pedido e onde o e-mail é disparado;
- de onde o rastreio vem agora e como a troca de código da SuperFrete foi tratada;
- **caminhos das três prévias HTML**;
- lista dos testes executados e quais **passaram**, ou quais falharam e por quê;
- confirmação explícita de que o checkout e o Pixel da Meta foram preservados;
- pendências que dependem de mim (ex.: verificar o domínio na Brevo, cadastrar as variáveis no Coolify).

Não faça commit nem push sem eu pedir.
