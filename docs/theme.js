// Shares the page's light or dark theme with the 3D scenes.
export const isDark = () => document.documentElement.dataset.theme === "dark";
export function onTheme(apply) {
  apply(isDark());
  document.addEventListener("themechange", () => apply(isDark()));
}
