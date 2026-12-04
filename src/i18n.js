import { supabase } from './supabaseClient';

export function getSavedLang() {
  try {
    const saved = localStorage.getItem('arboon_lang');
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {}
  return 'ar';
}

// 1. قاموس فوري (0 ثانية تأخير) لجميع واجهات المنصة
const INSTANT_DICT = {
  fr: {
    'منصة الحجز الفوري وتأكيد المواعيد بالمغرب': 'Plateforme de réservation instantanée au Maroc',
    'احجز موعدك بسهولة مع الصالونات والمشاريع المعتمدة، أو أنشئ صفحة حجز احترافية لمشروعك في دقيقة واحدة.': 'Réservez facilement auprès de salons agréés, ou créez votre page de réservation en 1 minute.',
    'إنشاء صفحة حجز لمشروعك مجاناً': 'Créer votre page de réservation gratuitement',
    'لوحة التحكم': 'Tableau de bord',
    'تتبع حجوزاتي': 'Mes réservations',
    'البحث عن مشروع أو خدمة': 'Rechercher un établissement ou un service',
    'اكتب اسم المحل أو الخدمة المطلوبة...': 'Nom du salon ou service recherché...',
    'بحث': 'Rechercher',
    'جاري...': 'Recherche...',
    'عرض الكل': 'Tout afficher',
    'الموقع على الخريطة ↗': 'Voir sur la carte ↗',
    'المغرب': 'Maroc',
    'احجز الآن': 'Réserver',
    'التقييم:': 'Note :',
    'جديد': 'Nouveau',
    'عرض جميع الخدمات ↗': 'Voir tous les services ↗',
    'آلية العمل على منصة عربون': 'Comment fonctionne 3arboon',
    'الرئيسية': 'Accueil',
    'صفحة الحجز': 'Réservation',
    'تسجيل الخروج': 'Déconnexion',
    '1. اختر الخدمة المطلوبة': '1. Choisissez votre prestation',
    '2. اختر التاريخ والساعة': '2. Choisissez la date et l’heure',
    '3. البيانات الشخصية وتحويل العربون': '3. Coordonnées et virement d’acompte',
    'الأخصائي المفضل (اختياري)': 'Spécialiste préféré (optionnel)',
    'أي أخصائي متاح (توزيع تلقائي — أسرع موعد)': 'N’importe quel spécialiste (Attribution auto)',
    'الاسم الكامل': 'Nom complet',
      'جاري تحميل منصة عربون...': 'Chargement de 3arboon...',
  'أدخل اسمك الكامل': 'Entrez votre nom complet',
  'اسمك': 'Votre nom',
  'اكتب تعليقك باختصار (اختياري)': 'Votre commentaire (optionnel)',
    'رقم الهاتف (واتساب)': 'Téléphone (WhatsApp)',
    'إرفاق صورة وصل التحويل': 'Joindre le reçu de virement',
    'تأكيد الحجز وإرسال الوصل': 'Confirmer la réservation',
    'تواصل مع المحل للاستفسار': 'Contacter sur WhatsApp',
    'دخول صاحب المشروع أو الطاقم': 'Espace Pro & Équipe',
    'تسجيل الدخول': 'Connexion',
    'دخول': 'Se connecter'
  },
  en: {
    'منصة الحجز الفوري وتأكيد المواعيد بالمغرب': 'Instant Booking & Appointment Platform in Morocco',
    'احجز موعدك بسهولة مع الصالونات والمشاريع المعتمدة، أو أنشئ صفحة حجز احترافية لمشروعك في دقيقة واحدة.': 'Book easily with verified salons and businesses, or create your booking page in 1 minute.',
    'إنشاء صفحة حجز لمشروعك مجاناً': 'Create Your Free Booking Page',
    'لوحة التحكم': 'Pro Dashboard',
    'تتبع حجوزاتي': 'My Bookings',
    'البحث عن مشروع أو خدمة': 'Search for a business or service',
    'اكتب اسم المحل أو الخدمة المطلوبة...': 'Enter salon name or service...',
      'جاري تحميل منصة عربون...': 'Loading 3arboon...',
  'أدخل اسمك الكامل': 'Enter your full name',
  'اسمك': 'Your name',
  'اكتب تعليقك باختصار (اختياري)': 'Short comment (optional)',
    'بحث': 'Search',
    'جاري...': 'Searching...',
    'عرض الكل': 'Show All',
    'الموقع على الخريطة ↗': 'View on Map ↗',
    'المغرب': 'Morocco',
    'احجز الآن': 'Book Now',
    'التقييم:': 'Rating:',
    'جديد': 'New',
    'عرض جميع الخدمات ↗': 'View all services ↗',
    'آلية العمل على منصة عربون': 'How 3arboon Works',
    'الرئيسية': 'Home',
    'صفحة الحجز': 'Booking',
    'تسجيل الخروج': 'Log Out',
    '1. اختر الخدمة المطلوبة': '1. Select a Service',
    '2. اختر التاريخ والساعة': '2. Choose Date & Time',
    '3. البيانات الشخصية وتحويل العربون': '3. Your Details & Deposit Transfer',
    'الأخصائي المفضل (اختياري)': 'Preferred Specialist (optional)',
    'أي أخصائي متاح (توزيع تلقائي — أسرع موعد)': 'Any Available Specialist (Auto-Assign)',
    'الاسم الكامل': 'Full Name',
    'رقم الهاتف (واتساب)': 'Phone Number (WhatsApp)',
    'إرفاق صورة وصل التحويل': 'Upload Transfer Receipt',
    'تأكيد الحجز وإرسال الوصل': 'Confirm Booking & Send Receipt',
    'تواصل مع المحل للاستفسار': 'Inquire via WhatsApp',
    'دخول صاحب المشروع أو الطاقم': 'Pro & Staff Login',
    'تسجيل الدخول': 'Log In',
    'دخول': 'Sign In'
  }
};

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'TEXTAREA', 'CODE']);

function collectArabicNodes(root) {
  const nodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
      if (parent.closest('.notranslate')) return NodeFilter.FILTER_REJECT;
      const val = (node.nodeValue || '').trim();
      if (!val || !/[\u0600-\u06FF]/.test(val)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let current;
  while ((current = walker.nextNode())) {
    nodes.push(current);
  }
  return nodes;
}

async function resolveTranslations(textsArray, targetLang) {
  const baseDict = { ...(INSTANT_DICT[targetLang] || {}) };
  const cacheKey = `arboon_fast_tr_${targetLang}`;
  try {
    Object.assign(baseDict, JSON.parse(localStorage.getItem(cacheKey) || '{}'));
  } catch {}

  const missing = textsArray.filter((t) => !baseDict[t]);
  if (missing.length === 0) return baseDict;

  // 2. جلب الترجمات الجاهزة من قاعدة بيانات Supabase المشتركة (سريع جداً)
  try {
    const { data: dbRows } = await supabase
      .from('translations_cache')
      .select('source_text, translated_text')
      .eq('target_lang', targetLang)
      .in('source_text', missing);

    (dbRows || []).forEach((r) => {
      baseDict[r.source_text] = r.translated_text;
    });
  } catch {}

  // 3. ترجمة الكلمات الجديدة فقط (التي كتبها أصحاب المحلات لأول مرة) وحفظها للجميع
  const stillMissing = missing.filter((t) => !baseDict[t]).slice(0, 15);
  if (stillMissing.length > 0) {
    const langName = targetLang === 'fr' ? 'French' : 'English';
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'ask_receptionist',
          businessName: 'FastTranslator',
          providerContext:
            `Translate each Arabic phrase in this JSON array into natural ${langName}. Return ONLY a JSON object mapping Arabic to ${langName}:\n` +
            JSON.stringify(stillMissing),
          question: 'JSON only.'
        }
      });

      if (!error && data && data.result) {
        const cleaned = String(data.result).replace(/```json|```/gi, '').trim();
        const s = cleaned.indexOf('{');
        const e = cleaned.lastIndexOf('}');
        if (s !== -1 && e !== -1) {
          const parsed = JSON.parse(cleaned.slice(s, e + 1));
          const rowsToInsert = [];
          Object.entries(parsed).forEach(([k, v]) => {
            if (typeof v === 'string' && v.trim()) {
              baseDict[k.trim()] = v.trim();
              rowsToInsert.push({
                source_text: k.trim(),
                target_lang: targetLang,
                translated_text: v.trim()
              });
            }
          });
          if (rowsToInsert.length > 0) {
            await supabase.from('translations_cache').upsert(rowsToInsert, { onConflict: 'source_text,target_lang' });
          }
        }
      }
    } catch {}
  }

  try {
    localStorage.setItem(cacheKey, JSON.stringify(baseDict));
  } catch {}

  return baseDict;
}

let activeObserver = null;
let isTranslating = false;

export async function runPageAutoTranslate(targetLang) {
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }

  document.documentElement.dir = targetLang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = targetLang;

  if (targetLang === 'ar') return;

  const applyDictToDom = (textNodes, inputs, dict) => {
    textNodes.forEach((node) => {
      const trimmed = node.nodeValue.trim();
      if (dict[trimmed] && dict[trimmed] !== trimmed) {
        node.nodeValue = node.nodeValue.replace(trimmed, dict[trimmed]);
      }
    });
    inputs.forEach((el) => {
      const ph = (el.getAttribute('placeholder') || '').trim();
      if (ph && dict[ph] && dict[ph] !== ph) {
        el.setAttribute('placeholder', dict[ph]);
      }
    });
  };

   const translateNow = async () => {
    if (isTranslating) return;
    isTranslating = true;
    try {
      const textNodes = collectArabicNodes(document.body);
      const inputs = Array.from(document.querySelectorAll('input[placeholder], textarea[placeholder]'));

      applyDictToDom(textNodes, inputs, INSTANT_DICT[targetLang] || {});

      const remainingNodes = collectArabicNodes(document.body);
      const allTexts = new Set();
      remainingNodes.forEach((n) => allTexts.add(n.nodeValue.trim()));

      inputs.forEach((el) => {
        const ph = (el.getAttribute('placeholder') || '').trim();
        if (ph && /[\u0600-\u06FF]/.test(ph)) {
          allTexts.add(ph);
        }
      });

      const uniqueList = Array.from(allTexts);
      if (uniqueList.length === 0) return;

      const fullDict = await resolveTranslations(uniqueList, targetLang);
      applyDictToDom(remainingNodes, inputs, fullDict);
    } finally {
      isTranslating = false;
    }
  };


  await translateNow();

  let timer = null;
  activeObserver = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      translateNow();
    }, 300);
  });

  activeObserver.observe(document.body, {
    childList: true,
    subtree: true
  });
}

export function applyAutoTranslation(targetLang) {
  try {
    localStorage.setItem('arboon_lang', targetLang);
  } catch {}

  window.location.reload();
}
export async function preCacheTranslations(textsArray) {
  const cleanTexts = [...new Set(
    (textsArray || [])
      .map((t) => String(t || '').trim())
      .filter((t) => t && /[\u0600-\u06FF]/.test(t))
  )];

  if (cleanTexts.length === 0) return;

  // تشغيل الترجمة للفرنسية والإنجليزية في الخلفية بصمت دون تعطيل المستخدم
  Promise.all([
    resolveTranslations(cleanTexts, 'fr'),
    resolveTranslations(cleanTexts, 'en')
  ]).catch(() => {});
}
export function safeErrorMessage(err, fallback = 'حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى.') {
  const raw = String(err?.message || err || '');
  if (!raw) return fallback;
  // السماح فقط بالرسائل العربية الواضحة الموجهة للمستخدم
  if (/[\u0600-\u06FF]/.test(raw) && !raw.includes('violates') && !raw.includes('column') && !raw.includes('relation') && !raw.includes('RPC')) {
    return raw;
  }
  return fallback;
}
