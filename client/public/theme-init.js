(function () {
  let theme = null;
  try {
    theme = localStorage.getItem('droply-theme');
  } catch {
    // Storage can be blocked. Fall back to the system setting.
  }
  const dark =
    theme === 'dark' ||
    (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
})();
