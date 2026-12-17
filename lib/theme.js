export function getSystemTheme() {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applySystemTheme() {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", getSystemTheme());
  document.documentElement.setAttribute("data-theme-mode", "auto");
}

export function setThemePreference(mode) {
  if (typeof document === "undefined") return;
  const resolvedMode =
    mode === "light" || mode === "dark" ? mode : "auto";
  const effective =
    resolvedMode === "auto" ? getSystemTheme() : resolvedMode;

  document.documentElement.setAttribute("data-theme", effective);
  document.documentElement.setAttribute("data-theme-mode", resolvedMode);

  try {
    if (resolvedMode === "auto") {
      localStorage.removeItem("theme");
    } else {
      localStorage.setItem("theme", resolvedMode);
    }
  } catch {
    // ignore storage errors
  }
}

export function toggleTheme() {
  if (typeof document === "undefined") return;
  const current =
    document.documentElement.getAttribute("data-theme") || getSystemTheme();
  const next = current === "dark" ? "light" : "dark";
  setThemePreference(next);
}
