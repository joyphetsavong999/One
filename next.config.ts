import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // ບັນທຶກ snapshot HTML ຂອງເອກະສານພິມ (ອາດໃຫຍ່ >1MB ຖ້າມີ logo/QR data URI)
    serverActions: { bodySizeLimit: "4mb" },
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
