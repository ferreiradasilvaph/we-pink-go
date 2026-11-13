# Fotos dos produtos

Cada produto tem uma pasta própria, `id-1` a `id-15`, com todas as fotos dele:

```
public/images/id-7/id-7-foto1.webp   <- foto principal (card, hero, carrinho)
public/images/id-7/id-7-foto2.webp   <- demais fotos viram a galeria da página do produto
...
```

O mapeamento pasta → produto fica em `prisma/data/catalog.ts` (campo `folder`).
O seed (`npm run db:seed`) lê a pasta, ordena as fotos (foto1, foto2, ...) e grava
`image` (a primeira) e `gallery` (todas) no banco. Para adicionar ou trocar fotos,
basta mexer na pasta e rodar o seed de novo.

## Preparar fotos novas

```
node scripts/process-images.js            # recorta a moldura, enquadra em 4:5, remove metadados
node scripts/process-images.js --dry-run  # só lista o que faria
```

Os originais ficam em `public/images-originais/` (ignorado pelo git).
