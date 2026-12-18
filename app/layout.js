import "./globals.css";
import GoatCounter from "@/components/GoatCounter";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: {
    default: "Andres Nowak",
    template: "%s — Andres Nowak",
  },
  description: "Personal website and blog of Andres Nowak.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('theme');
    var system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    var mode = saved === 'light' || saved === 'dark' ? saved : 'auto';
    var theme = mode === 'auto' ? system : mode;
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-theme-mode', mode);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.setAttribute('data-theme-mode', 'auto');
  }
})();
`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {process.env.NODE_ENV === "production" && (
          <script
            data-goatcounter="https://nkllm.goatcounter.com/count"
            async
            src="https://gc.zgo.at/count.js"
          />
        )}
      </head>
      <body className="flex min-h-screen flex-col">
        <div className="ambient-backdrop" aria-hidden="true" />

        <Navbar />

        <main className="relative z-10 mx-auto w-full max-w-[var(--shell-max)] flex-1 px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </main>

        <footer className="relative z-10 mx-auto w-full max-w-[var(--shell-max)] px-4 pb-8 pt-2 sm:px-6">
          <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]">
            <span>Andres Nowak</span>
            <a
              href="https://github.com/andresnowak"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-[var(--fg)]"
            >
              github.com/andresnowak
            </a>
          </div>
        </footer>

        {process.env.NODE_ENV === "production" && <GoatCounter />}
      </body>
    </html>
  );
}
