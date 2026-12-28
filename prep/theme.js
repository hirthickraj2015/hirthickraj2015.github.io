// Applied before first paint so a chosen theme never flashes.
try {
  const theme = JSON.parse(localStorage.getItem('prep.theme'));
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch { /* follow the system */ }
