import React from 'react';
import ArboonLogo from './ArboonLogo.jsx';

export default function LandingPortal({
  lang = 'ar',
  onLanguageChange,
  providersCount = 0,
  onSelectClient,
  onSelectOwner
}) {
  const isRtl = lang === 'ar';

  return (
    <div
      style={{
        direction: isRtl ? 'rtl' : 'ltr',
        padding: '16px 14px 32px',
        maxWidth: 460,
        margin: '12px auto',
        fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif"
      }}
    >
      <div className="card-modern" style={{ overflow: 'hidden' }}>
        {/* ترويسة نظيفة وهادئة */}
        <div
          style={{
            position: 'relative',
            overflow: 'hidden',
            background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 65%, #6366f1 100%)',
            color: '#ffffff',
            padding: '22px 20px 26px',
            textAlign: 'center'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(255, 255, 255, 0.14)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                padding: '4px 11px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                color: '#ffffff'
              }}
            >
              <span className="live-dot-wrap">
                <span className="live-dot-ring" />
                <span className="live-dot-core" />
              </span>
              <span>منصة الحجز الذكي بالمغرب</span>
            </span>

            <select
              value={lang}
              onChange={(e) => onLanguageChange && onLanguageChange(e.target.value)}
              aria-label="Language"
              className="notranslate"
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.35)',
                background: 'rgba(255,255,255,0.16)',
                color: '#ffffff',
                fontSize: 11.5,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: 'inherit'
              }}
            >
              <option value="ar" style={{ color: '#0f172a' }}>العربية</option>
              <option value="fr" style={{ color: '#0f172a' }}>Français</option>
              <option value="en" style={{ color: '#0f172a' }}>English</option>
            </select>
          </div>

          <div style={{ marginBottom: 10 }}>
            <ArboonLogo variant="light" />
          </div>

          <p style={{ margin: '0 auto', fontSize: 13.5, color: '#e0e7ff', maxWidth: 330, lineHeight: 1.65, fontWeight: 600 }}>
            احجز موعدك بثقة لدى المحلات المعتمدة، أو نظّم حجوزات مشروعك في مكان واحد.
          </p>
        </div>

        {/* مساران فقط — زر واحد لكل مسار */}
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* بطاقة الزبون */}
          <div
            className="card-modern-hover"
            style={{
              padding: 18,
              borderRadius: 18,
              border: '1.5px solid rgba(16, 185, 129, 0.35)',
              background: 'linear-gradient(145deg, rgba(16, 185, 129, 0.06) 0%, rgba(15, 23, 42, 0.02) 100%)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                للزبائن
              </h2>
              {providersCount > 0 && (
                <span style={{ fontSize: 11, fontWeight: 800, color: '#10b981' }}>
                  +{providersCount} مشروع متاح
                </span>
              )}
            </div>

            <p style={{ margin: '0 0 14px', fontSize: 12.5, lineHeight: 1.6, opacity: 0.85 }}>
              تصفح العروض والصالونات المعتمدة، احجز توقيتك، أو ادخل لحسابك لمتابعة تذاكرك.
            </p>

            <button
              type="button"
              onClick={onSelectClient}
              className="btn-modern-accent"
              style={{ width: '100%', padding: 13.5, fontSize: 14.5 }}
            >
              حجز موعد
            </button>
          </div>

          {/* بطاقة صاحب المحل */}
          <div
            className="card-modern-hover"
            style={{
              padding: 18,
              borderRadius: 18,
              border: '1.5px solid rgba(99, 102, 241, 0.35)',
              background: 'linear-gradient(145deg, rgba(79, 70, 229, 0.07) 0%, rgba(15, 23, 42, 0.02) 100%)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>
                لأصحاب المشاريع والطاقم
              </h2>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#818cf8' }}>
                الشهر الأول مجاني
              </span>
            </div>

            <p style={{ margin: '0 0 14px', fontSize: 12.5, lineHeight: 1.6, opacity: 0.85 }}>
              أنشئ صفحة حجز احترافية لمشروعك أو سجل الدخول لإدارة مواعيدك وفريق عملك.
            </p>

            <button
              type="button"
              onClick={onSelectOwner}
              className="btn-modern-primary"
              style={{ width: '100%', padding: 13.5, fontSize: 14.5 }}
            >
              إنشاء صفحة أو إدارة مشروعي
            </button>
          </div>

          {/* شريط مزايا مختصر وعصري في الأسفل */}
          <div
            style={{
              marginTop: 4,
              paddingTop: 12,
              borderTop: '1px solid rgba(148, 163, 184, 0.2)',
              display: 'flex',
              justifyContent: 'space-around',
              alignItems: 'center',
              fontSize: 11,
              fontWeight: 700,
              opacity: 0.75,
              textAlign: 'center'
            }}
          >
            <span>حجز فوري 24/7</span>
            <span>•</span>
            <span>تأكيد بالعربون</span>
            <span>•</span>
            <span>تذكرة QR رقمية</span>
          </div>

          <section
            aria-label="باقات عربون"
            style={{
              marginTop: 16,
              display: 'grid',
              gap: 10
            }}
          >
            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #a7f3d0', background: '#ecfdf5' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ color: '#065f46', fontSize: 14 }}>الباقة الأساسية</strong>
                <strong style={{ color: '#047857', fontSize: 14 }}>130 درهم / شهر</strong>
              </div>
              <div style={{ color: '#047857', fontSize: 11.5, fontWeight: 800, marginTop: 3 }}>الشهر الأول مجاني للتجربة</div>
              <p style={{ margin: '8px 0 0', color: '#334155', fontSize: 11.5, lineHeight: 1.8 }}>
                صفحة حجز كاملة، إدارة المواعيد، إشعارات البريد الإلكتروني، وتذكير مجاني عبر واتساب بضغطة زر من هاتفك.
              </p>
            </div>

            <div style={{ padding: 14, borderRadius: 14, border: '1px solid #c7d2fe', background: '#eef2ff' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ color: '#312e81', fontSize: 14 }}>باقة Pro الاختيارية</strong>
                <strong style={{ color: '#4f46e5', fontSize: 14 }}>199 درهم / شهر</strong>
              </div>
              <p style={{ margin: '7px 0 0', color: '#334155', fontSize: 11.5, lineHeight: 1.8 }}>
                تذكير تلقائي عبر WhatsApp API حتى 200 رسالة شهرياً، مع خيار شحن رصيد رسائل إضافي.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
