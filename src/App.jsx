import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import './theme.css';
import InstallAppBanner from './InstallAppBanner';
import ArboonLogo from './ArboonLogo.jsx';
import ChatBotWidget from './ChatBotWidget.jsx';
import BookingPage from './BookingPage.jsx';
import DashboardPage from './DashboardPage.jsx';
import RegisterPage from './RegisterPage.jsx';
import ClientPage from './ClientPage.jsx';
import AdminPage from './AdminPage.js';
import StaffPortalView from './StaffPortalView.jsx';
import { getSavedLang, applyAutoTranslation, runPageAutoTranslate } from './i18n.js';

export default function App() {
  const [view, setView] = useState('booking');
  const [provider, setProvider] = useState(null);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [allProviders, setAllProviders] = useState([]);
  const [allServices, setAllServices] = useState([]);
  const [allReviews, setAllReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const [lang, setLang] = useState(getSavedLang);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev && prev.message === message ? null : prev));
    }, 3400);
  };

  const handleLanguageChange = (newLang) => {
    setLang(newLang);
    applyAutoTranslation(newLang);
  };
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [loggedInStaff, setLoggedInStaff] = useState(null);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [sessionPin, setSessionPin] = useState('');

  const [aiSearchQuery, setAiSearchQuery] = useState('');
  const [aiSearching, setAiSearching] = useState(false);
  const [aiSearchResult, setAiSearchResult] = useState('');
  const [matchedProviders, setMatchedProviders] = useState([]);
    const [activeHowStep, setActiveHowStep] = useState(0);

  const params = new URLSearchParams(window.location.search);
  const isAdminRoute = params.get('admin') === 'true';
  const slug = params.get('p');

  const loadProviderDetails = async (prov, verifiedPin = '') => {
    setProvider(prov);
    const { data: srvs } = await supabase.from('services').select('*').eq('provider_id', prov.id);
    setServices(srvs || []);

    if (verifiedPin) {
      const { data: bks } = await supabase.rpc('get_provider_bookings_secure', {
        p_provider_id: prov.id,
        p_pin: verifiedPin
      });
      setBookings(bks || []);
    } else {
      setBookings([]);
    }

    const { data: revs } = await supabase.from('reviews').select('*').eq('provider_id', prov.id).order('created_at', { ascending: false });
    setReviews(revs || []);
  };

  const loadDirectory = async () => {
    const { data: provs } = await supabase.from('providers').select('*').eq('is_active', true);
    setAllProviders(provs || []);
    const { data: srvs } = await supabase.from('services').select('*');
    setAllServices(srvs || []);
    const { data: revs } = await supabase.from('reviews').select('*');
    setAllReviews(revs || []);
  };

  const loadData = async () => {
    if (isAdminRoute) {
      setLoading(false);
      return;
    }
    await loadDirectory();
    if (slug) {
      const { data: prov } = await supabase.from('providers').select('*').eq('slug', slug).single();
      if (prov && prov.is_active) {
        await loadProviderDetails(prov);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData().then(() => {
      if (lang !== 'ar') runPageAutoTranslate(lang);
    });
  }, []);
  const handleAiDirectorySearch = async (e) => {
    e.preventDefault();
    const q = aiSearchQuery.trim();
    if (!q) {
      setAiSearchResult('');
      setMatchedProviders([]);
      return;
    }

    const stopWords = ['ابحث', 'عن', 'البحث', 'بغيت', 'فين', 'محل', 'بائع', 'صالون', 'خدمة', 'اريد', 'أريد'];
    const keywords = q
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !stopWords.includes(w));
    const searchTerms = keywords.length > 0 ? keywords : [q.toLowerCase()];

    const directMatches = allProviders.filter((p) => {
      const pName = String(p.business_name || '').toLowerCase();
      const pBio = String(p.bio || '').toLowerCase();
      const pOwner = String(p.owner_name || '').toLowerCase();
      const pSrvs = allServices.filter((s) => s.provider_id === p.id);
      const srvsText = pSrvs.map((s) => String(s.title || '').toLowerCase()).join(' ');
      const fullText = pName + ' ' + pBio + ' ' + pOwner + ' ' + srvsText;
      return searchTerms.some((term) => fullText.includes(term));
    });
    setMatchedProviders(directMatches);

    setAiSearching(true);
    try {
      const directorySummary = allProviders.length > 0
        ? allProviders.map((p) => {
            const pSrvs = allServices.filter((s) => s.provider_id === p.id);
            const srvsStr = pSrvs.length > 0
              ? pSrvs.map((s) => s.title + ' (' + s.total_price + ' درهم)').join('، ')
              : 'خدمات متنوعة';
            return '- اسم المحل: ' + p.business_name + ' | الوصف: ' + (p.bio || 'غير محدد') + ' | الخدمات: ' + srvsStr;
          }).join('\n')
        : 'لا توجد محلات مسجلة حالياً';

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'ask_receptionist',
          businessName: 'منصة عربون - دليل المشاريع',
          providerContext: 'قائمة جميع المشاريع المسجلة في منصة عربون:\n' + directorySummary,
          question: q
        }
      });

      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        const replyText = data.result;
        setAiSearchResult(replyText);

        const aiMentioned = allProviders.filter((p) => {
          const bName = String(p.business_name || '').trim().toLowerCase();
          return bName && replyText.toLowerCase().includes(bName);
        });

        const combined = [...directMatches];
        aiMentioned.forEach((ap) => {
          if (!combined.some((c) => c.id === ap.id)) {
            combined.push(ap);
          }
        });
        setMatchedProviders(combined);
      }
    } catch {
      if (directMatches.length > 0) {
        setAiSearchResult('تم العثور على ' + directMatches.length + ' نتيجة مطابقة لبحثك:');
      } else {
        setAiSearchResult('لم يتم العثور على نتائج مطابقة لـ "' + q + '".');
      }
    } finally {
      setAiSearching(false);
    }
  };
  if (isAdminRoute) {
    return (
      <>
        <AdminPage />
        <ChatBotWidget allProviders={allProviders} allServices={allServices} />
      </>
    );
  }

  const handleProviderLogin = async (e) => {
    e.preventDefault();
    setLoginLoading(true);

    try {
      const { data: res, error } = await supabase.rpc('verify_arboon_login', {
        p_identifier: loginIdentifier.trim(),
        p_pin: pinInput.trim()
      });

      if (error) throw error;

      if (!res || res.status === 'not_found') {
        showToast('لم يتم العثور على حساب بهذا البريد الإلكتروني أو رقم الهاتف.', 'error');
      } else if (res.status === 'inactive') {
        showToast('حسابك بانتظار التفعيل من طرف إدارة المنصة.', 'warning');
      } else if (res.status === 'locked') {
        showToast(`تم إيقاف الدخول مؤقتاً. يرجى المحاولة بعد ${res.minutes_left || 15} دقيقة.`, 'error');
      } else if (res.status === 'wrong_pin') {
        showToast('الرمز السري غير صحيح.', 'error');
      } else if (res.status === 'ok' && res.role === 'owner') {
        const cleanPin = pinInput.trim();
        setSessionPin(cleanPin);
        await loadProviderDetails(res.provider, cleanPin);
        setLoggedInStaff(null);
        setIsUnlocked(true);
        setPinInput('');
        showToast('تم تسجيل الدخول إلى لوحة التحكم بنجاح.', 'success');
      } else if (res.status === 'ok' && res.role === 'staff') {
        const cleanPin = pinInput.trim();
        setSessionPin(cleanPin);
        setProvider(res.provider);
        setLoggedInStaff(res.staff);
        setIsUnlocked(true);
        setPinInput('');
        showToast(`مرحباً ${res.staff?.name || ''}، تم الدخول لبوابة الأخصائي.`, 'success');
      }
    } catch (err) {
      showToast('حدث خطأ أثناء تسجيل الدخول: ' + err.message, 'error');
    } finally {
      setLoginLoading(false);
    }
  };

  const getProviderRating = (provId) => {
    const provRevs = allReviews.filter((r) => r.provider_id === provId);
    if (provRevs.length === 0) return { avg: 'جديد', count: 0 };
    const sum = provRevs.reduce((acc, item) => acc + Number(item.rating || 5), 0);
    return { avg: (sum / provRevs.length).toFixed(1), count: provRevs.length };
  };

  const getMapsLink = (p) => {
    const raw = String(p.google_maps_url || '').trim();
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const coords = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (coords) {
      return 'https://google.com' + coords.at(1) + ',' + coords.at(2);
    }
    if (p.latitude && p.longitude) {
      return 'https://google.com' + p.latitude + ',' + p.longitude;
    }
    return null;
  };
  const appFont = { direction: lang === 'ar' ? 'rtl' : 'ltr', paddingBottom: !slug ? 76 : 16 };

  if (loading) {
    return (
      <div style={{ ...appFont, maxWidth: 490, margin: '14px auto', padding: '0 14px' }}>
        <div className="card-modern" style={{ overflow: 'hidden', padding: 0 }}>
          <div style={{ height: 185, background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)', padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
            <div style={{ width: 140, height: 22, borderRadius: 999, background: 'rgba(255,255,255,0.18)' }} />
            <div style={{ width: 190, height: 30, borderRadius: 12, background: 'rgba(255,255,255,0.22)' }} />
            <div style={{ width: '80%', height: 14, borderRadius: 8, background: 'rgba(255,255,255,0.15)' }} />
          </div>

          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ height: 46, borderRadius: 14, background: '#e2e8f0', opacity: 0.7 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ flex: 1, height: 42, borderRadius: 13, background: '#e2e8f0', opacity: 0.6 }} />
              <div style={{ flex: 1, height: 42, borderRadius: 13, background: '#e2e8f0', opacity: 0.6 }} />
            </div>

            {[1, 2].map((sk) => (
              <div key={sk} style={{ border: '1px solid #e2e8f0', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 50, height: 50, borderRadius: 16, background: '#e2e8f0', opacity: 0.75 }} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ width: '55%', height: 16, borderRadius: 8, background: '#e2e8f0', opacity: 0.8 }} />
                    <div style={{ width: '35%', height: 12, borderRadius: 6, background: '#e2e8f0', opacity: 0.55 }} />
                  </div>
                  <div style={{ width: 76, height: 34, borderRadius: 11, background: '#e2e8f0', opacity: 0.7 }} />
                </div>
                <div style={{ width: '90%', height: 12, borderRadius: 6, background: '#e2e8f0', opacity: 0.5 }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div style={appFont}>
      {toast && (
        <div
          onClick={() => setToast(null)}
          style={{
            position: 'fixed',
            top: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10000,
            width: 'calc(100% - 28px)',
            maxWidth: 440,
            padding: '12px 16px',
            borderRadius: 14,
            fontSize: 13,
            fontWeight: 800,
            textAlign: 'center',
            cursor: 'pointer',
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.22)',
            background: toast.type === 'error' ? '#fef2f2' : toast.type === 'success' ? '#ecfdf5' : '#312e81',
            color: toast.type === 'error' ? '#991b1b' : toast.type === 'success' ? '#065f46' : '#ffffff',
            border: toast.type === 'error' ? '1px solid #fecaca' : toast.type === 'success' ? '1px solid #a7f3d0' : '1px solid #4f46e5'
          }}
        >
          {toast.message}
        </div>
      )}

      <InstallAppBanner />

      {(slug || view !== 'booking') && (
        <div style={{
          maxWidth: 470,
          margin: '12px auto 0',
          padding: '10px 16px',
          background: '#ffffff',
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          border: '1px solid rgba(226, 232, 240, 0.9)',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          boxSizing: 'border-box'
        }}>
          <ArboonLogo
            variant="default"
            onClick={() => {
              if (slug) {
                window.location.href = '/';
              } else {
                setIsUnlocked(false);
                setLoggedInStaff(null);
                setView('booking');
              }
            }}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select
              value={lang}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label="Language"
              className="notranslate"
              style={{
                padding: '6px 8px',
                borderRadius: 10,
                border: '1px solid #e0e7ff',
                background: '#f8faff',
                color: '#312e81',
                fontSize: 11.5,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: 'inherit'
              }}
            >
              <option value="ar">العربية</option>
              <option value="fr">FR</option>
              <option value="en">EN</option>
            </select>

            {view === 'dashboard' && isUnlocked && (
              <button
                type="button"
                onClick={() => {
                  setIsUnlocked(false);
                  setLoggedInStaff(null);
                  setLoginIdentifier('');
                  setPinInput('');
                  showToast('تم تسجيل الخروج بنجاح.');
                }}
                className="btn-modern-secondary"
                style={{ padding: '7px 12px', fontSize: 12, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c' }}
              >
                تسجيل الخروج
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (slug && view === 'booking') {
                  window.location.href = '/';
                } else {
                  setIsUnlocked(false);
                  setLoggedInStaff(null);
                  setView('booking');
                }
              }}
              className="btn-modern-secondary"
              style={{ padding: '7px 13px', fontSize: 12, color: '#4f46e5', background: '#f8faff', borderColor: '#e0e7ff' }}
            >
              {slug && view === 'dashboard' ? 'صفحة الحجز' : 'الرئيسية'}
            </button>
          </div>
        </div>
      )}
      {view === 'register' && (
        <div style={{ padding: '0 12px 12px' }}>
          <RegisterPage onCancel={() => setView('booking')} />
        </div>
      )}

      {view === 'client' && (
        <div style={{ padding: '0 12px 12px' }}>
          <ClientPage onBack={() => setView('booking')} />
        </div>
      )}

      {!slug && view === 'booking' && (() => {
        const displayedProviders = (aiSearchQuery.trim() && matchedProviders.length > 0)
          ? matchedProviders
          : allProviders;

        return (
          <div style={{ padding: 14, maxWidth: 490, margin: '12px auto' }}>
            <div className="card-modern" style={{ overflow: 'hidden' }}>
              <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 55%, #6366f1 100%)', color: '#ffffff', padding: '22px 22px 26px', textAlign: 'center' }}>
                <div style={{ position: 'absolute', top: -50, left: -50, width: 170, height: 170, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.16) 0%, transparent 70%)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', bottom: -60, right: -40, width: 190, height: 190, borderRadius: '50%', background: 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, transparent 70%)', pointerEvents: 'none' }} />

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
                  <select
                    value={lang}
                    onChange={(e) => handleLanguageChange(e.target.value)}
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

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255, 255, 255, 0.14)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255, 255, 255, 0.25)', padding: '5px 14px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, marginBottom: 14 }}>
                  <span className="live-dot-wrap">
                    <span className="live-dot-ring" />
                    <span className="live-dot-core" />
                  </span>
                  <span>منصة الحجز الفوري وتأكيد المواعيد بالمغرب</span>
                </div>

                <div style={{ marginBottom: 10 }}>
                  <ArboonLogo
                    variant="light"
                    onClick={() => {
                      setView('booking');
                      setAiSearchQuery('');
                      setAiSearchResult('');
                      setMatchedProviders([]);
                    }}
                  />
                </div>

                <p style={{ color: '#e0e7ff', fontSize: 13, lineHeight: 1.7, margin: '0 auto', maxWidth: 360 }}>
                  احجز موعدك بسهولة مع الصالونات والمشاريع المعتمدة، أو أنشئ صفحة حجز احترافية لمشروعك في دقيقة واحدة.
                </p>
              </div>
              <div style={{ padding: 20 }}>
                <button
                  type="button"
                  onClick={() => setView('register')}
                  className="btn-modern-primary"
                  style={{ width: '100%', marginBottom: 10, fontSize: 14.5 }}
                >
                  إنشاء صفحة حجز لمشروعك مجاناً
                </button>
                {/* شريط المسار الانسيابي التفاعلي (Modern Interactive Timeline) */}
                <div style={{
                  position: 'relative',
                  background: 'linear-gradient(145deg, rgba(79, 70, 229, 0.08) 0%, rgba(16, 185, 129, 0.06) 100%)',
                  border: '1px solid rgba(99, 102, 241, 0.28)',
                  borderRadius: 18,
                  padding: '16px 14px 14px',
                  marginBottom: 18,
                  overflow: 'hidden'
                }}>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 14
                  }}>
                    <span style={{ fontSize: 12, fontWeight: 900, color: '#a5b4fc', letterSpacing: 0.2 }}>
                      كيف تبدأ على عربون؟
                    </span>
                    <span style={{
                      fontSize: 10.5,
                      fontWeight: 800,
                      color: '#34d399',
                      background: 'rgba(16, 185, 129, 0.14)',
                      border: '1px solid rgba(52, 211, 153, 0.3)',
                      padding: '2px 9px',
                      borderRadius: 999
                    }}>
                      في أقل من دقيقة
                    </span>
                  </div>

                  {/* المسار المتصل */}
                  <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    <div style={{
                      position: 'absolute',
                      top: 17,
                      right: '16%',
                      left: '16%',
                      height: 2.5,
                      background: 'linear-gradient(90deg, #10b981 0%, #6366f1 50%, #4f46e5 100%)',
                      borderRadius: 99,
                      opacity: 0.45,
                      zIndex: 0
                    }} />

                    {[
                      {
                        step: '01',
                        title: 'أنشئ صفحتك',
                        detail: 'سجّل اسم مشروعك، أضف خدماتك، وحدد قيمة العربون وساعات العمل في 60 ثانية.'
                      },
                      {
                        step: '02',
                        title: 'شارك الرابط',
                        detail: 'ضع رابط صفحتك في بايو إنستغرام وتيك توك أو أرسله مباشرة لزبائنك في واتساب.'
                      },
                      {
                        step: '03',
                        title: 'أكّد الحجوزات',
                        detail: 'استقبل طلبات الحجز مع فحص تلقائي لوصل التحويل وتذكرة QR لكل زبون.'
                      }
                    ].map((item, idx) => {
                      const isSelected = activeHowStep === idx;
                      return (
                        <button
                          key={item.step}
                          type="button"
                          onClick={() => setActiveHowStep(idx)}
                          style={{
                            position: 'relative',
                            zIndex: 1,
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            cursor: 'pointer',
                            fontFamily: 'inherit'
                          }}
                        >
                          <span style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            background: isSelected
                              ? 'linear-gradient(135deg, #4f46e5 0%, #10b981 100%)'
                              : 'rgba(30, 41, 59, 0.9)',
                            border: isSelected ? '2px solid #ffffff' : '1.5px solid rgba(129, 140, 248, 0.45)',
                            color: '#ffffff',
                            fontSize: 12,
                            fontWeight: 900,
                            fontFamily: 'monospace',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: isSelected ? '0 0 0 4px rgba(99, 102, 241, 0.25)' : 'none',
                            transform: isSelected ? 'scale(1.08)' : 'scale(1)',
                            transition: 'all 0.22s ease'
                          }}>
                            {item.step}
                          </span>

                          <span style={{
                            marginTop: 7,
                            fontSize: 11.5,
                            fontWeight: isSelected ? 900 : 700,
                            color: isSelected ? '#ffffff' : '#94a3b8',
                            transition: 'color 0.2s ease'
                          }}>
                            {item.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* بطاقة الشرح التفاعلية للخطوة المختارة */}
                  <div style={{
                    marginTop: 12,
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'rgba(15, 23, 42, 0.55)',
                    border: '1px solid rgba(148, 163, 184, 0.18)',
                    fontSize: 12,
                    lineHeight: 1.6,
                    color: '#e2e8f0',
                    textAlign: 'center'
                  }}>
                    {[
                      'سجّل اسم مشروعك، أضف خدماتك، وحدد قيمة العربون وساعات العمل في 60 ثانية.',
                      'ضع رابط صفحتك في بايو إنستغرام وتيك توك أو أرسله مباشرة لزبائنك في واتساب.',
                      'استقبل طلبات الحجز مع فحص تلقائي لوصل التحويل وتذكرة QR لكل زبون.'
                    ][activeHowStep]}
                  </div>
                </div>


                {allProviders.length > 0 && (
                  <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 14, marginBottom: 20 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81', marginBottom: 8 }}>
                      البحث عن مشروع أو خدمة
                    </div>
                    <form onSubmit={handleAiDirectorySearch} style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        placeholder="اكتب اسم المحل أو الخدمة المطلوبة..."
                        value={aiSearchQuery}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAiSearchQuery(val);
                          if (!val.trim()) {
                            setAiSearchResult('');
                            setMatchedProviders([]);
                          }
                        }}
                        className="input-modern"
                        style={{ flex: 2, padding: '10px 12px', background: '#ffffff' }}
                      />
                      <button
                        type="submit"
                        disabled={aiSearching}
                        className="btn-modern-primary"
                        style={{ padding: '0 18px', borderRadius: 12, fontSize: 13, whiteSpace: 'nowrap' }}
                      >
                        {aiSearching ? 'جاري...' : 'بحث'}
                      </button>
                    </form>

                    {aiSearchResult && (
                      <div style={{ marginTop: 10, background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 12, padding: 12, fontSize: 12.5, color: '#1e293b', lineHeight: 1.6 }}>
                        {aiSearchResult}
                        {matchedProviders.length > 0 && (
                          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {matchedProviders.map((mp) => (
                              <a
                                key={mp.id}
                                href={'/?p=' + mp.slug}
                                className="btn-modern-secondary"
                                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', textDecoration: 'none', color: '#0f172a' }}
                              >
                                <span style={{ fontWeight: 800 }}>{mp.business_name}</span>
                                <span style={{ color: '#4f46e5', fontSize: 12, fontWeight: 800 }}>دخول للحجز ←</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {displayedProviders.length > 0 && (
                  <div style={{ marginBottom: 22 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0f172a' }}>
                        المشاريع والصالونات المعتمدة ({displayedProviders.length})
                      </h3>
                      {aiSearchQuery.trim() && matchedProviders.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAiSearchQuery('');
                            setAiSearchResult('');
                            setMatchedProviders([]);
                          }}
                          className="btn-modern-secondary"
                          style={{ padding: '5px 10px', fontSize: 11, borderRadius: 8 }}
                        >
                          عرض الكل
                        </button>
                      )}
                    </div>

                    {displayedProviders.map((p) => {
                      const pServices = allServices.filter((s) => s.provider_id === p.id);
                      const ratingObj = getProviderRating(p.id);
                      const mapsUrl = getMapsLink(p);
                      const firstLetter = String(p.business_name || 'ع').trim().charAt(0);

                      return (
                        <div key={p.id} className="card-modern card-modern-hover" style={{ padding: 16, marginBottom: 14 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              {p.logo_url ? (
                                <img
                                  src={p.logo_url}
                                  alt={p.business_name}
                                  style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '2px solid #e0e7ff', background: '#ffffff' }}
                                />
                              ) : (
                                <div style={{ width: 52, height: 52, borderRadius: 16, background: 'linear-gradient(135deg, #4f46e5, #6366f1)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 20, flexShrink: 0 }}>
                                  {firstLetter}
                                </div>
                              )}
                              <div>
                                <h4 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0f172a' }}>{p.business_name}</h4>
                                {mapsUrl ? (
                                  <a
                                    href={mapsUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                      display: 'inline-block',
                                      marginTop: 4,
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: '#4f46e5',
                                      textDecoration: 'none'
                                    }}
                                  >
                                    الموقع على الخريطة ↗
                                  </a>
                                ) : (
                                  <span style={{ display: 'inline-block', marginTop: 3, fontSize: 11.5, color: '#64748b' }}>
                                    المغرب
                                  </span>
                                )}
                              </div>
                            </div>

                            <a
                              href={'/?p=' + p.slug}
                              className="btn-modern-accent"
                              style={{ textDecoration: 'none', padding: '10px 15px', fontSize: 12.5, whiteSpace: 'nowrap', flexShrink: 0 }}
                            >
                              احجز الآن
                            </a>
                          </div>

                          {p.bio && (
                            <p style={{ margin: '12px 0 0', fontSize: 12.5, color: '#475569', background: '#f8fafc', padding: '9px 12px', borderRadius: 11, border: '1px solid #f1f5f9', lineHeight: 1.6 }}>
                              {p.bio}
                            </p>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9', fontSize: 12 }}>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              التقييم: <span style={{ color: '#4f46e5' }}>{ratingObj.avg}</span>{' '}
                              <span style={{ color: '#64748b', fontWeight: 600 }}>
                                ({ratingObj.count > 0 ? ratingObj.count + ' تقييم' : 'جديد'})
                              </span>
                            </div>
                            <a href={'/?p=' + p.slug} style={{ color: '#4f46e5', fontWeight: 700, textDecoration: 'none' }}>
                              عرض جميع الخدمات ↗
                            </a>
                          </div>

                          {pServices.length > 0 && (
                            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {pServices.slice(0, 2).map((s) => (
                                <div key={s.id} style={{ background: '#f8faff', padding: '8px 11px', borderRadius: 10, border: '1px solid #eef2ff', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{s.title}</span>
                                  <span style={{ color: '#059669', fontWeight: 700 }}>{s.total_price} درهم (عربون: {s.deposit_amount})</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {view !== 'register' && view !== 'client' && !(!slug && view === 'booking') && (
        <div style={{ padding: '0 12px 12px' }}>
          {view === 'booking' ? (
            <>
              {provider ? (
                <BookingPage
                  provider={provider}
                  services={services}
                  reviews={reviews}
                  onSuccess={() => loadProviderDetails(provider)}
                />
              ) : (
                <div className="card-modern" style={{ textAlign: 'center', padding: 28, maxWidth: 470, margin: '0 auto', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
                  <h3 style={{ margin: '0 0 8px', fontWeight: 800, color: '#0f172a', fontSize: 18 }}>هذه الصفحة غير متوفرة</h3>
                  <p style={{ color: '#64748b', fontSize: 13, marginBottom: 18 }}>قد يكون الرابط غير صحيح أو أن الحساب بانتظار التفعيل.</p>
                  <button
                    type="button"
                    onClick={() => { window.location.href = '/'; }}
                    className="btn-modern-primary"
                    style={{ padding: '11px 22px' }}
                  >
                    الانتقال للصفحة الرئيسية
                  </button>
                </div>
              )}

              <div style={{ textAlign: 'center', marginTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsUnlocked(false);
                    setLoggedInStaff(null);
                    setView('dashboard');
                  }}
                  style={{ background: 'none', border: 'none', color: '#334155', fontSize: 12.5, fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  دخول صاحب المشروع أو الطاقم
                </button>
                <button
                  type="button"
                  onClick={() => setView('register')}
                  style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  إنشاء صفحة حجز لمشروعك مجاناً
                </button>
              </div>
            </>
          ) : (
            <>
              {!isUnlocked ? (
                <div className="card-modern" style={{ maxWidth: 470, margin: '0 auto', overflow: 'hidden', textAlign: 'center', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
                  <div style={{ background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)', color: '#ffffff', padding: '26px 20px 22px' }}>
                    <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', color: '#e0e7ff', padding: '3px 12px', borderRadius: 999, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
                      بوابة الإدارة وفريق العمل
                    </span>
                    <h3 style={{ margin: '0 0 4px', fontWeight: 800, fontSize: 20 }}>تسجيل الدخول</h3>
                    <p style={{ fontSize: 12.5, color: '#e0e7ff', margin: 0 }}>أدخل البريد الإلكتروني أو الهاتف والرمز السري</p>
                  </div>
                  <form onSubmit={handleProviderLogin} autoComplete="off" style={{ padding: 22 }}>
                    <input
                      type="text"
                      name="arboon_user_id"
                      autoComplete="off"
                      placeholder="البريد الإلكتروني أو رقم الهاتف"
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      className="input-modern"
                      style={{ textAlign: 'center', marginBottom: 12 }}
                      required
                    />
                    <input
                      type="password"
                      name="arboon_secret_pin"
                      autoComplete="new-password"
                      inputMode="numeric"
                      maxLength={8}
                      placeholder="••••••"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      className="input-modern"
                      style={{ fontSize: 20, textAlign: 'center', letterSpacing: 8, marginBottom: 16 }}
                      required
                    />
                    <button
                      type="submit"
                      disabled={loginLoading}
                      className="btn-modern-primary"
                      style={{ width: '100%', padding: 13 }}
                    >
                      {loginLoading ? 'جاري التحقق...' : 'دخول'}
                    </button>
                  </form>
                </div>
              ) : loggedInStaff ? (
                <StaffPortalView staffMember={loggedInStaff} provider={provider} staffPin={sessionPin} />
              ) : (
                <DashboardPage
                  provider={provider}
                  bookings={bookings}
                  services={services}
                  ownerPin={sessionPin}
                  onRefresh={() => loadProviderDetails(provider, sessionPin)}
                />
              )}
            </>
          )}
        </div>
      )}
      {!slug && (
        <nav
          aria-label="التنقل السريع"
          style={{
            position: 'fixed',
            bottom: 0,
            left: '50%',
            transform: 'translateX(-50%)',
            width: '100%',
            maxWidth: 490,
            background: '#ffffff',
            borderTop: '1px solid #e2e8f0',
            boxShadow: '0 -6px 20px rgba(15, 23, 42, 0.06)',
            display: 'flex',
            justifyContent: 'space-around',
            alignItems: 'center',
            padding: '8px 10px',
            zIndex: 9990,
            boxSizing: 'border-box'
          }}
        >
          {[
            { id: 'booking', label: 'الرئيسية', icon: '⌂' },
            { id: 'client', label: 'تتبع حجوزاتي', icon: '✓' },
            { id: 'dashboard', label: 'لوحة التحكم', icon: '⚙' }
          ].map((navItem) => {
            const isCurrent = view === navItem.id;
            return (
              <button
                key={navItem.id}
                type="button"
                onClick={() => {
                  if (navItem.id === 'dashboard') {
                    setIsUnlocked(false);
                    setLoggedInStaff(null);
                  }
                  setView(navItem.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  flex: 1,
                  background: isCurrent ? '#eef2ff' : 'transparent',
                  border: 'none',
                  borderRadius: 12,
                  padding: '6px 4px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  color: isCurrent ? '#4f46e5' : '#64748b',
                  fontWeight: isCurrent ? 800 : 600,
                  transition: 'all 0.2s ease'
                }}
              >
                <span style={{ fontSize: 16, lineHeight: 1 }}>{navItem.icon}</span>
                <span style={{ fontSize: 11.5 }}>{navItem.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      <ChatBotWidget
        allProviders={allProviders}
        allServices={allServices}
        currentProvider={slug ? provider : null}
        currentServices={slug ? services : []}
        onBookingCreated={() => {
          if (provider) loadProviderDetails(provider);
        }}
      />
    </div>
  );
}
