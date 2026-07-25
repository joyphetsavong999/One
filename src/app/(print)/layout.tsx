import localFont from "next/font/local";
import { Noto_Sans_Lao_Looped, Noto_Serif_Lao } from "next/font/google";

// ຟອນທາງເລືອກຂອງເອກະສານພິມ — ໂຫຼດສະເພາະ route ພິມ ບໍ່ຖ່ວງໜ້າອື່ນ
const laoLooped = Noto_Sans_Lao_Looped({
  variable: "--font-lao-looped",
  subsets: ["lao", "latin"],
  weight: ["400", "500", "700"],
});
const laoSerif = Noto_Serif_Lao({
  variable: "--font-lao-serif",
  subsets: ["lao", "latin"],
  weight: ["400", "500", "700"],
});
// Phetsarath OT — ຝັງໄຟລ໌ໃນແອັບ (ໃຊ້ໄດ້ທຸກເຄື່ອງ ບໍ່ຕ້ອງຕິດຕັ້ງ font ໃນລະບົບ)
const phetsarath = localFont({
  src: "./fonts/PhetsarathOT.ttf",
  variable: "--font-phetsarath",
  display: "swap",
});

export default function PrintLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${laoLooped.variable} ${laoSerif.variable} ${phetsarath.variable} contents`}
    >
      {children}
    </div>
  );
}
