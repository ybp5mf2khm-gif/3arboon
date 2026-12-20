import React, { useEffect, useState } from 'react';

export default function SubscriptionBanner({ provider = {}, onUpgradeClick }) {
  const [noShowsPerWeek, setNoShowsPerWeek] = useState(3);
  const [avgServicePrice, setAvgServicePrice] = useState(100);
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [selectedPlan, setSelectedPlan] = useState(null);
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
  const currentPlan = String(provider.plan_type || '').toLowerCase();
  const isCurrentPro = ['pro', 'premium'].includes(currentPlan) && !isExpired;
  const savedAmount = noShowsPerWeek * avgServicePrice * 4;

  useEffect(() => {
    if (!selectedPlan) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedPlan(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPlan]);

  const getPlanAmount = (plan) => billingCycle === 'annual'
    ? (plan === 'basic' ? 1248 : 1908)
    : (plan === 'basic' ? 130 : 199);

  const plans = [
    {
      plan: 'basic',
      name: 'الباقة الأساسية',
      monthlyPrice: 130,
      annualPrice: 104,
      annualTotal: 1248,
      note: 'الشهر الأول مجاني',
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
      monthlyPrice: 199,
      annualPrice: 159,
      annualTotal: 1908,
      note: 'تذكيرات تلقائية عبر واتساب',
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

  const whatsappMessage = selectedPlan
    ? `مرحباً، أرسل وصل الدفع لتفعيل باقة ${selectedPlan.name} لمتجر ${provider.business_name || 'متجري'}، باشتراك ${billingCycle === 'annual' ? 'سنوي' : 'شهري'}.`
    : '';
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  return (
    <section className="subscription-panel" aria-labelledby="subscription-heading" dir="rtl">
      <style>{`
        .subscription-extra-card {
          padding: 16px;
          margin: 0 0 16px;
          border: 1px solid var(--border);
          border-radius: 22px;
          background: var(--surface-soft);
          color: var(--text);
        }
        .subscription-extra-card h4 { margin: 0 0 12px; color: var(--text); font-size: 14px; }
        .subscription-calculator__row { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; margin-top: 12px; }
        .subscription-calculator__row label { color: var(--text); font-size: 12px; font-weight: 700; }
        .subscription-calculator__row output { color: var(--accent); font-weight: 900; }
        .subscription-calculator__row input { grid-column: 1 / -1; width: 100%; accent-color: var(--accent); }
        .subscription-calculator__result { margin: 14px 0 0; color: var(--text); font-size: 13px; font-weight: 700; line-height: 1.8; }
        .subscription-billing { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 0 0 16px; }
        .subscription-billing button {
          border: 1px solid var(--border); border-radius: 999px; padding: 9px 15px;
          background: var(--surface); color: var(--text); font: inherit; font-size: 12px; font-weight: 800; cursor: pointer;
        }
        .subscription-billing button[aria-pressed="true"] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--accent); }
        .subscription-panel .subscription-plan button:disabled { opacity: .7; cursor: not-allowed; }
        .subscription-guarantee { margin: 16px 0; padding: 13px 16px; border: 1px solid color-mix(in srgb, #16a34a 35%, var(--border)); border-radius: 18px; background: color-mix(in srgb, #16a34a 8%, var(--surface)); color: var(--text); font-size: 12px; font-weight: 700; line-height: 1.7; }
        .subscription-faq { display: grid; gap: 8px; }
        .subscription-faq details { padding: 11px 14px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface-soft); color: var(--text); }
        .subscription-faq summary { cursor: pointer; font-size: 12px; font-weight: 800; }
        .subscription-faq p { margin: 8px 0 0; color: var(--muted); font-size: 12px; line-height: 1.7; }
        .subscription-payment-overlay { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: rgb(0 0 0 / 65%); }
        .subscription-payment-modal { width: min(100%, 460px); max-height: 90vh; overflow-y: auto; padding: 20px; border: 1px solid var(--border); border-radius: 24px; background: var(--surface); color: var(--text); box-shadow: 0 24px 70px rgb(0 0 0 / 30%); }
        .subscription-payment-modal__header { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
        .subscription-payment-modal h4 { margin: 0; font-size: 17px; }
        .subscription-payment-modal__close { width: 36px; height: 36px; border: 1px solid var(--border); border-radius: 50%; background: var(--surface-soft); color: var(--text); font-size: 20px; cursor: pointer; }
        .subscription-payment-modal p { color: var(--muted); font-size: 13px; line-height: 1.7; }
        .subscription-payment-modal__amount { color: var(--text) !important; font-size: 15px !important; font-weight: 800; }
        .subscription-payment-modal__bank { padding: 12px; border: 1px dashed var(--border); border-radius: 16px; background: var(--surface-soft); color: var(--text); font-size: 12px; line-height: 1.8; }
        .subscription-payment-modal__whatsapp { display: block; width: 100%; margin-top: 14px; border: 0; border-radius: 999px; padding: 12px 16px; background: #16a34a; color: #fff; text-align: center; text-decoration: none; font: inherit; font-size: 12px; font-weight: 900; cursor: pointer; }
        @media (max-width: 520px) { .subscription-billing { align-items: stretch; } .subscription-billing button { width: 100%; } }
      `}</style>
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

      <div className="subscription-extra-card subscription-calculator">
        <h4>كم توفر لك عربون شهرياً؟</h4>
        <div className="subscription-calculator__row">
          <label htmlFor="subscription-no-shows">عدد المواعيد الملغاة أو المتغيب عنها أسبوعياً</label>
          <output htmlFor="subscription-no-shows">{noShowsPerWeek}</output>
          <input
            id="subscription-no-shows"
            type="range"
            min="1"
            max="15"
            step="1"
            value={noShowsPerWeek}
            onChange={(event) => setNoShowsPerWeek(Number(event.target.value))}
          />
        </div>
        <div className="subscription-calculator__row">
          <label htmlFor="subscription-service-price">متوسط سعر الخدمة (درهم)</label>
          <output htmlFor="subscription-service-price">{avgServicePrice}</output>
          <input
            id="subscription-service-price"
            type="range"
            min="50"
            max="500"
            step="10"
            value={avgServicePrice}
            onChange={(event) => setAvgServicePrice(Number(event.target.value))}
          />
        </div>
        <p className="subscription-calculator__result">
          نظام العربون المسبق يحمي لك <strong>{savedAmount.toLocaleString('ar-MA')} درهم</strong> شهرياً — اشتراك Pro يغطي تكلفته من أول حجزين فقط!
        </p>
      </div>

      <div className="subscription-billing" role="group" aria-label="دورة الفوترة">
        <button type="button" aria-pressed={billingCycle === 'monthly'} onClick={() => setBillingCycle('monthly')}>
          اشتراك شهري
        </button>
        <button type="button" aria-pressed={billingCycle === 'annual'} onClick={() => setBillingCycle('annual')}>
          اشتراك سنوي (وفّر 20% — شهران مجاناً)
        </button>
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
              <strong>{billingCycle === 'annual' ? item.annualPrice : item.monthlyPrice}</strong>
              <span>درهم/شهرياً</span>
            </div>
            <p className="subscription-plan__note">
              {billingCycle === 'annual' ? `تُدفع سنوياً ${item.annualTotal.toLocaleString('ar-MA')} درهم` : item.note}
            </p>
            <p className="subscription-plan__description">{item.description}</p>
            <ul>
              {item.features.map((feature) => (
                <li className={feature.included ? 'is-included' : 'is-excluded'} key={feature.text}>
                  <span aria-hidden="true">{feature.included ? '✓' : '✕'}</span>
                  {feature.text}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={item.plan === 'pro' ? 'btn-modern-primary' : 'btn-modern-secondary'}
              disabled={item.plan === 'pro' && isCurrentPro}
              onClick={() => setSelectedPlan(item)}
            >
              {item.plan === 'pro' && isCurrentPro ? 'باقتك الحالية (نشطة) ✓' : item.action}
            </button>
          </article>
        ))}
      </div>

      <div className="subscription-guarantee">
        ضمان عربون الذهبي: إذا لم تستقبل حجوزات تغطي قيمة اشتراكك في الشهر الأول، نمدد لك الشهر الثاني مجاناً.
      </div>

      <div className="subscription-faq" aria-label="الأسئلة الشائعة">
        <details>
          <summary>كيف يتم تفعيل الباقة بعد التحويل؟</summary>
          <p>يتم التفعيل خلال أقل من 15 دقيقة فور إرسال صورة الوصل عبر واتساب.</p>
        </details>
        <details>
          <summary>هل يمكنني الترقية من الباقة الأساسية إلى Pro لاحقاً؟</summary>
          <p>نعم، في أي وقت مع احتساب المدة المتبقية.</p>
        </details>
        <details>
          <summary>هل بيانات زبائني وحجوزاتي محمية وخاصة بي وحدي؟</summary>
          <p>نعم، كافة بياناتك مشفرة ومعزولة تماماً ولا يطلع عليها أي طرف آخر.</p>
        </details>
      </div>

      {selectedPlan && (
        <div className="subscription-payment-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedPlan(null);
        }}>
          <div className="subscription-payment-modal" role="dialog" aria-modal="true" aria-labelledby="subscription-payment-title">
            <div className="subscription-payment-modal__header">
              <h4 id="subscription-payment-title">الدفع وتفعيل الاشتراك</h4>
              <button type="button" className="subscription-payment-modal__close" aria-label="إغلاق" onClick={() => setSelectedPlan(null)}>×</button>
            </div>
            <p>الباقة المختارة: <strong>{selectedPlan.name}</strong></p>
            <p>دورة الاشتراك: <strong>{billingCycle === 'annual' ? 'سنوي' : 'شهري'}</strong></p>
            <p className="subscription-payment-modal__amount">
              المبلغ النهائي: {getPlanAmount(selectedPlan.plan).toLocaleString('ar-MA')} MAD
              {billingCycle === 'annual' ? ' (إجمالي السنة)' : ''}
            </p>
            <div className="subscription-payment-modal__bank">
              <strong>تعليمات التحويل البنكي (بيانات قابلة للتخصيص)</strong><br />
              RIB: [أضف رقم RIB هنا]<br />
              CIH / Cash Plus: [أضف تفاصيل الدفع هنا]<br />
              يرجى كتابة اسم المتجر في مرجع التحويل.
            </div>
            <p>بعد التحويل، أرسل صورة الوصل عبر واتساب لتفعيل باقتك فوراً.</p>
            <a
              className="subscription-payment-modal__whatsapp"
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (onUpgradeClick) onUpgradeClick(selectedPlan.plan);
              }}
            >
              إرسال وصل الدفع عبر واتساب للتفعيل الفوري
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
