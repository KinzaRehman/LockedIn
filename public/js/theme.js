(function () {
  const storageKey = 'locked-in-theme';
  const root = document.documentElement;
  let theme = 'light';

  // Read the old key too so returning users keep their saved preference.
  try {
    const saved = localStorage.getItem(storageKey) || localStorage.getItem('grain-theme');
    if (saved === 'light' || saved === 'dark') {
      theme = saved;
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
  } catch {
    // The toggle still works if browser storage is unavailable.
  }
  root.setAttribute('data-theme', theme);

  // The button is available after the shared header has been parsed.
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.querySelector('.theme-toggle');
    toggle.setAttribute('aria-checked', String(theme === 'dark'));
    toggle.addEventListener('click', () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', theme);
      toggle.setAttribute('aria-checked', String(theme === 'dark'));
      try {
        localStorage.setItem(storageKey, theme);
      } catch {
        // Keep the selected theme for this page when saving fails.
      }
    });
  });
})();
