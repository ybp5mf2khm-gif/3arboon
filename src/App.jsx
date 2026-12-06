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
import LandingPortal from './LandingPortal.jsx';
import { getSavedLang, applyAutoTranslation, runPageAutoTranslate } from './i18n.js';

export default function App() {
  const [view, setView] = useState('booking');
  const [userRole, setUserRole] = useState(null); // null | 'client' | 'owner'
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
    const [selectedCity, setSelectedCity] = useState('all');

  const availableCities = [...new Set(
    allProviders
      .map((p) => String(p.city || '').trim())
      .filter((c) => c.length > 0)
  )];

  const matchesCityFilter = (p) => {
    if (selectedCity === 'all') return true;
    return String(p.city || '').trim() === selectedCity;
  };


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
  const appFont = { direction: lang === 'ar' ? 'rtl' : 'ltr', paddingBottom: (!slug && userRole) ? 76 : 16 };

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
            <div className="skeleton-box" style={{ height: 46, borderRadius: 14, background: '#e2e8f0' }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="skeleton-box" style={{ flex: 1, height: 42, borderRadius: 13, background: '#e2e8f0' }} />
              <div className="skeleton-box" style={{ flex: 1, height: 42, borderRadius: 13, background: '#e2e8f0' }} />
            </div>

            {[1, 2].map((sk) => (
              <div key={sk} style={{ border: '1px solid #e2e8f0', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div className="skeleton-box" style={{ width: 50, height: 50, borderRadius: 16, background: '#e2e8f0' }} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="skeleton-box" style={{ width: '55%', height: 16, borderRadius: 8, background: '#e2e8f0' }} />
                    <div className="skeleton-box" style={{ width: '35%', height: 12, borderRadius: 6, background: '#e2e8f0' }} />
                  </div>
                  <div className="skeleton-box" style={{ width: 76, height: 34, borderRadius: 11, background: '#e2e8f0' }} />
                </div>
                <div className="skeleton-box" style={{ width: '90%', height: 12, borderRadius: 6, background: '#e2e8f0' }} />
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

      {(slug || userRole !== null) && (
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
                setUserRole(null);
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
                  setUserRole(null);
                  setView('booking');
                }
              }}
              className="btn-modern-secondary"
              style={{ padding: '7px 13px', fontSize: 12, color: '#4f46e5', background: '#f8faff', borderColor: '#e0e7ff' }}
            >
              {slug && view === 'dashboard' ? 'صفحة الحجز' : 'البوابة'}
            </button>
          </div>
        </div>
      )}

      {!slug && userRole === null && (
        <LandingPortal
          lang={lang}
          onLanguageChange={handleLanguageChange}
          providersCount={allProviders.length}
          onSelectClient={() => {
            setUserRole('client');
            setView('booking');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectOwner={() => {
            setUserRole('owner');
            setIsUnlocked(false);
            setLoggedInStaff(null);
            setView('dashboard');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
      {!slug && userRole === 'client' && (
        <div style={{ maxWidth: 470, margin: '0 auto', padding: '10px 16px', background: '#ffffff', borderLeft: '1px solid rgba(226, 232, 240, 0.9)', borderRight: '1px solid rgba(226, 232, 240, 0.9)', borderBottom: '1px solid #f1f5f9', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: 4, borderRadius: 12 }}>
            <button
              type="button"
              onClick={() => setView('booking')}
              style={{
                flex: 1,
                padding: '9px 8px',
                borderRadius: 9,
                border: 'none',
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: 'inherit',
                background: view === 'booking' ? '#10b981' : 'transparent',
                color: view === 'booking' ? '#ffffff' : '#64748b',
                transition: 'all 0.2s ease'
              }}
            >
              تصفح المحلات والعروض
            </button>
            <button
              type="button"
              onClick={() => setView('client')}
              style={{
                flex: 1,
                padding: '9px 8px',
                borderRadius: 9,
                border: 'none',
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: 'inherit',
                background: view === 'client' ? '#10b981' : 'transparent',
                color: view === 'client' ? '#ffffff' : '#64748b',
                transition: 'all 0.2s ease'
              }}
            >
              حسابي وتذاكري
            </button>
          </div>
        </div>
      )}

      {view === 'client' && (
        <div style={{ padding: '0 12px 12px' }}>
          <ClientPage
            onBack={() => {
              setView('booking');
            }}
          />
        </div>
      )}

      {!slug && userRole === 'client' && view === 'booking' && (() => {
               const baseProviders = (aiSearchQuery.trim() && matchedProviders.length > 0)
          ? matchedProviders
          : allProviders;
        const displayedProviders = baseProviders.filter(matchesCityFilter);


        return (
          <div style={{ padding: '0 12px 14px', maxWidth: 490, margin: '0 auto' }}>
            <div className="card-modern" style={{ overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
              <div style={{ padding: '18px 20px 6px' }}>
                <h2 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 900 }}>
                  تصفح المحلات والخدمات المتاحة
                </h2>
                <p style={{ margin: '0 0 14px', fontSize: 12.5, opacity: 0.75 }}>
                  اختر الصالون أو المشروع المناسب واحجز موعدك مباشرة.
                </p>
                                             {(() => {
                  const nowTime = Date.now();
                  const featuredProviders = allProviders.filter((p) => {
                    if (!p.is_featured) return false;
                    if (!matchesCityFilter(p)) return false;
                    if (!p.featured_until) return true;
                    const exp = new Date(p.featured_until).getTime();
                    return !isNaN(exp) && exp > nowTime;
                  });

                  if (featuredProviders.length === 0) return null;

                  return (
                    <div style={{ marginBottom: 18 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{ fontSize: 12.5, fontWeight: 800, color: '#4f46e5' }}>
                          مشاريع مختارة
                        </span>
                        <span style={{ fontSize: 10.5, fontWeight: 700, opacity: 0.65 }}>
                          مساحة إعلانية
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {featuredProviders.map((fp) => {
                          const fpLetter = String(fp.business_name || 'ع').trim().charAt(0);
                          return (
                            <div
                              key={fp.id}
                              className="card-modern-hover"
                              style={{
                                position: 'relative',
                                padding: 14,
                                borderRadius: 16,
                                border: '1.5px solid rgba(99, 102, 241, 0.45)',
                                background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.08) 0%, rgba(16, 185, 129, 0.05) 100%)'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                                  {fp.logo_url ? (
                                    <img
                                      src={fp.logo_url}
                                      alt={fp.business_name}
                                      style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2px solid #6366f1', background: '#ffffff' }}
                                    />
                                  ) : (
                                    <div style={{ width: 48, height: 48, borderRadius: 14, background: 'linear-gradient(135deg, #4f46e5, #6366f1)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 19, flexShrink: 0 }}>
                                      {fpLetter}
                                    </div>
                                  )}

                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                      <strong style={{ fontSize: 15, fontWeight: 900 }}>
                                        {fp.business_name}
                                      </strong>
                                      <span style={{
                                        fontSize: 10,
                                        fontWeight: 800,
                                        padding: '2px 8px',
                                        borderRadius: 999,
                                        background: 'rgba(99, 102, 241, 0.14)',
                                        color: '#818cf8',
                                        border: '1px solid rgba(99, 102, 241, 0.35)'
                                      }}>
                                        مُروَّج
                                      </span>
                                    </div>
                                    {fp.bio && (
                                      <p style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.85, lineHeight: 1.45 }}>
                                        {fp.bio.length > 65 ? fp.bio.slice(0, 65) + '...' : fp.bio}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <a
                                  href={'/?p=' + fp.slug}
                                  className="btn-modern-accent"
                                  style={{ textDecoration: 'none', padding: '9px 14px', fontSize: 12, whiteSpace: 'nowrap', flexShrink: 0 }}
                                >
                                  احجز الآن
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
                {availableCities.length > 0 && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    background: '#f8faff',
                    border: '1px solid #e0e7ff',
                    borderRadius: 14,
                    padding: '9px 12px',
                    marginBottom: 12
                  }}>
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81' }}>
                      تصفية حسب المدينة:
                    </span>
                    <select
                      value={selectedCity}
                      onChange={(e) => setSelectedCity(e.target.value)}
                      className="input-modern"
                      style={{ width: 'auto', minWidth: 145, padding: '6px 10px', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', marginBottom: 0 }}
                    >
                      <option value="all">كل المدن ({allProviders.length})</option>
                      {availableCities.map((cityName) => (
                        <option key={cityName} value={cityName}>{cityName}</option>
                      ))}
                    </select>
                  </div>
                )}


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
                  <div>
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
                                                           <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                                  <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>
                                    {p.city ? p.city : 'المغرب'}
                                  </span>
                                  {mapsUrl && (
                                    <a
                                      href={mapsUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        color: '#4f46e5',
                                        textDecoration: 'none'
                                      }}
                                    >
                                      • الخريطة ↗
                                    </a>
                                  )}
                                </div>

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
      {!slug && userRole === 'owner' && !isUnlocked && (
        <div style={{ maxWidth: 470, margin: '0 auto', padding: '10px 16px', background: '#ffffff', borderLeft: '1px solid rgba(226, 232, 240, 0.9)', borderRight: '1px solid rgba(226, 232, 240, 0.9)', borderBottom: '1px solid #f1f5f9', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', gap: 6, background: '#f1f5f9', padding: 4, borderRadius: 12 }}>
            <button
              type="button"
              onClick={() => setView('dashboard')}
              style={{
                flex: 1,
                padding: '9px 8px',
                borderRadius: 9,
                border: 'none',
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: 'inherit',
                background: view === 'dashboard' ? '#4f46e5' : 'transparent',
                color: view === 'dashboard' ? '#ffffff' : '#64748b',
                transition: 'all 0.2s ease'
              }}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => setView('register')}
              style={{
                flex: 1,
                padding: '9px 8px',
                borderRadius: 9,
                border: 'none',
                fontSize: 12.5,
                fontWeight: 800,
                cursor: 'pointer',
                fontFamily: 'inherit',
                background: view === 'register' ? '#4f46e5' : 'transparent',
                color: view === 'register' ? '#ffffff' : '#64748b',
                transition: 'all 0.2s ease'
              }}
            >
              إنشاء صفحة جديدة
            </button>
          </div>
        </div>
      )}

      {view === 'register' && (
        <div style={{ padding: '0 12px 12px' }}>
          <RegisterPage
            onCancel={() => {
              setView('dashboard');
            }}
          />
        </div>
      )}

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
      {!slug && userRole !== null && (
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
          {(userRole === 'client'
            ? [
                { id: 'portal', label: 'تغيير المسار', icon: '↺' },
                { id: 'booking', label: 'المحلات', icon: '◈' },
                { id: 'client', label: 'حسابي وتذاكري', icon: '✓' }
              ]
            : [
                { id: 'portal', label: 'تغيير المسار', icon: '↺' },
                { id: 'dashboard', label: 'لوحة التحكم', icon: '⚙' },
                { id: 'register', label: 'صفحة جديدة', icon: '+' }
              ]
          ).map((navItem) => {
            const isCurrent = navItem.id !== 'portal' && view === navItem.id;
            return (
              <button
                key={navItem.id}
                type="button"
                onClick={() => {
                  if (navItem.id === 'portal') {
                    setIsUnlocked(false);
                    setLoggedInStaff(null);
                    setUserRole(null);
                    setView('booking');
                  } else {
                    if (navItem.id === 'dashboard') {
                      setIsUnlocked(false);
                      setLoggedInStaff(null);
                    }
                    setView(navItem.id);
                  }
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
                <span style={{ fontSize: 11 }}>{navItem.label}</span>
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
