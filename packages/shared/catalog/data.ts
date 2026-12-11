// Catálogo da PinkGo: um produto por pasta em /public/images/id-<n>/. As colônias da Perfumaria
// cadastradas depois ficam em ./data-perfumaria.ts e entram no fim da lista.
// Preços em centavos. As fotos de cada produto são lidas da pasta `folder` no seed.

import { perfumariaProducts } from "./data-perfumaria";
import { bodySplashProducts } from "./data-body-splash";
import { bathBodyProducts } from "./data-bath-body";
import { hairProducts } from "./data-hair";
import { bodyCreamProducts } from "./data-body-cream";
import { skincareProducts } from "./data-skincare";
import { makeProducts } from "./data-make";
import { theCreamProducts } from "./data-the-cream";
import { kitsProducts } from "./data-kits";
import { rollOnProducts } from "./data-roll-on";

export type SeedCategory = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  sortOrder: number;
};

export type SeedProduct = {
  slug: string;
  folder: string; // pasta em /public/images
  name: string;
  tagline: string;
  description: string;
  notes?: string;
  howToUse?: string;
  volume: string;
  priceCents: number;
  compareAtPriceCents?: number;
  category: string;
  badge?: string;
  gender?: "feminino" | "masculino" | "unissex" | "kids";
  featured?: boolean;
  stock?: number;
};

export const categories: SeedCategory[] = [
  {
    slug: "perfumaria",
    name: "Perfumaria",
    tagline: "Colônias de 100ml que entram na sala antes de você",
    description:
      "Quatro fragrâncias, quatro personalidades. Do branco luminoso de Heaven ao dourado quente de Eternal Cherish, cada frasco é um statement que fica na pele por horas.",
    sortOrder: 1,
  },
  {
    slug: "body-splash",
    name: "Body Splash",
    tagline: "Frescor leve para borrifar sem moderação",
    description:
      "A porta de entrada para o mundo rosa. Brumas de 200ml com as essências mais pedidas da casa, para reaplicar quantas vezes o dia pedir.",
    sortOrder: 2,
  },
  {
    slug: "body-cream",
    name: "Body Cream",
    tagline: "Hidrata, perfuma e fica",
    description:
      "Loções corporais com nano vitamina E e óleos vegetais. Toque seco em segundos, perfume que combina com a colônia e pele macia até o próximo banho.",
    sortOrder: 3,
  },
  {
    slug: "bath-body",
    name: "Bath & Body",
    tagline: "Espuma, manteiga e sabonete: o banho vira ritual",
    description:
      "Texturas que você sente antes de cheirar. Espuma de chantilly, manteiga corporal densa e sabonete em barra sedoso para transformar cinco minutos de chuveiro em autocuidado.",
    sortOrder: 4,
  },
  {
    slug: "hair",
    name: "Hair",
    tagline: "Cabelo impecável sem passar pelo chuveiro",
    description:
      "My Hair é a linha que salva o dia: shampoo a seco com efeito limpo imediato, cheiro delicioso e zero resíduo branco.",
    sortOrder: 5,
  },
  {
    slug: "skincare",
    name: "Skincare",
    tagline: "Rotina de pele sem complicação",
    description:
      "Limpeza, tratamento, hidratação e proteção solar: tudo o que a pele do rosto precisa, em passos simples para fazer todo dia.",
    sortOrder: 6,
  },
  {
    slug: "make",
    name: "Make",
    tagline: "Cor, brilho e cheirinho bom",
    description:
      "Gloss, lip oil, delineador e base para montar a make do dia a dia ou da noite, com fórmulas que cuidam enquanto embelezam.",
    sortOrder: 7,
  },
  {
    slug: "the-cream",
    name: "The Cream",
    tagline: "A loção corporal premium da casa",
    description:
      "Hidratação profunda, toque macio e perfume delicado. The Cream é o cuidado corporal para quem quer o melhor para a pele.",
    sortOrder: 8,
  },
  {
    slug: "kits",
    name: "Kits",
    tagline: "A linha completa em um presente só",
    description:
      "Kits com os produtos de uma mesma fragrância para usar em camadas e fazer o perfume durar o dia todo. Prontos para presentear.",
    sortOrder: 9,
  },
  {
    slug: "roll-on",
    name: "Roll-on",
    tagline: "Proteção 72h com o perfume que você ama",
    description:
      "Desodorantes antitranspirantes MyProtection: 72 horas de proteção, hidratação e a fragrância das linhas mais queridas.",
    sortOrder: 10,
  },
];

const COLONIA_USO =
  "Borrife a 15 cm da pele em pescoço, pulsos e atrás das orelhas. Para fixar ainda mais, aplique sobre a pele hidratada com um body cream da mesma família olfativa.";
const SPLASH_USO =
  "Agite, borrife por todo o corpo após o banho e reaplique ao longo do dia. Funciona também na roupa e no cabelo, a uma boa distância.";
const CREAM_USO =
  "Aplique uma quantidade generosa sobre a pele limpa e seca, massageando em movimentos circulares até absorver. Use diariamente, de preferência após o banho.";

const baseProducts: SeedProduct[] = [
  // ------------------------------------------------------------------ PERFUMARIA
  {
    slug: "heaven-desodorante-colonia",
    folder: "id-5",
    name: "Heaven Desodorante Colônia",
    tagline: "O branco mais luminoso da Extraordinary Collection",
    description:
      "Heaven é aquela fragrância que parece luz. Abre fresca e cítrica, floresce em um buquê branco de jasmim e lírio e assenta em almíscar macio com madeira clara. O frasco translúcido com tampa de cristal e a caixa branca em relevo completam o clima: limpo, elegante, inesquecível. É o perfume de quem chega sem alarde e deixa todo mundo perguntando o que é.",
    notes:
      "Saída: bergamota, pera gelada e pimenta rosa. Corpo: jasmim sambac, lírio-do-vale e peônia. Fundo: almíscar branco, âmbar claro e madeira de cashmere.",
    howToUse: COLONIA_USO,
    volume: "100ml",
    priceCents: 18990,
    compareAtPriceCents: 25990,
    category: "perfumaria",
    badge: "best seller",
    gender: "feminino",
    featured: true,
  },
  {
    slug: "eternal-cherish-desodorante-colonia",
    folder: "id-13",
    name: "Eternal Cherish Desodorante Colônia",
    tagline: "Um abraço dourado que dura o dia inteiro",
    description:
      "Eternal Cherish é ternura em forma de perfume. A baunilha quente encontra flor de laranjeira e um toque de caramelo, tudo envolvido por âmbar e sândalo. O frasco âmbar fosco com tampa facetada já entrega o clima: aconchegante, luxuoso, daqueles que a gente guarda para os dias que merecem ser lembrados. Fixação alta, rastro doce e sofisticado.",
    notes:
      "Saída: tangerina, flor de laranjeira e pêssego. Corpo: baunilha bourbon, caramelo e íris. Fundo: âmbar, sândalo e benjoim.",
    howToUse: COLONIA_USO,
    volume: "100ml",
    priceCents: 18990,
    compareAtPriceCents: 25990,
    category: "perfumaria",
    badge: "queridinho",
    gender: "feminino",
    featured: true,
  },
  {
    slug: "perfect-pear-desodorante-colonia",
    folder: "id-8",
    name: "Perfect Pear Desodorante Colônia",
    tagline: "Pera suculenta, frasco verde e um fundo de madeiras",
    description:
      "Perfect Pear é a fragrância frutal que cresceu. A pera madura abre doce e crocante, mas o que segura o perfume é o coração de frésia e o fundo de madeiras claras com um fio de musgo. O frasco verde-oliva fosco com tampa de cristal é peça de penteadeira. Perfeito para quem gosta de frutal, mas quer fugir do óbvio.",
    notes:
      "Saída: pera williams, bergamota e cassis. Corpo: frésia, lírio e folha de violeta. Fundo: cedro, musgo de carvalho e almíscar.",
    howToUse: COLONIA_USO,
    volume: "100ml",
    priceCents: 17990,
    compareAtPriceCents: 24990,
    category: "perfumaria",
    badge: "novidade",
    gender: "unissex",
    featured: true,
  },
  {
    slug: "cassera-desodorante-colonia",
    folder: "id-11",
    name: "Cassera Desodorante Colônia",
    tagline: "Pêssego, âmbar e um brasão de elegância",
    description:
      "Cassera é sofisticação que não precisa se explicar. O frasco pêssego fosco e a caixa com brasão prateado anunciam um chipre frutal moderno: pêssego aveludado e cassis no topo, rosa e jasmim no coração e um fundo quente de âmbar, patchouli e almíscar. Fica lindo na pele quente e dura a noite toda.",
    notes:
      "Saída: pêssego, cassis e bergamota. Corpo: rosa damascena, jasmim e íris. Fundo: âmbar, patchouli suave e almíscar.",
    howToUse: COLONIA_USO,
    volume: "100ml",
    priceCents: 16990,
    compareAtPriceCents: 23990,
    category: "perfumaria",
    gender: "feminino",
  },

  // ------------------------------------------------------------------ BODY SPLASH
  {
    slug: "body-splash-crave-lovely",
    folder: "id-2",
    name: "Body Splash Crave Lovely",
    tagline: "Desejo na sua forma mais delicada",
    description:
      "Crave Lovely é doçura com atitude. A bruma abre com framboesa e pera, passa por um coração de peônia e flor de algodão e termina em baunilha cremosa com almíscar. O frasco rosa com veios dourados é tão bonito que vai morar fora da gaveta. Leve, refrescante e viciante.",
    notes:
      "Saída: framboesa, pera e bergamota. Corpo: peônia, flor de algodão e lichia. Fundo: baunilha, almíscar e âmbar claro.",
    howToUse: SPLASH_USO,
    volume: "200ml",
    priceCents: 2990,
    compareAtPriceCents: 5990,
    category: "body-splash",
    badge: "queridinho",
    gender: "feminino",
    featured: true,
  },
  {
    slug: "body-splash-vf-onyx",
    folder: "id-6",
    name: "Body Splash VF Onyx",
    tagline: "O poder do bem-estar mais intenso",
    description:
      "VF Onyx é a versão noturna da linha Virginia Fonseca. Frasco preto, renda na caixa e uma fragrância oriental de verdade: ameixa e pimenta rosa na abertura, rosa negra e jasmim no coração, e baunilha com patchouli e oud suave no fundo. Para quem gosta de marcar presença.",
    notes:
      "Saída: ameixa, pimenta rosa e bergamota. Corpo: rosa negra, jasmim e tuberosa. Fundo: baunilha, patchouli, oud suave e almíscar.",
    howToUse: SPLASH_USO,
    volume: "200ml",
    priceCents: 2990,
    compareAtPriceCents: 5990,
    category: "body-splash",
    badge: "intenso",
    gender: "feminino",
    featured: true,
  },
  {
    slug: "body-splash-vf-bloom",
    folder: "id-7",
    name: "Body Splash VF Bloom",
    tagline: "A beleza sutil de um bem-estar",
    description:
      "VF Bloom é um jardim pela manhã. Branco, prateado e florido, com pera e folhas verdes na abertura, um coração de peônia, magnólia e lírio e um fundo de almíscar limpo. É o body splash que combina com lençol limpo, café na janela e domingo sem pressa.",
    notes:
      "Saída: pera, folhas verdes e bergamota. Corpo: peônia, magnólia e lírio-do-vale. Fundo: almíscar branco, cedro e âmbar claro.",
    howToUse: SPLASH_USO,
    volume: "200ml",
    priceCents: 2990,
    compareAtPriceCents: 5990,
    category: "body-splash",
    gender: "feminino",
  },
  {
    slug: "body-splash-ruby-rhodolite",
    folder: "id-12",
    name: "Body Splash Ruby Rhodolite",
    tagline: "A sua autenticidade merece ser sentida",
    description:
      "Ruby Rhodolite tem cor de pedra preciosa e cheiro de festa. A bruma magenta abre com frutas vermelhas e romã, revela um coração de rosa e peônia e assenta em âmbar com baunilha. Vibrante sem ser enjoativa, é a escolha para o dia em que você quer ser notada antes de falar.",
    notes:
      "Saída: romã, framboesa e laranja sanguínea. Corpo: rosa, peônia e magnólia. Fundo: âmbar, baunilha e almíscar.",
    howToUse: SPLASH_USO,
    volume: "200ml",
    priceCents: 2990,
    compareAtPriceCents: 5990,
    category: "body-splash",
    gender: "feminino",
    featured: true,
  },

  // ------------------------------------------------------------------ BODY CREAM
  {
    slug: "body-cream-heaven-blue",
    folder: "id-9",
    name: "Body Cream Heaven Blue",
    tagline: "Hidratação essencial com a assinatura Heaven",
    description:
      "A loção corporal da família Heaven na versão Blue: bergamota fresca, pimenta rosa e baunilha em uma textura leve que seca rápido e deixa a pele macia e perfumada. Com nano vitamina E, ácido hialurônico, óleo de amêndoas, cedro e eucalipto. O tubo azul-celeste é lindo demais para ficar escondido no banheiro.",
    notes:
      "Extratos de bergamota, pimenta rosa e baunilha. Nano vitamina E, ácido hialurônico, óleo de amêndoas, óleo de cedro e óleo de eucalipto. Dermatologicamente testado.",
    howToUse: CREAM_USO,
    volume: "200ml",
    priceCents: 4990,
    compareAtPriceCents: 7990,
    category: "body-cream",
    gender: "unissex",
    featured: true,
  },
  {
    slug: "body-cream-celebrate-life",
    folder: "id-3",
    name: "Body Cream Celebrate Life",
    tagline: "Maçã, pimenta rosa e rosa rubra para comemorar o dia",
    description:
      "Celebrate Life é a loção que anima o pós-banho. Extratos de maçã, pimenta rosa e rosa rubra em uma fórmula com óleo de amêndoas, jasmim, rosa mosqueta e nano vitamina E. Hidrata profundamente, perfuma por horas e vem em um tubo metálico rosa que brilha na prateleira.",
    notes:
      "Extratos de maçã, pimenta rosa e rosa rubra. Óleos de amêndoas, jasmim e rosa mosqueta. Nano vitamina E. Textura cremosa de absorção rápida.",
    howToUse: CREAM_USO,
    volume: "200ml",
    priceCents: 4990,
    compareAtPriceCents: 7990,
    category: "body-cream",
    gender: "feminino",
  },
  {
    slug: "body-cream-one-touch-silk",
    folder: "id-14",
    name: "Body Cream One Touch Silk",
    tagline: "Baunilha, morango e rosa com toque de seda",
    description:
      "One Touch Silk é o body cream mais gostoso de aplicar: desliza como seda, some em segundos e deixa um véu de baunilha com morango e rosa. Enriquecido com nano vitamina E, óleo de framboesa e ácido hialurônico, para pele que fica macia de verdade. Forma dupla perfeita com o Clean Bar da mesma linha.",
    notes:
      "Extratos de baunilha, morango e rosa. Nano vitamina E, óleo de framboesa e ácido hialurônico. Hidratação essencial de 24h.",
    howToUse: CREAM_USO,
    volume: "200ml",
    priceCents: 4990,
    compareAtPriceCents: 7990,
    category: "body-cream",
    gender: "feminino",
  },

  // ------------------------------------------------------------------ BATH & BODY
  {
    slug: "shower-dream-vanilla-hope",
    folder: "id-10",
    name: "Shower Dream Vanilla Hope",
    tagline: "Espuma de banho chantilly que hidrata e perfuma",
    description:
      "Shower Dream é o banho de espuma que você merecia desde criança. A válvula libera um chantilly denso de baunilha com um toque verde e fresco, que limpa sem ressecar e deixa a pele perfumada por horas. Vanilla Hope vem em azul-turquesa com pombas douradas: paz em forma de espuma.",
    notes:
      "Baunilha, flor de laranjeira e almíscar. Com glicerina vegetal, óleo de coco e pantenol. Livre de sulfatos agressivos.",
    howToUse:
      "Agite bem, aplique a espuma diretamente na pele úmida ou na esponja, massageie e enxágue. Use também para barbear ou depilar: a espuma protege a pele.",
    volume: "150ml | 120g",
    priceCents: 4490,
    compareAtPriceCents: 6990,
    category: "bath-body",
    badge: "novidade",
    gender: "unissex",
  },
  {
    slug: "body-butter-fatal-black-for-her",
    folder: "id-15",
    name: "Body Butter Fatal Black For Her",
    tagline: "Manteiga corporal densa com a fragrância mais intensa da casa",
    description:
      "Fatal Black For Her em forma de manteiga: 250g de textura rica, com manteiga de karité, cacau e murumuru, para pele muito seca ou para quem quer hidratação de salão em casa. A fragrância é oriental, com frutas negras, baunilha e patchouli. O pote roxo brilhante é quase uma joia.",
    notes:
      "Manteigas de karité, cacau e murumuru. Óleo de amêndoas e nano vitamina E. Fragrância: ameixa negra, rosa, baunilha e patchouli.",
    howToUse:
      "Com a pele limpa e levemente úmida, aplique uma quantidade pequena e massageie até absorver. Ideal para cotovelos, joelhos, pés e pernas. Use à noite para acordar com a pele renovada.",
    volume: "250g",
    priceCents: 5990,
    compareAtPriceCents: 8990,
    category: "bath-body",
    badge: "intenso",
    gender: "feminino",
  },
  {
    slug: "clean-bar-one-touch-silk",
    folder: "id-4",
    name: "Clean Bar One Touch Silk",
    tagline: "Sabonete em barra sedoso, vem em dupla",
    description:
      "Clean Bar é o sabonete em barra que a gente esqueceu que podia ser bom. Duas barras de 90g com o coração gravado, espuma cremosa e a fragrância One Touch Silk de baunilha, morango e rosa. Limpa sem repuxar, deixa a pele perfumada e a caixa pink com janela vira presente na hora.",
    notes:
      "Base vegetal com glicerina, manteiga de karité e óleo de coco. Fragrância One Touch Silk. Sem parabenos.",
    howToUse:
      "Esfregue nas mãos ou na esponja até formar espuma, aplique no corpo e enxágue. Guarde em saboneteira seca para durar mais.",
    volume: "2 x 90g",
    priceCents: 3490,
    compareAtPriceCents: 4990,
    category: "bath-body",
    badge: "novidade",
    gender: "unissex",
  },

  // ------------------------------------------------------------------ HAIR
  {
    slug: "my-hair-spray-shampoo-a-seco",
    folder: "id-1",
    name: "My Hair Spray Shampoo a Seco",
    tagline: "Efeito limpo sem enxágue e revitalização imediata",
    description:
      "My Hair Spray é o segredo para cabelo impecável em qualquer momento. Absorve a oleosidade da raiz, devolve volume, deixa um cheiro delicioso e não deixa resíduo branco. Com D-pantenol, queratina, ativo antioleosidade e proteção UV, é a lata rosa que vive na bolsa de quem não tem tempo para lavar o cabelo todo dia.",
    notes:
      "D-pantenol, queratina hidrolisada, ativo antioleosidade e filtro UV. Fragrância floral frutal suave. Livre de talco.",
    howToUse:
      "Agite bem. Com o cabelo seco, borrife a 20 cm da raiz, espere 1 minuto e massageie ou escove para distribuir. Reaplique se precisar.",
    volume: "150ml | 90g",
    priceCents: 3990,
    compareAtPriceCents: 5990,
    category: "hair",
    badge: "salva-dia",
    gender: "unissex",
    featured: true,
  },
];

export const products: SeedProduct[] = [...baseProducts, ...perfumariaProducts, ...bodySplashProducts, ...bathBodyProducts, ...hairProducts, ...bodyCreamProducts, ...skincareProducts, ...makeProducts, ...theCreamProducts, ...kitsProducts, ...rollOnProducts];
