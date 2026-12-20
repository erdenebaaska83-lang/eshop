import type { Metadata } from "next";
import { Geist, Geist_Mono, Literata } from "next/font/google";
import { STORE_NAME } from "@/lib/config";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

// Mongolian UI: every face needs Cyrillic (incl. Ө, Ү from cyrillic-ext).
// Literata replaces the repo's Newsreader, which has no Cyrillic.
const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "cyrillic", "cyrillic-ext"] });
const serif = Literata({
  variable: "--font-serif",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: STORE_NAME, template: `%s · ${STORE_NAME}` },
  description: "Өдөр тутмын амьдралд зориулан сонгосон тавилга, гэрэлтүүлэг, керамик, нэхмэл, сүлжмэл. Улаанбаатарт хүргэнэ, QPay-ээр төлнө.",
  applicationName: STORE_NAME,
  openGraph: { type: "website", siteName: STORE_NAME, locale: "mn_MN" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="mn" className={`${sans.variable} ${mono.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-center" />
      </body>
    </html>
  );
}
