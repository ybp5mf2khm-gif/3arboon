import React, { useState } from 'react';
import { supabase } from './supabaseClient';

export default function RegisterPage({ onCancel }) {
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bizName, setBizName] = useState('');
  const [city, setCity] = useState('');
  const [slug, setSlug] = useState('');

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [locating, setLocating] = useState(false);
  const [bio, setBio] = useState('');

  const [bankName, setBankName] = useState('CIH Bank');
  const [rib, setRib] = useState('');
  const [password, setPassword] = useState('');
  const [srvTitle, setSrvTitle] = useState('');
  const [totalPrice, setTotalPrice] = useState('');
  const [deposit, setDeposit] = useState('');
  const [loading, setLoading] = useState(false);

  const cleanSlugPreview = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');

  const handleSelectLogo = (e) => {
    const file = e.target.files ? e.target.files.item(0) : null;
    if (!file) return;
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleGenerateGpsLink = () => {
    if (!navigator.geolocation) {
      return alert('متصفحك لا يدعم تحديد الموقع التلقائي');
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = Number(position.coords.latitude).toFixed(6);
        const lng = Number(position.coords.longitude).toFixed(6);
        const domain = ['www', 'google', 'com'].join('.');
        const u = new URL(`https://${domain}/maps`);
        u.searchParams.set('q', `${lat},${lng}`);
        setGoogleMapsUrl(u.toString());
        alert('تم تحديد موقعك وإنشاء الرابط بنجاح');
      },
      () => {
        setLocating(false);
        alert('يرجى تفعيل GPS في الهاتف والسماح للمتصفح بالوصول للموقع.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };
  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    const cleanSlug = cleanSlugPreview;
    const cleanEmail = email.trim().toLowerCase();
    let userId;

    if (!cleanSlug) {
      alert('المرجو كتابة رابط مختصر صحيح بالحروف الإنجليزية');
      setLoading(false);
      return;
    }

    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { emailRedirectTo: window.location.origin }
      });

      if (!signUpError && signUpData.session) {
        userId = signUpData.user.id;
      } else {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
        });
        if (!signInError && signInData.session) {
          userId = signInData.user.id;
        } else if (signUpError) {
          throw signUpError;
        } else {
          throw new Error('إذا كان الحساب جديداً، أكّد بريدك الإلكتروني ثم أعد إرسال النموذج. إذا كان لديك حساب بالفعل، تحقق من كلمة المرور.');
        }
      }

      const cleanRib = rib.trim();
      const defaultHours = ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

      const { data: existingProvider, error: lookupError } = await supabase
        .from('providers')
        .select('id,user_id')
        .eq('user_id', userId)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (existingProvider) throw new Error('يوجد مشروع مرتبط بهذا الحساب بالفعل.');

      const { data: linkedProvider, error: linkError } = await supabase
        .from('providers')
        .update({ user_id: userId })
        .eq('email', cleanEmail)
        .is('user_id', null)
        .select('*')
        .maybeSingle();
      if (linkError) throw linkError;
      if (linkedProvider) {
        alert('مرحباً بعودتك! تم ربط مشروعك الحالي بحساب الدخول الآمن.');
        if (onCancel) onCancel(linkedProvider);
        return;
      }

      let uploadedLogoUrl = null;
      if (logoFile) {
        const ext = logoFile.name.split('.').pop();
        const fileName = 'logos/reg_' + Date.now() + '.' + ext;
        const { error: upErr } = await supabase.storage.from('public-assets').upload(fileName, logoFile);
        if (upErr) throw upErr;
        const { data: urlData } = supabase.storage.from('public-assets').getPublicUrl(fileName);
        uploadedLogoUrl = urlData.publicUrl;
      }

      const { data: prov, error: pErr } = await supabase
        .from('providers')
        .insert([{
          user_id: userId,
          owner_name: ownerName.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          business_name: bizName.trim(),
          city: city.trim(),
          slug: cleanSlug,
          logo_url: uploadedLogoUrl,
          google_maps_url: googleMapsUrl.trim() || null,
          bio: bio.trim() || null,
          bank_name: bankName,
          rib: cleanRib,
          payment_methods: [{ bank: bankName, account: cleanRib }],
          working_hours: defaultHours,
          is_active: false
        }])
        .select()
        .single();

      if (pErr) {
        throw new Error('هذا الرابط المختصر أو البريد الإلكتروني مستعمل مسبقاً: ' + pErr.message);
      }

      const { error: sErr } = await supabase.from('services').insert([{
        provider_id: prov.id,
        title: srvTitle.trim(),
        total_price: Number(totalPrice),
        deposit_amount: Number(deposit)
      }]);

      if (sErr) throw sErr;

      alert('مرحباً ' + ownerName + '! تم استلام طلب تسجيل مشروعك بنجاح. سيتم تفعيل حسابك من طرف الإدارة قريباً.');
      if (onCancel) onCancel(prov);
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };
  const pageFont = {
    fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif",
    direction: 'rtl',
    color: '#111827'
  };

  const sectionCard = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 18,
    marginBottom: 16
  };

  const labelStyle = {
    display: 'block',
    fontWeight: 700,
    fontSize: 12.5,
    color: 'var(--text)',
    marginBottom: 7
  };

  return (
    <div className="register-page-shell">
      <div className="card-modern register-page bg-white dark:bg-zinc-900 dark:border-zinc-800" style={{ ...pageFont, maxWidth: 760, margin: '0 auto', overflow: 'hidden' }}>
      <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)', color: '#ffffff', padding: '26px 20px 22px', textAlign: 'center' }}>
        <div style={{ position: 'absolute', top: -40, left: -40, width: 140, height: 140, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', color: '#e0e7ff', padding: '4px 14px', borderRadius: 999, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
          انضم إلى منصة عربون
        </span>
        <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 900 }}>تسجيل صاحب مشروع جديد</h2>
        <p style={{ margin: 0, color: '#e0e7ff', fontSize: 13 }}>أنشئ صفحة الحجز الخاصة بمشروعك في دقيقة واحدة</p>
      </div>

      <div style={{ padding: 20 }}>
        <form onSubmit={handleRegister} autoComplete="off">
          {/* القسم 1: بيانات صاحب المشروع */}
          <div style={sectionCard}>
            <div style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--text)', marginBottom: 14 }}>
              1. بيانات صاحب المشروع والمدينة
            </div>

            <label style={labelStyle}>الاسم الكامل لصاحب المشروع *</label>
            <input
              type="text"
              placeholder="مثال: أحمد العلوي"
              className="input-modern"
              style={{ background: '#ffffff', marginBottom: 12 }}
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              required
            />

            <label style={labelStyle}>البريد الإلكتروني (لتسجيل الدخول) *</label>
            <input
              type="email"
              placeholder="example@gmail.com"
              className="input-modern"
              style={{ background: '#ffffff', marginBottom: 12 }}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <label style={labelStyle}>رقم الهاتف (واتساب) *</label>
            <input
              type="tel"
              placeholder="06XXXXXXXX"
              className="input-modern"
              style={{ background: '#ffffff', marginBottom: 12 }}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />

            <label style={labelStyle}>اسم الصالون أو المشروع *</label>
            <input
              type="text"
              placeholder="مثال: صالون أمينة"
              className="input-modern"
              style={{ background: '#ffffff', marginBottom: 12 }}
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              required
            />

            <label style={labelStyle}>المدينة *</label>
            <input
              type="text"
              list="arboon-register-cities"
              placeholder="اختر أو اكتب مدينتك (مثال: مراكش، الدار البيضاء...)"
              className="input-modern"
              style={{ background: '#ffffff', marginBottom: 12 }}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
            />
            <datalist id="arboon-register-cities">
              <option value="الدار البيضاء" />
              <option value="الرباط" />
              <option value="مراكش" />
              <option value="طنجة" />
              <option value="فاس" />
              <option value="أكادير" />
              <option value="مكناس" />
              <option value="وجدة" />
              <option value="القنيطرة" />
              <option value="تطوان" />
              <option value="سلا" />
              <option value="المحمدية" />
              <option value="الجديدة" />
              <option value="بني ملال" />
              <option value="الناظور" />
              <option value="العيون" />
              <option value="خريبكة" />
              <option value="آسفي" />
              <option value="تازة" />
              <option value="الحسيمة" />
            </datalist>

            <label style={labelStyle}>الرابط المختصر (بالحروف الإنجليزية بدون فراغات) *</label>
            <input
              type="text"
              placeholder="مثال: amina-salon"
              className="input-modern"
              style={{ background: '#ffffff', direction: 'ltr', textAlign: 'left', marginBottom: 6 }}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              required
            />
            {cleanSlugPreview && (
              <div style={{ fontSize: 11.5, color: '#4f46e5', background: '#eef2ff', border: '1px solid #c7d2fe', padding: '6px 10px', borderRadius: 9, direction: 'ltr', textAlign: 'left', fontFamily: 'monospace' }}>
                {window.location.origin}/?p=<strong>{cleanSlugPreview}</strong>
              </div>
            )}
          </div>
          {/* القسم 2: اللوجو، الموقع، والمعلومات */}
          <div style={sectionCard}>
            <div style={{ fontWeight: 800, fontSize: 14.5, color: '#111827', marginBottom: 14 }}>
              2. هوية المحل والموقع (اختياري)
            </div>

            <div className="register-page__logo-row" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, background: '#ffffff', padding: 12, borderRadius: 14, border: '1px solid #cbd5e1' }}>
              {logoPreview ? (
                <img src={logoPreview} alt="Logo" className="register-page__logo-preview" style={{ width: 56, height: 56, borderRadius: '50%', objectFit: 'cover', border: '2px solid #4f46e5', flexShrink: 0 }} />
              ) : (
                <div className="register-page__logo-placeholder" style={{ width: 56, height: 56, borderRadius: 16, background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800, flexShrink: 0 }}>
                  شعار
                </div>
              )}
              <div style={{ flex: 1 }}>
                <label className="upload-dropzone" htmlFor="register-logo-upload">
                  <span className="upload-dropzone__icon" aria-hidden="true">↑</span>
                  <span className="upload-dropzone__copy">
                    <strong>صورة شعار المشروع</strong>
                    <span>{logoFile ? logoFile.name : 'اضغط لاختيار صورة مناسبة'}</span>
                  </span>
                  <input
                    id="register-logo-upload"
                    className="upload-dropzone__input"
                    type="file"
                    accept="image/*"
                    onChange={handleSelectLogo}
                  />
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ ...labelStyle, marginBottom: 0 }}>رابط الموقع على الخريطة:</label>
              <button
                type="button"
                onClick={handleGenerateGpsLink}
                disabled={locating}
                className="btn-modern-accent"
                style={{ padding: '6px 12px', borderRadius: 9, fontSize: 11.5 }}
              >
                {locating ? 'جاري التحديد...' : 'تحديد موقعي عبر GPS'}
              </button>
            </div>
            <input
              type="text"
              placeholder="اضغط زر تحديد الموقع أو الصق رابط خرائط جوجل"
              className="input-modern"
              style={{ background: '#ffffff', direction: 'ltr', textAlign: 'left', marginBottom: 12 }}
              value={googleMapsUrl}
              onChange={(e) => setGoogleMapsUrl(e.target.value)}
            />

            <label style={labelStyle}>معلومات عن المحل (العنوان والتخصص):</label>
            <textarea
              rows="2"
              placeholder="مثال: صالون حلاقة وتجميل - حي جليز مراكش..."
              className="input-modern"
              style={{ background: '#ffffff', resize: 'vertical' }}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          {/* القسم 3: الحساب البنكي وكلمة المرور */}
          <div style={sectionCard}>
            <div style={{ fontWeight: 800, fontSize: 14.5, color: '#111827', marginBottom: 14 }}>
              3. الحساب البنكي وأمان الحساب
            </div>

            <label style={labelStyle}>اسم البنك</label>
            <select
              className="input-modern"
              style={{ background: '#ffffff', marginBottom: 12 }}
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
            >
              <option value="CIH Bank">CIH Bank</option>
              <option value="التجاري وفا بنك">التجاري وفا بنك</option>
              <option value="البنك الشعبي">البنك الشعبي</option>
              <option value="Bank of Africa (BMCE)">Bank of Africa (BMCE)</option>
              <option value="البريد بنك">البريد بنك</option>
              <option value="CashPlus / Wafacash">كاش بلوس / وفاكاش</option>
              <option value="Orange Money / inwi money">أورنج موني / إنوي موني</option>
            </select>

            <label style={labelStyle}>رقم الحساب البنكي (RIB) أو رقم الهاتف *</label>
            <input
              type="text"
              placeholder="24 رقماً أو رقم الهاتف"
              className="input-modern"
              style={{ background: '#ffffff', direction: 'ltr', textAlign: 'left', marginBottom: 12 }}
              value={rib}
              onChange={(e) => setRib(e.target.value)}
              required
            />

            <label style={labelStyle}>كلمة المرور (6 أحرف على الأقل) *</label>
            <input
              type="password"
              name="arboon_new_password"
              autoComplete="new-password"
              minLength={6}
              placeholder="6 أحرف على الأقل"
              className="input-modern"
              style={{ background: '#ffffff', direction: 'ltr', textAlign: 'left' }}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {/* القسم 4: الخدمة الأولى */}
          <div style={sectionCard}>
            <div style={{ fontWeight: 800, fontSize: 14.5, color: '#111827', marginBottom: 14 }}>
              4. أضف خدمتك الأولى
            </div>

            <label style={labelStyle}>اسم الخدمة *</label>
            <input
              type="text"
              placeholder="مثال: حلاقة وتصفيف"
              className="input-modern"
              style={{ background: '#ffffff', marginBottom: 12 }}
              value={srvTitle}
              onChange={(e) => setSrvTitle(e.target.value)}
              required
            />

            <div style={{ display: 'flex', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <label style={labelStyle}>الثمن الكامل (درهم) *</label>
                <input
                  type="number"
                  placeholder="200"
                  className="input-modern"
                  style={{ background: '#ffffff' }}
                  value={totalPrice}
                  onChange={(e) => setTotalPrice(e.target.value)}
                  required
                />
              </div>
              <div style={{ flex: 1 }}>
                <label style={labelStyle}>مبلغ العربون (درهم) *</label>
                <input
                  type="number"
                  placeholder="50"
                  className="input-modern"
                  style={{ background: '#ffffff' }}
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-modern-primary"
            style={{ width: '100%', padding: 15, fontSize: 15 }}
          >
            {loading ? 'جاري الإنشاء...' : 'إنشاء صفحتي الآن'}
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="btn-modern-secondary"
            style={{ width: '100%', padding: 12, marginTop: 10, fontSize: 13.5 }}
          >
            إلغاء والعودة
          </button>
        </form>
      </div>
      </div>
    </div>
  );
}
