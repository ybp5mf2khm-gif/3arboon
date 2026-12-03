export function getSavedLang() {
  try {
    const saved = localStorage.getItem('arboon_lang');
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {}
  return 'ar';
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'TEXTAREA', 'CODE']);

function collectTextNodes(root) {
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

async function fetchAutoTranslation(text, targetLang) {
  const cacheKey = `arboon_auto_${targetLang}`;
  let cache = {};
  try {
    cache = JSON.parse(localStorage.getItem(cacheKey) || '{}');
  } catch {}

  if (cache[text]) return cache[text];

  try {
    const url = `https://translated.net{encodeURIComponent(text)}&langpair=ar|${targetLang}`;
    const res = await fetch(url);
    const data = await res.json();
    const translated = data?.responseData?.translatedText;
    if (translated && !translated.includes('MYMEMORY WARNING')) {
      cache[text] = translated;
      try {
        localStorage.setItem(cacheKey, JSON.stringify(cache));
      } catch {}
      return translated;
    }
  } catch {}

  return text;
}

let activeObserver = null;

export async function runPageAutoTranslate(targetLang) {
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }

  document.documentElement.dir = targetLang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.lang = targetLang;

  if (targetLang === 'ar') return;

  const translateNow = async () => {
    const textNodes = collectTextNodes(document.body);
    const uniqueTexts = [...new Set(textNodes.map((n) => n.nodeValue.trim()))];

    const dict = {};
    await Promise.all(
      uniqueTexts.map(async (txt) => {
        dict[txt] = await fetchAutoTranslation(txt, targetLang);
      })
    );

    textNodes.forEach((node) => {
      const trimmed = node.nodeValue.trim();
      if (dict[trimmed] && dict[trimmed] !== trimmed) {
        node.nodeValue = node.nodeValue.replace(trimmed, dict[trimmed]);
      }
    });

    // ترجمة النصوص التوضيحية داخل خانات الإدخال (placeholders)
    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(async (el) => {
      const ph = (el.getAttribute('placeholder') || '').trim();
      if (ph && /[\u0600-\u06FF]/.test(ph)) {
        const trPh = await fetchAutoTranslation(ph, targetLang);
        if (trPh && trPh !== ph) el.setAttribute('placeholder', trPh);
      }
    });
  };

  await translateNow();

  // مراقبة أي عناصر جديدة تظهر لاحقاً (مثل البطاقات بعد التحميل أو صفحة الحجز)
  let timer = null;
  activeObserver = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      translateNow();
    }, 350);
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

  if (targetLang === 'ar') {
    window.location.reload();
    return;
  }

  runPageAutoTranslate(targetLang);
}
