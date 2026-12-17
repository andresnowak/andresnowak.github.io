export function getSystemTheme() {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applySystemTheme() {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", getSystemTheme());
}

export function toggleTheme() {
  if (typeof document === "undefined") return;
  const current =
    document.documentElement.getAttribute("data-theme") || getSystemTheme();
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);

  try {
    // If toggling back to the OS theme, clear override so automatic tracking resumes
    if (next === getSystemTheme()) {
      localStorage.removeItem("theme");
    } else {
      localStorage.setItem("theme", next);
    }
  } catch {
    // ignore storage errors
  }
}
