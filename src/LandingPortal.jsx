import React, { useMemo, useState } from 'react';
import ArboonLogo from './ArboonLogo.jsx';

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
                  <div className="provider-tile__meta">{provider.city || 'المغرب'} · خدمات ومواعيد</div>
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
  const isRtl = lang === 'ar';
  const cityProviders = useMemo(
    () => providers.filter((provider) => selectedCity === 'all' || String(provider.city || '').trim() === selectedCity),
    [providers, selectedCity]
  );
  const featuredProviders = cityProviders.filter((provider) => {
    if (!provider.is_featured) return false;
    if (!provider.featured_until) return true;
    const expiresAt = new Date(provider.featured_until).getTime();
    return Number.isFinite(expiresAt) && expiresAt > Date.now();
  });
  const recentProviders = [...cityProviders].reverse().slice(0, 8);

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
    <main className="landing-page" dir={isRtl ? 'rtl' : 'ltr'} style={{ paddingBottom: 88 }}>
      <header className="landing-header">
        <ArboonLogo variant="default" />
        <div className="landing-header__controls">
          <div className="landing-header__desktop-controls">
            <select
              value={lang}
              onChange={(event) => onLanguageChange && onLanguageChange(event.target.value)}
              aria-label="Language"
              className="landing-select notranslate"
            >
              <option value="ar">العربية</option>
              <option value="fr">FR</option>
              <option value="en">EN</option>
            </select>
            <button type="button" className="landing-control" onClick={onThemeToggle}>
              {theme === 'dark' ? '☼' : '☾'}
              <span className="landing-theme-label">{theme === 'dark' ? 'نهاري' : 'ليلي'}</span>
            </button>
            <div className="landing-header__actions">
              <button type="button" className="landing-action" onClick={onSelectBusiness || onSelectOwner}>
                لأصحاب المشاريع
              </button>
              <button type="button" className="landing-action landing-action--primary" onClick={onSelectOwner}>
                تسجيل الدخول
              </button>
              <button type="button" className="landing-action" onClick={openClientAccount}>
                حسابي / حجوزاتي
              </button>
            </div>
          </div>
          <button type="button" className="landing-action landing-action--primary landing-mobile-login" onClick={onSelectOwner}>
            تسجيل الدخول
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
              <button type="button" onClick={() => runMobileAction(onSelectBusiness || onSelectOwner)}>
                لأصحاب المشاريع
              </button>
              <button type="button" onClick={() => runMobileAction(openClientAccount)}>
                حسابي / حجوزاتي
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
      <nav className="portal-bottom-nav" aria-label="التنقل السريع">
        <button type="button" onClick={onSelectClient}>الرئيسية</button>
        <button type="button" onClick={openClientAccount}>حسابي / حجوزاتي</button>
      </nav>
    </main>
  );
}
