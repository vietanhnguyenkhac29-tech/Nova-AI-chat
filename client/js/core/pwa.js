/* NOVA AI v3.0 — PWA Registration (GitHub Pages subpath safe) */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Ignore SW registration failure on unsupported/sandboxed contexts
    });
  });
}
