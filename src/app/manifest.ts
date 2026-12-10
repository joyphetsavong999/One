import type { MetadataRoute } from "next";
import { API_URL } from "@/core/api-client";

// ດຶງຊື່ຮ້ານຈາກຕັ້ງຄ່າ (ຖ້າ api ບໍ່ພ້ອມ ຕອນ build → ໃຊ້ຄ່າ default)
export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  let shopName = "";
  try {
    // ບໍ່ຕ້ອງ login (manifest ຖືກໂຫຼດກ່ອນ login)
    const res = await fetch(`${API_URL}/shop/name`, { cache: "no-store" });
    if (res.ok) shopName = (((await res.json()) as { name?: string }).name ?? "").trim();
  } catch {
    // ບໍ່ເປັນຫຍັງ — ໃຊ້ຄ່າ default
  }
  const name = shopName || "ລະບົບຂາຍ + ສະຕັອກ ຮ້ານຂາຍເຫຼັກ";

  return {
    name,
    short_name: shopName || "ຮ້ານເຫຼັກ",
    description: "ລະບົບຈັດການການຂາຍ ແລະ ສະຕັອກສິນຄ້າ",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    lang: "lo",
    dir: "ltr",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
