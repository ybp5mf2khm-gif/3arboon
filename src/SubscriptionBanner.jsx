import React from 'react';

export default function SubscriptionBanner({ provider = {}, onUpgradeClick }) {
  const plan = String(provider.plan_type || 'trial').toLowerCase();
  const expiresAt = provider.plan_expires_at ? new Date(provider.plan_expires_at) : null;
  const now = new Date();
  const isExpired = expiresAt ? now > expiresAt : false;
  const daysLeft = expiresAt
    ? Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
    : null;
  const isPremiumActive = plan === 'premium' && !isExpired;

  const plans = [
    {
      name: 'الأساسية',
      price: '130',
      note: 'شهرياً • الشهر الأول مجاني',
      description: 'كل الأدوات الأساسية لاستقبال الحجوزات وإدارة مشروعك.',
      features: ['صفحة حجز وإدارة مواعيد', 'إشعارات عبر البريد الإلكتروني', 'تذكير يدوي مجاني عبر واتساب'],
      className: 'subscription-plan--basic'
    },
    {
      name: 'Pro',
      price: '199',
      note: 'شهرياً',
      description: 'كل مزايا الأساسية مع تذكيرات واتساب التلقائية.',
      features: ['جميع مزايا الباقة الأساسية', 'حتى 200 تذكير تلقائي شهرياً', 'إحصاءات وميزات استعادة الزبائن'],
      className: 'subscription-plan--pro'
    }
  ];

  return (
    <section className="subscription-panel" aria-labelledby="subscription-heading">
      <header className="subscription-panel__header">
        <div>
          <span className="subscription-eyebrow">{isPremiumActive ? 'اشتراكك الحالي' : 'خطط مرنة لمشروعك'}</span>
          <h3 id="subscription-heading">
            {isPremiumActive ? 'باقة Pro نشطة' : 'اختر الباقة المناسبة'}
          </h3>
          {daysLeft !== null && !isExpired && (
            <p className="subscription-panel__status">{daysLeft} يوم متبقٍ في اشتراكك</p>
          )}
          {isExpired && <p className="subscription-panel__status">انتهت صلاحية الاشتراك</p>}
        </div>
      </header>

      <div className="subscription-plan-grid">
        {plans.map((item) => (
          <article className={`subscription-plan ${item.className}`} key={item.name}>
            <div className="subscription-plan__heading">
              <h4>{item.name}</h4>
              {item.name === 'Pro' && <span className="subscription-plan__badge">الأكثر مزايا</span>}
            </div>
            <div className="subscription-plan__price">
              <strong>{item.price}</strong>
              <span>درهم</span>
            </div>
            <p className="subscription-plan__note">{item.note}</p>
            <p className="subscription-plan__description">{item.description}</p>
            <ul>
              {item.features.map((feature) => <li key={feature}>{feature}</li>)}
            </ul>
            {!isPremiumActive && onUpgradeClick && (
              <button type="button" className="btn-modern-secondary" onClick={onUpgradeClick}>
                عرض تفاصيل الباقة
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
