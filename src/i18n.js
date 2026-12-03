import { supabase } from './supabaseClient';

export const translations = {
  ar: {
    dir: 'rtl',
    langName: 'العربية',
    platformBadge: 'منصة الحجز الفوري وتأكيد المواعيد بالمغرب',
    heroSubtitle: 'احجز موعدك بسهولة مع الصالونات والمشاريع المعتمدة، أو أنشئ صفحة حجز احترافية لمشروعك في دقيقة واحدة.',
    createPageFree: 'إنشاء صفحة حجز لمشروعك مجاناً',
    dashboardBtn: 'لوحة التحكم',
    trackBookingsBtn: 'تتبع حجوزاتي',
    searchTitle: 'البحث عن مشروع أو خدمة',
    searchPlaceholder: 'اكتب اسم المحل أو الخدمة المطلوبة...',
    searchBtn: 'بحث',
    searching: 'جاري...',
    approvedProjects: 'المشاريع والصالونات المعتمدة',
    showAll: 'عرض الكل',
    bookNow: 'احجز الآن',
    viewOnMap: 'الموقع على الخريطة ↗',
    morocco: 'المغرب',
    ratingLabel: 'التقييم:',
    newLabel: 'جديد',
    reviewsWord: 'تقييم',
    viewAllServices: 'عرض جميع الخدمات ↗',
    depositWord: 'عربون:',
    currency: 'درهم',
    homeBtn: 'الرئيسية',
    bookingPageBtn: 'صفحة الحجز',
    logoutBtn: 'تسجيل الخروج',
    // صفحة الحجز
    bookingPageTitle: 'صفحة الحجز',
    reviewsTitle: 'التقييمات',
    locationTitle: 'الموقع ↗',
    googleMaps: 'خرائط جوجل',
    smartAssistant: 'المساعد الذكي',
    closeAssistant: 'إغلاق المساعد',
    askAndMatch: 'استفسار وترشيح',
    ourWorkPhotos: 'صور من أعمالنا والمكان',
    step1: 'الخدمة',
    step2: 'الموعد',
    step3: 'التأكيد',
    chooseServiceTitle: '1. اختر الخدمة المطلوبة',
    noServices: 'لا توجد خدمات متاحة حالياً.',
    totalPrice: 'الثمن الإجمالي:',
    preferredStaff: 'الأخصائي المفضل (اختياري)',
    anyAvailableStaff: 'أي أخصائي متاح (توزيع تلقائي — أسرع موعد)',
    chooseDateTimeTitle: '2. اختر التاريخ والساعة',
    closedDayMsg: 'المحل مغلق في هذا اليوم (عطلة). يرجى اختيار تاريخ آخر.',
    selectHourMin: 'حدد الساعة والدقيقة (نظام 24 ساعة):',
    checkingSlots: 'جاري فحص المواعيد...',
    hourLabel: 'الساعة',
    minuteLabel: 'الدقيقة',
    busyTag: '(محجوز)',
    outTag: '(خارج الدوام)',
    timeAvailableMsg: 'الوقت المختار متاح:',
    pickNearestBtn: 'اختيار أقرب وقت متاح',
    allSlotsFullMsg: 'جميع مواعيد هذا اليوم ممتلئة بالكامل، يرجى اختيار يوم آخر.',
    step3Title: '3. البيانات الشخصية وتحويل العربون',
    fullNameLabel: 'الاسم الكامل',
    fullNamePlaceholder: 'أدخل اسمك الكامل',
    phoneLabel: 'رقم الهاتف (واتساب)',
    transferAccountsLabel: 'حسابات تحويل العربون',
    copyBtn: 'نسخ',
    copiedBtn: 'تم النسخ',
    uploadReceiptLabel: 'إرفاق صورة وصل التحويل',
    confirmBookingBtn: 'تأكيد الحجز وإرسال الوصل',
    sendingBooking: 'جاري إرسال الحجز...',
    inquireWhatsAppBtn: 'تواصل مع المحل للاستفسار',
    clientReviewsHeader: 'آراء وتقييمات الزبائن',
    addReviewTitle: 'أضف تقييمك',
    yourNamePlaceholder: 'اسمك',
    commentPlaceholder: 'اكتب تعليقك باختصار (اختياري)',
    publishReviewBtn: 'نشر التقييم',
    // التذكرة
    digitalTicketBadge: 'تذكرة موعد رقمية',
    bookingConfirmedTitle: 'تم تأكيد حجزك بنجاح',
    bookingSentTitle: 'تم إرسال طلب الحجز',
    autoConfirmedNote: 'تم التحقق من وصل العربون وتأكيد الموعد تلقائياً.',
    pendingReviewNote: 'طلبك قيد المراجعة وسيتم إشعارك فور تأكيد الوصل.',
    clientLabel: 'الزبون:',
    serviceLabel: 'الخدمة:',
    staffLabel: 'الأخصائي:',
    dateTimeLabel: 'التاريخ والوقت:',
    depositAmountLabel: 'مبلغ العربون:',
    showQrNote: 'يُرجى إبراز هذا الرمز عند الوصول للمحل',
    downloadTicketBtn: 'تحميل التذكرة كصورة (PNG)',
    addToCalendarBtn: 'أضف الموعد إلى تقويم الهاتف',
    sendTicketWaBtn: 'إرسال التذكرة عبر واتساب',
    bookAnotherBtn: 'حجز موعد جديد'
  },
  fr: {
    dir: 'ltr',
    langName: 'Français',
    platformBadge: 'Plateforme de réservation instantanée au Maroc',
    heroSubtitle: 'Réservez facilement auprès de salons et professionnels agréés, ou créez votre page de réservation en 1 minute.',
    createPageFree: 'Créer votre page de réservation gratuitement',
    dashboardBtn: 'Espace Pro',
    trackBookingsBtn: 'Mes réservations',
    searchTitle: 'Rechercher un établissement ou un service',
    searchPlaceholder: 'Nom du salon ou service recherché...',
    searchBtn: 'Rechercher',
    searching: 'Recherche...',
    approvedProjects: 'Établissements agréés',
    showAll: 'Tout afficher',
    bookNow: 'Réserver',
    viewOnMap: 'Voir sur la carte ↗',
    morocco: 'Maroc',
    ratingLabel: 'Note :',
    newLabel: 'Nouveau',
    reviewsWord: 'avis',
    viewAllServices: 'Voir tous les services ↗',
    depositWord: 'Acompte :',
    currency: 'DH',
    homeBtn: 'Accueil',
    bookingPageBtn: 'Réservation',
    logoutBtn: 'Déconnexion',
        howItWorksTitle: 'Comment fonctionne 3arboon',
    step1Desc: '1. Inscription : Ajoutez votre logo, localisation et liste de services.',
    step2Desc: '2. Partage du lien : Publiez votre lien de réservation sur vos réseaux.',
    step3Desc: '3. Confirmation : Recevez les réservations et vérifiez les acomptes.',

    // Page de réservation
    bookingPageTitle: 'Réservation',
    reviewsTitle: 'Avis',
    locationTitle: 'Localisation ↗',
    googleMaps: 'Google Maps',
    smartAssistant: 'Assistant IA',
    closeAssistant: 'Fermer',
    askAndMatch: 'Infos & Conseils',
    ourWorkPhotos: 'Galerie & Réalisations',
    step1: 'Service',
    step2: 'Créneau',
    step3: 'Confirmation',
    chooseServiceTitle: '1. Choisissez votre prestation',
    noServices: 'Aucun service disponible pour le moment.',
    totalPrice: 'Prix total :',
    preferredStaff: 'Spécialiste préféré (optionnel)',
    anyAvailableStaff: 'N’importe quel spécialiste (Attribution auto)',
    chooseDateTimeTitle: '2. Choisissez la date et l’heure',
    closedDayMsg: 'Établissement fermé ce jour-là. Veuillez choisir une autre date.',
    selectHourMin: 'Sélectionnez l’heure et les minutes (24h) :',
    checkingSlots: 'Vérification des disponibilités...',
    hourLabel: 'Heure',
    minuteLabel: 'Minute',
    busyTag: '(Occupé)',
    outTag: '(Hors horaire)',
    timeAvailableMsg: 'Créneau disponible :',
    pickNearestBtn: 'Choisir le créneau le plus proche',
    allSlotsFullMsg: 'Tous les créneaux sont complets ce jour. Veuillez choisir un autre jour.',
    step3Title: '3. Vos coordonnées et virement d’acompte',
    fullNameLabel: 'Nom complet',
    fullNamePlaceholder: 'Entrez votre nom complet',
    phoneLabel: 'Téléphone (WhatsApp)',
    transferAccountsLabel: 'Comptes pour le virement d’acompte',
    copyBtn: 'Copier',
    copiedBtn: 'Copié',
    uploadReceiptLabel: 'Joindre le reçu de virement',
    confirmBookingBtn: 'Confirmer la réservation',
    sendingBooking: 'Envoi en cours...',
    inquireWhatsAppBtn: 'Contacter sur WhatsApp',
    clientReviewsHeader: 'Avis des clients',
    addReviewTitle: 'Laisser un avis',
    yourNamePlaceholder: 'Votre nom',
    commentPlaceholder: 'Votre commentaire (optionnel)',
    publishReviewBtn: 'Publier l’avis',
    // Ticket
    digitalTicketBadge: 'TICKET DE RÉSERVATION',
    bookingConfirmedTitle: 'Réservation confirmée !',
    bookingSentTitle: 'Demande envoyée',
    autoConfirmedNote: 'Acompte vérifié et rendez-vous confirmé automatiquement.',
    pendingReviewNote: 'Votre demande est en cours de vérification par l’établissement.',
    clientLabel: 'Client :',
    serviceLabel: 'Prestation :',
    staffLabel: 'Spécialiste :',
    dateTimeLabel: 'Date & Heure :',
    depositAmountLabel: 'Acompte :',
    showQrNote: 'Veuillez présenter ce QR code à votre arrivée',
    downloadTicketBtn: 'Télécharger le ticket (PNG)',
    addToCalendarBtn: 'Ajouter au calendrier',
    sendTicketWaBtn: 'Envoyer sur WhatsApp',
    bookAnotherBtn: 'Nouvelle réservation'
  },

  en: {
    dir: 'ltr',
    langName: 'English',
    platformBadge: 'Instant Booking & Appointment Platform in Morocco',
    heroSubtitle: 'Book your appointment easily with verified salons and businesses, or create your booking page in 1 minute.',
    createPageFree: 'Create Your Free Booking Page',
    dashboardBtn: 'Pro Dashboard',
    trackBookingsBtn: 'My Bookings',
    searchTitle: 'Search for a business or service',
    searchPlaceholder: 'Enter salon name or service...',
    searchBtn: 'Search',
    searching: 'Searching...',
    approvedProjects: 'Verified Businesses',
    showAll: 'Show All',
    bookNow: 'Book Now',
    viewOnMap: 'View on Map ↗',
    morocco: 'Morocco',
    ratingLabel: 'Rating:',
    newLabel: 'New',
    reviewsWord: 'reviews',
    viewAllServices: 'View all services ↗',
    depositWord: 'Deposit:',
    currency: 'MAD',
    homeBtn: 'Home',
    bookingPageBtn: 'Booking',
    logoutBtn: 'Log Out',
        howItWorksTitle: 'How 3arboon Works',
    step1Desc: '1. Register Business: Add your logo, location, and service list.',
    step2Desc: '2. Share Your Link: Post your booking link on social media.',
    step3Desc: '3. Confirm Bookings: Receive appointments and verify deposits.',

    // Booking page
    bookingPageTitle: 'Booking Page',
    reviewsTitle: 'Reviews',
    locationTitle: 'Location ↗',
    googleMaps: 'Google Maps',
    smartAssistant: 'AI Assistant',
    closeAssistant: 'Close AI',
    askAndMatch: 'Ask & Match',
    ourWorkPhotos: 'Our Work & Gallery',
    step1: 'Service',
    step2: 'Date & Time',
    step3: 'Confirm',
    chooseServiceTitle: '1. Select a Service',
    noServices: 'No services available right now.',
    totalPrice: 'Total Price:',
    preferredStaff: 'Preferred Specialist (optional)',
    anyAvailableStaff: 'Any Available Specialist (Auto-Assign)',
    chooseDateTimeTitle: '2. Choose Date & Time',
    closedDayMsg: 'Closed on this date. Please pick another day.',
    selectHourMin: 'Select hour and minute (24h format):',
    checkingSlots: 'Checking availability...',
    hourLabel: 'Hour',
    minuteLabel: 'Minute',
    busyTag: '(Booked)',
    outTag: '(Closed)',
    timeAvailableMsg: 'Time slot available:',
    pickNearestBtn: 'Select nearest available time',
    allSlotsFullMsg: 'Fully booked on this date. Please select another day.',
    step3Title: '3. Your Details & Deposit Transfer',
    fullNameLabel: 'Full Name',
    fullNamePlaceholder: 'Enter your full name',
    phoneLabel: 'Phone Number (WhatsApp)',
    transferAccountsLabel: 'Deposit Transfer Accounts',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    uploadReceiptLabel: 'Upload Transfer Receipt',
    confirmBookingBtn: 'Confirm Booking & Send Receipt',
    sendingBooking: 'Submitting booking...',
    inquireWhatsAppBtn: 'Inquire via WhatsApp',
    clientReviewsHeader: 'Customer Reviews',
    addReviewTitle: 'Leave a Review',
    yourNamePlaceholder: 'Your name',
    commentPlaceholder: 'Short comment (optional)',
    publishReviewBtn: 'Submit Review',
    // Ticket
    digitalTicketBadge: 'DIGITAL APPOINTMENT TICKET',
    bookingConfirmedTitle: 'Booking Confirmed!',
    bookingSentTitle: 'Booking Request Sent',
    autoConfirmedNote: 'Deposit verified and appointment confirmed automatically.',
    pendingReviewNote: 'Your request is pending verification by the business.',
    clientLabel: 'Client:',
    serviceLabel: 'Service:',
    staffLabel: 'Specialist:',
    dateTimeLabel: 'Date & Time:',
    depositAmountLabel: 'Deposit Paid:',
    showQrNote: 'Please show this QR code upon arrival',
    downloadTicketBtn: 'Download Ticket (PNG)',
    addToCalendarBtn: 'Add to Phone Calendar',
    sendTicketWaBtn: 'Send via WhatsApp',
    bookAnotherBtn: 'Book Another Appointment'
  }
};

export function getSavedLang() {
  try {
    const saved = localStorage.getItem('arboon_lang');
    if (saved && translations[saved]) return saved;
  } catch {}
  return 'ar';
}
export async function translateDynamicTexts(textsArray, targetLang) {
  if (!targetLang || targetLang === 'ar') return {};
  const uniqueTexts = [...new Set((textsArray || []).map((t) => String(t || '').trim()).filter(Boolean))];
  if (uniqueTexts.length === 0) return {};

  const cacheKey = `arboon_tr_v2_${targetLang}`;
  let cachedMap = {};
  try {
    cachedMap = JSON.parse(localStorage.getItem(cacheKey) || '{}');
  } catch {}

  const missingTexts = uniqueTexts.filter((txt) => !cachedMap[txt]);
  if (missingTexts.length === 0) return cachedMap;

  const langLabel = targetLang === 'fr' ? 'French' : 'English';

  try {
    // 1. المحاولة الأساسية عبر الذكاء الاصطناعي الخاص بالمنصة (Supabase Edge Function)
    const { data, error } = await supabase.functions.invoke('ai-assistant', {
      body: {
        action: 'ask_receptionist',
        businessName: 'Translator',
        providerContext: `Translate each line below into natural ${langLabel}. Return ONLY a valid JSON object mapping the exact Arabic string to its ${langLabel} translation, with no markdown or extra text:\n${JSON.stringify(missingTexts)}`,
        question: 'Return JSON translation map only.'
      }
    });

    if (!error && data && data.result) {
      const rawJson = String(data.result).replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(rawJson);
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([k, v]) => {
          if (v && typeof v === 'string') cachedMap[k.trim()] = v.trim();
        });
      }
    }
  } catch {}

  // 2. احتياطي سريع لأي نص لم يُترجم بعد عبر واجهة MyMemory المفتوحة (تدعم CORS)
  const stillMissing = missingTexts.filter((txt) => !cachedMap[txt]);
  if (stillMissing.length > 0) {
    await Promise.all(
      stillMissing.map(async (text) => {
        try {
          const url = `https://translated.net{encodeURIComponent(text)}&langpair=ar|${targetLang}`;
          const res = await fetch(url);
          const json = await res.json();
          const trText = json?.responseData?.translatedText;
          if (trText && !trText.includes('MYMEMORY WARNING')) {
            cachedMap[text] = trText;
          }
        } catch {}
      })
    );
  }

  try {
    localStorage.setItem(cacheKey, JSON.stringify(cachedMap));
  } catch {}

  return { ...cachedMap };
}

