import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const isDark = () =>
  (document.documentElement.dataset.theme ??
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";

export function ThemeToggle() {
  const [dark, setDark] = useState(isDark);

  // Follow the system when its theme changes while the page is open.
  useEffect(() => {
    const system = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setDark(isDark());
    system.addEventListener("change", update);
    return () => system.removeEventListener("change", update);
  }, []);

  const toggle = () => {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
    setDark(!dark);
  };

  return (
    <button type="button" className="icon-button" onClick={toggle} aria-label={`Use the ${dark ? "light" : "dark"} theme`}>
      {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}
