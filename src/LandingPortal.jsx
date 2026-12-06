import React from 'react';
import ArboonLogo from './ArboonLogo.jsx';

export default function LandingPortal({
  lang = 'ar',
  onLanguageChange,
  providersCount = 0,
  onSelectClientExplore,
  onSelectClientBookings,
  onSelectOwnerRegister,
  onSelectOwnerDashboard
}) {
  const isRtl = lang === 'ar';

  return (
    <div
      style={{
        direction: isRtl ? 'rtl' : 'ltr',
        padding: '14px 14px 28px',
        maxWidth: 490,
        margin: '10px auto',
        fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif"
      }}
    >
      <div className="card-modern" style={{ overflow: 'hidden' }}>
        {/* ترويسة البوابة الرئيسية */}
        <div
          style={{
            position: 'relative',
            overflow: 'hidden',
            background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)',
            color: '#ffffff',
            padding: '20px 20px 26px',
            textAlign: 'center'
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -45,
              left: -45,
              width: 160,
              height: 160,
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(255,255,255,0.16) 0%, transparent 70%)',
              pointerEvents: 'none'
            }}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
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
                fontWeight: 700
              }}
            >
              <span className="live-dot-wrap">
                <span className="live-dot-ring" />
                <span className="live-dot-core" />
              </span>
              <span>المغرب • حجز موثوق</span>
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

          <h1 style={{ margin: '0 0 6px', fontSize: 19, fontWeight: 900, lineHeight: 1.4 }}>
            اختر مسارك للمتابعة
          </h1>
          <p style={{ margin: '0 auto', fontSize: 12.5, color: '#e0e7ff', maxWidth: 340, lineHeight: 1.6 }}>
            بوابة موحدة تفصل بوضوح بين تجربة الزبون الباحث عن موعد وبين أدوات أصحاب المشاريع.
          </p>
        </div>

        {/* المساران المنفصلان */}
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* المسار 1: فضاء الزبون */}
          <div
            className="card-modern card-modern-hover"
            style={{
              padding: 18,
              border: '1.5px solid #a7f3d0',
              background: '#f8faff'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span
                style={{
                  background: '#ecfdf5',
                  color: '#065f46',
                  border: '1px solid #a7f3d0',
                  padding: '3px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 800
                }}
              >
                فضاء الزبائن
              </span>
              {providersCount > 0 && (
                <span style={{ fontSize: 11, color: '#059669', fontWeight: 800 }}>
                  {providersCount} مشروع معتمد
                </span>
              )}
            </div>

            <h2 style={{ margin: '0 0 6px', fontSize: 17.5, fontWeight: 900, color: '#0f172a' }}>
              أنا زبون — أريد حجز موعد
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#475569', lineHeight: 1.6 }}>
              تصفح الصالونات والمشاريع المعتمدة، احجز توقيتك المناسب، واحصل على تذكرة QR رقمية فورية.
            </p>

            {/* خطوات الزبون الثلاث */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 6,
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: '8px 10px',
                marginBottom: 14,
                fontSize: 11,
                fontWeight: 700,
                color: '#334155'
              }}
            >
              <span>1. اختر المحل</span>
              <span style={{ color: '#10b981' }}>←</span>
              <span>2. أكّد بالعربون</span>
              <span style={{ color: '#10b981' }}>←</span>
              <span>3. استلم تذكرتك</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                onClick={onSelectClientExplore}
                className="btn-modern-accent"
                style={{ width: '100%', padding: 13, fontSize: 14 }}
              >
                تصفح المحلات واحجز موعداً
              </button>
              <button
                type="button"
                onClick={onSelectClientBookings}
                className="btn-modern-secondary"
                style={{ width: '100%', padding: 10, fontSize: 12.5 }}
              >
                لدي حجز مسبق — تتبع مواعيدي وتذاكري
              </button>
            </div>
          </div>
          {/* المسار 2: فضاء أصحاب المشاريع */}
          <div
            className="card-modern card-modern-hover"
            style={{
              padding: 18,
              border: '1.5px solid #c7d2fe',
              background: '#f8faff'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span
                style={{
                  background: '#eef2ff',
                  color: '#312e81',
                  border: '1px solid #c7d2fe',
                  padding: '3px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 800
                }}
              >
                فضاء الأعمال والطاقم
              </span>
              <span style={{ fontSize: 11, color: '#4f46e5', fontWeight: 800 }}>
                إعداد في 60 ثانية
              </span>
            </div>

            <h2 style={{ margin: '0 0 6px', fontSize: 17.5, fontWeight: 900, color: '#0f172a' }}>
              أنا صاحب مشروع أو أخصائي
            </h2>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#475569', lineHeight: 1.6 }}>
              أنشئ صفحة حجز احترافية لمشروعك، نظّم مواعيد فريقك، وتجنب الحجوزات الوهمية بفضل نظام العربون.
            </p>

            {/* خطوات صاحب المشروع الثلاث */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 6,
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: '8px 10px',
                marginBottom: 14,
                fontSize: 11,
                fontWeight: 700,
                color: '#334155'
              }}
            >
              <span>1. سجّل مشروعك</span>
              <span style={{ color: '#4f46e5' }}>←</span>
              <span>2. شارك رابطك</span>
              <span style={{ color: '#4f46e5' }}>←</span>
              <span>3. أدر حجوزاتك</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                onClick={onSelectOwnerRegister}
                className="btn-modern-primary"
                style={{ width: '100%', padding: 13, fontSize: 14 }}
              >
                إنشاء صفحة حجز لمشروعي مجاناً
              </button>
              <button
                type="button"
                onClick={onSelectOwnerDashboard}
                className="btn-modern-secondary"
                style={{ width: '100%', padding: 10, fontSize: 12.5 }}
              >
                لدي حساب — دخول لوحة التحكم أو الطاقم
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
