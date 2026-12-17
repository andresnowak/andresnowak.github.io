"use client";

import { usePathname } from "next/navigation";

export default function MainShell({ children }) {
  const pathname = usePathname() || "/";
  const isStudio = pathname.startsWith("/studio");

  return (
    <main
      className={`relative z-10 mx-auto w-full flex-1 px-4 py-4 sm:px-6 sm:py-5 ${
        isStudio ? "max-w-[1360px]" : "max-w-[1100px]"
      }`}
    >
      {children}
    </main>
  );
}
