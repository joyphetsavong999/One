import type { Metadata, Viewport } from "next";
import { Noto_Sans_Lao } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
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
    <html lang="lo" className={`${notoSansLao.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
