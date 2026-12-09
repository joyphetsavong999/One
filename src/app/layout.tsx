import type { Metadata, Viewport } from "next";
import { Noto_Sans_Lao, Noto_Sans_Thai } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SwRegister } from "@/components/shell/sw-register";
import { ThemeProvider } from "@/components/shell/theme-provider";
import { I18nProvider } from "@/core/i18n/client";
import { getLang } from "@/core/i18n/server";
import "./globals.css";

const notoSansLao = Noto_Sans_Lao({
  variable: "--font-noto-sans-lao",
  subsets: ["lao", "latin"],
  weight: ["400", "500", "600", "700"],
});

// ພາສາໄທ: ໃຊ້ຟອນຕະກູນດຽວກັນ (Noto) ໃຫ້ໜ້າຕາກົງກັບພາສາລາວ. ບໍ່ preload — ໂຫຼດເມື່ອມີໜັງສືໄທໃນໜ້າເທົ່ານັ້ນ
const notoSansThai = Noto_Sans_Thai({
  variable: "--font-noto-sans-thai",
  subsets: ["thai"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});

export const metadata: Metadata = {
  title: "ລະບົບຂາຍ + ສະຕັອກ ຮ້ານຂາຍເຫຼັກ",
  description: "ລະບົບຈັດການການຂາຍ ແລະ ສະຕັອກສິນຄ້າ ສຳລັບຮ້ານຂາຍເຫຼັກ",
  manifest: "/manifest.webmanifest",
  applicationName: "ຮ້ານເຫຼັກ",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-icon-180.png",
  },
  // ຮອງຮັບ "ເພີ່ມລົງໜ້າຈໍຫຼັກ" ໃນ iOS ໃຫ້ເປີດແບບເຕັມຈໍຄືແອັບ
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ຮ້ານເຫຼັກ",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2563eb",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getLang();
  return (
    // suppressHydrationWarning: next-themes ໃສ່ class ໃສ່ <html> ກ່ອນ React hydrate
    <html
      lang={lang}
      className={`${notoSansLao.variable} ${notoSansThai.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans">
        <ThemeProvider>
          <I18nProvider lang={lang}>
            {children}
            <SwRegister />
            <Toaster position="top-center" richColors />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
