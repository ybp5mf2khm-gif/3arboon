import React, { useEffect, useMemo, useRef, useState } from 'react';
import ArboonLogo from './ArboonLogo.jsx';

const TESTIMONIALS = [
  {
    title: 'حجز سريع وبدون تعقيد',
    text: 'وجدت الصالون المناسب وأكدت موعدي في دقائق. التجربة كانت سلسة من البداية إلى النهاية.',
    name: 'سارة العلمي',
    city: 'مراكش',
    initials: 'س'
  },
  {
    title: 'خيارات واضحة ومميزة',
    text: 'أعجبتني تفاصيل الخدمات والمواعيد المتاحة. ساعدني ذلك على اختيار المكان المناسب بسهولة.',
    name: 'يوسف بناني',
    city: 'الدار البيضاء',
    initials: 'ي'
  },
  {
    title: 'خدمة موثوقة',
    text: 'التقييمات والمعلومات الدقيقة وفرت علي الكثير من البحث، وحجز موعدي كان فوريًا.',
    name: 'لمياء الإدريسي',
    city: 'الرباط',
    initials: 'ل'
  },
  {
    title: 'تجربة ممتازة',
    text: 'الواجهة بسيطة، والمواعيد واضحة، وأحببت إمكانية إدارة حجوزاتي من مكان واحد.',
    name: 'أنس العلوي',
    city: 'طنجة',
    initials: 'أ'
  }
];

const STATS = [
  { value: 15400, label: 'موعد محجوز بنجاح', prefix: 'أكثر من +' },
  { value: 8200, label: 'زبون نشط', prefix: 'أكثر من +' },
  { value: 450, label: 'صالون ومركز معتمد', prefix: 'أكثر من +' },
  { value: 4.9, label: 'من رضا العملاء', suffix: '/5', decimals: 1 }
];

const LANDING_CATEGORIES = [
  { label: 'الكل', matches: [] },
  { label: 'صالون حلاقة رجالية', matches: ['حلاقة رجالية', 'حلاق', 'barber'] },
  { label: 'صالون تجميل وحلاقة نسائية', matches: ['تجميل', 'حلاقة', 'صالون', 'salon'] },
  { label: 'عيادة طب الأسنان', matches: ['أسنان', 'اسنان', 'عيادة', 'dental'] },
  { label: 'حمام مغربي وسبا', matches: ['حمام', 'سبا', 'تدليك', 'spa'] },
  { label: 'قاعة رياضية أو تدريب', matches: ['رياض', 'تدريب', 'نادي', 'gym'] },
  { label: 'مكتب محاماة أو استشارات', matches: ['محام', 'استشار', 'مكتب'] }
];

function normalizeCategoryText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '');
}

function AnimatedCounter({ value, decimals = 0, prefix = '', suffix = '' }) {
  const elementRef = useRef(null);
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;

    let frameId = 0;
    let started = false;

    const animate = () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setDisplayValue(value);
        return;
      }

      const startedAt = performance.now();
      const duration = 850;
      const update = (now) => {
        const progress = Math.min((now - startedAt) / duration, 1);
        const easedProgress = 1 - (1 - progress) ** 3;
        setDisplayValue(value * easedProgress);
        if (progress < 1) frameId = window.requestAnimationFrame(update);
      };
      frameId = window.requestAnimationFrame(update);
    };

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || started) return;
      started = true;
      animate();
      observer.disconnect();
    }, { threshold: 0.35 });

    observer.observe(element);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frameId);
    };
  }, [value]);

  const formattedValue = displayValue.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });

  return (
    <span ref={elementRef} className="landing-stat__value">
      {prefix}{formattedValue}{suffix}
    </span>
  );
}
function Testimonials() {
  return (
    <section className="landing-section landing-testimonials" aria-labelledby="testimonials-title">
      <div className="landing-section__heading">
        <div>
          <h2 id="testimonials-title">التعليقات</h2>
          <p>آراء عملائنا بعد تجربة الحجز عبر عربون.</p>
        </div>
      </div>
      <div className="landing-testimonials__grid">
        {TESTIMONIALS.map((testimonial) => (
          <article className="landing-testimonial" key={testimonial.name}>
            <div className="landing-testimonial__stars" aria-label="5 من 5 نجوم">★★★★★</div>
            <h3>{testimonial.title}</h3>
            <p>{testimonial.text}</p>
            <div className="landing-testimonial__customer">
              <span className="landing-testimonial__avatar" aria-hidden="true">{testimonial.initials}</span>
              <span>
                <strong>{testimonial.name}</strong>
                <small>{testimonial.city}</small>
              </span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function StatsSection() {
  return (
    <section className="landing-stats" aria-label="إحصائيات عربون">
      <div className="landing-stats__grid">
        {STATS.map((stat) => (
          <article className="landing-stat" key={stat.label}>
            <AnimatedCounter
              value={stat.value}
              decimals={stat.decimals}
              prefix={stat.prefix}
              suffix={stat.suffix}
            />
            <p>{stat.label}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function ProviderCarousel({ title, description, providers, badge, getRating }) {
  const [favorites, setFavorites] = useState(() => new Set());

  if (providers.length === 0) return null;

  const toggleFavorite = (id) => {
    setFavorites((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section className="landing-section">
      <div className="landing-section__heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      <div className="provider-carousel">
        {providers.map((provider) => {
          const rating = getRating(provider.id);
          const favorite = favorites.has(provider.id);
          return (
            <article className="provider-tile" key={provider.id}>
              <a href={'/?p=' + provider.slug} style={{ color: 'inherit', textDecoration: 'none' }}>
                <div className="provider-tile__image">
                  {provider.logo_url ? (
                    <img src={provider.logo_url} alt={provider.business_name} loading="lazy" />
                  ) : (
                    <span aria-hidden="true" style={{ display: 'grid', height: '100%', placeItems: 'center', color: '#6d28d9', fontSize: 44, fontWeight: 900 }}>
                      {String(provider.business_name || 'ع').trim().charAt(0)}
                    </span>
                  )}
                  <span className="provider-tile__badge">{badge}</span>
                </div>
                <div className="provider-tile__details">
                  <div className="provider-tile__name">
                    <span>{provider.business_name}</span>
                    <span className="provider-tile__rating" aria-label={'التقييم ' + rating.avg}>
                      ★ {rating.count ? rating.avg : 'جديد'}
                    </span>
                  </div>
                  <div className="provider-tile__meta">{provider.city || 'المغرب'} · {provider.business_type || 'خدمات ومواعيد'}</div>
                </div>
              </a>
              <button
                type="button"
                className="provider-tile__heart"
                aria-label={favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                aria-pressed={favorite}
                onClick={() => toggleFavorite(provider.id)}
              >
                {favorite ? '♥' : '♡'}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
export default function LandingPortal({
  lang = 'ar',
  onLanguageChange,
  providers = [],
  cities = [],
  selectedCity = 'all',
  onCityChange,
  searchQuery = '',
  onSearchQueryChange,
  onSearch,
  getProviderRating = () => ({ avg: 'جديد', count: 0 }),
  theme = 'light',
  onThemeToggle,
  onSelectClient,
  onSelectAccount,
  onSelectOwner,
  onSelectBusiness
}) {
  const openClientAccount = onSelectAccount || onSelectClient;
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isDesktopMenuOpen, setIsDesktopMenuOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('الكل');
  const [hasActiveReferral, setHasActiveReferral] = useState(false);
  const isRtl = lang === 'ar';
  const cityProviders = useMemo(
    () => providers.filter((provider) => selectedCity === 'all' || String(provider.city || '').trim() === selectedCity),
    [providers, selectedCity]
  );
  const categoryProviders = useMemo(() => {
    const category = LANDING_CATEGORIES.find((item) => item.label === selectedCategory);
    if (!category || category.matches.length === 0) return cityProviders;
    return cityProviders.filter((provider) => {
      const searchText = normalizeCategoryText(
        `${provider.business_type || ''} ${provider.business_name || ''} ${provider.bio || ''}`
      );
      return provider.business_type === selectedCategory ||
        category.matches.some((match) => searchText.includes(normalizeCategoryText(match)));
    });
  }, [cityProviders, selectedCategory]);
  const featuredProviders = categoryProviders.filter((provider) => {
    if (!provider.is_featured) return false;
    if (!provider.featured_until) return true;
    const expiresAt = new Date(provider.featured_until).getTime();
    return Number.isFinite(expiresAt) && expiresAt > Date.now();
  });
  const recentProviders = [...categoryProviders].reverse().slice(0, 8);

  useEffect(() => {
    const checkStoredReferral = () => {
      try {
        const queryCode = new URLSearchParams(window.location.search).get('ref');
        if (queryCode && queryCode.trim()) {
          setHasActiveReferral(true);
          return;
        }
        const localCode = localStorage.getItem('3arboon_ref_code');
        const localExpiry = Number(localStorage.getItem('3arboon_ref_exp') || 0);
        if (localCode && localCode.trim() && localExpiry > Date.now()) {
          setHasActiveReferral(true);
          return;
        }
        localStorage.removeItem('3arboon_ref_code');
        localStorage.removeItem('3arboon_ref_exp');
        localStorage.removeItem('3arboon_ref');
        sessionStorage.removeItem('3arboon_ref_code');
        setHasActiveReferral(false);
      } catch {
        setHasActiveReferral(false);
      }
    };
    checkStoredReferral();
    const timeoutId = window.setTimeout(checkStoredReferral, 50);
    return () => window.clearTimeout(timeoutId);
  }, []);

  const handleSearch = (event) => {
    event.preventDefault();
    if (onSearch) onSearch(searchQuery.trim(), selectedCity);
    else if (onSelectClient) onSelectClient();
  };

  const runMobileAction = (action) => {
    setIsMobileMenuOpen(false);
    if (action) action();
  };
  return (
    <main className="landing-page" dir={isRtl ? 'rtl' : 'ltr'} style={{ paddingBottom: 24 }}>
      {hasActiveReferral && (
        <aside className="landing-referral-banner" aria-label="دعوة تسجيل مشروع">
          <p>🎁 دعوة خاصة: سجّل مشروعك الآن عبر رابط الدعوة واحصل على شهر كامل (30 يوماً) مجاناً!</p>
          <button type="button" onClick={onSelectBusiness || onSelectOwner}>ابدأ متجرك مجاناً ←</button>
        </aside>
      )}
      <header className="landing-header">
        <ArboonLogo variant="default" />
        <div className="landing-header__controls">
          <div className="landing-header__desktop-controls">
            <div className="landing-header__actions">
              <button type="button" className="landing-action landing-action--login" onClick={onSelectOwner}>
                تسجيل الدخول
              </button>
              <button type="button" className="landing-action landing-action--outline" onClick={onSelectBusiness || onSelectOwner}>
                للأعمال
              </button>
              <button type="button" className="landing-action landing-action--client" onClick={openClientAccount}>
                حجوزاتي
              </button>
              <div className="landing-menu">
                <button
                  type="button"
                  className="landing-action landing-menu__trigger"
                  aria-expanded={isDesktopMenuOpen}
                  aria-controls="landing-desktop-menu"
                  onClick={() => setIsDesktopMenuOpen((open) => !open)}
                >
                  القائمة <span aria-hidden="true">⌄</span>
                </button>
                {isDesktopMenuOpen && (
                  <div id="landing-desktop-menu" className="landing-menu__popover">
                    <label>
                      <span>اللغة</span>
                      <select
                        value={lang}
                        onChange={(event) => onLanguageChange && onLanguageChange(event.target.value)}
                        aria-label="Language"
                        className="notranslate"
                      >
                        <option value="ar">العربية</option>
                        <option value="fr">FR</option>
                        <option value="en">EN</option>
                      </select>
                    </label>
                    <button type="button" onClick={() => { setIsDesktopMenuOpen(false); onThemeToggle(); }}>
                      {theme === 'dark' ? '☼ الوضع النهاري' : '☾ الوضع الليلي'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          <button type="button" className="landing-action landing-action--outline landing-mobile-business" onClick={onSelectBusiness || onSelectOwner}>
            للأعمال
          </button>
          <button type="button" className="landing-action landing-action--client landing-mobile-account" onClick={openClientAccount}>
            حجوزاتي
          </button>
          <button
            type="button"
            className="landing-mobile-menu"
            aria-label="فتح القائمة"
            aria-expanded={isMobileMenuOpen}
            aria-controls="landing-mobile-drawer"
            onClick={() => setIsMobileMenuOpen(true)}
          >
            <span aria-hidden="true">☰</span>
          </button>
        </div>
      </header>

      {isMobileMenuOpen && (
        <div className="landing-mobile-overlay">
          <button
            type="button"
            className="landing-mobile-overlay__backdrop"
            aria-label="إغلاق القائمة"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <aside id="landing-mobile-drawer" className="landing-mobile-drawer" aria-label="قائمة الهاتف">
            <div className="landing-mobile-drawer__header">
              <strong>القائمة</strong>
              <button type="button" aria-label="إغلاق القائمة" onClick={() => setIsMobileMenuOpen(false)}>×</button>
            </div>
            <div className="landing-mobile-drawer__content">
              <button type="button" onClick={() => runMobileAction(onSelectOwner)}>
                تسجيل الدخول لأصحاب المشاريع
              </button>
              <label>
                <span>اللغة</span>
                <select
                  value={lang}
                  onChange={(event) => onLanguageChange && onLanguageChange(event.target.value)}
                  aria-label="Language"
                  className="notranslate"
                >
                  <option value="ar">العربية</option>
                  <option value="fr">FR</option>
                  <option value="en">EN</option>
                </select>
              </label>
              <button type="button" onClick={() => runMobileAction(onThemeToggle)}>
                {theme === 'dark' ? '☼ الوضع النهاري' : '☾ الوضع الليلي'}
              </button>
            </div>
          </aside>
        </div>
      )}

      <section className="landing-hero">
        <h1>موعدك المثالي أقرب مما تتخيل</h1>
        <p>اكتشف مقدمي الخدمات المميزين في مدينتك، من العيادات والاستشارات إلى العناية والصيانة والتدريب.</p>
        <form className="landing-search" onSubmit={handleSearch}>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange && onSearchQueryChange(event.target.value)}
            placeholder="ما الخدمة أو مقدم الخدمة الذي تبحث عنه؟"
            aria-label="ابحث عن خدمة أو مقدم خدمة"
          />
          <select
            value={selectedCity}
            onChange={(event) => onCityChange && onCityChange(event.target.value)}
            aria-label="اختر المدينة"
          >
            <option value="all">كل المدن</option>
            {cities.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
          <button type="submit" className="landing-search__submit" aria-label="بحث">
            <svg className="landing-search__icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m16 16 5 5" />
            </svg>
            <span className="landing-search__label">بحث</span>
          </button>
        </form>
        <div
          className="landing-category-chips"
          role="group"
          aria-label="تصفية حسب نوع الخدمة"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '8px',
            maxWidth: '860px',
            margin: '16px auto 0'
          }}
        >
          {LANDING_CATEGORIES.map((category) => (
            <button
              type="button"
              key={category.label}
              className="landing-category-chip"
              aria-pressed={selectedCategory === category.label}
              onClick={() => setSelectedCategory(category.label)}
            >
              {category.label}
            </button>
          ))}
        </div>
      </section>

      <ProviderCarousel
        title="مقدمو خدمات مميزون في مدينتك"
        description="أماكن مختارة لتجربة خدمة تستحق وقتك."
        providers={featuredProviders}
        badge="مميز"
        getRating={getProviderRating}
      />
      <ProviderCarousel
        title="انضم حديثًا إلى عربون"
        description="تعرّف على أحدث الأماكن المتاحة للحجز."
        providers={recentProviders}
        badge="جديد"
        getRating={getProviderRating}
      />

      {providers.length === 0 && (
        <section className="landing-section" style={{ textAlign: 'center', color: 'var(--muted)' }}>
          اكتشف الأماكن والخدمات التي تناسبك عند انضمامها إلى عربون.
        </section>
      )}
      {providers.length > 0 && categoryProviders.length === 0 && (
        <section className="landing-section landing-empty-results" role="status">
          لا توجد أماكن متاحة ضمن هذا التصنيف في المدينة المختارة حالياً.
        </section>
      )}
      <Testimonials />
      <StatsSection />
      <section className="landing-merchant-callout" aria-labelledby="merchant-callout-title">
        <p className="landing-merchant-callout__eyebrow">لأصحاب المشاريع والصالونات والعيادات</p>
        <h2 id="merchant-callout-title">أوقف خسارة المواعيد الملغاة ونظّم حجوزاتك بذكاء</h2>
        <ul>
          <li>صفحة حجز احترافية خاصة بمشروعك + رمز QR</li>
          <li>ضمان جدية الزبائن بنظام العربون المسبق</li>
          <li>جدول مواعيد ملون لإدارة فريقك وتذكير زبائنك</li>
        </ul>
        <button type="button" onClick={onSelectBusiness || onSelectOwner}>
          سجّل مشروعك مجاناً الآن ←
        </button>
      </section>
      <footer className="landing-footer">
        <div>
          <ArboonLogo variant="default" />
          <p>منصة حجز سهلة وموثوقة لكل تجربة تستحق وقتك.</p>
        </div>
        <nav aria-label="روابط التذييل">
          <button type="button" onClick={openClientAccount}>حجوزاتي</button>
          <button type="button" onClick={onSelectBusiness || onSelectOwner}>للأعمال</button>
          <button type="button" onClick={onSelectOwner}>تسجيل الدخول</button>
        </nav>
        <small>© {new Date().getFullYear()} عربون. جميع الحقوق محفوظة.</small>
      </footer>
    </main>
  );
}
