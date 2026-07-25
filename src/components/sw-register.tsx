"use client";

import { useEffect } from "react";

/** ລົງທະບຽນ Service Worker — ສະເພາະ production (ໃນ dev ຫຼີກ cache ກວນ) */
export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
      return;
    const onLoad = () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // ບໍ່ເປັນຫຍັງ — ແອັບຍັງໃຊ້ໄດ້ປົກກະຕິ ຖ້າ SW ລົງບໍ່ໄດ້
        });
    };
    window.addEventListener("load", onLoad);
    return () => window.removeEventListener("load", onLoad);
  }, []);

  return null;
}
