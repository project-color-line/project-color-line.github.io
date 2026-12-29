// Kobler nettfunksjoner som mangler i Android-visningen, til telefonen.
if (window.DekkordApp) {
  if (!navigator.wakeLock) Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { DekkordApp.awake(true); return { release: async () => DekkordApp.awake(false) }; } } });
  const m = document.querySelector('meta[name=theme-color]'), bars = () => DekkordApp.bars(m.content);
  new MutationObserver(bars).observe(m, { attributes: true }); bars();
}
