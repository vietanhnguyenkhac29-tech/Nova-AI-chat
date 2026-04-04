/* ════════════════════════════════════════
   NOVA AI — pwa.js
   Handles: SW registration, install prompt, update banner,
            iOS detection, standalone helpers
   ════════════════════════════════════════ */

(function () {
  'use strict';

  /* ─────────── CONFIG ─────────── */
  const SW_PATH   = '/mobile/sw.js';
  const SW_SCOPE  = '/';

  /* ─────────── UTILS ─────────── */
  const isIOS = () =>
    /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

  const isInStandaloneMode = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isMobile = () =>
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  /* ─────────── TOAST HELPER (reuse NOVA's own toast) ─────────── */
  function showToast(msg, duration = 3000) {
    /* Try to use the app's built-in toast if available */
    if (typeof window.__novaToast === 'function') {
      window.__novaToast(msg, duration);
      return;
    }
    const el = document.getElementById('toast');
    const txt = document.getElementById('toast-msg');
    if (!el || !txt) return;
    txt.textContent = msg;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), duration);
  }

  /* ─────────── SERVICE WORKER REGISTRATION ─────────── */
  async function registerSW() {
    if (!('serviceWorker' in navigator)) {
      console.warn('[PWA] Service Workers not supported');
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register(SW_PATH, {
        scope: SW_SCOPE,
        updateViaCache: 'none', /* Always check for new SW */
      });

      console.log('[PWA] Service Worker registered ✓', registration.scope);

      /* ── Check for updates on every page load ── */
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        console.log('[PWA] New Service Worker installing…');

        newWorker.addEventListener('statechange', () => {
          if (
            newWorker.state === 'installed' &&
            navigator.serviceWorker.controller
          ) {
            console.log('[PWA] Update available!');
            showUpdateBanner(registration);
          }
        });
      });

      /* ── Detect controller change → page reload after update ── */
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });

      /* ── Expose version query ── */
      window.__novaSwVersion = () =>
        new Promise((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = (e) => resolve(e.data.version);
          navigator.serviceWorker.controller?.postMessage(
            { type: 'GET_VERSION' },
            [channel.port2]
          );
        });

    } catch (err) {
      console.error('[PWA] Service Worker registration failed:', err);
    }
  }

  /* ─────────── UPDATE BANNER ─────────── */
  function showUpdateBanner(registration) {
    /* Remove any existing banner */
    document.getElementById('pwa-update-banner')?.remove();

    const banner = document.createElement('div');
    banner.id = 'pwa-update-banner';
    banner.innerHTML = `
      <div style="
        position: fixed;
        bottom: 80px;
        left: 50%;
        transform: translateX(-50%);
        background: var(--accent, #7c6aff);
        color: #fff;
        padding: 12px 20px;
        border-radius: 40px;
        display: flex;
        align-items: center;
        gap: 12px;
        font-family: 'DM Sans', sans-serif;
        font-size: 14px;
        font-weight: 500;
        box-shadow: 0 4px 24px rgba(124,106,255,.4);
        z-index: 99999;
        white-space: nowrap;
        animation: pwaSlideUp .3s ease;
      ">
        ✨ New version available
        <button id="pwa-update-btn" style="
          background: rgba(255,255,255,.25);
          border: none;
          color: #fff;
          padding: 5px 14px;
          border-radius: 20px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 600;
        ">Reload</button>
        <button id="pwa-update-dismiss" style="
          background: none;
          border: none;
          color: rgba(255,255,255,.7);
          cursor: pointer;
          font-size: 18px;
          line-height: 1;
          padding: 0 2px;
        ">✕</button>
      </div>
    `;

    document.body.appendChild(banner);

    document.getElementById('pwa-update-btn')?.addEventListener('click', () => {
      registration.waiting?.postMessage({ type: 'SKIP_WAITING' });
      banner.remove();
    });

    document.getElementById('pwa-update-dismiss')?.addEventListener('click', () => {
      banner.remove();
    });
  }

  /* ─────────── INSTALL PROMPT ─────────── */
  let deferredPrompt = null;
  let installBannerShown = false;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    console.log('[PWA] Install prompt captured');

    /* Show banner after a short delay (don't interrupt immediately) */
    if (!installBannerShown && !isInStandaloneMode()) {
      setTimeout(() => showInstallBanner(), 4000);
    }
  });

  function showInstallBanner() {
    if (installBannerShown) return;
    installBannerShown = true;

    /* Check if user dismissed before */
    if (localStorage.getItem('nova_pwa_dismissed') === 'true') return;

    document.getElementById('pwa-install-banner')?.remove();

    const banner = document.createElement('div');
    banner.id = 'pwa-install-banner';
    banner.innerHTML = `
      <div style="
        position: fixed;
        bottom: 80px;
        left: 16px;
        right: 16px;
        background: var(--surface2, #1a1a2e);
        border: 1px solid var(--border, rgba(255,255,255,.08));
        border-radius: 16px;
        padding: 16px;
        display: flex;
        align-items: center;
        gap: 14px;
        font-family: 'DM Sans', sans-serif;
        box-shadow: 0 8px 32px rgba(0,0,0,.4);
        z-index: 99999;
        animation: pwaSlideUp .3s ease;
      ">
        <div style="
          width: 48px; height: 48px;
          background: var(--accent, #7c6aff);
          border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0;
        ">
          <svg viewBox="0 0 40 40" fill="none" width="28" height="28">
            <rect x="4" y="10" width="22" height="10" rx="5" fill="#fff"/>
            <rect x="14" y="22" width="22" height="10" rx="5" fill="#fff" opacity="0.65"/>
          </svg>
        </div>
        <div style="flex:1; min-width:0;">
          <div style="font-size:14px; font-weight:600; color:var(--text1,#fff); margin-bottom:2px;">
            Add NOVA to Home Screen
          </div>
          <div style="font-size:12px; color:var(--text3,rgba(255,255,255,.5));">
            Get the full app experience
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-shrink:0;">
          <button id="pwa-install-dismiss" style="
            background: var(--surface3, rgba(255,255,255,.07));
            border: none;
            color: var(--text2, rgba(255,255,255,.7));
            padding: 8px 12px;
            border-radius: 10px;
            cursor: pointer;
            font-size: 13px;
          ">Later</button>
          <button id="pwa-install-btn" style="
            background: var(--accent, #7c6aff);
            border: none;
            color: #fff;
            padding: 8px 16px;
            border-radius: 10px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
          ">Install</button>
        </div>
      </div>
    `;

    document.body.appendChild(banner);

    document.getElementById('pwa-install-btn')?.addEventListener('click', async () => {
      banner.remove();
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log('[PWA] Install outcome:', outcome);
      deferredPrompt = null;
      if (outcome === 'accepted') {
        showToast('🎉 NOVA installed successfully!');
        localStorage.removeItem('nova_pwa_dismissed');
      }
    });

    document.getElementById('pwa-install-dismiss')?.addEventListener('click', () => {
      banner.remove();
      localStorage.setItem('nova_pwa_dismissed', 'true');
    });
  }

  /* ─────────── iOS INSTALL HINT ─────────── */
  function showIOSHint() {
    if (!isIOS() || isInStandaloneMode()) return;
    if (localStorage.getItem('nova_ios_hint_shown') === 'true') return;

    localStorage.setItem('nova_ios_hint_shown', 'true');

    setTimeout(() => {
      const hint = document.createElement('div');
      hint.id = 'pwa-ios-hint';
      hint.innerHTML = `
        <div style="
          position: fixed;
          bottom: 80px;
          left: 16px;
          right: 16px;
          background: var(--surface2, #1a1a2e);
          border: 1px solid var(--border, rgba(255,255,255,.08));
          border-radius: 16px;
          padding: 16px;
          font-family: 'DM Sans', sans-serif;
          box-shadow: 0 8px 32px rgba(0,0,0,.4);
          z-index: 99999;
          animation: pwaSlideUp .3s ease;
        ">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span style="font-size:14px; font-weight:600; color:var(--text1,#fff);">
              📲 Add to Home Screen
            </span>
            <button id="pwa-ios-close" style="
              background:none; border:none;
              color:var(--text3,rgba(255,255,255,.5));
              font-size:18px; cursor:pointer; padding:0;
            ">✕</button>
          </div>
          <div style="font-size:13px; color:var(--text2,rgba(255,255,255,.7)); line-height:1.6;">
            Tap <strong style="color:var(--accent,#7c6aff);">Share</strong>
            <span style="font-size:16px;">⬆</span> then choose
            <strong style="color:var(--accent,#7c6aff);">"Add to Home Screen"</strong>
            to install NOVA as an app.
          </div>
        </div>
      `;

      document.body.appendChild(hint);

      document.getElementById('pwa-ios-close')?.addEventListener('click', () => {
        hint.remove();
      });

      setTimeout(() => hint.remove(), 10000);
    }, 5000);
  }

  /* ─────────── STANDALONE HELPERS ─────────── */
  function applyStandaloneStyles() {
    if (!isInStandaloneMode()) return;

    document.documentElement.classList.add('pwa-standalone');

    /* Add safe-area padding for notched devices */
    const style = document.createElement('style');
    style.textContent = `
      .pwa-standalone #app {
        padding-top: env(safe-area-inset-top, 0px);
        padding-bottom: env(safe-area-inset-bottom, 0px);
      }
      .pwa-standalone #main-content {
        padding-bottom: calc(68px + env(safe-area-inset-bottom, 0px));
      }
    `;
    document.head.appendChild(style);

    console.log('[PWA] Running in standalone mode');
  }

  /* ─────────── GLOBAL CSS ANIMATION ─────────── */
  function injectAnimations() {
    const style = document.createElement('style');
    style.textContent = `
      @keyframes pwaSlideUp {
        from { opacity: 0; transform: translateY(16px); }
        to   { opacity: 1; transform: translateY(0); }
      }
    `;
    document.head.appendChild(style);
  }

  /* ─────────── NETWORK STATUS ─────────── */
  function initNetworkStatus() {
    window.addEventListener('offline', () => {
      showToast('📡 You are offline — NOVA may be limited');
    });
    window.addEventListener('online', () => {
      showToast('✅ Back online');
    });
  }

  /* ─────────── INIT ─────────── */
  function init() {
    injectAnimations();
    applyStandaloneStyles();
    initNetworkStatus();

    /* Register SW after page load to avoid competing with critical resources */
    if (document.readyState === 'loading') {
      window.addEventListener('load', registerSW);
    } else {
      registerSW();
    }

    /* iOS install hint */
    window.addEventListener('load', showIOSHint);

    /* Expose install trigger for Settings page */
    window.__novaPwaInstall = () => {
      if (deferredPrompt) {
        showInstallBanner();
      } else if (isIOS()) {
        showIOSHint();
      } else {
        showToast('NOVA is already installed or not installable on this browser');
      }
    };
  }

  init();

})();