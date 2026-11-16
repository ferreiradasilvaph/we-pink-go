# Fotos sem moldura e com metadados neutros

**Pedido (2026-11-16):** um script que remova as molduras ("frames") e camufle os metadados de
todas as imagens do site, sem exceção (produtos, destaques, galeria).

## Situação encontrada

- Todas as fotos do site vivem em `apps/vitrine/public/images/id-<n>/` (71 arquivos WebP).
  Hero, DuoBanner, cards e galeria usam esses mesmos arquivos; não há outra fonte de imagem.
- Já existia `apps/loja/scripts/process-images.js`, que recortava o fundo branco sobrando,
  reenquadrava em 4:5 **com margem de 7%** e gravava WebP sem metadado algum. Ele apontava para
  `public/images` da loja, pasta que não existe mais desde o split do monorepo.
- Os arquivos atuais têm exatamente essa margem de ~76 px em volta do produto: é a "moldura".
- Os originais (antes do primeiro processamento) estão em `images-originais/` na raiz (ignorado).

## Decisões

- **Moldura = margem branca em volta do produto.** Margem padrão passa a ser `0`: o produto
  encosta nas bordas do eixo limitante. O canvas continua 4:5 porque cards, hero e galeria usam
  `aspect-[4/5]` + `object-cover`; sem o canvas o produto seria cortado na tela.
- **Metadados camuflados = nenhum metadado de origem + EXIF neutro da loja.** O sharp descarta
  EXIF/XMP/IPTC/ICC do original; o script grava um EXIF mínimo (Software, Artist, Copyright,
  ImageDescription, DateTime fixa) para o arquivo parecer gerado pela própria PinkGo, e zera as
  datas do arquivo. Não se inventa câmera/modelo: só identificação genérica da loja.
- **Fonte dos pixels é `images-originais/`** quando existe, para não reencodar lossy em cima de
  lossy a cada execução. Se não existir, processa in-place e cria o backup antes.
- Script vai para `packages/shared/scripts/process-images.ts` (ao lado do manifesto, rodado com
  `tsx`), com `npm run images:process` na raiz. O antigo em `apps/loja/scripts` é removido.

## Fora do escopo

- Anéis/sombras feitos em CSS (`ring-8 ring-white` no hero, `rounded` + `shadow`) não são
  imagem; permanecem.
