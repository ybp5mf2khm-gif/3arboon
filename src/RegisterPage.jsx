import React, { useEffect, useRef, useState } from 'react';
import { supabase } from './supabaseClient';

const service = (title, total_price, deposit_amount, duration_minutes) => ({
  title,
  total_price,
  deposit_amount,
  duration_minutes
});

const getStoredReferralCode = () => {
  const queryCode = new URLSearchParams(window.location.search).get('ref');
  if (queryCode?.trim()) return queryCode.trim().toUpperCase();

  const sessionCode = sessionStorage.getItem('3arboon_ref_code');
  if (sessionCode?.trim()) return sessionCode.trim().toUpperCase();

  const localCode = localStorage.getItem('3arboon_ref_code');
  const localExpiry = Number(localStorage.getItem('3arboon_ref_exp') || 0);
  if (localCode?.trim() && localExpiry > Date.now()) return localCode.trim().toUpperCase();

  return null;
};

const BUSINESS_TEMPLATES = {
  'صالون حلاقة رجالية': {
    bio: (name) => `${name} فضاء متخصص في الحلاقة الرجالية والعناية بالمظهر، بخدمات احترافية وأجواء مريحة.`,
    intakeQuestion: 'هل لديك تفضيل معين لقصة الشعر أو طريقة الحلاقة؟',
    services: [service('حلاقة شعر رجالية', 50, 15, 30), service('حلاقة اللحية', 30, 10, 20), service('حلاقة شعر ولحية', 70, 20, 45)]
  },
  'صالون تجميل وحلاقة نسائية': {
    bio: (name) => `${name} صالون للعناية بالجمال والشعر، يقدم خدمات تصفيف وعناية تناسب إطلالتك.`,
    intakeQuestion: 'ما طول شعرك ونوع التسريحة التي ترغبين بها؟',
    services: [service('قص وتصفيف الشعر', 120, 35, 60), service('صباغة الشعر', 350, 100, 150), service('سشوار وتصفيف', 80, 25, 45)]
  },
  'مركز عناية بالبشرة وتجميل طبي': {
    bio: (name) => `${name} مركز للعناية بالبشرة والتجميل، يقدم جلسات مخصصة بإشراف مختصين.`,
    intakeQuestion: 'ما نوع بشرتك، وهل لديك حساسية أو علاج جلدي حالي؟',
    services: [service('تنظيف عميق للبشرة', 300, 90, 60), service('جلسة ترطيب ونضارة', 250, 75, 45), service('استشارة عناية بالبشرة', 150, 45, 30)]
  },
  'صالون أظافر ورموش ومكياج': {
    bio: (name) => `${name} وجهتك للعناية بالأظافر والرموش والمكياج بإطلالات أنيقة ولمسات احترافية.`,
    intakeQuestion: 'هل لديك حساسية من منتجات الأظافر أو مستحضرات التجميل؟',
    services: [service('مانيكير وباديكير', 150, 45, 60), service('تركيب رموش', 250, 75, 75), service('مكياج مناسبات', 400, 120, 90)]
  },
  'حمام مغربي وسبا وتدليك': {
    bio: (name) => `${name} مساحة للاسترخاء والعناية بالجسم، تجمع بين الحمام المغربي وجلسات السبا والتدليك.`,
    intakeQuestion: 'هل توجد حساسية جلدية أو مناطق تفضل تجنبها أثناء الجلسة؟',
    services: [service('حمام مغربي تقليدي', 180, 55, 75), service('تدليك استرخائي', 300, 90, 60), service('حمام مغربي وسبا', 350, 105, 120)]
  },
  'عيادة طب عام أو تخصصي': {
    bio: (name) => `${name} عيادة طبية توفر الاستشارات والفحوصات الأولية ومتابعة الحالة الصحية.`,
    intakeQuestion: 'ما سبب الزيارة، وهل لديك أعراض أو أدوية حالية تود إبلاغ الطبيب بها؟',
    services: [service('استشارة طبية أولية', 200, 60, 30), service('زيارة متابعة', 120, 40, 20), service('فحص طبي شامل', 450, 135, 60)]
  },
  'عيادة طب الأسنان': {
    bio: (name) => `${name} عيادة لطب الأسنان والعناية بصحة الفم، مع خدمات علاجية ووقائية.`,
    intakeQuestion: 'ما المشكلة التي ترغب في فحصها، وهل لديك حساسية من أدوية أو تخدير؟',
    services: [service('فحص واستشارة الأسنان', 150, 45, 30), service('تنظيف وتلميع الأسنان', 400, 120, 45), service('حشو سن بسيط', 500, 150, 60)]
  },
  'مركز ترويض طبي وعلاج فيزيائي': {
    bio: (name) => `${name} مركز للعلاج الفيزيائي والترويض الطبي، يساعد على استعادة الحركة وتحسين الراحة.`,
    intakeQuestion: 'ما موضع الألم أو الإصابة، وهل لديك تقرير طبي أو توصية علاجية؟',
    services: [service('جلسة علاج فيزيائي', 250, 75, 45), service('جلسة ترويض طبي', 200, 60, 40), service('تقييم حركي أولي', 150, 45, 30)]
  },
  'عيادة تغذية وحمية': {
    bio: (name) => `${name} عيادة للتغذية الصحية وتصميم خطط غذائية تراعي أهدافك واحتياجاتك.`,
    intakeQuestion: 'ما هدفك الغذائي، وهل لديك حساسية أو حالة صحية مؤثرة؟',
    services: [service('استشارة تغذية أولى', 250, 75, 45), service('متابعة غذائية', 150, 45, 30), service('قياس وتحليل مكونات الجسم', 100, 30, 20)]
  },
  'مختبر تحاليل طبية أو مركز أشعة': {
    bio: (name) => `${name} مختبر ومركز فحوصات يقدم خدمات التحاليل الطبية والتصوير التشخيصي.`,
    intakeQuestion: 'ما نوع الفحص المطلوب، وهل توجد تعليمات تحضير أو إحالة طبية؟',
    services: [service('سحب عينة دم', 80, 25, 15), service('تحاليل مخبرية أساسية', 250, 75, 20), service('استشارة نتائج الفحوصات', 120, 40, 20)]
  },
  'قاعة رياضية أو تدريب شخصي': {
    bio: (name) => `${name} فضاء للتدريب واللياقة البدنية، مع حصص وتجهيزات تناسب مختلف مستويات النشاط.`,
    intakeQuestion: 'ما هدفك الرياضي ومستوى لياقتك الحالي؟ وهل توجد إصابة ينبغي مراعاتها؟',
    services: [service('حصة تدريب شخصي', 200, 60, 60), service('حصة لياقة جماعية', 80, 25, 60), service('تقييم لياقة ووضع خطة', 250, 75, 45)]
  },
  'ملاعب القرب (بادل، كرة قدم، تنس)': {
    bio: (name) => `${name} ملاعب مجهزة لحجز حصص رياضية ممتعة للعب الفردي والجماعي.`,
    intakeQuestion: 'ما نوع الملعب والوقت المفضل، وكم عدد اللاعبين؟',
    services: [service('حجز ملعب لمدة ساعة', 200, 60, 60), service('حجز ملعب لمدة 90 دقيقة', 280, 85, 90), service('حصة تدريب مع مدرب', 300, 90, 60)]
  },
  'نادي يوغا وبيلاتس': {
    bio: (name) => `${name} نادٍ لحصص اليوغا والبيلاتس التي تدعم التوازن والمرونة والراحة.`,
    intakeQuestion: 'هل سبق لك ممارسة اليوغا أو البيلاتس؟ وهل توجد إصابة أو حركة ينبغي تجنبها؟',
    services: [service('حصة يوغا جماعية', 100, 30, 60), service('حصة بيلاتس جماعية', 120, 35, 60), service('جلسة خاصة فردية', 250, 75, 60)]
  },
  'مكتب محاماة أو موثق': {
    bio: (name) => `${name} مكتب للمواكبة القانونية وتقديم الاستشارات وإجراءات التوثيق.`,
    intakeQuestion: 'ما موضوع الاستشارة، وهل لديك وثائق أو مواعيد قانونية قريبة؟',
    services: [service('استشارة قانونية أولية', 400, 120, 45), service('مراجعة وثائق قانونية', 600, 180, 60), service('جلسة مواكبة قانونية', 800, 240, 60)]
  },
  'مكتب محاسبة واستشارات ضريبية': {
    bio: (name) => `${name} مكتب للمحاسبة والتدبير المالي والاستشارات المتعلقة بالضرائب والمقاولات.`,
    intakeQuestion: 'ما نوع نشاطك أو الخدمة المحاسبية المطلوبة، وهل تتوفر على الوثائق الأساسية؟',
    services: [service('استشارة محاسبية', 350, 105, 45), service('مراجعة وضعية ضريبية', 600, 180, 60), service('مواكبة مسك الحسابات', 900, 270, 90)]
  },
  'مكتب استشارات هندسية أو عقارية': {
    bio: (name) => `${name} مكتب للاستشارات الهندسية والعقارية ودراسة المشاريع والحلول المناسبة لها.`,
    intakeQuestion: 'ما نوع المشروع وموقعه، وهل تتوفر على تصميم أو وثائق مرتبطة به؟',
    services: [service('استشارة هندسية أولية', 500, 150, 45), service('استشارة عقارية', 400, 120, 45), service('زيارة ومعاينة ميدانية', 1000, 300, 90)]
  },
  'مركز غسل وتلميع السيارات': {
    bio: (name) => `${name} مركز للعناية بالسيارات وغسلها وتلميعها باستخدام تجهيزات ومنتجات مناسبة.`,
    intakeQuestion: 'ما نوع سيارتك، وما الخدمة أو مستوى التنظيف الذي تحتاجه؟',
    services: [service('غسل خارجي وداخلي', 100, 30, 45), service('تلميع الهيكل الخارجي', 350, 105, 120), service('تنظيف داخلي عميق', 300, 90, 90)]
  },
  'ورشة صيانة وإصلاح السيارات': {
    bio: (name) => `${name} ورشة لصيانة السيارات وتشخيص الأعطال وإجراء الإصلاحات الدورية.`,
    intakeQuestion: 'ما نوع السيارة وسنة الصنع، وما الأعراض أو العطل الذي لاحظته؟',
    services: [service('فحص وتشخيص أولي', 150, 45, 30), service('تغيير الزيت والفلاتر', 350, 105, 45), service('فحص وصيانة دورية', 500, 150, 60)]
  },
  'مدرسة تعليم السياقة': {
    bio: (name) => `${name} مدرسة لتعليم السياقة ومرافقة المتدربين خلال حصص التدريب والاستعداد للامتحان.`,
    intakeQuestion: 'هل تسجل لأول مرة أم ترغب في حصص إضافية؟ وما نوع رخصة السياقة المطلوبة؟',
    services: [service('حصة تدريب سياقة', 150, 45, 60), service('باقة 5 حصص تدريبية', 650, 195, 300), service('حصة تحضير للامتحان', 200, 60, 60)]
  },
  'استوديو تصوير فوتوغرافي وفيديو': {
    bio: (name) => `${name} استوديو للتصوير الفوتوغرافي والفيديو، يوثق لحظاتك ومناسباتك بإبداع واحترافية.`,
    intakeQuestion: 'ما نوع التصوير والمناسبة، وكم عدد الأشخاص أو الصور المطلوبة؟',
    services: [service('جلسة تصوير شخصية', 500, 150, 60), service('تصوير مناسبة', 1500, 450, 180), service('تصوير منتج تجاري', 700, 210, 90)]
  },
  'مركز تكوين ولغات ودروس دعم': {
    bio: (name) => `${name} مركز للتكوين واللغات والدعم الدراسي، يقدم برامج تعليمية تناسب أهداف المتعلمين.`,
    intakeQuestion: 'ما المادة أو اللغة المطلوبة، وما المستوى والهدف التعليمي؟',
    services: [service('حصة دعم فردية', 120, 35, 60), service('حصة لغة جماعية', 80, 25, 60), service('اختبار تحديد المستوى', 100, 30, 30)]
  },
  'عيادة بيطرية أو عناية بالحيوانات': {
    bio: (name) => `${name} عيادة وخدمات للعناية بالحيوانات الأليفة وصحتها وراحتها.`,
    intakeQuestion: 'ما نوع الحيوان وعمره، وما سبب الزيارة أو الخدمة المطلوبة؟',
    services: [service('فحص بيطري أولي', 180, 55, 30), service('تلقيح حيوان أليف', 250, 75, 30), service('استحمام وعناية بالحيوان', 200, 60, 60)]
  },
  'خدمات صيانة منزلية وتنظيف': {
    bio: (name) => `${name} لخدمات الصيانة المنزلية والتنظيف، مع حلول عملية للعناية بالمنزل.`,
    intakeQuestion: 'ما نوع الخدمة المطلوبة، وما مساحة المكان أو تفاصيل العطل؟',
    services: [service('تنظيف منزل أساسي', 300, 90, 120), service('صيانة منزلية أولية', 200, 60, 60), service('تنظيف عميق', 600, 180, 240)]
  }
};

const BUSINESS_CATEGORIES = [
  {
    label: 'الجمال والعناية الشخصية',
    types: ['صالون حلاقة رجالية', 'صالون تجميل وحلاقة نسائية', 'مركز عناية بالبشرة وتجميل طبي', 'صالون أظافر ورموش ومكياج', 'حمام مغربي وسبا وتدليك']
  },
  {
    label: 'الصحة والعيادات الطبية',
    types: ['عيادة طب عام أو تخصصي', 'عيادة طب الأسنان', 'مركز ترويض طبي وعلاج فيزيائي', 'عيادة تغذية وحمية', 'مختبر تحاليل طبية أو مركز أشعة']
  },
  {
    label: 'الرياضة واللياقة',
    types: ['قاعة رياضية أو تدريب شخصي', 'ملاعب القرب (بادل، كرة قدم، تنس)', 'نادي يوغا وبيلاتس']
  },
  {
    label: 'الخدمات المهنية والاستشارات',
    types: ['مكتب محاماة أو موثق', 'مكتب محاسبة واستشارات ضريبية', 'مكتب استشارات هندسية أو عقارية']
  },
  {
    label: 'السيارات والنقل',
    types: ['مركز غسل وتلميع السيارات', 'ورشة صيانة وإصلاح السيارات', 'مدرسة تعليم السياقة']
  },
  {
    label: 'التعليم والتصوير',
    types: ['استوديو تصوير فوتوغرافي وفيديو', 'مركز تكوين ولغات ودروس دعم']
  },
  {
    label: 'الحيوانات الأليفة والخدمات المنزلية',
    types: ['عيادة بيطرية أو عناية بالحيوانات', 'خدمات صيانة منزلية وتنظيف']
  }
];

const ARABIC_SLUG_CHARS = {
  ا: 'a', أ: 'a', إ: 'i', آ: 'a', ٱ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'j', ح: 'h', خ: 'kh',
  د: 'd', ذ: 'dh', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z',
  ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'w',
  ي: 'y', ى: 'a', ة: 'a', ء: '', ئ: 'y', ؤ: 'w', 'لا': 'la'
};

const createSlug = (value) => {
  if (!value.trim()) return '';
  const transliterated = Array.from(value.normalize('NFKD'))
    .map((character) => ARABIC_SLUG_CHARS[character] ?? character)
    .join('')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (transliterated) return transliterated;
  const nameHash = Array.from(value).reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 7);
  return `store-${nameHash.toString(36)}`;
};

const parseSuggestedServices = (data) => {
  let result = data?.services ?? data?.result ?? data;
  if (typeof result === 'string') {
    const cleanJson = result.replace(/```json|```/gi, '').trim();
    result = JSON.parse(cleanJson);
  }
  if (!Array.isArray(result)) return [];
  return result.flatMap((item) => {
    const title = typeof item?.title === 'string' ? item.title.trim() : '';
    const totalPrice = Number(item?.total_price);
    const depositAmount = Number(item?.deposit_amount);
    const durationMinutes = Number(item?.duration_minutes);
    if (!title || !Number.isFinite(totalPrice) || totalPrice < 0 ||
      !Number.isFinite(depositAmount) || depositAmount < 0 ||
      !Number.isInteger(durationMinutes) || durationMinutes < 1) return [];
    return [service(title, totalPrice, depositAmount, durationMinutes)];
  });
};

export default function RegisterPage({ onCancel }) {
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [city, setCity] = useState('');
  const [slug, setSlug] = useState('');
  const [bio, setBio] = useState('');
  const [intakeQuestion, setIntakeQuestion] = useState('');
  const [password, setPassword] = useState('');
  const [starterServices, setStarterServices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const servicesEdited = useRef(false);
  const refCode = getStoredReferralCode();

  useEffect(() => {
    const template = BUSINESS_TEMPLATES[businessType];
    if (!template) {
      setBio('');
      setIntakeQuestion('');
      return;
    }
    const name = businessName.trim();
    setBio(template.bio(name || 'مشروعك'));
    setIntakeQuestion(template.intakeQuestion);
  }, [businessType, businessName]);

  useEffect(() => {
    if (!businessType || !businessName.trim()) return undefined;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const { data, error } = await supabase.functions.invoke('ai-assistant', {
          body: {
            action: 'suggest_services',
            businessCategory: `${businessType} - ${businessName.trim()}`
          }
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        const suggestedServices = parseSuggestedServices(data);
        if (active && !servicesEdited.current && suggestedServices.length > 0) {
          setStarterServices(suggestedServices);
        }
      } catch (error) {
        if (active) console.warn('تعذر تحسين الخدمات المقترحة تلقائياً:', error);
      }
    }, 900);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [businessType, businessName]);

  const handleBusinessTypeChange = (event) => {
    const nextType = event.target.value;
    setBusinessType(nextType);
    setStarterServices(BUSINESS_TEMPLATES[nextType]?.services.map((item) => ({ ...item })) || []);
    servicesEdited.current = false;
  };

  const updateService = (index, field, value) => {
    servicesEdited.current = true;
    setStarterServices((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value } : item
    )));
  };

  const removeService = (index) => {
    servicesEdited.current = true;
    setStarterServices((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleRegister = async (event) => {
    event.preventDefault();
    setLoading(true);
    setErrorMessage('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanBusinessName = businessName.trim();
    const cleanSlug = createSlug(cleanBusinessName);
    if (!businessType || !BUSINESS_TEMPLATES[businessType]) {
      setErrorMessage('يرجى اختيار فئة نشاط المشروع.');
      setLoading(false);
      return;
    }
    if (!starterServices.every((item) => (
      item.title.trim() &&
      Number.isFinite(Number(item.total_price)) && Number(item.total_price) >= 0 &&
      Number.isFinite(Number(item.deposit_amount)) && Number(item.deposit_amount) >= 0 &&
      Number.isInteger(Number(item.duration_minutes)) && Number(item.duration_minutes) > 0
    ))) {
      setErrorMessage('يرجى التحقق من أسماء الخدمات وأسعارها ومددها.');
      setLoading(false);
      return;
    }

    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { emailRedirectTo: window.location.origin }
      });

      let session = !signUpError ? signUpData.session : null;
      let user = !signUpError ? signUpData.user : null;
      if (!session) {
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
        });
        if (signInError || !signInData.session) {
          if (signUpError) throw signUpError;
          throw new Error('إذا كان الحساب جديداً، أكّد بريدك الإلكتروني ثم أعد إرسال النموذج. إذا كان لديك حساب بالفعل، تحقق من كلمة المرور.');
        }
        session = signInData.session;
        user = signInData.user;
      }

      const { data: existingProvider, error: lookupError } = await supabase
        .from('providers')
        .select('id,email')
        .eq('email', cleanEmail)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (existingProvider) {
        if (onCancel) onCancel(existingProvider);
        return;
      }

      const { data: createdProvider, error: providerError } = await supabase
        .from('providers')
        .insert([{
          business_name: cleanBusinessName,
          business_type: businessType,
          slug: cleanSlug,
          owner_name: ownerName.trim(),
          email: cleanEmail,
          phone: phone.trim(),
          city: city.trim(),
          bio: bio.trim() || null,
          intake_question: intakeQuestion.trim() || null,
          ...(refCode ? {
            referred_by_code: refCode,
            plan_expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          } : {})
        }])
        .select('id,slug,email,business_name,business_type,bio,intake_question')
        .single();
      if (providerError) throw providerError;

      if (refCode) {
        const { error: referralError } = await supabase.rpc('attach_referral_code_to_provider', {
          p_provider_id: createdProvider.id,
          p_ref_code: refCode
        });
        if (referralError) throw referralError;
      }

      if (starterServices.length > 0) {
        const servicesToInsert = starterServices.map((item) => ({
          provider_id: createdProvider.id,
          title: item.title.trim(),
          total_price: Number(item.total_price),
          deposit_amount: Number(item.deposit_amount),
          duration_minutes: Number(item.duration_minutes)
        }));
        const { error: servicesError } = await supabase.from('services').insert(servicesToInsert);
        if (servicesError) throw servicesError;
      }

      if (!user || !session) throw new Error('تم إنشاء المشروع، لكن تعذر التحقق من جلسة الدخول.');
         try {
     localStorage.removeItem('3arboon_ref_code');
     localStorage.removeItem('3arboon_ref_exp');
     localStorage.removeItem('3arboon_ref');
     sessionStorage.removeItem('3arboon_ref_code');
   } catch {}

      alert(`مرحباً ${ownerName}! تم إنشاء مشروعك وخدماتك بنجاح.`);
      if (onCancel) onCancel(createdProvider);
    } catch (error) {
      setErrorMessage(error.message || 'تعذر إكمال التسجيل. يرجى المحاولة مرة أخرى.');
    } finally {
      setLoading(false);
    }
  };

  const pageFont = {
    fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif",
    direction: 'rtl',
    color: 'var(--text)'
  };
  const sectionCard = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14
  };
  const labelStyle = {
    display: 'block',
    fontWeight: 700,
    fontSize: 12.5,
    color: 'var(--text)',
    marginBottom: 6
  };
  const inputStyle = { marginBottom: 12 };

  return (
    <div className="register-page-shell" style={{ paddingBottom: 112 }}>
      <div className="card-modern register-page" style={{ ...pageFont, maxWidth: 760, margin: '0 auto', overflow: 'hidden' }}>
        <header style={{ background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)', color: '#ffffff', padding: '22px 18px', textAlign: 'center' }}>
          <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', color: '#ffffff', padding: '4px 14px', borderRadius: 999, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
            تسجيل سريع لأصحاب المشاريع
          </span>
          <h1 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 900 }}>متجرك جاهز للإطلاق</h1>
          <p style={{ margin: 0, color: '#ffffff', fontSize: 13 }}>اختر نشاطك وسنجهز وصفك وخدماتك تلقائياً</p>
        </header>

        <div style={{ padding: 18 }}>
          <form onSubmit={handleRegister} autoComplete="on">
            {refCode && (
              <div style={{ display: 'inline-block', background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 999, color: 'var(--text)', padding: '7px 12px', marginBottom: 14, fontSize: 12, fontWeight: 700 }}>
                🎁 كود الدعوة المفعّل: {refCode} (شهر مجاني)
              </div>
            )}
            <section style={sectionCard}>
              <label style={labelStyle} htmlFor="register-business-name">اسم المشروع *</label>
              <input
                id="register-business-name"
                type="text"
                placeholder="مثال: صالون أمينة"
                className="input-modern"
                style={inputStyle}
                value={businessName}
                onChange={(event) => {
                  const value = event.target.value;
                  setBusinessName(value);
                  setSlug(createSlug(value));
                }}
                required
              />

              <label style={labelStyle} htmlFor="register-business-type">نوع النشاط *</label>
              <select
                id="register-business-type"
                className="input-modern"
                style={inputStyle}
                value={businessType}
                onChange={handleBusinessTypeChange}
                required
              >
                <option value="">اختر فئة نشاطك</option>
                {BUSINESS_CATEGORIES.map((category) => (
                  <optgroup label={category.label} key={category.label}>
                    {category.types.map((type) => <option value={type} key={type}>{type}</option>)}
                  </optgroup>
                ))}
              </select>

              <label style={labelStyle} htmlFor="register-city">المدينة *</label>
              <input
                id="register-city"
                type="text"
                placeholder="مثال: مراكش"
                className="input-modern"
                style={inputStyle}
                value={city}
                onChange={(event) => setCity(event.target.value)}
                required
              />

              <div style={labelStyle}>رابط متجرك</div>
              <div dir="ltr" style={{ background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 12, padding: '9px 12px', marginBottom: 4, color: 'var(--text)', fontSize: 13, overflowWrap: 'anywhere' }}>
                {window.location.origin}/?p=<strong>{slug || 'store-name'}</strong>
              </div>
            </section>

            <section style={sectionCard}>
              <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 12 }}>بيانات صاحب المشروع</div>
              <label style={labelStyle} htmlFor="register-owner">الاسم الكامل *</label>
              <input id="register-owner" type="text" autoComplete="name" placeholder="الاسم الكامل" className="input-modern" style={inputStyle} value={ownerName} onChange={(event) => setOwnerName(event.target.value)} required />
              <label style={labelStyle} htmlFor="register-email">البريد الإلكتروني *</label>
              <input id="register-email" type="email" autoComplete="email" placeholder="name@example.com" className="input-modern" style={inputStyle} value={email} onChange={(event) => setEmail(event.target.value)} required />
              <label style={labelStyle} htmlFor="register-phone">رقم الهاتف *</label>
              <input id="register-phone" type="tel" autoComplete="tel" placeholder="06XXXXXXXX" className="input-modern" style={inputStyle} value={phone} onChange={(event) => setPhone(event.target.value)} required />
              <label style={labelStyle} htmlFor="register-password">كلمة المرور (6 أحرف على الأقل) *</label>
              <input id="register-password" type="password" autoComplete="new-password" minLength={6} placeholder="6 أحرف على الأقل" className="input-modern" style={{ ...inputStyle, marginBottom: 0 }} value={password} onChange={(event) => setPassword(event.target.value)} required />
            </section>

            {businessType && (
              <section style={{ ...sectionCard, background: 'var(--surface-soft)' }} aria-label="معاينة المتجر">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
                  <strong style={{ fontSize: 15 }}>متجرك جاهز للإطلاق</strong>
                  <span style={{ color: 'var(--muted)', fontSize: 11 }}>معاينة مباشرة</span>
                </div>
                <label style={labelStyle} htmlFor="register-bio">نبذة المتجر</label>
                <textarea id="register-bio" rows={3} className="input-modern" style={{ resize: 'vertical', marginBottom: 12 }} value={bio} onChange={(event) => setBio(event.target.value)} />
                <div style={{ color: 'var(--muted)', fontSize: 12, marginBottom: 12 }}>
                  سؤال قبل الحجز: <span style={{ color: 'var(--text)' }}>{intakeQuestion}</span>
                </div>

                <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>الخدمات الجاهزة ({starterServices.length})</div>
                {starterServices.length === 0 && (
                  <p style={{ color: 'var(--muted)', fontSize: 12, margin: '0 0 8px' }}>أزلت جميع الخدمات. يمكنك إنشاء المتجر بدون خدمات الآن.</p>
                )}
                {starterServices.map((item, index) => (
                  <div key={`${businessType}-${index}`} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 10, marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        aria-label={`اسم الخدمة ${index + 1}`}
                        type="text"
                        className="input-modern"
                        style={{ flex: 1, minWidth: 0 }}
                        value={item.title}
                        onChange={(event) => updateService(index, 'title', event.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="btn-modern-secondary"
                        aria-label={`حذف ${item.title}`}
                        title="حذف الخدمة"
                        onClick={() => removeService(index)}
                        style={{ width: 38, minWidth: 38, padding: 0, fontSize: 20, lineHeight: 1 }}
                      >
                        ×
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>
                      <label style={{ ...labelStyle, margin: 0, fontSize: 11 }}>
                        السعر
                        <input aria-label={`سعر الخدمة ${index + 1}`} type="number" min="0" step="1" className="input-modern" value={item.total_price} onChange={(event) => updateService(index, 'total_price', event.target.value)} required />
                      </label>
                      <label style={{ ...labelStyle, margin: 0, fontSize: 11 }}>
                        العربون
                        <input aria-label={`عربون الخدمة ${index + 1}`} type="number" min="0" step="1" className="input-modern" value={item.deposit_amount} onChange={(event) => updateService(index, 'deposit_amount', event.target.value)} required />
                      </label>
                      <label style={{ ...labelStyle, margin: 0, fontSize: 11 }}>
                        المدة (دقيقة)
                        <input aria-label={`مدة الخدمة ${index + 1}`} type="number" min="1" step="1" className="input-modern" value={item.duration_minutes} onChange={(event) => updateService(index, 'duration_minutes', event.target.value)} required />
                      </label>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {errorMessage && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '0 0 12px' }}>{errorMessage}</p>}
            <button type="submit" disabled={loading} className="btn-modern-primary" style={{ width: '100%', padding: 12, fontSize: 14 }}>
              {loading ? 'جاري إنشاء متجرك...' : 'إنشاء متجري الآن'}
            </button>
            {onCancel && (
              <button type="button" onClick={() => onCancel()} className="btn-modern-secondary" style={{ width: '100%', padding: 10, marginTop: 8, fontSize: 13 }}>
                العودة
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
