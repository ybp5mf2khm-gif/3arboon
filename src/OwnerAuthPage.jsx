import React, { useState } from 'react';
import { supabase } from './supabaseClient';

export default function OwnerAuthPage({ initialMode = 'login', onAuthenticated, onPasswordUpdated }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setErrorMessage('');

    try {
      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
          redirectTo: `${window.location.origin}/reset-password?role=owner`
        });
        if (error) throw error;
        setMessage('إذا كان البريد مسجلاً، فستصلك رسالة لإعادة تعيين كلمة المرور.');
        return;
      }

      if (mode === 'update-password') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage('تم تحديث كلمة المرور بنجاح.');
        window.history.replaceState({}, '', window.location.pathname + window.location.search);
        if (onPasswordUpdated) await onPasswordUpdated();
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password
      });
      if (error) throw error;
      if (!data.session) throw new Error('تعذر إنشاء جلسة دخول. يرجى المحاولة مرة أخرى.');
      onAuthenticated(data.session);
    } catch (error) {
      setErrorMessage(error.message || 'تعذر إكمال العملية.');
    } finally {
      setLoading(false);
    }
  };

  const isRecovery = mode === 'update-password';
  const isForgot = mode === 'forgot';

  return (
    <div className="owner-auth-shell">
      <section className="owner-auth card-modern" aria-labelledby="owner-auth-title">
        <aside className="owner-auth__welcome" aria-label="مزايا الانضمام إلى عربون">
        <span className="owner-auth__welcome-label">عربون لأصحاب المشاريع</span>
        <h2>مساحة واحدة<br />لتنمية مشروعك</h2>
        <p>انضم إلى مجتمع من المشاريع المحلية، واجعل إدارة الحجوزات أسهل لعملائك ولك.</p>
        <ul className="owner-auth__benefits">
          <li><span aria-hidden="true">✓</span> صفحة حجز خاصة باسم مشروعك</li>
          <li><span aria-hidden="true">✓</span> إدارة واضحة للحجوزات والعملاء</li>
          <li><span aria-hidden="true">✓</span> متابعة العربون والخدمات بسهولة</li>
        </ul>
        <div className="owner-auth__welcome-foot">تجربة أبسط، ووقت أكثر لما تحب أن تقدّمه.</div>
        </aside>

        <div className="owner-auth__panel">
        <header className="owner-auth__header">
          <span className="owner-auth__eyebrow">حساب صاحب المشروع</span>
          <h1 id="owner-auth-title">
            {isRecovery ? 'تعيين كلمة مرور جديدة' : isForgot ? 'استعادة كلمة المرور' : 'مرحباً بعودتك'}
          </h1>
          <p>
            {isRecovery
              ? 'اختر كلمة مرور قوية لحماية حسابك.'
              : isForgot
                ? 'سنرسل لك رابطاً آمناً لإعادة تعيين كلمة المرور.'
                : 'سجّل الدخول لإدارة الحجوزات ومشروعك.'}
          </p>
        </header>

        <form className="owner-auth__form" onSubmit={submit}>
          <label htmlFor="owner-email">البريد الإلكتروني</label>
          <input
            id="owner-email"
            className="input-modern"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required={!isRecovery}
            disabled={isRecovery}
            placeholder="name@example.com"
          />

          {!isForgot && (
            <>
              <label htmlFor="owner-password">{isRecovery ? 'كلمة المرور الجديدة' : 'كلمة المرور'}</label>
              <input
                id="owner-password"
                className="input-modern"
                type="password"
                autoComplete={isRecovery ? 'new-password' : 'current-password'}
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                placeholder={isRecovery ? '6 أحرف على الأقل' : 'أدخل كلمة المرور'}
              />
            </>
          )}

          {mode === 'login' && (
            <p className="owner-auth__legacy-note">
              لديك حساب قديم؟ سجّل الدخول بالبريد الإلكتروني نفسه لربط مشروعك بحسابك الآمن.
            </p>
          )}

          {errorMessage && <p className="owner-auth__message owner-auth__message--error" role="alert">{errorMessage}</p>}
          {message && <p className="owner-auth__message" role="status">{message}</p>}

          <button className="btn-modern-primary owner-auth__submit" type="submit" disabled={loading}>
            {loading
              ? 'يرجى الانتظار...'
              : isRecovery
                ? 'حفظ كلمة المرور'
                : isForgot
                  ? 'إرسال رابط الاستعادة'
                  : 'تسجيل الدخول'}
          </button>
        </form>

        {!isRecovery && (
          <button
            type="button"
            className="owner-auth__link"
            onClick={() => {
              setMode(isForgot ? 'login' : 'forgot');
              setErrorMessage('');
              setMessage('');
            }}
          >
            {isForgot ? 'العودة إلى تسجيل الدخول' : 'نسيت كلمة المرور؟'}
          </button>
        )}
        </div>
      </section>
    </div>
  );
}
