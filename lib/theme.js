export function toggleTheme() {
  if (typeof document === "undefined") return;
  const current =
    document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("theme", next);
  } catch {
    // ignore storage errors
  }
}
