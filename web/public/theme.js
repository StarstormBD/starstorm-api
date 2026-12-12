// Runs before the first paint, so a saved theme doesn't flash. Without one, the system's theme is used.
try {
  const theme = localStorage.getItem("theme");
  if (theme) document.documentElement.dataset.theme = theme;
} catch {}
