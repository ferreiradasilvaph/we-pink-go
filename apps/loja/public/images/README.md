# Fotos dos produtos

Cada produto tem uma pasta própria (`id-1`, `id-2`, ...) com todas as fotos dele. As pastas `id-16` a `id-135`
são das colônias da Perfumaria: a lista de qual produto vai em qual pasta está em `docs/Pastas_Fotos_Perfumaria.md`.
Produto com a pasta vazia fica fora da loja; depois de salvar as fotos, rode `npm run images:manifest -w packages/shared`
e gere a migration do catálogo (`npx tsx scripts/generate-seed-sql.ts` em `apps/loja`).

```
public/images/id-7/id-7-foto1.webp   <- foto principal (card, hero, carrinho)
public/images/id-7/id-7-foto2.webp   <- demais fotos viram a galeria da página do produto
...
```

O mapeamento pasta → produto fica em `packages/shared/catalog/data.ts` (campo `folder`).
O seed (`npm run db:seed`) lê a pasta, ordena as fotos (foto1, foto2, ...) e grava
`image` (a primeira) e `gallery` (todas) no banco. Para adicionar ou trocar fotos,
basta mexer na pasta e rodar o seed de novo.

## Preparar fotos novas

Coloque os originais em `images-originais/id-N/` (raiz do repositório, ignorado pelo git) e rode na raiz:

```
npm run images:process               # recorta a moldura (fundo branco sobrando), enquadra em 4:5 sem margem,
                                     # reencoda em WebP e troca os metadados por um EXIF neutro da PinkGo
npm run images:process -- --dry-run  # só lista o que faria
npm run images:process -- --help     # outras opções (--margin, --no-exif, --ratio, --quality...)
npm run images:manifest              # se algum nome de arquivo mudou (ex.: .png -> .webp)
```

Sem `images-originais/`, o script processa esta pasta in-place e cria o backup antes.
Script: `packages/shared/scripts/process-images.ts`.
