import React from 'react';

export default function PremiumTab({ provider, bookings, services, adminPhone = '212600000000' }) {
  const plan = String(provider.plan_type || 'trial').toLowerCase();
  const isPremium = plan === 'premium';

  const waBase = ['https:', '', 'wa.me'].join('/');
  const bookingLink = window.location.origin + '/?p=' + provider.slug;

  const formatPhone = (raw) => {
    let ph = String(raw || '').replace(/\D/g, '');
    if (ph.startsWith('0')) ph = '212' + ph.slice(1);
    else if (ph && !ph.startsWith('212')) ph = '212' + ph;
    return ph;
  };

  const sendWa = (phone, text) => {
    const ph = formatPhone(phone);
    window.location.assign(waBase + '/' + ph + '?text=' + encodeURIComponent(text));
  };

  const openUpgrade = (messageOption) => {
    const msg =
      'مرحبا إدارة عربون، أود طلب: ' + messageOption + ':\n' +
      'المشروع: ' + (provider.business_name || '') + '\n' +
      'الهاتف: ' + (provider.phone || '');
    sendWa(adminPhone, msg);
  };

  const serviceMap = {};
  (services || []).forEach((s) => {
    serviceMap[String(s.id)] = s;
  });

  const confirmedBookings = (bookings || []).filter((b) => b.status === 'confirmed');

  // تحليل الزبائن (الأوفياء VIP والغائبين)
  const clientsMap = {};
  const hourCounts = {};
  const dayCounts = {};
  const arabicDays = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  confirmedBookings.forEach((b) => {
    const ph = formatPhone(b.client_phone);
    const srv = serviceMap[String(b.service_id)];
    const spent = srv ? Number(srv.total_price || srv.price || 0) : 0;

    if (ph) {
      if (!clientsMap[ph]) {
        clientsMap[ph] = {
          name: b.client_name,
          phone: b.client_phone,
          visits: 0,
          totalSpent: 0,
          lastDate: b.booking_date || ''
        };
      }
      clientsMap[ph].visits += 1;
      clientsMap[ph].totalSpent += spent;
      if (b.booking_date && b.booking_date > clientsMap[ph].lastDate) {
        clientsMap[ph].lastDate = b.booking_date;
      }
    }

    if (b.booking_time) {
      hourCounts[b.booking_time] = (hourCounts[b.booking_time] || 0) + 1;
    }

    if (b.booking_date) {
      const d = new Date(b.booking_date + 'T12:00:00');
      if (!isNaN(d.getTime())) {
        const dayName = arabicDays.at(d.getDay());
        dayCounts[dayName] = (dayCounts[dayName] || 0) + 1;
      }
    }
  });

  const allClients = Object.values(clientsMap);
  const vipClients = [...allClients].sort((a, b) => b.visits - a.visits || b.totalSpent - a.totalSpent).slice(0, 5);

  const nowMs = Date.now();
  const inactiveClients = allClients.filter((c) => {
    if (!c.lastDate) return false;
    const lastMs = new Date(c.lastDate + 'T12:00:00').getTime();
    if (isNaN(lastMs)) return false;
    const daysAgo = Math.floor((nowMs - lastMs) / (1000 * 60 * 60 * 24));
    c.daysAgo = daysAgo;
    return daysAgo >= 25;
  });

  const peakHour = Object.entries(hourCounts).sort((a, b) => b[1] - a[1]).at(0);
  const peakDay = Object.entries(dayCounts).sort((a, b) => b[1] - a[1]).at(0);
  const cardStyle = {
    background: 'var(--surface-soft)',
    border: '1px solid var(--border)',
    borderRadius: 24,
    padding: 15,
    marginBottom: 14
  };

  if (!isPremium) {
    return (
      <section className="premium-pricing" aria-labelledby="premium-pricing-heading">
        <header className="premium-pricing__header">
          <span className="subscription-eyebrow">باقات عربون</span>
          <h3 id="premium-pricing-heading">اختر الخطة المناسبة لمشروعك</h3>
          <p>التذكير اليدوي عبر واتساب متاح مجاناً من هاتفك في الباقة الأساسية.</p>
        </header>
        <div className="premium-pricing__grid">
          <article className="subscription-plan subscription-plan--basic">
            <h4>الباقة الأساسية</h4>
            <div className="subscription-plan__price"><strong>130</strong><span>درهم / شهر</span></div>
            <p className="subscription-plan__note">الشهر الأول مجاني</p>
            <ul>
              <li>صفحة حجز وإدارة مواعيد</li>
              <li>إشعارات عبر البريد الإلكتروني</li>
              <li>تذكير يدوي مجاني عبر wa.me</li>
            </ul>
            <button type="button" className="btn-modern-secondary" onClick={() => openUpgrade('الباقة الأساسية — 130 درهم شهرياً مع شهر أول مجاني')}>
              طلب الباقة الأساسية
            </button>
          </article>
          <article className="subscription-plan subscription-plan--pro">
            <span className="subscription-plan__badge">مزايا إضافية</span>
            <h4>باقة Pro</h4>
            <div className="subscription-plan__price"><strong>199</strong><span>درهم / شهر</span></div>
            <p className="subscription-plan__note">تذكيرات تلقائية عبر WhatsApp API</p>
            <ul>
              <li>حتى 200 تذكير تلقائي شهرياً</li>
              <li>تحليل أوقات الذروة</li>
              <li>استرجاع الزبائن الغائبين وقائمة VIP</li>
            </ul>
            <button type="button" className="btn-modern-primary" onClick={() => openUpgrade('باقة Pro — 199 درهم شهرياً والتذكير التلقائي حتى 200 رسالة')}>
              طلب تفعيل Pro
            </button>
          </article>
        </div>
        <p className="premium-pricing__note">
          يتطلب الإرسال التلقائي تفعيل وربط WhatsApp API؛ ويمكن استخدام wa.me يدوياً مجاناً دون هذا الربط.
        </p>
        <button type="button" className="btn-modern-secondary premium-pricing__credits" onClick={() => openUpgrade('شحن رصيد رسائل WhatsApp')}>
          طلب شحن رصيد رسائل
        </button>
      </section>
    );
  }

  return (
    <div>
      {/* 1. حدود وخيارات تذكير Pro */}
      <div className="premium-active-notice">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 14 }}>🤖 التذكير التلقائي عبر WhatsApp API</strong>
          <span className="premium-active-notice__badge">حد أقصى 200 رسالة / شهر</span>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: 11, color: 'var(--muted)', lineHeight: 1.5 }}>
          باقة Pro بسعر 199 درهم شهرياً. يتطلب الإرسال التلقائي تفعيل وربط WhatsApp API؛ ويمكن طلب شحن رصيد رسائل إضافي.
        </p>
        <button
          type="button"
          onClick={() => openUpgrade('شحن رصيد رسائل WhatsApp')}
          className="btn-modern-secondary"
          style={{ marginTop: 10, fontSize: 11 }}
        >
          طلب شحن رصيد رسائل
        </button>
      </div>

      {/* 2. أوقات الذروة الذكية */}
      <div style={cardStyle}>
        <strong style={{ display: 'block', fontSize: 14, color: '#1e3a8a', marginBottom: 10 }}>
          ⚡ تحليل أوقات الذروة في محلك
        </strong>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 10, padding: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#64748b' }}>أكثر يوم ازدحاماً</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a', marginTop: 3 }}>
              {peakDay ? peakDay.at(0) : 'لا يوجد بعد'}
            </div>
            {peakDay && <div style={{ fontSize: 10, color: '#16a34a', fontWeight: 700 }}>{peakDay.at(1)} حجوزات</div>}
          </div>
          <div style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 10, padding: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: '#64748b' }}>أكثر ساعة طلباً</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#2563eb', marginTop: 3 }}>
              {peakHour ? peakHour.at(0) : 'لا يوجد بعد'}
            </div>
            {peakHour && <div style={{ fontSize: 10, color: '#16a34a', fontWeight: 700 }}>{peakHour.at(1)} حجوزات</div>}
          </div>
        </div>
      </div>

      {/* 3. استرجاع الزبائن الغائبين */}
      <div style={cardStyle}>
        <strong style={{ display: 'block', fontSize: 14, color: '#1e3a8a', marginBottom: 6 }}>
          🔄 استرجاع الزبائن الغائبين ({inactiveClients.length})
        </strong>
        <p style={{ margin: '0 0 10px', fontSize: 11, color: '#64748b' }}>
          زبائن لم يحجزوا منذ أكثر من 25 يوماً — ادعهم للعودة بضغطة زر:
        </p>
        {inactiveClients.length === 0 ? (
          <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center', padding: 8 }}>
            ممتاز! جميع زبائنك نشطون حالياً.
          </div>
        ) : (
          inactiveClients.map((c, idx) => (
            <div key={idx} style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 10, padding: 10, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{c.name}</div>
                <div style={{ fontSize: 11, color: '#dc2626' }}>آخر زيارة منذ {c.daysAgo} يوم</div>
              </div>
              <button
                type="button"
                onClick={() => sendWa(
                  c.phone,
                  'مرحبا ' + c.name + '، اشتقنا لزيارتك في ' + provider.business_name + '! يسعدنا استقبالك مجدداً، يمكنك حجز موعدك بسهولة من هنا:\n' + bookingLink
                )}
                style={{ background: '#25D366', color: '#fff', border: 'none', padding: '7px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
              >
                دعوة للعودة 💬
              </button>
            </div>
          ))
        )}
      </div>

      {/* 4. قائمة الزبائن الأوفياء VIP */}
      <div style={cardStyle}>
        <strong style={{ display: 'block', fontSize: 14, color: '#1e3a8a', marginBottom: 10 }}>
          💎 أفضل الزبائن الأوفياء (VIP)
        </strong>
        {vipClients.length === 0 ? (
          <div style={{ fontSize: 12, color: '#64748b', textAlign: 'center', padding: 8 }}>
            ستظهر قائمة أفضل زبائنك بعد تأكيد الحجوزات.
          </div>
        ) : (
          vipClients.map((c, idx) => (
            <div key={idx} style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 10, padding: 10, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>#{idx + 1} {c.name}</div>
                <div style={{ fontSize: 11, color: '#475569' }}>
                  {c.visits} زيارات • إجمالي: <strong style={{ color: '#16a34a' }}>{c.totalSpent} درهم</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() => sendWa(
                  c.phone,
                  'مرحبا ' + c.name + '، بصفتك من زبائننا المميزين في ' + provider.business_name + '، يسعدنا تقديم معاملة خاصة لك في زيارتك القادمة! احجز من هنا:\n' + bookingLink
                )}
                style={{ background: '#1e293b', color: '#fff', border: 'none', padding: '7px 10px', borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}
              >
                إرسال عرض 🎁
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
