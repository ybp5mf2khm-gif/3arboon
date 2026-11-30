import React, { useState, useEffect } from 'react';

export default function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else if (isIos) {
      setShowIosGuide(!showIosGuide);
    }
  };

  return (
    <div
      style={{
        maxWidth: 470,
        margin: '10px auto',
        padding: '11px 14px',
        borderRadius: 14,
        background: 'linear-gradient(135deg, #eef2ff 0%, #f8faff 100%)',
        border: '1px solid #c7d2fe',
        fontFamily: "'Cairo', sans-serif",
        direction: 'rtl'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ fontSize: 12, color: '#1e293b', lineHeight: 1.5 }}>
          <strong style={{ display: 'block', color: '#312e81', fontSize: 13 }}>
            ثبّت تطبيق «عربون» على هاتفك
          </strong>
          وصول أسرع لإدارة الحجوزات والتذاكر بملء الشاشة
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            onClick={handleInstallClick}
            className="btn-modern-primary"
            style={{ padding: '7px 12px', fontSize: 11.5, whiteSpace: 'nowrap' }}
          >
            تثبيت الآن
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            style={{
              background: 'none',
              border: 'none',
              color: '#64748b',
              fontSize: 16,
              fontWeight: 800,
              cursor: 'pointer',
              padding: '2px 6px'
            }}
          >
            ×
          </button>
        </div>
      </div>

      {showIosGuide && isIos && (
        <div
          style={{
            marginTop: 10,
            padding: '9px 11px',
            background: '#ffffff',
            borderRadius: 10,
            border: '1px solid #c7d2fe',
            fontSize: 11.5,
            color: '#334155',
            lineHeight: 1.6
          }}
        >
          للتثبيت على آيفون: اضغط على أيقونة <strong>المشاركة (Share ⬆)</strong> في أسفل متصفح Safari، ثم اختر <strong>«إضافة إلى الشاشة الرئيسية» (Add to Home Screen)</strong>.
        </div>
      )}
    </div>
  );
}
