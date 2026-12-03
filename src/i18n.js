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

async function translateBatchViaSupabase(textsArray, targetLang) {
  const cacheKey = `arboon_sb_tr_${targetLang}`;
  let cache = {};
  try {
    cache = JSON.parse(localStorage.getItem(cacheKey) || '{}');
  } catch {}

  const missing = textsArray.filter((t) => !cache[t]);
  if (missing.length === 0) return cache;

  const langName = targetLang === 'fr' ? 'French' : 'English';

  try {
    const { data, error } = await supabase.functions.invoke('ai-assistant', {
      body: {
        action: 'ask_receptionist',
        businessName: 'AutoTranslator',
        providerContext:
          `Translate every Arabic string in the JSON array below into natural ${langName}. ` +
          `Return ONLY a valid JSON object where each key is the exact original Arabic text and its value is the ${langName} translation. ` +
          `Do not add markdown, explanations, or extra text:\n` +
          JSON.stringify(missing),
        question: 'Translate JSON array and return JSON object only.'
      }
    });

    if (!error && data && data.result) {
      const cleaned = String(data.result)
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1) {
        const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === 'string' && v.trim()) {
            cache[k.trim()] = v.trim();
          }
        });
        try {
          localStorage.setItem(cacheKey, JSON.stringify(cache));
        } catch {}
      }
    }
  } catch (err) {
    console.error('Translation error:', err);
  }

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

  if (targetLang === 'ar') {
    window.location.reload();
    return;
  }

  runPageAutoTranslate(targetLang);
}
