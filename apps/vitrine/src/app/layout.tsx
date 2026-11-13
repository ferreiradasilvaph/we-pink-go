import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope } from "next/font/google";
import "./globals.css";
import { getCategories } from "@pinkgo/shared/catalog";
import { Header } from "@pinkgo/shared/ui/components/layout/Header";
import { Footer } from "@pinkgo/shared/ui/components/layout/Footer";
import { CartDrawer } from "@pinkgo/shared/ui/components/cart/CartDrawer";
import { PromoMarquee } from "@pinkgo/shared/ui/components/layout/PromoMarquee";
import { AppProvider } from "@pinkgo/shared/ui/lib/app-context";
import { NewsletterFormFetch } from "@/components/NewsletterFormFetch";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const storeName = process.env.NEXT_PUBLIC_STORE_NAME ?? "PinkGo";

export const metadata: Metadata = {
  title: {
    default: "Seu Mundo Rosa",
    template: `%s | ${storeName}`,
  },
  description:
    "Perfumaria, body splash, body cream, bath & body e hair com até 50% off e 6x sem juros. Entre no mundo rosa.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3004"),
};

// Vitrine 100% estática: o catálogo vem de @pinkgo/shared no build; estoque/preço reais
// são conferidos no navegador via /api/catalogo/disponibilidade (loja).
export default function RootLayout({ children }: LayoutProps<"/">) {
  const categories = getCategories();

  return (
    <html
      lang="pt-BR"
      data-scroll-behavior="smooth"
      className={`${bricolage.variable} ${manrope.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <AppProvider app="vitrine">
          <PromoMarquee />
          <Header categories={categories} storeName={storeName} />
          <main className="flex-1">{children}</main>
          <Footer categories={categories} storeName={storeName} newsletter={<NewsletterFormFetch />} />
          <CartDrawer />
        </AppProvider>
      </body>
    </html>
  );
}
