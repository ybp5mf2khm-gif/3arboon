import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import SubscriptionBanner from './SubscriptionBanner.jsx';
import HolidaysSection from './HolidaysSection.jsx';
import LocationPicker from './LocationPicker.jsx';
import StatsTab from './StatsTab.jsx';
import PremiumTab from './PremiumTab.jsx';

export default function DashboardPage({ provider = {}, bookings = [], services = [], onRefresh }) {
  const [tab, setTab] = useState('bookings');
  const [bookingFilter, setBookingFilter] = useState('all');
  const [selectedClientPhone, setSelectedClientPhone] = useState(null);
  const [updatingId, setUpdatingId] = useState('');

  const [srvTitle, setSrvTitle] = useState('');
  const [srvTotal, setSrvTotal] = useState('');
  const [srvDeposit, setSrvDeposit] = useState('');
  const [addingSrv, setAddingSrv] = useState(false);

  const [bizName, setBizName] = useState(provider.business_name || '');
  const [bio, setBio] = useState(provider.bio || '');
  const [mapsUrl, setMapsUrl] = useState(provider.google_maps_url || '');
  const [logoUrl, setLogoUrl] = useState(provider.logo_url || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [payments, setPayments] = useState(() => {
    if (Array.isArray(provider.payment_methods) && provider.payment_methods.length > 0) {
      return provider.payment_methods;
    }
    if (provider.rib) {
      return [{ bank: provider.bank_name || 'CIH Bank', account: provider.rib }];
    }
    return [{ bank: 'CIH Bank', account: '' }];
  });

  const allSlots = [
    '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
    '16:00', '16:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30',
    '20:00', '20:30', '21:00', '21:30', '22:00'
  ];

  const [workingHours, setWorkingHours] = useState(() => {
    if (Array.isArray(provider.working_hours) && provider.working_hours.length > 0) {
      return provider.working_hours;
    }
    return ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30'];
  });

  const [weeklyOff, setWeeklyOff] = useState(Array.isArray(provider.weekly_off) ? provider.weekly_off : []);
  const [closedDates, setClosedDates] = useState(Array.isArray(provider.closed_dates) ? provider.closed_dates : []);

  const [copied, setCopied] = useState(false);
  const [showAdBox, setShowAdBox] = useState(false);
  const [generatingAd, setGeneratingAd] = useState(false);
  const [generatedAd, setGeneratedAd] = useState('');
  const [copiedAd, setCopiedAd] = useState(false);

  const [aiVerifyingId, setAiVerifyingId] = useState('');
  const [aiVerifyResults, setAiVerifyResults] = useState({});

  useEffect(() => {
    setBizName(provider.business_name || '');
    setBio(provider.bio || '');
    setMapsUrl(provider.google_maps_url || '');
    setLogoUrl(provider.logo_url || '');
    setWeeklyOff(Array.isArray(provider.weekly_off) ? provider.weekly_off : []);
    setClosedDates(Array.isArray(provider.closed_dates) ? provider.closed_dates : []);
  }, [provider]);

  const bookingLink = window.location.origin + '/?p=' + (provider.slug || '');

  const handleCopyLink = () => {
    navigator.clipboard.writeText(bookingLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleShareWhatsApp = () => {
    const text = 'مرحباً، يمكنكم حجز موعدكم في ' + (provider.business_name || '') + ' مباشرة عبر هذا الرابط:\n' + bookingLink;
    window.open('https://wa.me' + encodeURIComponent(text), '_blank');
  };
  const handleGenerateAdAI = async () => {
    setGeneratingAd(true);
    try {
      const srvSummary = services.length > 0
        ? services.map((s) => s.title + ' (' + s.total_price + ' درهم)').join('، ')
        : 'خدمات متنوعة';

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'generate_ad',
          businessName: provider.business_name,
          bio: provider.bio,
          servicesList: srvSummary,
          bookingLink
        }
      });

      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        setGeneratedAd(data.result);
      }
    } catch (err) {
      alert('تعذر توليد الإعلان حالياً: ' + err.message);
    } finally {
      setGeneratingAd(false);
    }
  };

  const handleCopyAd = () => {
    navigator.clipboard.writeText(generatedAd);
    setCopiedAd(true);
    setTimeout(() => setCopiedAd(false), 2500);
  };

  const handleVerifyReceiptAI = async (booking) => {
    if (!booking.receipt_url) return alert('لا توجد صورة وصل لهذا الحجز.');
    const srv = services.find((s) => String(s.id) === String(booking.service_id));
    const expectedDeposit = srv ? srv.deposit_amount : 0;

    setAiVerifyingId(booking.id);
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'verify_receipt',
          receiptUrl: booking.receipt_url,
          expectedAmount: expectedDeposit
        }
      });

      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        setAiVerifyResults((prev) => ({ ...prev, [booking.id]: data.result }));
      }
    } catch (err) {
      alert('تعذر فحص الوصل: ' + err.message);
    } finally {
      setAiVerifyingId('');
    }
  };

  const buildClientWaLink = (clientPhone, messageText) => {
    let raw = String(clientPhone || '').replace(/\D/g, '');
    if (raw.startsWith('0')) raw = '212' + raw.slice(1);
    else if (raw && !raw.startsWith('212')) raw = '212' + raw;
    return 'https://wa.me' + raw + '?text=' + encodeURIComponent(messageText);
  };

  const getServiceTitle = (srvId) => {
    const found = services.find((s) => String(s.id) === String(srvId));
    return found ? found.title : 'خدمة محجوزة';
  };

  const handleStatusChange = async (booking, newStatus) => {
    setUpdatingId(booking.id);
    const { error } = await supabase.from('bookings').update({ status: newStatus }).eq('id', booking.id);
    setUpdatingId('');
    if (error) return alert('خطأ: ' + error.message);

    if (onRefresh) onRefresh();

    const srvName = getServiceTitle(booking.service_id);
    const msg = newStatus === 'confirmed'
      ? 'مرحباً ' + booking.client_name + '، تم تأكيد حجزك في ' + provider.business_name + ' (' + srvName + ') ليوم ' + booking.booking_date + ' الساعة ' + booking.booking_time + '. ننتظرك بكل سرور.'
      : 'مرحباً ' + booking.client_name + '، نعتذر منك، لم نتمكن من تأكيد طلب حجزك في ' + provider.business_name + ' ليوم ' + booking.booking_date + ' الساعة ' + booking.booking_time + ' لعدم وضوح وصل التحويل. يرجى التواصل معنا.';

    window.open(buildClientWaLink(booking.client_phone, msg), '_blank');
  };

  const handleSendReminder = async (booking) => {
    setUpdatingId(booking.id);
    await supabase.from('bookings').update({ reminder_sent: true }).eq('id', booking.id);
    setUpdatingId('');
    if (onRefresh) onRefresh();

    const srvName = getServiceTitle(booking.service_id);
    const msg = 'تذكير بموعدك اليوم في ' + provider.business_name + ':\nالخدمة: ' + srvName + '\nالساعة: ' + booking.booking_time + '\nنرحب بك في الموعد المحدد.';
    window.open(buildClientWaLink(booking.client_phone, msg), '_blank');
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    setAddingSrv(true);
    const { error } = await supabase.from('services').insert([{
      provider_id: provider.id,
      title: srvTitle.trim(),
      total_price: Number(srvTotal),
      deposit_amount: Number(srvDeposit)
    }]);
    setAddingSrv(false);
    if (error) return alert('خطأ: ' + error.message);

    setSrvTitle('');
    setSrvTotal('');
    setSrvDeposit('');
    if (onRefresh) onRefresh();
  };

  const handleDeleteService = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الخدمة؟')) return;
    await supabase.from('services').delete().eq('id', id);
    if (onRefresh) onRefresh();
  };
  const handleLogoUpload = async (e) => {
    const file = e.target.files ? e.target.files.item(0) : null;
    if (!file) return;
    setUploadingLogo(true);
    try {
      const ext = file.name.split('.').pop();
      const fileName = 'logos/' + provider.id + '_' + Date.now() + '.' + ext;
      const { error: upErr } = await supabase.storage.from('receipts').upload(fileName, file);
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
      setLogoUrl(urlData.publicUrl);
    } catch (err) {
      alert('تعذر رفع الصورة: ' + err.message);
    } finally {
      setUploadingLogo(false);
    }
  };

  const addPaymentMethod = () => setPayments([...payments, { bank: 'Attijariwafa Bank', account: '' }]);
  const removePaymentMethod = (index) => setPayments(payments.filter((_, idx) => idx !== index));
  const updatePaymentMethod = (index, field, val) => {
    setPayments(payments.map((item, idx) => (idx === index ? { ...item, [field]: val } : item)));
  };

  const toggleHour = (hr) => {
    if (workingHours.includes(hr)) {
      setWorkingHours(workingHours.filter((h) => h !== hr));
    } else {
      setWorkingHours([...workingHours, hr].sort());
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    const validPayments = payments.filter((p) => String(p.account || '').trim() !== '');
    const firstPay = validPayments.length > 0 ? validPayments.at(0) : { bank: '', account: '' };

    const { error } = await supabase
      .from('providers')
      .update({
        business_name: bizName.trim(),
        bio: bio.trim(),
        google_maps_url: mapsUrl.trim(),
        logo_url: logoUrl,
        payment_methods: validPayments,
        bank_name: firstPay.bank,
        rib: firstPay.account,
        working_hours: workingHours,
        weekly_off: weeklyOff,
        closed_dates: closedDates
      })
      .eq('id', provider.id);

    setSavingSettings(false);
    if (error) return alert('خطأ أثناء الحفظ: ' + error.message);

    alert('تم حفظ إعدادات المشروع بنجاح.');
    if (onRefresh) onRefresh();
  };

  const upcomingReminders = bookings.filter((b) => {
    if (b.status !== 'confirmed' || b.reminder_sent) return false;
    const target = new Date(b.booking_date + 'T' + b.booking_time + ':00');
    if (isNaN(target.getTime())) return false;
    const diffMins = (target.getTime() - Date.now()) / 60000;
    return diffMins > 0 && diffMins <= 120;
  });

  const filteredBookings = bookings.filter((b) => {
    if (bookingFilter === 'all') return true;
    return b.status === bookingFilter;
  });

  const pageFont = {
    fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif",
    direction: 'rtl',
    color: '#0f172a'
  };

  const sectionCard = {
    background: '#f8faff',
    border: '1px solid #e0e7ff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14
  };

  if (selectedClientPhone) {
    const clientHistory = bookings.filter((b) => b.client_phone === selectedClientPhone);
    const clientName = clientHistory.length > 0 ? clientHistory.at(0).client_name : 'زبون';
    const confirmedVisits = clientHistory.filter((b) => b.status === 'confirmed').length;

    return (
      <div className="card-modern" style={{ ...pageFont, maxWidth: 470, margin: '0 auto', overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
        <div style={{ background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)', color: '#ffffff', padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>سجل الزبون: {clientName}</h3>
            <small style={{ color: '#e0e7ff', fontSize: 12 }}>{selectedClientPhone}</small>
          </div>
          <button
            type="button"
            onClick={() => setSelectedClientPhone(null)}
            className="btn-modern-secondary"
            style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.3)', padding: '7px 13px', fontSize: 12 }}
          >
            عودة
          </button>
        </div>

        <div style={{ padding: 18 }}>
          <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
            <div style={{ flex: 1, background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 14, padding: 12, textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#4f46e5' }}>{clientHistory.length}</div>
              <div style={{ fontSize: 11.5, color: '#312e81', fontWeight: 700 }}>إجمالي الحجوزات</div>
            </div>
            <div style={{ flex: 1, background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 14, padding: 12, textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#059669' }}>{confirmedVisits}</div>
              <div style={{ fontSize: 11.5, color: '#065f46', fontWeight: 700 }}>زيارات مؤكدة</div>
            </div>
          </div>

          {clientHistory.map((h) => (
            <div key={h.id} className="card-modern" style={{ padding: 13, marginBottom: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13.5, color: '#0f172a' }}>{getServiceTitle(h.service_id)}</strong>
                <span style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: 7,
                  background: h.status === 'confirmed' ? '#ecfdf5' : h.status === 'rejected' ? '#fef2f2' : '#fffbeb',
                  color: h.status === 'confirmed' ? '#065f46' : h.status === 'rejected' ? '#991b1b' : '#92400e'
                }}>
                  {h.status === 'confirmed' ? 'مؤكد' : h.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                التاريخ: {h.booking_date} | الساعة: {h.booking_time}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="card-modern" style={{ ...pageFont, maxWidth: 470, margin: '0 auto', overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
      {/* ترويسة لوحة التحكم بتدرج النيلي الملكي */}
      <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 65%, #6366f1 100%)', color: '#ffffff', padding: '22px 20px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ position: 'absolute', top: -35, left: -35, width: 130, height: 130, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', padding: '2px 10px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, color: '#e0e7ff', marginBottom: 4 }}>
            لوحة إدارة الأعمال
          </span>
          <h3 style={{ margin: 0, fontSize: 20, fontWeight: 900, color: '#ffffff' }}>
            {provider.business_name}
          </h3>
        </div>
        {logoUrl ? (
          <img src={logoUrl} alt="Logo" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2.5px solid rgba(255,255,255,0.85)', position: 'relative', zIndex: 1 }} />
        ) : (
          <div style={{ width: 48, height: 48, borderRadius: 14, background: 'rgba(255,255,255,0.16)', border: '1px solid rgba(255,255,255,0.3)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 19, fontWeight: 900, position: 'relative', zIndex: 1 }}>
            {String(provider.business_name || 'ع').charAt(0)}
          </div>
        )}
      </div>

      <div style={{ padding: 18 }}>
        <SubscriptionBanner provider={provider} onUpgradeClick={() => setTab('premium')} />

        {/* تنبيهات المواعيد القادمة */}
        {upcomingReminders.length > 0 && (
          <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 14, padding: 14, marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#92400e', marginBottom: 8 }}>
              مواعيد قريبة (خلال ساعتين)
            </div>
            {upcomingReminders.map((rem) => (
              <div key={rem.id} style={{ background: '#ffffff', border: '1px solid #fef3c7', borderRadius: 10, padding: 10, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 13 }}>
                  <strong style={{ color: '#0f172a' }}>{rem.client_name}</strong>
                  <div style={{ color: '#64748b', fontSize: 12 }}>الساعة: {rem.booking_time}</div>
                </div>
                <button
                  type="button"
                  disabled={updatingId === rem.id}
                  onClick={() => handleSendReminder(rem)}
                  className="btn-modern-primary"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                >
                  {updatingId === rem.id ? 'جاري الإرسال...' : 'إرسال تذكير'}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* بطاقة رابط الحجز */}
        <div style={sectionCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 12.5, color: '#312e81', fontWeight: 800 }}>رابط صفحة الحجز</span>
            <button
              type="button"
              onClick={() => setShowAdBox(!showAdBox)}
              style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}
            >
              {showAdBox ? 'إخفاء أداة الإعلان' : 'إنشاء نص ترويجي'}
            </button>
          </div>

          <div style={{ background: '#ffffff', border: '1px solid #c7d2fe', borderRadius: 10, padding: '8px 12px', fontSize: 12, color: '#334155', direction: 'ltr', textAlign: 'left', overflowX: 'auto', whiteSpace: 'nowrap', marginBottom: 10, fontFamily: 'monospace' }}>
            {bookingLink}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={handleCopyLink}
              className={copied ? 'btn-modern-accent' : 'btn-modern-primary'}
              style={{ flex: 1, padding: '10px 12px', fontSize: 12.5 }}
            >
              {copied ? 'تم نسخ الرابط' : 'نسخ الرابط'}
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="btn-modern-secondary"
              style={{ flex: 1, padding: '10px 12px', fontSize: 12.5 }}
            >
              مشاركة الرابط
            </button>
          </div>

          {showAdBox && (
            <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e0e7ff' }}>
              <button
                type="button"
                disabled={generatingAd}
                onClick={handleGenerateAdAI}
                className="btn-modern-secondary"
                style={{ width: '100%' }}
              >
                {generatingAd ? 'جاري صياغة الإعلان...' : 'توليد نص إعلاني بالذكاء الاصطناعي'}
              </button>

              {generatedAd && (
                <div style={{ marginTop: 10, background: '#ffffff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 12 }}>
                  <div style={{ fontSize: 13, color: '#1e293b', whiteSpace: 'pre-line', lineHeight: 1.6, marginBottom: 10 }}>
                    {generatedAd}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={handleCopyAd}
                      className={copiedAd ? 'btn-modern-accent' : 'btn-modern-primary'}
                      style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                    >
                      {copiedAd ? 'تم النسخ' : 'نسخ النص'}
                    </button>
                    <a
                      href={'https://wa.me' + encodeURIComponent(generatedAd)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-modern-secondary"
                      style={{ flex: 1, textAlign: 'center', textDecoration: 'none', padding: '8px 10px', fontSize: 12 }}
                    >
                      نشر عبر واتساب
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* شريط التبويبات الموحد */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 18, background: '#f1f5f9', padding: 5, borderRadius: 14, border: '1px solid #e2e8f0' }}>
          {[
            { id: 'bookings', label: `الحجوزات (${bookings.length})` },
            { id: 'services', label: `الخدمات (${services.length})` },
            { id: 'stats', label: 'التقارير' },
            { id: 'premium', label: 'الاشتراك' },
            { id: 'settings', label: 'الإعدادات' }
          ].map((item) => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                style={{
                  flex: 1,
                  padding: '9px 4px',
                  borderRadius: 10,
                  border: 'none',
                  fontWeight: 800,
                  fontSize: 11.5,
                  background: isActive ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'transparent',
                  color: isActive ? '#ffffff' : '#64748b',
                  boxShadow: isActive ? '0 4px 10px rgba(79,70,229,0.28)' : 'none',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  transition: 'all 0.2s ease'
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        {tab === 'premium' && <PremiumTab provider={provider} bookings={bookings} services={services} />}
        {tab === 'stats' && <StatsTab bookings={bookings} services={services} />}

        {tab === 'bookings' && (
          <div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: 'الكل' },
                { id: 'pending', label: 'قيد المراجعة' },
                { id: 'confirmed', label: 'مؤكدة' },
                { id: 'rejected', label: 'مرفوضة' }
              ].map((f) => {
                const isSelected = bookingFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBookingFilter(f.id)}
                    className={isSelected ? 'btn-modern-primary' : 'btn-modern-secondary'}
                    style={{
                      padding: '6px 13px',
                      borderRadius: 999,
                      fontSize: 12,
                      color: isSelected ? '#ffffff' : '#475569'
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {filteredBookings.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13.5, padding: 28, background: '#f8fafc', borderRadius: 14, border: '1px solid #e2e8f0' }}>
                لا توجد حجوزات في هذا القسم حالياً.
              </div>
            ) : (
              filteredBookings.map((b) => (
                <div key={b.id} className="card-modern" style={{ padding: 15, marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedClientPhone(b.client_phone)}
                      style={{ background: 'none', border: 'none', padding: 0, fontSize: 15, fontWeight: 800, color: '#4f46e5', cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }}
                    >
                      {b.client_name}
                    </button>
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: 8,
                      fontSize: 11.5,
                      fontWeight: 800,
                      background: b.status === 'confirmed' ? '#ecfdf5' : b.status === 'rejected' ? '#fef2f2' : '#fffbeb',
                      border: b.status === 'confirmed' ? '1px solid #a7f3d0' : b.status === 'rejected' ? '1px solid #fecaca' : '1px solid #fde68a',
                      color: b.status === 'confirmed' ? '#065f46' : b.status === 'rejected' ? '#991b1b' : '#92400e'
                    }}>
                      {b.status === 'confirmed' ? 'مؤكد' : b.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}
                    </span>
                  </div>

                  <div style={{ fontSize: 12.5, color: '#475569', marginTop: 8, lineHeight: 1.7 }}>
                    <div><strong>الهاتف:</strong> {b.client_phone}</div>
                    <div><strong>الخدمة:</strong> {getServiceTitle(b.service_id)}</div>
                    <div><strong>الموعد:</strong> <span style={{ color: '#4f46e5', fontWeight: 700 }}>{b.booking_date}</span> | الساعة <span style={{ color: '#4f46e5', fontWeight: 700 }}>{b.booking_time}</span></div>
                  </div>

                  {b.receipt_url && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <a
                        href={b.receipt_url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-modern-secondary"
                        style={{ flex: 1, textAlign: 'center', textDecoration: 'none', color: '#4f46e5', borderColor: '#c7d2fe', background: '#f8faff', padding: '8px 10px', fontSize: 12 }}
                      >
                        معاينة وصل الدفع ↗
                      </a>
                      <button
                        type="button"
                        disabled={aiVerifyingId === b.id}
                        onClick={() => handleVerifyReceiptAI(b)}
                        className="btn-modern-secondary"
                        style={{ flex: 1, padding: '8px 10px', fontSize: 12 }}
                      >
                        {aiVerifyingId === b.id ? 'جاري الفحص...' : 'التحقق من الوصل'}
                      </button>
                    </div>
                  )}

                  {(aiVerifyResults[b.id] || b.ai_note) && (
                    <div style={{ marginTop: 10, background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 11, padding: 10, fontSize: 12, color: '#1e293b', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                      {aiVerifyResults[b.id] || b.ai_note}
                    </div>
                  )}

                  {b.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button
                        type="button"
                        disabled={updatingId === b.id}
                        onClick={() => handleStatusChange(b, 'confirmed')}
                        className="btn-modern-accent"
                        style={{ flex: 1, padding: '10px 12px', fontSize: 12.5 }}
                      >
                        تأكيد الحجز
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === b.id}
                        onClick={() => handleStatusChange(b, 'rejected')}
                        className="btn-modern-secondary"
                        style={{ flex: 1, background: '#fef2f2', color: '#b91c1c', borderColor: '#fecaca', padding: '10px 12px', fontSize: 12.5 }}
                      >
                        رفض الطلب
                      </button>
                    </div>
                  )}

                  {b.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={updatingId === b.id}
                      onClick={() => handleSendReminder(b)}
                      className="btn-modern-secondary"
                      style={{ width: '100%', marginTop: 10, padding: '9px 12px', fontSize: 12 }}
                    >
                      إرسال تذكير بالموعد عبر واتساب
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
        {tab === 'services' && (
          <div>
            <form onSubmit={handleAddService} style={sectionCard}>
              <strong style={{ display: 'block', fontSize: 14, color: '#312e81', marginBottom: 10 }}>
                إضافة خدمة جديدة
              </strong>
              <input
                type="text"
                placeholder="اسم الخدمة (مثال: حلاقة وتصفيف)"
                value={srvTitle}
                onChange={(e) => setSrvTitle(e.target.value)}
                className="input-modern"
                style={{ background: '#ffffff', marginBottom: 10 }}
                required
              />
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                <input
                  type="number"
                  placeholder="الثمن الإجمالي (درهم)"
                  value={srvTotal}
                  onChange={(e) => setSrvTotal(e.target.value)}
                  className="input-modern"
                  style={{ flex: 1, background: '#ffffff' }}
                  required
                />
                <input
                  type="number"
                  placeholder="مبلغ العربون (درهم)"
                  value={srvDeposit}
                  onChange={(e) => setSrvDeposit(e.target.value)}
                  className="input-modern"
                  style={{ flex: 1, background: '#ffffff' }}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={addingSrv}
                className="btn-modern-accent"
                style={{ width: '100%', padding: 12 }}
              >
                {addingSrv ? 'جاري الإضافة...' : 'حفظ الخدمة الجديدة'}
              </button>
            </form>

            {services.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13.5, padding: 24, background: '#f8fafc', borderRadius: 14, border: '1px solid #e2e8f0' }}>
                لم تقم بإضافة أي خدمات بعد.
              </div>
            ) : (
              services.map((s) => (
                <div key={s.id} className="card-modern" style={{ padding: 14, marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong style={{ display: 'block', fontSize: 14, color: '#0f172a' }}>{s.title}</strong>
                    <span style={{ fontSize: 12.5, color: '#059669', fontWeight: 700 }}>
                      الثمن: {s.total_price} درهم • العربون: {s.deposit_amount} درهم
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteService(s.id)}
                    className="btn-modern-secondary"
                    style={{ background: '#fef2f2', color: '#b91c1c', borderColor: '#fecaca', padding: '7px 12px', fontSize: 12 }}
                  >
                    حذف
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'settings' && (
          <form onSubmit={handleSaveSettings}>
            <div style={sectionCard}>
              <strong style={{ display: 'block', fontSize: 14, color: '#312e81', marginBottom: 12 }}>
                الهوية والبيانات الأساسية
              </strong>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, background: '#ffffff', padding: 12, borderRadius: 14, border: '1px solid #cbd5e1' }}>
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', border: '2px solid #4f46e5', flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 56, height: 56, borderRadius: 16, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flexShrink: 0 }}>
                    شعار
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 5 }}>
                    {uploadingLogo ? 'جاري رفع الصورة...' : 'تغيير شعار المحل:'}
                  </label>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} disabled={uploadingLogo} style={{ fontSize: 12, width: '100%' }} />
                </div>
              </div>

              <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 4 }}>اسم المحل التجاري</label>
              <input
                type="text"
                value={bizName}
                onChange={(e) => setBizName(e.target.value)}
                className="input-modern"
                style={{ background: '#ffffff', marginBottom: 12 }}
                required
              />

              <label style={{ fontSize: 12.5, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 4 }}>نبذة تعريفية عن المحل والخدمات</label>
              <textarea
                rows="3"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="input-modern"
                style={{ background: '#ffffff', resize: 'vertical', marginBottom: 12 }}
              />

              <LocationPicker value={mapsUrl} onChange={setMapsUrl} />
            </div>

            <div style={sectionCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <strong style={{ fontSize: 14, color: '#312e81' }}>حسابات استقبال العربون</strong>
                <button
                  type="button"
                  onClick={addPaymentMethod}
                  className="btn-modern-secondary"
                  style={{ padding: '6px 11px', fontSize: 11.5, color: '#4f46e5', borderColor: '#c7d2fe', background: '#ffffff' }}
                >
                  + إضافة حساب
                </button>
              </div>

              {payments.map((pm, idx) => (
                <div key={idx} style={{ background: '#ffffff', padding: 12, borderRadius: 12, border: '1px solid #cbd5e1', marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#64748b' }}>حساب رقم {idx + 1}</span>
                    {payments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removePaymentMethod(idx)}
                        style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                      >
                        حذف
                      </button>
                    )}
                  </div>
                  <select
                    value={pm.bank}
                    onChange={(e) => updatePaymentMethod(idx, 'bank', e.target.value)}
                    className="input-modern"
                    style={{ marginBottom: 8, background: '#f8fafc' }}
                  >
                    <option value="CIH Bank">CIH Bank</option>
                    <option value="Attijariwafa Bank">التجاري وفا بنك</option>
                    <option value="Banque Populaire">البنك الشعبي</option>
                    <option value="CashPlus / Wafacash">كاش بلوس / وفاكاش</option>
                  </select>
                  <input
                    type="text"
                    placeholder="رقم الحساب (RIB) أو رقم الهاتف"
                    value={pm.account}
                    onChange={(e) => updatePaymentMethod(idx, 'account', e.target.value)}
                    className="input-modern"
                    style={{ direction: 'ltr', textAlign: 'left', background: '#f8fafc' }}
                  />
                </div>
              ))}
            </div>

            <div style={sectionCard}>
              <strong style={{ display: 'block', fontSize: 14, color: '#312e81', marginBottom: 10 }}>
                ساعات العمل المتاحة للحجز
              </strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, direction: 'ltr' }}>
                {allSlots.map((hr) => {
                  const active = workingHours.includes(hr);
                  return (
                    <button
                      key={hr}
                      type="button"
                      onClick={() => toggleHour(hr)}
                      className={active ? 'btn-modern-primary' : 'btn-modern-secondary'}
                      style={{
                        padding: '8px 4px',
                        borderRadius: 9,
                        fontSize: 12,
                        color: active ? '#ffffff' : '#64748b'
                      }}
                    >
                      {hr}
                    </button>
                  );
                })}
              </div>
            </div>

            <HolidaysSection
              weeklyOff={weeklyOff}
              setWeeklyOff={setWeeklyOff}
              closedDates={closedDates}
              setClosedDates={setClosedDates}
            />

            <button
              type="submit"
              disabled={savingSettings}
              className="btn-modern-accent"
              style={{ width: '100%', padding: 14, fontSize: 14.5 }}
            >
              {savingSettings ? 'جاري حفظ الإعدادات...' : 'حفظ جميع الإعدادات'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
