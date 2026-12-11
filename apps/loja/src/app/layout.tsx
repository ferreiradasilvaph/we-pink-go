import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, Outfit } from "next/font/google";
import "./globals.css";
import { Header } from "@pinkgo/shared/ui/components/layout/Header";
import { Footer } from "@pinkgo/shared/ui/components/layout/Footer";
import { CartDrawer } from "@pinkgo/shared/ui/components/cart/CartDrawer";
import { PromoMarquee } from "@pinkgo/shared/ui/components/layout/PromoMarquee";
import { getCategories } from "@pinkgo/shared/catalog";
import { NewsletterForm } from "@/components/layout/NewsletterForm";
import { MetaPixel } from "@/components/tracking/MetaPixel";
import { SiteAnalytics } from "@/components/tracking/SiteAnalytics";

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

/** Fonte do menu do topo (classe font-nav). */
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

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
      className={`${bricolage.variable} ${manrope.variable} ${outfit.variable} h-full`}
    >
      <body className="min-h-full flex flex-col">
        <MetaPixel />
        <SiteAnalytics />
        <PromoMarquee />
        <Header categories={categories} storeName={storeName} />
        <main className="flex-1">{children}</main>
        <Footer categories={categories} storeName={storeName} newsletter={<NewsletterForm />} />
        <CartDrawer />
      </body>
    </html>
  );
}
