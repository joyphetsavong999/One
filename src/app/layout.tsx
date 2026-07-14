import type { Metadata, Viewport } from "next";
import { Noto_Sans_Lao } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const notoSansLao = Noto_Sans_Lao({
  variable: "--font-noto-sans-lao",
  subsets: ["lao", "latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "ລະບົບຂາຍ + ສະຕັອກ ຮ້ານຂາຍເຫຼັກ",
  description: "ລະບົບຈັດການການຂາຍ ແລະ ສະຕັອກສິນຄ້າ ສຳລັບຮ້ານຂາຍເຫຼັກ",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: next-themes ໃສ່ class ໃສ່ <html> ກ່ອນ React hydrate
    <html
      lang="lo"
      className={`${notoSansLao.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans">
        <ThemeProvider>
          {children}
          <Toaster position="top-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
