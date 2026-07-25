"use client";

import { useState } from "react";

/** ໂລໂກ້ຮ້ານຈາກ /api/logo — ບໍ່ມີໂລໂກ້ → ສະແດງ fallback (ຫຼືບໍ່ສະແດງຫຍັງ) */
export function ShopLogo({
  className,
  fallback = null,
}: {
  className?: string;
  fallback?: React.ReactNode;
}) {
  const [ok, setOk] = useState(true);
  if (!ok) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/api/logo"
      alt=""
      className={className}
      onError={() => setOk(false)}
    />
  );
}
