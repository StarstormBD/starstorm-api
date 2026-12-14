import { Moon, Sun } from "lucide-react";
import { useState } from "react";

// Night service (midnight enamel) unless day service was chosen: the app is shown on projectors.
const isDark = () => document.documentElement.dataset.theme !== "light";

export function ThemeToggle() {
  const [dark, setDark] = useState(isDark);

  const toggle = () => {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
    setDark(!dark);
  };

  return (
    <button
      type="button"
      className="icon-button"
      onClick={toggle}
      aria-label={dark ? "Use day service: the light theme" : "Use night service: the dark theme"}
      title={dark ? "Day service" : "Night service"}
    >
      {dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}
