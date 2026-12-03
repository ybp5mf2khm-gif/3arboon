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
import { translations, getSavedLang, translateDynamicTexts } from './i18n.js';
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
  const t = translations[lang] || translations.ar;
  const [dynamicDict, setDynamicDict] = useState({});
  const tr = (text) => (lang === 'ar' || !text ? text : (dynamicDict[String(text).trim()] || text));

  useEffect(() => {
    if (lang === 'ar') {
      setDynamicDict({});
      return;
    }
    const textsToTranslate = [];
    allProviders.forEach((p) => {
      if (p.business_name) textsToTranslate.push(p.business_name);
      if (p.bio) textsToTranslate.push(p.bio);
    });
    allServices.forEach((s) => {
      if (s.title) textsToTranslate.push(s.title);
    });
    if (textsToTranslate.length > 0) {
      translateDynamicTexts(textsToTranslate, lang).then((dict) => setDynamicDict(dict));
    }
  }, [lang, allProviders, allServices]);

  const handleLanguageChange = (newLang) => {
    setLang(newLang);
    try {
      localStorage.setItem('arboon_lang', newLang);
    } catch {}
  };


  const [isUnlocked, setIsUnlocked] = useState(false);
  const [loggedInStaff, setLoggedInStaff] = useState(null);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const [aiSearchQuery, setAiSearchQuery] = useState('');
  const [aiSearching, setAiSearching] = useState(false);
  const [aiSearchResult, setAiSearchResult] = useState('');
  const [matchedProviders, setMatchedProviders] = useState([]);

  const params = new URLSearchParams(window.location.search);
  const isAdminRoute = params.get('admin') === 'true';
  const slug = params.get('p');
  const loadProviderDetails = async (prov) => {
    setProvider(prov);
    const { data: srvs } = await supabase.from('services').select('*').eq('provider_id', prov.id);
    setServices(srvs || []);
    const { data: bks } = await supabase.from('bookings').select('*').eq('provider_id', prov.id).order('created_at', { ascending: false });
    setBookings(bks || []);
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
    loadData();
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
        alert('لم يتم العثور على حساب بهذا البريد الإلكتروني أو رقم الهاتف.');
      } else if (res.status === 'inactive') {
        alert('حسابك بانتظار التفعيل من طرف إدارة المنصة.');
      } else if (res.status === 'wrong_pin') {
        alert('الرمز السري غير صحيح.');
      } else if (res.status === 'ok' && res.role === 'owner') {
        await loadProviderDetails(res.provider);
        setLoggedInStaff(null);
        setIsUnlocked(true);
        setPinInput('');
      } else if (res.status === 'ok' && res.role === 'staff') {
        setProvider(res.provider);
        setLoggedInStaff(res.staff);
        setIsUnlocked(true);
        setPinInput('');
      }
    } catch (err) {
      alert('حدث خطأ أثناء تسجيل الدخول: ' + err.message);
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

    const appFont = { direction: t.dir };

  if (loading) {
    return (
      <div style={{ ...appFont, textAlign: 'center', marginTop: 100 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, background: '#ffffff', padding: '12px 22px', borderRadius: 999, boxShadow: '0 8px 24px rgba(79,70,229,0.12)', border: '1px solid #e0e7ff' }}>
          <span className="live-dot-wrap">
            <span className="live-dot-ring" />
            <span className="live-dot-core" />
          </span>
          <span style={{ color: '#4f46e5', fontWeight: 800, fontSize: 14 }}>جاري تحميل منصة عربون...</span>
        </div>
      </div>
    );
  }
  return (
    <div style={appFont}>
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
              <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 55%, #6366f1 100%)', color: '#ffffff', padding: '30px 22px 26px', textAlign: 'center' }}>
                <div style={{ position: 'absolute', top: -50, left: -50, width: 170, height: 170, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.16) 0%, transparent 70%)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', bottom: -60, right: -40, width: 190, height: 190, borderRadius: '50%', background: 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, transparent 70%)', pointerEvents: 'none' }} />
                                <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                  <select
                    value={lang}
                    onChange={(e) => handleLanguageChange(e.target.value)}
                    aria-label="Language"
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
                  <span>{t.platformBadge}</span>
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
                 {t.heroSubtitle}
                </p>
              </div>

              <div style={{ padding: 20 }}>
                <button
                  type="button"
                  onClick={() => setView('register')}
                  className="btn-modern-primary"
                  style={{ width: '100%', marginBottom: 10, fontSize: 14.5 }}
                >
                  {t.createPageFree}
                </button>

                <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsUnlocked(false);
                      setLoggedInStaff(null);
                      setView('dashboard');
                    }}
                    className="btn-modern-secondary"
                    style={{ flex: 1 }}
                  >
                    {t.dashboardBtn}
                  </button>

                  <button
                    type="button"
                    onClick={() => setView('client')}
                    className="btn-modern-secondary"
                    style={{ flex: 1, color: '#4f46e5', borderColor: '#e0e7ff', background: '#f8faff' }}
                  >
                    {t.trackBookingsBtn}
                  </button>
                </div>

                {allProviders.length > 0 && (
                  <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 14, marginBottom: 20 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81', marginBottom: 8 }}>
                      {t.searchTitle}
                    </div>
                    <form onSubmit={handleAiDirectorySearch} style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        placeholder={t.searchPlaceholder}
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
                        {aiSearching ? t.searching : t.searchBtn}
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
                        {t.approvedProjects} ({displayedProviders.length})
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
                          {t.showAll}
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
                                  alt={tr(p.business_name)}
                                  style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '2px solid #e0e7ff', background: '#ffffff' }}
                                />
                              ) : (
                                <div style={{ width: 52, height: 52, borderRadius: 16, background: 'linear-gradient(135deg, #4f46e5, #6366f1)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 20, flexShrink: 0 }}>
                                  {firstLetter}
                                </div>
                              )}
                              <div>
                                <h4 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: '#0f172a' }}>{tr(p.business_name)}</h4>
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
                                    {t.viewOnMap}
                                  </a>
                                ) : (
                                  <span style={{ display: 'inline-block', marginTop: 3, fontSize: 11.5, color: '#64748b' }}>
                                    {t.morocco}
                                  </span>
                                )}
                              </div>
                            </div>

                            <a
                              href={'/?p=' + p.slug}
                              className="btn-modern-accent"
                              style={{ textDecoration: 'none', padding: '10px 15px', fontSize: 12.5, whiteSpace: 'nowrap', flexShrink: 0 }}
                            >
                              {t.bookNow}
                            </a>
                          </div>

                          {p.bio && (
                            <p style={{ margin: '12px 0 0', fontSize: 12.5, color: '#475569', background: '#f8fafc', padding: '9px 12px', borderRadius: 11, border: '1px solid #f1f5f9', lineHeight: 1.6 }}>
                              {tr(p.bio)}
                            </p>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTop: '1px solid #f1f5f9', fontSize: 12 }}>
                            <div style={{ fontWeight: 700, color: '#0f172a' }}>
                              {t.ratingLabel} <span style={{ color: '#4f46e5' }}>{ratingObj.count > 0 ? ratingObj.avg : t.newLabel}</span>{' '}
                              <span style={{ color: '#64748b', fontWeight: 600 }}>
                                ({ratingObj.count > 0 ? ratingObj.count + ' ' + t.reviewsWord : t.newLabel})
                              </span>
                            </div>
                            <a href={'/?p=' + p.slug} style={{ color: '#4f46e5', fontWeight: 700, textDecoration: 'none' }}>
                              {t.viewAllServices}
                            </a>
                          </div>

                          {pServices.length > 0 && (
                            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {pServices.slice(0, 2).map((s) => (
                                <div key={s.id} style={{ background: '#f8faff', padding: '8px 11px', borderRadius: 10, border: '1px solid #eef2ff', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                                  <span style={{ fontWeight: 700, color: '#0f172a' }}>{tr(s.title)}</span>
                                  <span style={{ color: '#059669', fontWeight: 700 }}>
                                    {s.total_price} {t.currency} ({t.depositWord} {s.deposit_amount})
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div style={{ background: '#f8faff', padding: 16, borderRadius: 16, border: '1px solid #e0e7ff', textAlign: t.dir === 'rtl' ? 'right' : 'left' }}>
                  <h4 style={{ margin: '0 0 10px', color: '#312e81', fontSize: 14.5, fontWeight: 800 }}>
                    {t.howItWorksTitle || 'آلية العمل على منصة عربون'}
                  </h4>
                  <div style={{ fontSize: 12.5, color: '#475569', display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.6 }}>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: 11, border: '1px solid #eef2ff' }}>
                      {t.step1Desc || '1. تسجيل المشروع: إضافة شعار المحل، رابط الموقع، وقائمة الخدمات.'}
                    </div>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: 11, border: '1px solid #eef2ff' }}>
                      {t.step2Desc || '2. مشاركة الرابط: نشر رابط الحجز الخاص في منصات التواصل الاجتماعي.'}
                    </div>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: 11, border: '1px solid #eef2ff' }}>
                      {t.step3Desc || '3. تأكيد المواعيد: استقبال حجوزات الزبائن والتحقق الفوري من وصولات العربون.'}
                    </div>
                  </div>
                </div>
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
                  lang={lang}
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
                    {t.homeBtn}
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
                  {t.dashboardBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setView('register')}
                  style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  {t.createPageFree}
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
                <StaffPortalView staffMember={loggedInStaff} provider={provider} />
              ) : (
                <DashboardPage
                  provider={provider}
                  bookings={bookings}
                  services={services}
                  onRefresh={() => loadProviderDetails(provider)}
                />
              )}
            </>
          )}
        </div>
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
