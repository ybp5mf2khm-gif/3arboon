import React, { useState, useEffect } from 'react';

export default function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(
    () => (typeof window !== 'undefined' ? window.__deferredInstallPrompt : null)
  );
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const syncPrompt = () => {
      if (window.__deferredInstallPrompt) {
        setDeferredPrompt(window.__deferredInstallPrompt);
      }
    };

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      window.__deferredInstallPrompt = e;
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.__deferredInstallPrompt = null;
    };

    syncPrompt();
    window.addEventListener('arboon-install-ready', syncPrompt);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('arboon-install-ready', syncPrompt);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled || !deferredPrompt) return null;

  const handleDirectInstall = async () => {
    const promptEvent = deferredPrompt || window.__deferredInstallPrompt;
    if (!promptEvent) return;

    promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
    window.__deferredInstallPrompt = null;
  };

  return (
    <div
      style={{
        maxWidth: 470,
        margin: '8px auto',
        padding: '10px 14px',
        borderRadius: 12,
        background: '#eef2ff',
        border: '1px solid #c7d2fe',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        direction: 'rtl'
      }}
    >
      <div style={{ fontSize: 12.5, color: '#1e293b', fontWeight: 700 }}>
        تثبيت تطبيق <strong style={{ color: '#312e81' }}>عربون</strong> على جهازك
      </div>

      <button
        type="button"
        onClick={handleDirectInstall}
        className="btn-modern-primary"
        style={{ padding: '7px 14px', fontSize: 12, whiteSpace: 'nowrap' }}
      >
        تحميل التطبيق
      </button>
    </div>
  );
}
