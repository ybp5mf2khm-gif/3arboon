export function getSavedLang() {
  try {
    const match = document.cookie.match(/googtrans=\/ar\/(fr|en)/);
    if (match && match[1]) return match[1];
    const saved = localStorage.getItem('arboon_lang');
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {}
  return 'ar';
}

export function applyAutoTranslation(targetLang) {
  try {
    localStorage.setItem('arboon_lang', targetLang);
  } catch {}

  const dir = targetLang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dir = dir;
  document.documentElement.lang = targetLang;

  // ضبط كوكي الترجمة الأوتوماتيكية
  const cookieVal = targetLang === 'ar' ? '/ar/ar' : `/ar/${targetLang}`;
  document.cookie = `googtrans=${cookieVal}; path=/`;
  document.cookie = `googtrans=${cookieVal}; path=/; domain=${window.location.hostname}`;

  // محاولة تفعيل الترجمة فوراً بدون إعادة تحميل
  const combo = document.querySelector('.goog-te-combo');
  if (combo) {
    combo.value = targetLang;
    combo.dispatchEvent(new Event('change'));
  } else {
    window.location.reload();
  }
}
