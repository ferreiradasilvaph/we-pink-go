import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope } from "next/font/google";
import "./globals.css";
import { Header } from "@pinkgo/shared/ui/components/layout/Header";
import { Footer } from "@pinkgo/shared/ui/components/layout/Footer";
import { CartDrawer } from "@pinkgo/shared/ui/components/cart/CartDrawer";
import { PromoMarquee } from "@pinkgo/shared/ui/components/layout/PromoMarquee";
import { getCategories } from "@pinkgo/shared/catalog";
import { NewsletterForm } from "@/components/layout/NewsletterForm";
import { AppProvider } from "@pinkgo/shared/ui/lib/app-context";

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

// Loja (checkout, pedido, admin): sempre no servidor; pedidos e pagamentos vêm do banco a cada requisição.
export const dynamic = "force-dynamic";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME ?? "PinkGo";

export const metadata: Metadata = {
  title: {
    default: "Seu Mundo Rosa",
    template: `%s | ${storeName}`,
  },
  description:
    "Perfumaria, body splash, body cream, bath & body e hair com até 50% off e 6x sem juros. Entre no mundo rosa.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const categories = getCategories();

  return (
    <html
      lang="pt-BR"
      data-scroll-behavior="smooth"
      className={`${bricolage.variable} ${manrope.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <AppProvider app="loja">
          <PromoMarquee />
          <Header categories={categories} storeName={storeName} />
          <main className="flex-1">{children}</main>
          <Footer categories={categories} storeName={storeName} newsletter={<NewsletterForm />} />
          <CartDrawer />
        </AppProvider>
      </body>
    </html>
  );
}
