import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { PromoMarquee } from "@/components/layout/PromoMarquee";
import { getCategories } from "@/lib/catalog";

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

// Loja sempre renderizada no servidor: preços, estoque e pedidos vêm do banco a cada requisição.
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
  const categories = await getCategories();

  return (
    <html
      lang="pt-BR"
      data-scroll-behavior="smooth"
      className={`${bricolage.variable} ${manrope.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <PromoMarquee />
        <Header categories={categories} storeName={storeName} />
        <main className="flex-1">{children}</main>
        <Footer categories={categories} storeName={storeName} />
        <CartDrawer />
      </body>
    </html>
  );
}
