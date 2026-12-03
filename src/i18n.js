import { supabase } from './supabaseClient';

export function getSavedLang() {
  try {
    const saved = localStorage.getItem('arboon_lang');
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {}
  return 'ar';
}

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

async function translateSingleFast(text, targetLang) {
  try {
    // 1. محرك سريع جداً للنصوص القصيرة (يرد في أقل من 300 ملي ثانية)
    const url = `https://googleapis.com{targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const tr = Array.isArray(data?.[0]) ? data[0].map((p) => p?.[0] || '').join('') : '';
      if (tr && tr.trim()) return tr.trim();
    }
  } catch {}

  try {
    // 2. احتياطي سريع
    const url2 = `https://translated.net{encodeURIComponent(text)}&langpair=ar|${targetLang}`;
    const res2 = await fetch(url2);
    const json2 = await res2.json();
    const tr2 = json2?.responseData?.translatedText;
    if (tr2 && !tr2.includes('MYMEMORY WARNING')) return tr2.trim();
  } catch {}

  return null;
}

async function translateBatchViaSupabase(textsArray, targetLang) {
  const cacheKey = `arboon_sb_tr_${targetLang}`;
  let cache = {};
  try {
    cache = JSON.parse(localStorage.getItem(cacheKey) || '{}');
  } catch {}

  const missing = textsArray.filter((t) => !cache[t]);
  if (missing.length === 0) return cache;

  // ترجمة جميع النصوص بالتوازي في نفس اللحظة (أقل من ثانية واحدة)
  await Promise.all(
    missing.map(async (txt) => {
      const fastRes = await translateSingleFast(txt, targetLang);
      if (fastRes) {
        cache[txt] = fastRes;
      }
    })
  );

  // إذا بقيت أي جملة لم تُترجم، نرسلها للذكاء الاصطناعي في Supabase
  const stillMissing = missing.filter((t) => !cache[t]);
  if (stillMissing.length > 0) {
    const langName = targetLang === 'fr' ? 'French' : 'English';
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'ask_receptionist',
          businessName: 'AutoTranslator',
          providerContext:
            `Translate each Arabic string in this JSON array into ${langName}. Return ONLY a valid JSON object mapping original Arabic string to ${langName} translation:\n` +
            JSON.stringify(stillMissing),
          question: 'Return JSON object only.'
        }
      });
      if (!error && data && data.result) {
        const cleaned = String(data.result).replace(/```json|```/gi, '').trim();
        const s = cleaned.indexOf('{');
        const e = cleaned.lastIndexOf('}');
        if (s !== -1 && e !== -1) {
          const parsed = JSON.parse(cleaned.slice(s, e + 1));
          Object.entries(parsed).forEach(([k, v]) => {
            if (typeof v === 'string' && v.trim()) cache[k.trim()] = v.trim();
          });
        }
      }
    } catch {}
  }

  try {
    localStorage.setItem(cacheKey, JSON.stringify(cache));
  } catch {}

  return cache;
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

  const translateNow = async () => {
    if (isTranslating) return;
    isTranslating = true;
    try {
      const textNodes = collectArabicNodes(document.body);
      const inputs = Array.from(document.querySelectorAll('input[placeholder], textarea[placeholder]'));

      const allTexts = new Set();
      textNodes.forEach((n) => allTexts.add(n.nodeValue.trim()));
      inputs.forEach((el) => {
        const ph = (el.getAttribute('placeholder') || '').trim();
        if (ph && /[\u0600-\u06FF]/.test(ph)) allTexts.add(ph);
      });

      const uniqueList = Array.from(allTexts);
      if (uniqueList.length === 0) return;

      const dict = await translateBatchViaSupabase(uniqueList, targetLang);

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
    }, 400);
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

