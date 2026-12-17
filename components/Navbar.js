"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { applySystemTheme, setThemePreference } from "@/lib/theme";

const NAV_ITEMS = [
  { href: "/", label: "about", keyNum: "1" },
  { href: "/blog", label: "blog", keyNum: "2" },
  ...(process.env.NODE_ENV === "development"
    ? [{ href: "/studio", label: "studio", keyNum: "3" }]
    : []),
];

export default function Navbar() {
  const pathname = usePathname() || "/";
  const isStudio = pathname.startsWith("/studio");
  const containerWidth = isStudio ? "max-w-[1360px]" : "max-w-[1100px]";

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    function onSystemChange() {
      try {
        if (!localStorage.getItem("theme")) {
          applySystemTheme();
        }
      } catch {
        applySystemTheme();
      }
    }
    mq.addEventListener("change", onSystemChange);
    return () => mq.removeEventListener("change", onSystemChange);
  }, []);

  function isActive(href) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <header className="sticky top-0 z-40 px-4 pt-3 sm:px-6">
      <nav
        aria-label="Primary"
        className={`nav-shell mx-auto flex ${containerWidth} items-center justify-between gap-3 px-3.5 py-2`}
      >
        <div className="flex items-center gap-3">
          <div
            className="hidden items-center gap-1.5 sm:flex"
            aria-hidden="true"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]/85" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]/85" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]/85" />
          </div>
          <Link
            href="/"
            className="flex items-center gap-2 text-xs font-medium text-[var(--fg)] transition-opacity hover:opacity-85"
          >
            <span className="relative h-5 w-5 overflow-hidden rounded-md border border-[var(--border)]">
              <Image
                src="/avatar.png"
                alt="NK logo"
                fill
                sizes="20px"
                className="object-cover"
                priority
              />
            </span>
            <span>andresnowak</span>
          </Link>
        </div>

        <ul className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-0.5">
          {NAV_ITEMS.map(({ href, label, keyNum }) => {
            const active = isActive(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs transition-all ${
                    active
                      ? "bg-[var(--bg-elevated)] font-medium text-[var(--fg)] shadow-xs ring-1 ring-[var(--border-strong)]"
                      : "text-[var(--muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? "bg-[var(--accent)]" : "bg-[var(--muted)]/40"
                    }`}
                  />
                  <span>{label}</span>
                  <span className="hidden text-[0.65rem] opacity-45 sm:inline">
                    ⌘{keyNum}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-2">
          {process.env.NODE_ENV === "development" && (
            <span className="hidden rounded-md border border-[var(--border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[0.68rem] text-[var(--accent)] md:inline">
              local
            </span>
          )}
          <div
            role="group"
            aria-label="Color theme"
            className="flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--bg)]/60 p-0.5"
          >
            <button
              type="button"
              onClick={() => setThemePreference("auto")}
              title="Follow system theme (auto)"
              aria-label="Auto system theme"
              className="theme-btn-auto rounded-full px-2 py-1 text-[0.68rem] leading-none text-[var(--muted)] transition-colors hover:text-[var(--fg)]"
            >
              auto
            </button>
            <button
              type="button"
              onClick={() => setThemePreference("light")}
              title="Light mode"
              aria-label="Light mode"
              className="theme-btn-light flex h-6 w-6 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:text-[var(--fg)]"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2" />
                <path d="M12 20v2" />
                <path d="m4.93 4.93 1.41 1.41" />
                <path d="m17.66 17.66 1.41 1.41" />
                <path d="M2 12h2" />
                <path d="M20 12h2" />
                <path d="m6.34 17.66-1.41 1.41" />
                <path d="m19.07 4.93-1.41 1.41" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setThemePreference("dark")}
              title="Dark mode"
              aria-label="Dark mode"
              className="theme-btn-dark flex h-6 w-6 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:text-[var(--fg)]"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            </button>
          </div>
        </div>
      </nav>
    </header>
  );
}
