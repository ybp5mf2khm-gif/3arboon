import React from 'react';

export default function SubscriptionBanner({ provider = {}, onUpgradeClick }) {
  const planLabel = provider.plan_type || 'تجريبية / مجانية';
  const parsedExpiry = provider.plan_expires_at ? new Date(provider.plan_expires_at) : null;
  const expiresAt = parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null;
  const now = new Date();
  const isExpired = expiresAt ? now > expiresAt : false;
  const daysLeft = expiresAt
    ? Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
    : null;
  const remainingProgress = daysLeft === null ? 0 : Math.min(100, (daysLeft / 30) * 100);
  const formattedExpiry = expiresAt
    ? new Intl.DateTimeFormat('ar-MA', { year: 'numeric', month: 'long', day: 'numeric' }).format(expiresAt)
    : null;

  const plans = [
    {
      plan: 'basic',
      name: 'الباقة الأساسية',
      price: '130',
      note: 'شهرياً — الشهر الأول مجاني',
      description: 'كل الأدوات الأساسية لاستقبال الحجوزات وإدارة مشروعك.',
      features: [
        { included: true, text: 'صفحة حجز خاصة بالمتجر + رمز QR' },
        { included: true, text: 'استقبال الحجوزات وتأكيد العربون بلا حدود' },
        { included: true, text: 'إدارة الخدمات وأوقات العمل' },
        { included: true, text: 'تذكير يدوي مجاني عبر واتساب' },
        { included: true, text: 'أخصائي واحد في فريق العمل' },
        { included: false, text: 'الإضافات الاختيارية وساعات التخفيض (Happy Hour)' },
        { included: false, text: 'التقارير الذكية واستعادة الزبائن بالذكاء الاصطناعي' },
        { included: false, text: 'تذكير واتساب تلقائي' }
      ],
      action: 'اشترك في الأساسية',
      className: 'subscription-plan--basic'
    },
    {
      plan: 'pro',
      name: 'باقة Pro',
      price: '199',
      note: 'شهرياً',
      description: 'أدوات متقدمة لتنمية مشروعك وزيادة أرباحك.',
      features: [
        { included: true, text: 'جميع مزايا الباقة الأساسية' },
        { included: true, text: 'فريق عمل غير محدود + بوابة مستقلة لكل أخصائي (PIN)' },
        { included: true, text: 'الإضافات الاختيارية وساعات التخفيض (Happy Hour)' },
        { included: true, text: 'استخراج قائمة الأسعار من صورة بالذكاء الاصطناعي' },
        { included: true, text: 'التقارير الذكية واستعادة الزبائن المنقطعين' },
        { included: true, text: 'حتى 200 تذكير تلقائي شهرياً عبر واتساب' },
        { included: true, text: 'أولوية الظهور المميز للزبائن في مدينتك' }
      ],
      action: 'الترقية إلى Pro',
      className: 'subscription-plan--pro'
    }
  ];

  return (
    <section className="subscription-panel" aria-labelledby="subscription-heading" dir="rtl">
      <header className="subscription-panel__header">
        <div>
          <span className="subscription-eyebrow">خطط مرنة لمشروعك</span>
          <h3 id="subscription-heading">اختر الباقة المناسبة</h3>
        </div>
      </header>

      <div className="subscription-status-card" aria-label="حالة الاشتراك الحالية">
        <div className="subscription-status-card__top">
          <div>
            <span className="subscription-status-card__label">خطتك الحالية</span>
            <strong className="subscription-status-card__plan">{planLabel}</strong>
          </div>
          <span className={`subscription-status-card__state${isExpired ? ' is-expired' : ''}`}>
            {isExpired ? 'منتهية' : 'نشطة'}
          </span>
        </div>
        <div className="subscription-status-card__details">
          <span>{daysLeft === null ? 'لا يوجد تاريخ انتهاء مسجل' : (isExpired ? 'انتهت صلاحية الاشتراك' : `${daysLeft} يوم متبقٍ`)}</span>
          {formattedExpiry && <span>تاريخ الانتهاء: {formattedExpiry}</span>}
        </div>
        {daysLeft !== null && (
          <div
            className="subscription-status-card__progress"
            role="progressbar"
            aria-label="الأيام المتبقية من دورة 30 يوماً"
            aria-valuemin="0"
            aria-valuemax="30"
            aria-valuenow={Math.min(daysLeft, 30)}
          >
            <span style={{ width: `${remainingProgress}%` }} />
          </div>
        )}
      </div>

      <div className="subscription-plan-grid">
        {plans.map((item) => (
          <article className={`subscription-plan ${item.className}`} key={item.plan}>
            <div className="subscription-plan__heading">
              <h4>{item.name}</h4>
              {item.plan === 'pro' && (
                <span className="subscription-plan__badge">الأكثر طلباً لزيادة الأرباح</span>
              )}
            </div>
            <div className="subscription-plan__price">
              <strong>{item.price}</strong>
              <span>درهم</span>
            </div>
            <p className="subscription-plan__note">{item.note}</p>
            <p className="subscription-plan__description">{item.description}</p>
            <ul>
              {item.features.map((feature) => (
                <li className={feature.included ? 'is-included' : 'is-excluded'} key={feature.text}>
                  <span aria-hidden="true">{feature.included ? '✓' : '✕'}</span>
                  {feature.text}
                </li>
              ))}
            </ul>
            {onUpgradeClick && (
              <button
                type="button"
                className={item.plan === 'pro' ? 'btn-modern-primary' : 'btn-modern-secondary'}
                onClick={() => onUpgradeClick(item.plan)}
              >
                {item.action}
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
