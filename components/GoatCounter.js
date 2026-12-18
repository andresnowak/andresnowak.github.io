"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef } from "react";

export default function GoatCounter() {
  const pathname = usePathname();
  const isFirstLoad = useRef(true);

  useEffect(() => {
    if (isFirstLoad.current) {
      isFirstLoad.current = false;
      return;
    }
    if (typeof window !== "undefined" && window.goatcounter?.count) {
      const normalized =
        pathname === "/" || pathname.endsWith("/") ? pathname : `${pathname}/`;
      window.goatcounter.count({ path: normalized });
    }
  }, [pathname]);

  return (
    <Script
      src="https://gc.zgo.at/count.js"
      data-goatcounter="https://nkllm.goatcounter.com/count"
      strategy="afterInteractive"
    />
  );
}
