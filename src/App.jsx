import React, { lazy, Suspense, useState, useEffect } from 'react';
import * as Sentry from '@sentry/react';
import { supabase, publicSupabase } from './supabaseClient';
import './design-system.css';
import ArboonLogo from './ArboonLogo.jsx';
import BookingPage from './BookingPage.jsx';
import DashboardPage from './DashboardPage.jsx';
import RegisterPage from './RegisterPage.jsx';
import OwnerAuthPage from './OwnerAuthPage.jsx';
import ClientPage from './ClientPage.jsx';
import AdminPage from './AdminPage.js';
import LandingPortal from './LandingPortal.jsx';
import StaffPortalPage from './StaffPortalPage.jsx';
import { getSavedLang, applyAutoTranslation, runPageAutoTranslate } from './i18n.js';

const InstallAppBanner = lazy(() => import('./InstallAppBanner'));
const ChatBotWidget = lazy(() => import('./ChatBotWidget.jsx'));
const AffiliatePortalPage = lazy(() => import('./AffiliatePortalPage.jsx'));

const PUBLIC_PROVIDER_FIELDS = [
  'id', 'owner_name', 'business_name', 'city', 'slug', 'logo_url',
  'google_maps_url', 'bio', 'phone', 'bank_name', 'rib', 'payment_methods',
  'working_hours', 'weekly_off', 'closed_dates', 'portfolio_urls',
  'latitude', 'longitude', 'is_active', 'is_featured', 'featured_until',
  'buffer_minutes', 'intake_question', 'intake_question_2',
  'happy_hour_discount', 'happy_hour_slots', 'blocked_slots', 'add_ons',
  'plan_type', 'plan_expires_at'
].join(',');

const getInitialRoute = () => {
  const pathname = window.location.pathname;
  if (pathname === '/affiliate' || new URLSearchParams(window.location.search).get('portal')?.toLowerCase() === 'affiliate') {
    return { pathname, view: 'affiliate', role: null };
  }
  if (pathname === '/partner' || pathname.startsWith('/partner/')) {
    const view = pathname === '/partner/dashboard'
      ? 'dashboard'
      : pathname === '/partner/register'
        ? 'register'
        : pathname === '/partner/forgot'
          ? 'forgot'
          : 'login';
    return { pathname, view, role: 'owner' };
  }
  if (pathname === '/client') return { pathname, view: 'client', role: 'client' };
  if (pathname === '/reset-password') return { pathname, view: 'update-password', role: null };
  if (pathname === '/staff' || pathname.startsWith('/staff/')) return { pathname, view: 'staff', role: null };
  if (pathname === '/booking' || pathname.startsWith('/booking/')) return { pathname, view: 'booking', role: 'client' };
  return { pathname, view: 'booking', role: null };
};

export default function App() {
  const initialRoute = getInitialRoute();
  const [view, setView] = useState(() => (
    new URLSearchParams(window.location.search).get('auth') === 'update-password' ||
    new URLSearchParams(window.location.search).get('client-reset-password') === '1' ||
    window.location.pathname === '/reset-password'
      ? 'update-password'
      : initialRoute.view
  ));
  const [userRole, setUserRole] = useState(initialRoute.role); // null | 'client' | 'owner'
  const [provider, setProvider] = useState(null);
  const [services, setServices] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [allProviders, setAllProviders] = useState([]);
  const [allServices, setAllServices] = useState([]);
  const [allReviews, setAllReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDeferredWidgets, setShowDeferredWidgets] = useState(false);

  const [lang, setLang] = useState(getSavedLang);
  const [toast, setToast] = useState(null);
  const [themePreference, setThemePreference] = useState(() => localStorage.getItem('arboon_theme') || 'system');
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [favoriteProviderIds, setFavoriteProviderIds] = useState(() => new Set());
  const theme = themePreference === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themePreference;

  const navigateTo = (nextPathname, nextView, nextRole) => {
    if (window.location.pathname !== nextPathname) {
      window.history.pushState({}, '', nextPathname);
    }
    setView(nextView);
    setUserRole(nextRole);
  };

  useEffect(() => {
    const refEntry = [...new URLSearchParams(window.location.search).entries()]
      .find(([key]) => key.toLowerCase() === 'ref');
    const code = refEntry?.[1]?.trim();
    if (code) {
      localStorage.setItem('3arboon_ref', JSON.stringify({
        code: code.toUpperCase(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
      }));
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const route = getInitialRoute();
      setView(route.view);
      setUserRole(route.role);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowDeferredWidgets(true), 3500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const updateSystemTheme = (event) => setSystemPrefersDark(event.matches);
    setSystemPrefersDark(mediaQuery.matches);
    if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', updateSystemTheme);
    else mediaQuery.addListener(updateSystemTheme);
    return () => {
      if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', updateSystemTheme);
      else mediaQuery.removeListener(updateSystemTheme);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', theme === 'dark' ? '#0f1115' : '#ffffff');
    localStorage.setItem('arboon_theme', themePreference);
  }, [theme, themePreference]);

  const toggleTheme = () => {
    setThemePreference(theme === 'dark' ? 'light' : 'dark');
  };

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

  const loadProviderDetails = async (prov, loadOwnerBookings = false) => {
    setProvider(prov);
    const dataClient = loadOwnerBookings ? supabase : publicSupabase;
    const { data: srvs } = await dataClient.from('services').select('*').eq('provider_id', prov.id);
    setServices(srvs || []);

    if (loadOwnerBookings) {
      const { data: bks, error } = await supabase
        .from('bookings')
        .select('*')
        .eq('provider_id', prov.id)
        .order('booking_date', { ascending: false });
      if (error) throw error;
      setBookings(bks || []);
    } else {
      setBookings([]);
    }

    const { data: revs } = await dataClient.from('reviews').select('*').eq('provider_id', prov.id).order('created_at', { ascending: false });
    setReviews(revs || []);
  };

  const loadDirectory = async () => {
    const { data: provs } = await publicSupabase.from('providers').select(PUBLIC_PROVIDER_FIELDS).eq('is_active', true);
    setAllProviders(provs || []);
    const { data: srvs } = await publicSupabase.from('services').select('*');
    setAllServices(srvs || []);
    const { data: revs } = await publicSupabase.from('reviews').select('*');
    setAllReviews(revs || []);
  };

  const loadData = async () => {
    if (isAdminRoute) {
      setLoading(false);
      return;
    }
    await loadDirectory();
    if (slug) {
      const { data: prov } = await publicSupabase.from('providers').select(PUBLIC_PROVIDER_FIELDS).eq('slug', slug).single();
      if (prov && prov.is_active) {
        await loadProviderDetails(prov);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    if (initialRoute.view === 'affiliate') return;
    loadData().then(() => {
      if (lang !== 'ar') runPageAutoTranslate(lang);
    });
  }, []);

  const loadOwnerSession = async (session) => {
    if (!session?.user) return;
    if (!window.location.pathname.startsWith('/partner')) return;
    if (new URLSearchParams(window.location.search).get('auth') === 'update-password') return;
    try {
      let { data: owner, error } = await supabase
        .from('providers')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();
      if (error) throw error;

      if (!owner && session.user.email) {
        const { data: linkedOwner, error: linkError } = await supabase
          .from('providers')
          .update({ user_id: session.user.id })
          .eq('email', session.user.email.toLowerCase())
          .is('user_id', null)
          .select('*')
          .maybeSingle();
        if (linkError) throw linkError;
        owner = linkedOwner;
      }

      if (!owner) {
        setIsUnlocked(false);
        showToast('لا يوجد مشروع مرتبط بهذا البريد الإلكتروني. أكمل تسجيل المشروع أو تواصل مع الإدارة.', 'warning');
        return;
      }

      setProvider(owner);
      setUserRole('owner');
      setView('dashboard');
      navigateTo('/partner/dashboard', 'dashboard', 'owner');
      if (!owner.is_active) {
        setIsUnlocked(false);
        showToast('حساب مشروعك بانتظار التفعيل من طرف إدارة المنصة.', 'warning');
        return;
      }
      setIsUnlocked(true);
      await loadProviderDetails(owner, true);
    } catch (error) {
      setIsUnlocked(false);
      showToast('تعذر تحميل حساب المشروع: ' + error.message, 'error');
    }
  };

  useEffect(() => {
    let active = true;
    const applySession = (session) => {
      if (!active) return;
      if (session?.user) {
        window.setTimeout(() => {
          if (active) loadOwnerSession(session);
        }, 0);
      } else {
        setIsUnlocked(false);
        setProvider((current) => current?.user_id ? null : current);
        setBookings([]);
        setServices([]);
        setUserRole((current) => (
          current === 'owner' && !window.location.pathname.startsWith('/partner')
            ? null
            : current
        ));
      }
    };

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) showToast('تعذر استعادة جلسة الدخول: ' + error.message, 'error');
      applySession(data?.session || null);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        if (window.location.pathname !== '/reset-password') {
          const currentParams = new URLSearchParams(window.location.search);
          const role = currentParams.get('role') ||
            (window.location.pathname.startsWith('/partner') || currentParams.get('auth') === 'update-password'
              ? 'owner'
              : 'client');
          window.history.replaceState({}, '', `/reset-password?role=${role}`);
        }
        setView('update-password');
        setUserRole(null);
      }
      applySession(session);
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleOwnerSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      showToast('تعذر تسجيل الخروج: ' + error.message, 'error');
      return;
    }
    setIsUnlocked(false);
    setProvider(null);
    navigateTo('/partner/login', 'login', 'owner');
    showToast('تم تسجيل الخروج بنجاح.', 'success');
  };

  const handleOpenPartner = async () => {
    navigateTo('/partner/login', 'login', 'owner');
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      showToast('تعذر استعادة جلسة الدخول: ' + error.message, 'error');
      return;
    }
    if (data.session) await loadOwnerSession(data.session);
  };
  const handleAiDirectorySearch = async (e, searchValue = aiSearchQuery) => {
    if (e) e.preventDefault();
    const q = searchValue.trim();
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
  if (view === 'affiliate') {
    return (
      <Suspense fallback={<div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text)', background: 'var(--page)' }}>جارٍ تحميل بوابة المسوّقين...</div>}>
        <AffiliatePortalPage />
      </Suspense>
    );
  }

  if (isAdminRoute) {
    return (
      <>
        <AdminPage />
        {showDeferredWidgets && (
          <Suspense fallback={null}>
            <ChatBotWidget allProviders={allProviders} allServices={allServices} />
          </Suspense>
        )}
      </>
    );
  }

  const getProviderRating = (provId) => {
    const provRevs = allReviews.filter((r) => r.provider_id === provId);
    if (provRevs.length === 0) return { avg: 'جديد', count: 0 };
    const sum = provRevs.reduce((acc, item) => acc + Number(item.rating || 5), 0);
    return { avg: (sum / provRevs.length).toFixed(1), count: provRevs.length };
  };

  const appFont = { direction: lang === 'ar' ? 'rtl' : 'ltr' };

    if (loading) {
    return (
      <Sentry.ErrorBoundary
        fallback={
          <div style={{ ...appFont, maxWidth: 490, margin: '40px auto', padding: '0 20px', textAlign: 'center' }}>
            <div className="card-modern" style={{ padding: 32 }}>
              <h2 style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', marginBottom: 10 }}>عذراً، حدث عطل غير متوقع في النظام</h2>
              <p style={{ fontSize: 13.5, color: '#64748b', lineHeight: 1.6, marginBottom: 20 }}>
                نعتذر عن هذا الخلل المؤقت. يرجى إعادة تحميل الصفحة أو المحاولة لاحقاً لاستئناف استخدام المنصة.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-modern-primary"
                style={{ padding: '12px 24px', fontSize: 14 }}
              >
                إعادة تحميل الصفحة
              </button>
            </div>
          </div>
        }
      >
      <div className="app-loading" style={appFont} role="status" aria-label="جاري تحميل المنصة">
        <div className="app-loading__header">
          <div className="app-skeleton app-skeleton--logo" />
          <div className="app-skeleton app-skeleton--control" />
        </div>
        <div className="app-skeleton app-skeleton--search" />
        <div className="app-loading__cards">
          {[1, 2, 3].map((item) => (
            <div className="app-loading__card" key={item}>
              <div className="app-skeleton app-skeleton--image" />
              <div className="app-loading__card-content">
                <div className="app-skeleton app-skeleton--title" />
                <div className="app-skeleton app-skeleton--description" />
                <div className="app-skeleton app-skeleton--description app-skeleton--short" />
              </div>
            </div>
          ))}
        </div>
      </div>
      </Sentry.ErrorBoundary>
    );
  }
  if (view === 'staff') {
    return <StaffPortalPage />;
  }
  return (
    <Sentry.ErrorBoundary
      fallback={
        <div style={{ ...appFont, maxWidth: 490, margin: '40px auto', padding: '0 20px', textAlign: 'center' }}>
          <div className="card-modern" style={{ padding: 32 }}>
            <h2 style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', marginBottom: 10 }}>عذراً، حدث عطل غير متوقع في النظام</h2>
            <p style={{ fontSize: 13.5, color: '#64748b', lineHeight: 1.6, marginBottom: 20 }}>
              نعتذر عن هذا الخلل المؤقت. يرجى إعادة تحميل الصفحة أو المحاولة لاحقاً لاستئناف استخدام المنصة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-modern-primary"
              style={{ padding: '12px 24px', fontSize: 14 }}
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      }
    >
    <div className={`app-shell${!slug && userRole ? ' app-shell--with-bottom-nav' : ''}`} style={appFont}>
      {toast && (
        <div
          onClick={() => setToast(null)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setToast(null);
            }
          }}
          className={`app-toast app-toast--${toast.type}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
          aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
          tabIndex={0}
        >
          {toast.message}
        </div>
      )}

      {showDeferredWidgets && (
        <Suspense fallback={null}>
          <InstallAppBanner />
        </Suspense>
      )}

      {(slug || userRole !== null) && (
        <div style={{
          width: '100%',
          maxWidth: '100%',
          margin: '12px auto 0',
          padding: '10px clamp(16px, 4vw, 32px)',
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
                navigateTo('/', 'booking', null);
              }
            }}
          />

          {!slug && userRole === 'client' && (
            <div style={{ display: 'flex', flex: '1 1 auto', justifyContent: 'center', minWidth: 0, padding: '0 8px' }}>
              <div style={{ display: 'flex', gap: 4, maxWidth: 420, width: '100%', background: '#f1f5f9', padding: 4, borderRadius: 12 }}>
                <button
                  type="button"
                  onClick={() => navigateTo('/booking', 'booking', 'client')}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '8px 6px',
                    borderRadius: 9,
                    border: 'none',
                    fontSize: 12,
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
                  onClick={() => navigateTo('/client', 'client', 'client')}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '8px 6px',
                    borderRadius: 9,
                    border: 'none',
                    fontSize: 12,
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

            <button
              type="button"
              onClick={toggleTheme}
              className="btn-modern-secondary"
              aria-label={theme === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
              style={{ padding: '7px 11px', fontSize: 12 }}
            >
              {theme === 'dark' ? '☼' : '☾'}
            </button>

            {view === 'dashboard' && isUnlocked && (
              <button
                type="button"
                onClick={handleOwnerSignOut}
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
                  navigateTo('/', 'booking', null);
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

      {!slug && userRole === null && view !== 'update-password' && view !== 'forgot' && (
        <LandingPortal
          lang={lang}
          onLanguageChange={handleLanguageChange}
          providers={allProviders}
          cities={availableCities}
          selectedCity={selectedCity}
          onCityChange={setSelectedCity}
          searchQuery={aiSearchQuery}
          onSearchQueryChange={setAiSearchQuery}
          onSearch={(query, city) => {
            setAiSearchQuery(query);
            setSelectedCity(city);
            navigateTo('/booking', 'booking', 'client');
            if (query) handleAiDirectorySearch(null, query);
          }}
          getProviderRating={getProviderRating}
          theme={theme}
          onThemeToggle={toggleTheme}
          onSelectClient={() => {
            navigateTo('/booking', 'booking', 'client');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectAccount={() => {
            navigateTo('/client', 'client', 'client');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectOwner={() => {
            handleOpenPartner();
          }}
          onSelectBusiness={() => {
            navigateTo('/partner/register', 'register', 'owner');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
      {view === 'client' && (
        <div style={{ padding: '0 12px 12px' }}>
          <ClientPage
            onBack={() => {
              navigateTo('/booking', 'booking', 'client');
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
          <div style={{ width: '100%', maxWidth: 1120, margin: '0 auto', padding: '24px', boxSizing: 'border-box' }}>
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
                <div className="provider-directory-controls" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 16, marginBottom: 20 }}>
                  {availableCities.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0, background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 14, padding: '12px 14px' }}>
                      <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)' }}>
                        تصفية حسب المدينة:
                      </span>
                      <select
                        value={selectedCity}
                        onChange={(e) => setSelectedCity(e.target.value)}
                        className="input-modern"
                        style={{ width: 'auto', minWidth: 145, maxWidth: '100%', padding: '6px 10px', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', marginBottom: 0 }}
                      >
                        <option value="all">كل المدن ({allProviders.length})</option>
                        {availableCities.map((cityName) => (
                          <option key={cityName} value={cityName}>{cityName}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {allProviders.length > 0 && (
                    <div style={{ minWidth: 0, background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 16, padding: 14 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)', marginBottom: 8 }}>
                        البحث عن مشروع أو خدمة
                      </div>
                      <form onSubmit={handleAiDirectorySearch} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8 }}>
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
                          style={{ minWidth: 0, padding: '10px 12px', background: 'var(--surface)', color: 'var(--text)' }}
                        />
                        <button
                          type="submit"
                          disabled={aiSearching}
                          className="btn-modern-primary"
                          style={{ padding: '0 18px', borderRadius: 999, fontSize: 13, whiteSpace: 'nowrap', background: '#10b981', color: '#ffffff', border: 'none' }}
                        >
                          {aiSearching ? 'جاري...' : 'بحث'}
                        </button>
                      </form>

                      {aiSearchResult && (
                        <div style={{ marginTop: 10, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 12, fontSize: 12.5, color: 'var(--text)', lineHeight: 1.6 }}>
                          {aiSearchResult}
                          {matchedProviders.length > 0 && (
                            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {matchedProviders.map((mp) => (
                                <a
                                  key={mp.id}
                                  href={'/?p=' + mp.slug}
                                  className="btn-modern-secondary"
                                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', textDecoration: 'none', color: 'var(--text)' }}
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
                </div>
                {displayedProviders.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800, color: 'var(--text)' }}>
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

                    <div className="provider-results-list">
                      {displayedProviders.map((p) => {
                        const rating = getProviderRating(p.id);
                        const favorite = favoriteProviderIds.has(p.id);
                        return (
                          <article key={p.id} className="provider-card">
                            <a href={'/?p=' + p.slug} className="provider-card__link" aria-label={'افتح صفحة ' + p.business_name}>
                              <div className="provider-card__media-frame">
                                <div className="provider-card__media">
                                  {p.logo_url ? (
                                    <img src={p.logo_url} alt={p.business_name} loading="lazy" />
                                  ) : (
                                    <span aria-hidden="true" style={{ display: 'grid', height: '100%', placeItems: 'center', color: '#6d28d9', fontSize: 44, fontWeight: 900 }}>
                                      {String(p.business_name || 'ع').trim().charAt(0)}
                                    </span>
                                  )}
                                  <span className="provider-card__badge">{p.is_featured ? 'مميز' : 'صالون وعناية'}</span>
                                </div>
                              </div>
                              <div className="provider-card__details">
                                <h4 className="provider-card__name">
                                  <span>{p.business_name}</span>
                                  <span className="provider-card__rating">★ {rating.count ? rating.avg : 'جديد'}</span>
                                </h4>
                                <div className="provider-card__meta">{p.city || 'المغرب'} · صالون وعناية</div>
                              </div>
                            </a>
                            <button
                              type="button"
                              className="provider-card__heart"
                              aria-label={favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                              aria-pressed={favorite}
                              onClick={() => setFavoriteProviderIds((current) => {
                                const next = new Set(current);
                                if (next.has(p.id)) next.delete(p.id);
                                else next.add(p.id);
                                return next;
                              })}
                            >
                              {favorite ? '♥' : '♡'}
                            </button>
                          </article>
                        );
                      })}
                    </div>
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
              onClick={() => navigateTo('/partner/login', 'login', 'owner')}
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
              onClick={() => navigateTo('/partner/register', 'register', 'owner')}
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
            onCancel={async (registeredProvider) => {
              if (!registeredProvider) {
                navigateTo('/partner/login', 'login', 'owner');
                return;
              }
              const { data, error } = await supabase.auth.getSession();
              if (error) {
                showToast('تم إنشاء المشروع، لكن تعذر استعادة جلسة الدخول: ' + error.message, 'error');
                navigateTo('/partner/login', 'login', 'owner');
                return;
              }
              if (data.session) {
                await loadOwnerSession(data.session);
              } else {
                navigateTo('/partner/login', 'login', 'owner');
              }
            }}
          />
        </div>
      )}

      {view !== 'register' && view !== 'client' && !(!slug && view === 'booking') && (
        <div style={{ padding: view === 'booking' || isUnlocked ? '0 0 12px' : '0 12px 12px' }}>
          {view === 'booking' ? (
            <>
              {provider ? (
                <BookingPage
                  provider={provider}
                  services={services}
                  reviews={reviews}
                  onSuccess={() => loadProviderDetails(provider)}
                  onSelectClient={() => {
                    navigateTo('/client', 'client', 'client');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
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
                <OwnerAuthPage
                  initialMode={view === 'forgot' ? 'forgot' : view === 'update-password' ? 'update-password' : 'login'}
                  onAuthenticated={loadOwnerSession}
                  onPasswordUpdated={async () => {
                    const recoveryParams = new URLSearchParams(window.location.search);
                    if (recoveryParams.get('role') === 'client' || recoveryParams.get('client-reset-password') === '1') {
                      navigateTo('/client', 'client', 'client');
                    } else {
                      navigateTo('/partner/login', 'login', 'owner');
                    }
                    showToast('تم تحديث كلمة المرور بنجاح.', 'success');
                  }}
                />
              ) : (
                <DashboardPage
                  provider={provider}
                  bookings={bookings}
                  services={services}
                  onRefresh={() => loadProviderDetails(provider, true)}
                />
              )}
            </>
          )}
        </div>
      )}
      {!slug && userRole !== null && (
        <nav
          aria-label="التنقل السريع"
          className="app-bottom-nav"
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
                { id: 'portal', label: 'الرئيسية', icon: '⌂' },
                { id: 'booking', label: 'اكتشف', icon: '⌕' },
                { id: 'client', label: 'حجوزاتي', icon: '▣' }
              ]
            : [
                { id: 'portal', label: 'الرئيسية', icon: '⌂' },
                { id: 'dashboard', label: 'المواعيد', icon: '▣' },
                { id: 'register', label: 'مشروعي', icon: '+' }
              ]
          ).map((navItem) => {
            const isCurrent = navItem.id !== 'portal' && view === navItem.id;
            return (
              <button
                key={navItem.id}
                type="button"
                onClick={() => {
                  if (navItem.id === 'portal') {
                    navigateTo('/', 'booking', null);
                  } else {
                    if (userRole === 'client') {
                      navigateTo(`/${navItem.id}`, navItem.id, 'client');
                    } else {
                      const nextPathname = navItem.id === 'dashboard'
                        ? '/partner/dashboard'
                        : '/partner/register';
                      navigateTo(nextPathname, navItem.id, 'owner');
                    }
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

      {showDeferredWidgets && (
        <Suspense fallback={null}>
          <ChatBotWidget
            allProviders={allProviders}
            allServices={allServices}
            currentProvider={slug ? provider : null}
            currentServices={slug ? services : []}
            onBookingCreated={() => {
              if (provider) loadProviderDetails(provider);
            }}
          />
        </Suspense>
      )}
    </div>
    </Sentry.ErrorBoundary>
  );
}
