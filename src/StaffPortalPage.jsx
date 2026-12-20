import React, { useEffect, useState } from 'react';
import { publicSupabase } from './supabaseClient';
import StaffPortalView from './StaffPortalView';

const getStaffRouteParams = () => {
  const params = new URLSearchParams(window.location.search);
  return {
    projectSlug: params.get('p') || '',
    staffId: params.get('staff') || ''
  };
};

export default function StaffPortalPage() {
  const [{ projectSlug, staffId }] = useState(getStaffRouteParams);
  const [provider, setProvider] = useState(null);
  const [staffMember, setStaffMember] = useState(null);
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const loadProvider = async () => {
      if (!projectSlug || !staffId) {
        setError('رابط بوابة الأخصائي غير مكتمل.');
        setLoading(false);
        return;
      }

      const { data, error: providerError } = await publicSupabase
        .from('providers')
        .select('id, business_name, slug, is_active')
        .eq('slug', projectSlug)
        .eq('is_active', true)
        .maybeSingle();

      if (!active) return;
      if (providerError || !data) {
        setError('تعذر العثور على المشروع المحدد.');
      } else {
        setProvider(data);
      }
      setLoading(false);
    };

    loadProvider();
    return () => {
      active = false;
    };
  }, [projectSlug, staffId]);

  const verifyPin = async (event) => {
    event.preventDefault();
    setError('');

    if (!/^\d{4,6}$/.test(pin)) {
      setError('أدخل رمزاً رقمياً من 4 إلى 6 خانات.');
      return;
    }

    setVerifying(true);
    const { data, error: verifyError } = await publicSupabase.rpc('verify_staff_access', {
      p_project_slug: projectSlug,
      p_staff_id: staffId,
      p_pin: pin
    });
    setVerifying(false);

    if (verifyError || !Array.isArray(data) || data.length === 0) {
      setError('الرمز غير صحيح أو أن حساب الأخصائي غير نشط.');
      return;
    }

    setStaffMember(data[0]);
  };

  if (loading) {
    return (
      <main className="staff-portal-shell" aria-live="polite">
        <div className="staff-portal-card">جارٍ تحميل بوابة الأخصائي...</div>
      </main>
    );
  }

  if (staffMember && provider) {
    return (
      <main className="staff-portal-shell">
        <StaffPortalView
          staffMember={staffMember}
          provider={provider}
          staffPin={pin}
          onLogout={() => {
            setStaffMember(null);
            setPin('');
          }}
        />
      </main>
    );
  }

  return (
    <main className="staff-portal-shell">
      <section className="staff-portal-card staff-portal-login" aria-labelledby="staff-login-title">
        <div className="staff-portal-mark" aria-hidden="true">A</div>
        <p className="staff-portal-eyebrow">{provider?.business_name || 'بوابة الأخصائيين'}</p>
        <h1 id="staff-login-title">دخول جدول المواعيد</h1>
        <p>أدخل رمز المرور المخصص لك لعرض مواعيدك فقط.</p>

        <form onSubmit={verifyPin}>
          <label htmlFor="staff-pin">رمز المرور</label>
          <input
            id="staff-pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={6}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••"
            autoFocus
          />
          {error && <div className="staff-portal-error" role="alert">{error}</div>}
          <button type="submit" disabled={verifying || !provider}>
            {verifying ? 'جارٍ التحقق...' : 'دخول'}
          </button>
        </form>
      </section>
    </main>
  );
}
