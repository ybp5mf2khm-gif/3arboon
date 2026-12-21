import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from './supabaseClient';

const pageStyle = {
  minHeight: '100vh',
  padding: '28px 16px 112px',
  color: 'var(--text)',
  background: 'var(--page)',
  direction: 'rtl',
  fontFamily: "'Cairo', system-ui, sans-serif"
};
const containerStyle = { width: '100%', maxWidth: 1120, margin: '0 auto' };
const cardStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 22,
  padding: 'clamp(16px, 3vw, 26px)',
  boxShadow: 'var(--shadow-card)'
};
const primaryButtonStyle = {
  border: 0,
  borderRadius: 999,
  padding: '10px 18px',
  background: '#6d28d9',
  color: '#fff',
  fontWeight: 800
};
const secondaryButtonStyle = {
  border: '1px solid var(--border)',
  borderRadius: 999,
  padding: '9px 16px',
  background: 'var(--surface-soft)',
  color: 'var(--text)',
  fontWeight: 800
};
const inputStyle = {
  width: '100%',
  minHeight: 44,
  border: '1px solid var(--border)',
  borderRadius: 12,
  padding: '9px 12px',
  color: 'var(--text)',
  background: 'var(--surface-soft)'
};

const unwrap = (value) => {
  let result = Array.isArray(value) ? value[0] : value;
  if (typeof result === 'string') {
    try {
      result = JSON.parse(result);
    } catch {
      return result;
    }
  }
  return result || {};
};

const money = (value) => `${Number(value || 0).toLocaleString('ar-MA')} درهم`;
const isPaidReferral = (referral, commissionRows = []) => (
  referral.is_paid === true ||
  referral.has_paid === true ||
  Boolean(referral.id) && commissionRows.some((commission) => commission.provider_id === referral.id) ||
  String(referral.payment_status || '').toLowerCase() === 'paid' ||
  ['paid', 'active', 'paid_active', 'paid-and-active', 'مدفوع ومفعّل'].includes(
    String(referral.status || '').toLowerCase()
  )
);

export default function AffiliatePortalPage() {
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [affiliate, setAffiliate] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState('referrals');
  const [rib, setRib] = useState('');
  const [phone, setPhone] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);
  const [template, setTemplate] = useState('story');
  const [generatingAd, setGeneratingAd] = useState(false);
  const [videos, setVideos] = useState([]);
  const [downloadingVideo, setDownloadingVideo] = useState('');
  const [videoError, setVideoError] = useState('');

  const referrals = useMemo(() => (
    dashboard?.referrals || dashboard?.stores || dashboard?.providers || []
  ), [dashboard]);
  const commissions = useMemo(() => (
    dashboard?.commissions || dashboard?.affiliate_commissions || []
  ), [dashboard]);
  const approvedAmount = commissions
    .filter((item) => item.status === 'approved')
    .reduce((sum, item) => sum + Number(item.commission_amount || 0), 0);
  const paidAmount = commissions
    .filter((item) => item.status === 'paid')
    .reduce((sum, item) => sum + Number(item.commission_amount || 0), 0);
  const paidStores = referrals.filter((item) => isPaidReferral(item, commissions)).length;
  const referralLink = affiliate
    ? `${window.location.origin}/?ref=${encodeURIComponent(affiliate.code || code.trim().toUpperCase())}`
    : '';

  const loadDashboard = async (affiliateId, affiliatePin, currentAffiliate) => {
    const { data, error } = await supabase.rpc('get_affiliate_dashboard', {
      p_affiliate_id: affiliateId,
      p_pin: affiliatePin
    });
    if (error) throw error;
    const result = unwrap(data);
    if (result.success === false || result.error) {
      throw new Error(result.message || result.error || 'تعذر تحميل لوحة المسوّق.');
    }
    const profile = result.affiliate || result.profile || currentAffiliate;
    const dashboardData = result.data && typeof result.data === 'object'
      ? result.data
      : result;
    setAffiliate({ ...currentAffiliate, ...(profile || {}) });
    setDashboard(dashboardData);
    setRib(profile?.rib || currentAffiliate?.rib || '');
    setPhone(profile?.phone || currentAffiliate?.phone || '');
    const nextCode = profile?.code || currentAffiliate?.code || code.trim().toUpperCase();
    const nextLink = `${window.location.origin}/?ref=${encodeURIComponent(nextCode)}`;
    setQrDataUrl(await QRCode.toDataURL(nextLink, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'H'
    }));
  };

  const loadVideos = async () => {
    setVideoError('');
    const { data, error } = await supabase.storage
      .from('marketing-assets')
      .list('', { limit: 100, sortBy: { column: 'name', order: 'asc' } });
    if (error) {
      setVideoError(`تعذر تحميل الفيديوهات: ${error.message}`);
      return;
    }
    setVideos((data || []).filter((item) => /\.mp4$/i.test(item.name)));
  };

  useEffect(() => {
    if (!affiliate?.id) return;
    loadVideos();
  }, [affiliate?.id]);

  const handleLogin = async (event) => {
    event.preventDefault();
    setMessage('');
    setLoginLoading(true);
    try {
      const cleanCode = code.trim().toUpperCase();
      const { data, error } = await supabase.rpc('verify_affiliate_access', {
        p_code: cleanCode,
        p_pin: pin
      });
      if (error) throw error;
      const verified = unwrap(data);
      if (
        verified === false ||
        verified.success === false ||
        verified.valid === false ||
        verified.error
      ) {
        throw new Error(verified.message || verified.error || 'كود المسوّق أو الرمز السري غير صحيح.');
      }
      const profile = verified.affiliate || verified.profile || verified;
      const affiliateId = profile.affiliate_id || profile.id || verified.affiliate_id;
      if (!affiliateId) {
        throw new Error('تم التحقق من البيانات، لكن لم يُرجع النظام معرّف المسوّق.');
      }
      const nextAffiliate = {
        ...profile,
        id: affiliateId,
        code: profile.code || cleanCode,
        name: profile.name || verified.name || ''
      };
      setAffiliate(nextAffiliate);
      await loadDashboard(affiliateId, pin, nextAffiliate);
    } catch (error) {
      setAffiliate(null);
      setDashboard(null);
      setMessage(error.message || 'تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.');
    } finally {
      setLoginLoading(false);
    }
  };

  const copyText = async (text, successMessage = 'تم النسخ بنجاح.') => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(successMessage);
    } catch (error) {
      setMessage(`تعذر النسخ: ${error.message || 'تحقق من أذونات المتصفح.'}`);
    }
  };

  const savePayoutInfo = async (event) => {
    event.preventDefault();
    setMessage('');
    setSavingPayout(true);
    try {
      const { error } = await supabase.rpc('update_affiliate_payout_info', {
        p_affiliate_id: affiliate.id,
        p_pin: pin,
        p_rib: rib.trim(),
        p_phone: phone.trim()
      });
      if (error) throw error;
      setMessage('تم تحديث بيانات التحويل بنجاح.');
      await loadDashboard(affiliate.id, pin, { ...affiliate, rib: rib.trim(), phone: phone.trim() });
    } catch (error) {
      setMessage(`تعذر تحديث بيانات التحويل: ${error.message}`);
    } finally {
      setSavingPayout(false);
    }
  };

  const generateAd = async () => {
    setGeneratingAd(true);
    setMessage('');
    try {
      const canvas = document.createElement('canvas');
      const isStory = template === 'story';
      canvas.width = 1080;
      canvas.height = isStory ? 1920 : 1080;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('تعذر تجهيز مساحة إنشاء الصورة.');

      const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
      gradient.addColorStop(0, '#17112f');
      gradient.addColorStop(0.55, '#5123a2');
      gradient.addColorStop(1, '#a5468c');
      context.fillStyle = gradient;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.direction = 'rtl';
      context.textAlign = 'center';
      context.fillStyle = '#d9c7ff';
      context.font = '700 42px Cairo, sans-serif';
      context.fillText('منصة عربون | 3arboon', canvas.width / 2, isStory ? 180 : 130);
      context.fillStyle = '#ffffff';
      context.font = '900 58px Cairo, sans-serif';
      context.fillText('أوقف خسارة المواعيد الملغاة في مشروعك!', canvas.width / 2, isStory ? 310 : 205);
      context.font = '600 34px Cairo, sans-serif';
      context.fillStyle = '#f0eafa';
      context.fillText('نظّم حجوزاتك 24/7 واضمن جدية زبائنك', canvas.width / 2, isStory ? 390 : 270);
      context.fillText('بنظام العربون المسبق عبر منصة عربون', canvas.width / 2, isStory ? 440 : 315);
      context.font = '600 28px Cairo, sans-serif';
      context.fillText('✓ صفحة حجز احترافية خاصة بمشروعك + QR Code', canvas.width / 2, isStory ? 530 : 385);
      context.fillText('✓ تذكير تلقائي للزبائن وتقليل التغيب بنسبة 90%', canvas.width / 2, isStory ? 575 : 425);
      context.fillText('✓ لوحة تحكم ذكية لإدارة فريق العمل والأرباح', canvas.width / 2, isStory ? 620 : 465);

      const qrImage = new Image();
      qrImage.src = qrDataUrl;
      await new Promise((resolve, reject) => {
        qrImage.onload = resolve;
        qrImage.onerror = () => reject(new Error('تعذر تحميل رمز QR للصورة.'));
      });
      const qrSize = isStory ? 420 : 300;
      const qrY = isStory ? 730 : 515;
      const qrX = (canvas.width - qrSize) / 2;
      context.fillStyle = '#ffffff';
      context.fillRect(qrX - 28, qrY - 28, qrSize + 56, qrSize + 56);
      context.drawImage(qrImage, qrX, qrY, qrSize, qrSize);
      context.fillStyle = '#ffffff';
      context.font = '700 32px Cairo, sans-serif';
      context.fillText('امسح الرمز وأنشئ متجرك مجاناً في أقل من دقيقة', canvas.width / 2, isStory ? 1210 : 880);
      context.fillStyle = '#e5d5ff';
      context.font = '700 36px Cairo, sans-serif';
      context.fillText(`كود الدعوة: ${affiliate.code}`, canvas.width / 2, isStory ? 1280 : 945);

      const downloadLink = document.createElement('a');
      downloadLink.download = `3arboon-affiliate-${affiliate.code}-${template}.png`;
      downloadLink.href = canvas.toDataURL('image/png');
      downloadLink.click();
      setMessage('تم إنشاء الصورة وتنزيلها.');
    } catch (error) {
      setMessage(`تعذر إنشاء الصورة: ${error.message}`);
    } finally {
      setGeneratingAd(false);
    }
  };

  const downloadVideo = async (video) => {
    setMessage('');
    setDownloadingVideo(video.name);
    try {
      const videoUrl = supabase.storage.from('marketing-assets').getPublicUrl(video.name).data.publicUrl;
      const response = await fetch(videoUrl);
      if (!response.ok) throw new Error(`تعذر تنزيل الفيديو (HTTP ${response.status}).`);
      const blobUrl = URL.createObjectURL(await response.blob());
      const downloadLink = document.createElement('a');
      downloadLink.href = blobUrl;
      downloadLink.download = video.name;
      downloadLink.click();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (error) {
      setMessage(`تعذر تنزيل الفيديو: ${error.message}`);
    } finally {
      setDownloadingVideo('');
    }
  };

  const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
  const requestPayoutUrl = whatsappUrl(
    `السلام عليكم، أطلب تحويل الأرباح المتاحة لحساب المسوّق ${affiliate?.code}. الرصيد المعتمد: ${money(approvedAmount)}.`
  );
  const adScripts = [
    `واتساب — عندك صالون، عيادة، أو مشروع خدمات وكتعاني من الزبناء اللي كيشدو موعد وماكيجيوش؟ مع منصة عربون نظّم حجوزاتك 24/7، أكد جدية زبائنك بالعربون المسبق، وتابع فريقك وأرباحك من لوحة تحكم وحدة. أنشئ متجرك مجاناً من هنا: ${referralLink}`,
    `إنستغرام / تيك توك — أصحاب الصالونات والعيادات والاستوديوهات: واش المواعيد الملغاة والتغيب كينقصو من مداخيلكم؟ عربون كتعاونكم تدبّرو الحجوزات وتقللو التغيب بالتذكير التلقائي والعربون المسبق. سجّل مشروعك مجاناً عبر الرابط: ${referralLink}`
  ];

  if (!affiliate) {
    return (
      <main style={pageStyle}>
        <div style={{ ...containerStyle, maxWidth: 480, paddingTop: 'min(12vh, 100px)' }}>
          <section style={{ ...cardStyle, textAlign: 'center' }}>
            <div style={{ fontSize: 42, marginBottom: 8 }} aria-hidden="true">✦</div>
            <h1 style={{ margin: '0 0 8px', fontSize: 25, fontWeight: 900 }}>بوابة المسوّقين</h1>
            <p style={{ margin: '0 0 24px', color: 'var(--muted)' }}>سجّل الدخول لمتابعة إحالاتك وأرباحك.</p>
            <form onSubmit={handleLogin} style={{ textAlign: 'right', display: 'grid', gap: 14 }}>
              <label style={{ display: 'grid', gap: 6, fontWeight: 800 }}>
                كود المسوّق
                <input
                  autoComplete="username"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  required
                  style={inputStyle}
                  placeholder="أدخل كود المسوّق"
                />
              </label>
              <label style={{ display: 'grid', gap: 6, fontWeight: 800 }}>
                الرمز السري (PIN)
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={pin}
                  onChange={(event) => setPin(event.target.value)}
                  required
                  style={inputStyle}
                  placeholder="أدخل الرمز السري"
                />
              </label>
              {message && <p role="alert" style={{ color: '#b91c1c', margin: 0 }}>{message}</p>}
              <button type="submit" disabled={loginLoading} style={primaryButtonStyle}>
                {loginLoading ? 'جارٍ التحقق...' : 'دخول'}
              </button>
            </form>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main style={pageStyle}>
      <div style={containerStyle}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
          <div>
            <p style={{ color: 'var(--muted)', margin: '0 0 4px' }}>مرحباً بك</p>
            <h1 style={{ margin: 0, fontSize: 'clamp(23px, 4vw, 32px)', fontWeight: 900 }}>{affiliate.name || 'أيها المسوّق'}</h1>
          </div>
          <button type="button" onClick={() => { setAffiliate(null); setDashboard(null); setPin(''); }} style={secondaryButtonStyle}>
            تسجيل الخروج
          </button>
        </header>

        <section style={{ ...cardStyle, marginBottom: 18, background: 'linear-gradient(115deg, #391576, #7040bd)', color: '#fff', border: 0 }}>
          <strong style={{ fontSize: 'clamp(15px, 2.5vw, 19px)' }}>نسبة عمولتك: 35% لمدة سنة كاملة (12 شهراً) من كل اشتراك مدفوع</strong>
        </section>

        {message && (
          <p role="status" aria-live="polite" style={{ ...cardStyle, padding: '12px 16px', margin: '0 0 18px', color: message.startsWith('تعذر') ? '#b91c1c' : 'var(--text)' }}>
            {message}
          </p>
        )}

        <section style={{ ...cardStyle, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 20, alignItems: 'center', marginBottom: 18 }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>رابط الإحالة الخاص بك</h2>
            <p style={{ margin: '0 0 14px', color: 'var(--muted)', overflowWrap: 'anywhere' }} dir="ltr">{referralLink}</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => copyText(referralLink)} style={primaryButtonStyle}>نسخ الرابط</button>
              <a href={whatsappUrl(`انضموا إلى عربون واحجزوا خدماتكم بسهولة: ${referralLink}`)} target="_blank" rel="noreferrer" style={{ ...secondaryButtonStyle, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
                مشاركة عبر واتساب
              </a>
            </div>
          </div>
          {qrDataUrl && <img src={qrDataUrl} alt="رمز QR لرابط الإحالة" style={{ width: 150, height: 150, padding: 8, borderRadius: 16, background: '#fff' }} />}
        </section>

        <section aria-label="إحصائيات المسوّق" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 12, marginBottom: 18 }}>
          {[
            ['إجمالي المتاجر المسجلة', referrals.length],
            ['المتاجر المدفوعة', paidStores],
            ['أرباح جاهزة للتحويل', money(approvedAmount)],
            ['إجمالي الأرباح المحوّلة', money(paidAmount)]
          ].map(([label, value]) => (
            <article key={label} style={{ ...cardStyle, padding: 18 }}>
              <p style={{ color: 'var(--muted)', margin: '0 0 8px', fontSize: 13 }}>{label}</p>
              <strong style={{ fontSize: 20 }}>{value}</strong>
            </article>
          ))}
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16, marginBottom: 20 }}>
          <form onSubmit={savePayoutInfo} style={cardStyle}>
            <h2 style={{ margin: '0 0 14px', fontSize: 19 }}>بيانات التحويل</h2>
            <label style={{ display: 'grid', gap: 6, marginBottom: 12, fontWeight: 800 }}>
              RIB
              <input value={rib} onChange={(event) => setRib(event.target.value)} style={inputStyle} autoComplete="off" />
            </label>
            <label style={{ display: 'grid', gap: 6, marginBottom: 14, fontWeight: 800 }}>
              الهاتف
              <input value={phone} onChange={(event) => setPhone(event.target.value)} style={inputStyle} inputMode="tel" autoComplete="tel" />
            </label>
            <button type="submit" disabled={savingPayout} style={primaryButtonStyle}>
              {savingPayout ? 'جارٍ الحفظ...' : 'حفظ بيانات التحويل'}
            </button>
          </form>
          <section style={cardStyle}>
            <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>طلب تحويل الأرباح</h2>
            <p style={{ margin: '0 0 16px', color: 'var(--muted)' }}>الرصيد المتاح: <strong>{money(approvedAmount)}</strong></p>
            {approvedAmount > 0 ? (
              <a
                href={requestPayoutUrl}
                target="_blank"
                rel="noreferrer"
                style={{ ...primaryButtonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}
              >
                طلب تحويل الأرباح المتاحة
              </a>
            ) : <p style={{ color: 'var(--muted)', margin: 0 }}>لا توجد أرباح معتمدة متاحة للتحويل حالياً.</p>}
          </section>
        </section>

        <section style={{ ...cardStyle, padding: 0, overflow: 'hidden', marginBottom: 22 }}>
          <div role="tablist" aria-label="بيانات الإحالات" style={{ display: 'flex', gap: 6, padding: 12, borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
            {[
              ['referrals', 'المتاجر المسجلة'],
              ['commissions', 'سجل العمولات المؤكدة']
            ].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={activeTab === id} onClick={() => setActiveTab(id)} style={activeTab === id ? primaryButtonStyle : secondaryButtonStyle}>
                {label}
              </button>
            ))}
          </div>
          {activeTab === 'referrals' ? (
            <div style={{ overflowX: 'auto' }}>
              {referrals.length ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620, textAlign: 'right' }}>
                  <thead><tr>{['اسم المشروع', 'الفئة', 'المدينة', 'التاريخ', 'الحالة'].map((item) => <th key={item} style={{ padding: 13, color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 13 }}>{item}</th>)}</tr></thead>
                  <tbody>                  {referrals.map((item, index) => {
                    const paid = isPaidReferral(item, commissions);
                    return (
                      <tr key={item.id || `${item.business_name}-${index}`}>
                        <td style={{ padding: 13, borderBottom: '1px solid var(--border)', fontWeight: 800 }}>{item.business_name || '—'}</td>
                        <td style={{ padding: 13, borderBottom: '1px solid var(--border)' }}>{item.business_type || '—'}</td>
                        <td style={{ padding: 13, borderBottom: '1px solid var(--border)' }}>{item.city || '—'}</td>
                        <td style={{ padding: 13, borderBottom: '1px solid var(--border)' }}>{item.created_at ? new Date(item.created_at).toLocaleDateString('ar-MA') : '—'}</td>
                        <td style={{ padding: 13, borderBottom: '1px solid var(--border)', color: paid ? '#15803d' : 'var(--muted)' }}>
                          {paid ? 'مدفوع ومفعّل (35% سارية)' : 'قيد التجربة — تُحتسب العمولة فور الدفع (0 درهم)'}
                        </td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              ) : <p style={{ padding: 22, textAlign: 'center', color: 'var(--muted)' }}>لا توجد متاجر مسجلة عبر رابطك بعد.</p>}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              {commissions.length ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620, textAlign: 'right' }}>
                  <thead><tr>{['الخطة', 'قيمة الاشتراك', 'العمولة (35%)', 'التاريخ', 'الحالة'].map((item) => <th key={item} style={{ padding: 13, color: 'var(--muted)', borderBottom: '1px solid var(--border)', fontSize: 13 }}>{item}</th>)}</tr></thead>
                  <tbody>{commissions.map((item, index) => (
                    <tr key={item.id || index}>
                      <td style={{ padding: 13, borderBottom: '1px solid var(--border)', fontWeight: 800 }}>{item.plan_name || '—'}</td>
                      <td style={{ padding: 13, borderBottom: '1px solid var(--border)' }}>{money(item.payment_amount)}</td>
                      <td style={{ padding: 13, borderBottom: '1px solid var(--border)' }}>{money(item.commission_amount)}</td>
                      <td style={{ padding: 13, borderBottom: '1px solid var(--border)' }}>{item.created_at ? new Date(item.created_at).toLocaleDateString('ar-MA') : '—'}</td>
                      <td style={{ padding: 13, borderBottom: '1px solid var(--border)', color: item.status === 'paid' ? '#15803d' : 'var(--muted)' }}>
                        {item.status === 'paid' ? 'تم التحويل' : item.status === 'approved' ? 'جاهز للتحويل' : item.status || '—'}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : <p style={{ padding: 22, textAlign: 'center', color: 'var(--muted)' }}>لا توجد عمولات مؤكدة حتى الآن.</p>}
            </div>
          )}
        </section>

        <section style={{ ...cardStyle, marginBottom: 18 }}>
          <h2 style={{ margin: '0 0 16px', fontSize: 22 }}>حقيبة التسويق</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 18 }}>
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>إنشاء صورة إعلانية</h3>
              <p style={{ margin: '0 0 12px', color: 'var(--muted)' }}>صمّم صورة جاهزة للمشاركة تحمل رمز QR وكود الإحالة الخاصين بك.</p>
              <label style={{ display: 'grid', gap: 6, marginBottom: 12, fontWeight: 800 }}>
                القالب
                <select value={template} onChange={(event) => setTemplate(event.target.value)} style={inputStyle}>
                  <option value="story">قالب ستوري واتساب وإنستغرام 9:16</option>
                  <option value="square">قالب منشور مربع 1:1</option>
                </select>
              </label>
              <button type="button" onClick={generateAd} disabled={generatingAd || !qrDataUrl} style={primaryButtonStyle}>
                {generatingAd ? 'جارٍ إنشاء الصورة...' : 'إنشاء وتنزيل الصورة'}
              </button>
            </div>
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: 17 }}>فيديوهات ترويجية</h3>
              {videoError ? <p role="alert" style={{ color: '#b91c1c' }}>{videoError}</p> : videos.length ? (
                <div style={{ display: 'grid', gap: 12 }}>
                  {videos.map((video) => {
                    const videoUrl = supabase.storage.from('marketing-assets').getPublicUrl(video.name).data.publicUrl;
                    return (
                      <article key={video.name} style={{ border: '1px solid var(--border)', borderRadius: 16, padding: 10 }}>
                        <video src={videoUrl} controls preload="metadata" style={{ display: 'block', width: '100%', maxHeight: 250, borderRadius: 10, background: '#000' }}>
                          متصفحك لا يدعم تشغيل الفيديو.
                        </video>
                        <p style={{ margin: '8px 0', fontWeight: 800 }}>{video.name}</p>
                        <button type="button" onClick={() => downloadVideo(video)} disabled={downloadingVideo === video.name} style={secondaryButtonStyle}>
                          {downloadingVideo === video.name ? 'جارٍ تنزيل الفيديو...' : 'تحميل الفيديو'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p style={{ color: 'var(--muted)', margin: 0 }}>
                  لا توجد فيديوهات ترويجية حالياً. يمكن للإدارة رفع فيديوهات بصيغة MP4 إلى حقيبة التسويق لتظهر هنا.
                </p>
              )}
            </div>
          </div>
          <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 17 }}>نصوص إعلانية جاهزة للنسخ</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 12 }}>
              {adScripts.map((script, index) => (
                <article key={index} style={{ border: '1px solid var(--border)', borderRadius: 16, padding: 14 }}>
                  <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, margin: '0 0 12px' }}>{script}</p>
                  <button type="button" onClick={() => copyText(script)} style={secondaryButtonStyle}>نسخ النص الإعلاني</button>
                </article>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
