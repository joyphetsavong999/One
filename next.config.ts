import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // ບັນທຶກ snapshot HTML ຂອງເອກະສານພິມ (ອາດໃຫຍ່ >1MB ຖ້າມີ logo/QR data URI)
    serverActions: { bodySizeLimit: "4mb" },
  },
  // URL ເກົ່າ (ກ່ອນແບ່ງເປັນແອັບ) → URL ໃໝ່. ກົງກັນແບບ exact ເທົ່ານັ້ນ
  // (ບໍ່ກະທົບໜ້າພິມ /sales/:id/print, /quotes/:id/print). query string ຕິດໄປນຳອັດຕະໂນມັດ
  async redirects() {
    const moved: Record<string, string> = {
      "/dashboard": "/exec",
      "/reports": "/exec/reports",
      "/pos": "/retail/pos",
      "/sales": "/retail/sales",
      "/documents": "/retail/documents",
      "/quotes": "/wholesale/quotes",
      "/debtors": "/wholesale/debtors",
      "/products": "/master/products",
      "/customers": "/master/customers",
      "/settings": "/master/settings",
      "/stock": "/warehouse/stock",
      "/purchases": "/purchasing/purchases",
      "/suppliers": "/purchasing/suppliers",
      "/expenses": "/accounting/expenses",
      "/users": "/access/users",
    };
    return Object.entries(moved).map(([source, destination]) => ({
      source,
      destination,
      permanent: false,
    }));
  },
  async headers() {
    return [
      {
        // ໃຫ້ browser ກວດ SW ໃໝ່ສະເໝີ (ບໍ່ cache ໄຟລ໌ sw.js)
        source: "/sw.js",
        headers: [
          {
            key: "Content-Type",
            value: "application/javascript; charset=utf-8",
          },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
