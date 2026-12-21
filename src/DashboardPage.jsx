import React, { useState, useEffect, useRef } from 'react';
import { supabase } from './supabaseClient';
import StatsTab from './StatsTab';
import HolidaysSection from './HolidaysSection';
import jsQR from 'jsqr';
import PremiumTab from './PremiumTab';
import SubscriptionBanner from './SubscriptionBanner';
import StaffDrawer from './StaffDrawer';
import { preCacheTranslations } from './i18n.js';
import { generateQrDataUrl } from './qrGenerator';
import { fetchProviderStaff } from './staffRepository.js';

const ALL_HALF_HOURS = [];
for (let h = 8; h <= 23; h++) {
  const hh = String(h).padStart(2, '0');
  ALL_HALF_HOURS.push(hh + ':00');
  ALL_HALF_HOURS.push(hh + ':30');
}

const buildMapsQueryUrl = (lat, lng) => {
  const host = ['www', 'google', 'com'].join('.');
  const u = new URL(`https://${host}/maps`);
  u.searchParams.set('q', `${lat},${lng}`);
  return u.toString();
};

const buildWhatsAppBaseUrl = (pathSuffix = '') => {
  const host = ['wa', 'me'].join('.');
  return pathSuffix ? `https://${host}/${pathSuffix}` : `https://${host}`;
};
const getLocalIsoDate = (date = new Date()) => {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export default function DashboardPage({ provider, bookings, services, onRefresh }) {
  const [sessionVerified, setSessionVerified] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [tab, setTab] = useState('bookings');
  const [activeSection, setActiveSection] = useState('bookings');
  const [shouldScrollToBankDetails, setShouldScrollToBankDetails] = useState(false);
  const bankDetailsRef = useRef(null);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [deposit, setDeposit] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedClientPhone, setSelectedClientPhone] = useState(null);
  const [copied, setCopied] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);

  const [bizName, setBizName] = useState(provider.business_name || '');
  const [ownerName, setOwnerName] = useState(provider.owner_name || '');
  const [city, setCity] = useState(provider.city || '');
  const [phone, setPhone] = useState(provider.phone || '');
  const [email, setEmail] = useState(provider.email || '');
  const [logoUrl, setLogoUrl] = useState(provider.logo_url || '');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [googleMapsUrl, setGoogleMapsUrl] = useState(
    provider.google_maps_url ||
    (provider.latitude && provider.longitude
      ? buildMapsQueryUrl(provider.latitude, provider.longitude)
      : '')
  );
  const [locating, setLocating] = useState(false);
  const [bio, setBio] = useState(provider.bio || '');
  const [improvingBio, setImprovingBio] = useState(false);
  const [checkingReceiptId, setCheckingReceiptId] = useState(null);
  const [receiptReports, setReceiptReports] = useState({});

  const [generatingAd, setGeneratingAd] = useState(false);
  const [generatedAd, setGeneratedAd] = useState('');
  const [copiedAd, setCopiedAd] = useState(false);

  const [serviceCategory, setServiceCategory] = useState('');
  const [suggestingServices, setSuggestingServices] = useState(false);
  const [suggestedServices, setSuggestedServices] = useState([]);
  const [addingSuggestedIdx, setAddingSuggestedIdx] = useState(null);
  const [scanningMenuImg, setScanningMenuImg] = useState(false);

  const [analyzingStats, setAnalyzingStats] = useState(false);
  const [statsAdvice, setStatsAdvice] = useState('');
  const [generatingRetentionPhone, setGeneratingRetentionPhone] = useState(null);
  const initialPayments = (Array.isArray(provider.payment_methods) && provider.payment_methods.length > 0)
    ? provider.payment_methods
    : (provider.rib ? [{ bank: provider.bank_name || 'CIH Bank', account: provider.rib }] : []);
  const [paymentMethods, setPaymentMethods] = useState(initialPayments);
  const [newBank, setNewBank] = useState('CIH Bank');
  const [newAccount, setNewAccount] = useState('');

  const sortedInitialHours = (Array.isArray(provider.working_hours) && provider.working_hours.length > 0)
    ? [...provider.working_hours].sort()
    : ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

  const [workStart, setWorkStart] = useState(sortedInitialHours.at(0) || '09:00');
  const [workEnd, setWorkEnd] = useState(sortedInitialHours.at(-1) || '18:00');
  const [hasBreak, setHasBreak] = useState(false);
  const [breakStart, setBreakStart] = useState('13:00');
  const [breakEnd, setBreakEnd] = useState('14:00');
  const [bufferMinutes, setBufferMinutes] = useState(Number(provider.buffer_minutes) || 0);
  const [intakeQuestion, setIntakeQuestion] = useState(provider.intake_question || '');
  const [intakeQuestion2, setIntakeQuestion2] = useState(provider.intake_question_2 || '');
  const [happyHourDiscount, setHappyHourDiscount] = useState(Number(provider.happy_hour_discount) || 0);
  const [happyHourSlots, setHappyHourSlots] = useState(
    Array.isArray(provider.happy_hour_slots) ? provider.happy_hour_slots.join(', ') : ''
  );
  const [addOns, setAddOns] = useState(Array.isArray(provider.add_ons) ? provider.add_ons : []);
  const [newAddOnName, setNewAddOnName] = useState('');
  const [newAddOnPrice, setNewAddOnPrice] = useState('');
  const [newAddOnService, setNewAddOnService] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [bookingFilter, setBookingFilter] = useState('pending');
  const [scheduleView, setScheduleView] = useState('timeline');
  const [scheduleDate, setScheduleDate] = useState(getLocalIsoDate());
  const [scheduleStaff, setScheduleStaff] = useState('all');
  const [selectedTimelineStaff, setSelectedTimelineStaff] = useState('all');
  const [timelineStatusFilter, setTimelineStatusFilter] = useState('all');
  const [timelineNow, setTimelineNow] = useState(() => new Date());
  const [selectedTimelineBooking, setSelectedTimelineBooking] = useState(null);
  const [editingBooking, setEditingBooking] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editStaffId, setEditStaffId] = useState('');
  const [editServiceId, setEditServiceId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [archiveSubFilter, setArchiveSubFilter] = useState('confirmed');
  const [analyticsRange, setAnalyticsRange] = useState('all');
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualServiceId, setManualServiceId] = useState(services && services.length > 0 ? services.at(0).id : '');
  const [manualDate, setManualDate] = useState(getLocalIsoDate());
  const [manualTime, setManualTime] = useState('');
  const [manualStaffId, setManualStaffId] = useState('');
  const [manualStaffName, setManualStaffName] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setTimelineNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!shouldScrollToBankDetails || activeSection !== 'settings') return;
    bankDetailsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setShouldScrollToBankDetails(false);
  }, [activeSection, shouldScrollToBankDetails]);

  useEffect(() => {
    const handleManualBooking = (event) => {
      setManualDate(event.detail?.date || getLocalIsoDate());
      setManualTime(event.detail?.time || '');
      setManualStaffId(event.detail?.staff_id || '');
      setManualStaffName(event.detail?.staff_name || '');
      setShowManualModal(true);
    };
    window.addEventListener('arboon:manual-booking', handleManualBooking);
    return () => window.removeEventListener('arboon:manual-booking', handleManualBooking);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setSessionError('تعذر التحقق من جلسة الدخول: ' + error.message);
      } else if (!data.user || data.user.id !== provider.user_id) {
        setSessionError('يجب تسجيل الدخول بحساب صاحب هذا المشروع لفتح لوحة التحكم.');
      } else {
        setSessionVerified(true);
      }
    });
    return () => {
      active = false;
    };
  }, [provider.id, provider.user_id]);

  const initialPortfolio = Array.isArray(provider.portfolio_urls) ? provider.portfolio_urls : [];
  const [isStaffDrawerOpen, setIsStaffDrawerOpen] = useState(false);
  const [activeStaffList, setActiveStaffList] = useState([]);
  const [staffLoadError, setStaffLoadError] = useState('');

  useEffect(() => {
    if (!provider?.id) return;
    let active = true;
    fetchProviderStaff(provider.id)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) throw error;
        setActiveStaffList(data || []);
        setStaffLoadError('');
      })
      .catch((error) => {
        if (active) setStaffLoadError('تعذر تحميل فريق العمل: ' + error.message);
      });
    return () => { active = false; };
  }, [provider?.id]);

  const [portfolioUrls, setPortfolioUrls] = useState(initialPortfolio);
  const [uploadingPortfolio, setUploadingPortfolio] = useState(false);

  const openReceiptSecure = async (rawUrl) => {
    if (!rawUrl) return;
    const marker = '/receipts/';
    const idx = rawUrl.indexOf(marker);
    if (idx === -1) {
      window.open(rawUrl, '_blank', 'noreferrer');
      return;
    }
    const filePath = decodeURIComponent(rawUrl.slice(idx + marker.length).split('?').at(0));
    const { data, error } = await supabase.storage
      .from('receipts')
      .createSignedUrl(filePath, 600);
    if (!error && data?.signedUrl) {
      window.open(data.signedUrl, '_blank', 'noreferrer');
    } else {
      window.open(rawUrl, '_blank', 'noreferrer');
    }
  };
  const [showScanner, setShowScanner] = useState(false);
  const [ticketQuery, setTicketQuery] = useState('');
  const [scannedBooking, setScannedBooking] = useState(null);
  const [scanError, setScanError] = useState('');
  const [scanningCamera, setScanningCamera] = useState(false);
  const videoRef = React.useRef(null);
  const streamRef = React.useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanningCamera(false);
  };

  const findBookingByText = async (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    setTicketQuery(clean);
    setScanError('');

    const upper = clean.toUpperCase();
    const codeMatch = upper.match(/3RB-([A-Z0-9]+)/);
    const shortCode = codeMatch ? codeMatch.at(1) : upper.replace(/^3RB-/, '');

    const found = bookings.find((b) => {
      const idUpper = String(b.id || '').toUpperCase();
      const clientPhone = String(b.client_phone || '');
      const clientName = String(b.client_name || '').toLowerCase();
      return (
        (shortCode.length >= 4 && idUpper.startsWith(shortCode)) ||
        (idUpper.length >= 8 && upper.includes(idUpper.slice(0, 8))) ||
        (clean.length >= 4 && clientPhone.includes(clean)) ||
        (clean.length >= 2 && clientName.includes(clean.toLowerCase()))
      );
    });

    if (found) {
      stopCamera();
      if (found.checked_in_at) {
        setScannedBooking(null);
        setScanError('⚠️ تحذير أمني: هذه التذكرة مستخدمة ومقفلة مسبقاً! لا يمكن استخدامها مرتين.');
        return;
      }
      if (found.status === 'rejected') {
        setScannedBooking(null);
        setScanError('❌ هذه التذكرة مرفوضة أو ملغاة.');
        return;
      }
      if (found.status !== 'confirmed') {
        setScannedBooking(null);
        setScanError('لا يمكن تأكيد الدخول قبل اعتماد الحجز.');
        return;
      }
      const { data: checkedBooking, error: checkError } = await supabase
        .from('bookings')
        .update({ checked_in_at: new Date().toISOString() })
        .eq('id', found.id)
        .eq('provider_id', provider.id)
        .is('checked_in_at', null)
        .select()
        .maybeSingle();

      if (checkError) {
        setScanError('تعذر تأكيد التذكرة: ' + checkError.message);
        setScannedBooking(null);
      } else if (!checkedBooking) {
        setScannedBooking(null);
        setScanError('⚠️ تم استخدام هذه التذكرة للتو. لا يمكن تأكيدها مرتين.');
      } else {
        setScannedBooking(checkedBooking);
        setScanError('');
        if (onRefresh) onRefresh();
      }
    } else {
      setScannedBooking(null);
      setScanError('لم يتم العثور على حجز مطابق للبيانات المدخلة.');
    }
  };

  const startCameraScan = async () => {
    setScanError('');
    setScannedBooking(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanError('المتصفح لا يدعم الوصول المباشر للكاميرا.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }
      });
      streamRef.current = stream;
      setScanningCamera(true);

      setTimeout(async () => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const scanLoop = () => {
          if (!streamRef.current || !videoRef.current) return;
          const video = videoRef.current;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert'
            });
            if (code && code.data) {
              findBookingByText(code.data);
              return;
            }
          }
          requestAnimationFrame(scanLoop);
        };
        requestAnimationFrame(scanLoop);
      }, 200);
    } catch {
      setScanError('تعذر تشغيل الكاميرا. يرجى التحقق من أذونات المتصفح.');
      stopCamera();
    }
  };

  const handleQrImageUpload = (e) => {
    const file = e.target.files ? e.target.files.item(0) : null;
    if (!file) return;
    setScanError('');
    setScannedBooking(null);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth'
      });
      if (code && code.data) {
        findBookingByText(code.data);
      } else {
        setScanError('لم يتم العثور على رمز QR صالح في الصورة.');
      }
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => {
      setScanError('تعذر قراءة ملف الصورة.');
    };
    img.src = URL.createObjectURL(file);
    e.target.value = '';
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);
  const bookingLink = window.location.origin + '/?p=' + provider.slug;

  const formatMoroccanPhone = (rawPhone) => {
    let ph = String(rawPhone || '').replace(/\D/g, '');
    if (ph.startsWith('0')) {
      ph = '212' + ph.slice(1);
    } else if (ph && !ph.startsWith('212')) {
      ph = '212' + ph;
    }
    return ph;
  };

  const getWhatsAppUrl = (b, customMsg) => {
    const ph = formatMoroccanPhone(b.client_phone);
    const defaultMsg = 'مرحبا ' + b.client_name + '، تم تأكيد موعدك في ' + provider.business_name + ' يوم ' + b.booking_date + ' الساعة ' + b.booking_time;
    return buildWhatsAppBaseUrl(ph) + '?text=' + encodeURIComponent(customMsg || defaultMsg);
  };

  const openEditBookingModal = (booking) => {
    setEditingBooking(booking);
    setEditDate(booking.booking_date || '');
    setEditTime((booking.booking_time || '').slice(0, 5));
    setEditStaffId(booking.staff_id || '');
    setEditServiceId(booking.service_id || '');
    setSelectedTimelineBooking(null);
  };

  const handleSaveBookingEdit = async (event) => {
    event.preventDefault();
    if (!editingBooking) return;
    if (!editDate || !editTime || (services.length > 0 && !editServiceId)) {
      alert('يرجى اختيار التاريخ والوقت والخدمة.');
      return;
    }

    const selectedStaff = activeStaffList.find((member) => String(member.id) === String(editStaffId));
    setSavingEdit(true);
    try {
      const { data, error } = await supabase
        .from('bookings')
        .update({
          booking_date: editDate,
          booking_time: editTime,
          staff_id: editStaffId || null,
          staff_name: selectedStaff?.name || null,
          service_id: editServiceId || null
        })
        .eq('id', editingBooking.id)
        .eq('provider_id', provider.id)
        .select('id')
        .maybeSingle();

      if (error || !data) {
        alert('تعذر حفظ تعديلات الموعد' + (error ? ': ' + error.message : '، تأكد من صلاحيات التحديث.'));
        return;
      }

      if (onRefresh) await onRefresh();
      setScheduleDate(editDate);
      setEditingBooking(null);
    } catch (error) {
      alert('تعذر حفظ تعديلات الموعد: ' + error.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const isUpcomingBooking = (b) => {
    if (b.status !== 'confirmed' || !b.booking_date || !b.booking_time) return false;
    const appointmentTime = new Date(b.booking_date + 'T' + b.booking_time + ':00');
    return !isNaN(appointmentTime.getTime()) && appointmentTime.getTime() > Date.now();
  };

  const getQuickReminderUrl = (b) => {
    const ph = formatMoroccanPhone(b.client_phone);
    const name = b.client_name || 'عميلنا الكريم';
    const businessName = provider.business_name || 'مشروعنا';
    const message = 'مرحبا ' + name + '، نذكرك بموعدك في ' + businessName + ' يوم ' + b.booking_date + ' على الساعة ' + b.booking_time + '.';
    return buildWhatsAppBaseUrl(ph) + '?text=' + encodeURIComponent(message);
  };

  const getReviewUrl = (booking) => {
    const reviewLink = bookingLink + '#arboon-reviews-section';
    const message = `شكراً لزيارتك ${provider.business_name || 'لنا'}! يسعدنا تقييمك لخدمتنا: ${reviewLink}`;
    return buildWhatsAppBaseUrl(formatMoroccanPhone(booking.client_phone)) + '?text=' + encodeURIComponent(message);
  };

  const handleBlockTime = async (slot) => {
    const currentSlots = Array.isArray(provider.blocked_slots) ? provider.blocked_slots : [];
    const nextSlots = [...currentSlots, { ...slot, id: `${slot.date}-${slot.start}-${Date.now()}` }];
    const { error } = await supabase.from('providers').update({ blocked_slots: nextSlots }).eq('id', provider.id);
    if (error) {
      alert('تعذر حظر الفترة: ' + error.message);
      return;
    }
    onRefresh();
  };

  const getTomorrowReminderUrl = (b) => {
    const mapPart = googleMapsUrl ? '\nموقع المنشأة على الخريطة: ' + googleMapsUrl : '';
    const msg = 'مرحبا ' + b.client_name + '، نذكرك بموعدك غداً في ' + provider.business_name + ' يوم ' + b.booking_date + ' على الساعة ' + b.booking_time + '.' + mapPart;
    return getWhatsAppUrl(b, msg);
  };

  const handleImproveBioAI = async () => {
    setImprovingBio(true);
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: { action: 'improve_bio', businessName: bizName, bio: bio }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) setBio(data.result);
    } catch (err) {
      alert('تعذر تحسين الوصف: ' + err.message);
    } finally {
      setImprovingBio(false);
    }
  };

  const handleVerifyReceiptAI = async (b) => {
    if (!b.receipt_url) return;
    setCheckingReceiptId(b.id);
    try {
      const srv = services.find((s) => String(s.id) === String(b.service_id));
      const expectedAmount = srv ? srv.deposit_amount : 'غير محدد';

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: { action: 'verify_receipt', receiptUrl: b.receipt_url, expectedAmount }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        setReceiptReports((prev) => ({ ...prev, [b.id]: data.result }));
        const nextStatus = data.auto_approve === true ? 'confirmed' : b.status;
        const { error: updateError } = await supabase
          .from('bookings')
          .update({ ...(data.auto_approve === true ? { status: nextStatus } : {}), ai_note: data.result })
          .eq('id', b.id)
          .eq('provider_id', provider.id);
        if (updateError) throw updateError;
        if (onRefresh) onRefresh();
      }
    } catch (err) {
      alert('تعذر فحص الوصل: ' + err.message);
    } finally {
      setCheckingReceiptId(null);
    }
  };

  const handleGenerateAdAI = async () => {
    setGeneratingAd(true);
    try {
      const servicesText = services.length > 0
        ? services.map((s) => s.title + ' (' + s.total_price + ' درهم)').join('، ')
        : 'خدمات متنوعة واحترافية';

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'generate_ad',
          businessName: provider.business_name,
          bio: provider.bio || '',
          servicesList: servicesText,
          bookingLink: bookingLink
        }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) setGeneratedAd(data.result);
    } catch (err) {
      alert('تعذر توليد الإعلان: ' + err.message);
    } finally {
      setGeneratingAd(false);
    }
  };

  const handleCopyAd = () => {
    if (!generatedAd) return;
    navigator.clipboard.writeText(generatedAd);
    setCopiedAd(true);
    setTimeout(() => setCopiedAd(false), 2500);
  };
  const handleSuggestServicesAI = async () => {
    if (!serviceCategory.trim()) return alert('يرجى إدخال نوع النشاط أولاً.');
    setSuggestingServices(true);
    setSuggestedServices([]);
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: { action: 'suggest_services', businessCategory: serviceCategory.trim() }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        const cleanJson = data.result.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleanJson);
        if (Array.isArray(parsed)) setSuggestedServices(parsed);
      }
    } catch (err) {
      alert('تعذر اقتراح الخدمات: ' + err.message);
    } finally {
      setSuggestingServices(false);
    }
  };
    const handleScanMenuImageAI = async (e) => {
    const file = e.target.files ? e.target.files.item(0) : null;
    if (!file) return;
    setScanningMenuImg(true);
    setSuggestedServices([]);

    try {
      const base64Data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          const commaIdx = res.indexOf(',');
          resolve(commaIdx !== -1 ? res.slice(commaIdx + 1) : res);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'extract_services_from_image',
          imageBase64: base64Data,
          mimeType: file.type || 'image/jpeg'
        }
      });

      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        const cleanJson = data.result.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleanJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSuggestedServices(parsed);
        } else {
          alert('لم يتم العثور على خدمات وأسعار واضحة في الصورة. جرب صورة أوضح.');
        }
      }
    } catch (err) {
      alert('تعذر قراءة قائمة الأسعار: ' + err.message);
    } finally {
      setScanningMenuImg(false);
      e.target.value = '';
    }
  };


  const handleAddSuggestedService = async (srv, idx) => {
    setAddingSuggestedIdx(idx);
    const { error } = await supabase.from('services').insert([{
      provider_id: provider.id,
      title: srv.title,
      total_price: Number(srv.total_price) || 100,
      deposit_amount: Number(srv.deposit_amount) || 30
    }]);
    setAddingSuggestedIdx(null);
    if (error) return alert('خطأ في الإضافة: ' + error.message);
    setSuggestedServices((prev) => prev.filter((_, i) => i !== idx));
    preCacheTranslations([srv.title]);
    onRefresh();
  };

  const handleAnalyzeStatsAI = async () => {
    setAnalyzingStats(true);
    try {
      const confirmedBookings = bookings.filter((b) => b.status === 'confirmed');
      const rejectedBookings = bookings.filter((b) => b.status === 'rejected');
      const pendingBookings = bookings.filter((b) => b.status === 'pending');

      const totalRevenue = confirmedBookings.reduce((sum, b) => {
        const srv = services.find((s) => String(s.id) === String(b.service_id));
        return sum + (srv ? Number(srv.total_price || 0) : 0);
      }, 0);

      const summary =
        'إجمالي الحجوزات: ' + bookings.length +
        ' | المؤكدة: ' + confirmedBookings.length +
        ' | المعلقة: ' + pendingBookings.length +
        ' | المرفوضة: ' + rejectedBookings.length +
        ' | الأرباح المؤكدة: ' + totalRevenue + ' درهم' +
        ' | عدد الخدمات: ' + services.length;

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: { action: 'analyze_stats', businessName: provider.business_name, statsSummary: summary }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) setStatsAdvice(data.result);
    } catch (err) {
      alert('تعذر تحليل الإحصائيات: ' + err.message);
    } finally {
      setAnalyzingStats(false);
    }
  };

  const handleSendRetentionAI = async (client) => {
    setGeneratingRetentionPhone(client.phone);
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'retention_message',
          businessName: provider.business_name,
          clientName: client.name,
          lastVisitDate: client.lastDate,
          bookingLink: bookingLink
        }
      });
      if (error) throw error;
      const finalMsg = (data && data.result)
        ? data.result
        : ('مرحبا ' + client.name + '، يسعدنا استقبالك مجدداً في ' + provider.business_name + '. احجز موعدك عبر: ' + bookingLink);

      const ph = formatMoroccanPhone(client.phone);
      window.open(buildWhatsAppBaseUrl(ph) + '?text=' + encodeURIComponent(finalMsg), '_blank');
    } catch (err) {
      alert('تعذر توليد الرسالة: ' + err.message);
    } finally {
      setGeneratingRetentionPhone(null);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files ? e.target.files.item(0) : null;
    if (!file) return;
    setUploadingLogo(true);
    try {
      const ext = file.name.split('.').pop();
      const fileName = 'logos/' + provider.id + '_' + Date.now() + '.' + ext;
      const { error: upErr } = await supabase.storage.from('public-assets').upload(fileName, file);
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('public-assets').getPublicUrl(fileName);
      setLogoUrl(urlData.publicUrl);
      alert('تم رفع الشعار بنجاح. يرجى الضغط على "حفظ الإعدادات" بالأسفل لتأكيده.');
    } catch (err) {
      alert('خطأ أثناء رفع الشعار: ' + err.message);
    } finally {
      setUploadingLogo(false);
    }
  };
  const handleGenerateGpsLink = () => {
    if (!navigator.geolocation) {
      return alert('المتصفح لا يدعم تحديد الموقع التلقائي.');
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const lat = Number(position.coords.latitude).toFixed(6);
        const lng = Number(position.coords.longitude).toFixed(6);
        const link = buildMapsQueryUrl(lat, lng);
        setGoogleMapsUrl(link);
        alert('تم إنشاء رابط خرائط جوجل لموقعك الحالي بنجاح.');
      },
      () => {
        setLocating(false);
        alert('يرجى تفعيل خدمة الموقع (GPS) والسماح للمتصفح بالوصول.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(bookingLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) alert('تعذر تسجيل الخروج: ' + error.message);
  };

  const handleShareWhatsApp = async () => {
    const textMsg = 'يمكنك حجز موعدك في ' + provider.business_name + ' مباشرة عبر الرابط التالي:\n' + bookingLink;
    if (navigator.share) {
      try {
        await navigator.share({ title: provider.business_name, text: textMsg, url: bookingLink });
        return;
      } catch {}
    }
    window.open(buildWhatsAppBaseUrl('') + '?text=' + encodeURIComponent(textMsg), '_blank');
  };
  const [generatingPoster, setGeneratingPoster] = useState(false);

    const handleDownloadQrPoster = async () => {
    setGeneratingPoster(true);
    try {
      const qrDataUrl = await generateQrDataUrl(bookingLink);
      if (!qrDataUrl) throw new Error('تعذر توليد رمز QR');

      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';

      // خلفية البطاقة بتدرج النيلي الملكي
      const bgGrad = ctx.createLinearGradient(0, 0, 900, 1280);
      bgGrad.addColorStop(0, '#1e1b4b');
      bgGrad.addColorStop(0.5, '#312e81');
      bgGrad.addColorStop(1, '#4f46e5');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, 900, 1280);

      // البطاقة البيضاء الداخلية
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(52, 52, 796, 1176, 38);
      ctx.fill();

      // 1. شعار منصة عربون الحقيقي (/arboon-logo.png) في الأعلى
      await new Promise((resolve) => {
        const brandImg = new Image();
        brandImg.onload = () => {
          const maxH = 66;
          const ratio = brandImg.width && brandImg.height ? brandImg.width / brandImg.height : 2.5;
          const drawW = Math.min(260, Math.round(maxH * ratio));
          ctx.drawImage(brandImg, 450 - drawW / 2, 76, drawW, maxH);
          resolve();
        };
        brandImg.onerror = () => {
          ctx.fillStyle = '#312e81';
          ctx.font = '800 24px Cairo, sans-serif';
          ctx.fillText('منصة عربون • 3ARBOON', 450, 118);
          resolve();
        };
        brandImg.src = '/arboon-logo.png';
      });

      // خط فاصل ناعم تحت شعار المنصة
      ctx.strokeStyle = '#e0e7ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(220, 158);
      ctx.lineTo(680, 158);
      ctx.stroke();

      // 2. شعار المشروع أو الحرف الأول
      const logoCenterY = 234;
      const logoRadius = 56;
      let logoLoaded = false;

      if (logoUrl) {
        await new Promise((resolve) => {
          const logoImg = new Image();
          logoImg.crossOrigin = 'anonymous';
          logoImg.onload = () => {
            ctx.save();
            ctx.beginPath();
            ctx.arc(450, logoCenterY, logoRadius, 0, Math.PI * 2);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(logoImg, 450 - logoRadius, logoCenterY - logoRadius, logoRadius * 2, logoRadius * 2);
            ctx.restore();
            logoLoaded = true;
            resolve();
          };
          logoImg.onerror = resolve;
          logoImg.src = logoUrl;
        });
      }

      if (!logoLoaded) {
        const logoGrad = ctx.createLinearGradient(394, 178, 506, 290);
        logoGrad.addColorStop(0, '#4f46e5');
        logoGrad.addColorStop(1, '#6366f1');
        ctx.fillStyle = logoGrad;
        ctx.beginPath();
        ctx.arc(450, logoCenterY, logoRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 46px Cairo, sans-serif';
        ctx.fillText(String(provider.business_name || 'ع').trim().charAt(0), 450, logoCenterY + 16);
      }

      ctx.strokeStyle = '#c7d2fe';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(450, logoCenterY, logoRadius + 4, 0, Math.PI * 2);
      ctx.stroke();

      // اسم المشروع والمدينة
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 44px Cairo, sans-serif';
      ctx.fillText(provider.business_name || 'احجز موعدك الآن', 450, 342);

      if (provider.city) {
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 24px Cairo, sans-serif';
        ctx.fillText(provider.city, 450, 382);
      }

      // نص الدعوة
      ctx.fillStyle = '#312e81';
      ctx.font = 'bold 27px Cairo, sans-serif';
      ctx.fillText('امسح الرمز بكاميرا هاتفك لحجز موعدك القادم', 450, 438);

      // 3. إطار رمز QR وزوايا التركيز الزمردية
      const qrBoxX = 225;
      const qrBoxY = 470;
      const qrBoxSize = 450;
      ctx.fillStyle = '#f8faff';
      ctx.beginPath();
      ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
      ctx.fill();

      ctx.strokeStyle = '#c7d2fe';
      ctx.lineWidth = 3;
      ctx.stroke();

      const cLen = 34;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      // أعلى يسار
      ctx.beginPath();
      ctx.moveTo(qrBoxX + 16, qrBoxY + 16 + cLen);
      ctx.lineTo(qrBoxX + 16, qrBoxY + 16);
      ctx.lineTo(qrBoxX + 16 + cLen, qrBoxY + 16);
      ctx.stroke();
      // أعلى يمين
      ctx.beginPath();
      ctx.moveTo(qrBoxX + qrBoxSize - 16 - cLen, qrBoxY + 16);
      ctx.lineTo(qrBoxX + qrBoxSize - 16, qrBoxY + 16);
      ctx.lineTo(qrBoxX + qrBoxSize - 16, qrBoxY + 16 + cLen);
      ctx.stroke();
      // أسفل يسار
      ctx.beginPath();
      ctx.moveTo(qrBoxX + 16, qrBoxY + qrBoxSize - 16 - cLen);
      ctx.lineTo(qrBoxX + 16, qrBoxY + qrBoxSize - 16);
      ctx.lineTo(qrBoxX + 16 + cLen, qrBoxY + qrBoxSize - 16);
      ctx.stroke();
      // أسفل يمين
      ctx.beginPath();
      ctx.moveTo(qrBoxX + qrBoxSize - 16 - cLen, qrBoxY + qrBoxSize - 16);
      ctx.lineTo(qrBoxX + qrBoxSize - 16, qrBoxY + qrBoxSize - 16);
      ctx.lineTo(qrBoxX + qrBoxSize - 16, qrBoxY + qrBoxSize - 16 - cLen);
      ctx.stroke();

      await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, qrBoxX + 35, qrBoxY + 35, qrBoxSize - 70, qrBoxSize - 70);
          resolve();
        };
        img.onerror = resolve;
        img.src = qrDataUrl;
      });

      // 4. خطوات الحجز السريع
      ctx.fillStyle = '#ecfdf5';
      ctx.beginPath();
      ctx.roundRect(110, 958, 680, 115, 22);
      ctx.fill();

      ctx.fillStyle = '#065f46';
      ctx.font = 'bold 23px Cairo, sans-serif';
      ctx.fillText('امسح الرمز  •  اختر الخدمة والوقت  •  استلم تذكرتك', 450, 1007);
      ctx.font = '600 21px Cairo, sans-serif';
      ctx.fillStyle = '#047857';
      ctx.fillText('حجز مضمون وبدون انتظار في الطابور', 450, 1047);

      // 5. عبارة شكر وتقدير في ذيل البطاقة (بدون رقم هاتف)
      ctx.fillStyle = '#4f46e5';
      ctx.font = '800 24px Cairo, sans-serif';
      ctx.fillText('شكراً لثقتكم بنا • يسعدنا دائماً خدمتكم بأفضل جودة', 450, 1155);

      const link = document.createElement('a');
      link.download = `qr-poster-${provider.slug || '3arboon'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      alert('تعذر إنشاء الملصق: ' + err.message);
    } finally {
      setGeneratingPoster(false);
    }
  };

  const upcomingReminders = bookings.filter((b) => {
    if (b.status !== 'confirmed' || b.reminder_sent) return false;
    if (!b.booking_date || !b.booking_time) return false;
    const apptTime = new Date(b.booking_date + 'T' + b.booking_time + ':00');
    if (isNaN(apptTime.getTime())) return false;
    const now = new Date();
    const diffHours = (apptTime.getTime() - now.getTime()) / (1000 * 60 * 60);
    return diffHours <= 2 && diffHours >= -1;
  });

  const tomorrowIso = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T').at(0);
  })();

  const tomorrowBookings = bookings
    .filter((b) => b.status === 'confirmed' && b.booking_date === tomorrowIso)
    .sort((a, b) => String(a.booking_time || '').localeCompare(String(b.booking_time || '')));

  const inactiveClients = (() => {
    const map = {};
    const now = new Date();
    bookings.forEach((b) => {
      if (b.status !== 'confirmed' || !b.client_phone || !b.booking_date) return;
      const ph = formatMoroccanPhone(b.client_phone);
      if (!ph) return;
      if (!map[ph] || b.booking_date > map[ph].lastDate) {
        map[ph] = {
          name: b.client_name || 'عميلنا الكريم',
          phone: b.client_phone,
          lastDate: b.booking_date
        };
      }
    });
    return Object.values(map).filter((c) => {
      const last = new Date(c.lastDate + 'T00:00:00');
      if (isNaN(last.getTime())) return false;
      const daysDiff = (now.getTime() - last.getTime()) / (1000 * 60 * 60 * 24);
      return daysDiff >= 30;
    });
  })();

  const handleSendReminder = async (b, isTomorrow = false) => {
    setUpdatingId(b.id);
    const { data, error } = await supabase
      .from('bookings')
      .update({ reminder_sent: true })
      .eq('id', b.id)
      .eq('provider_id', provider.id)
      .select('id')
      .maybeSingle();

    setUpdatingId(null);

    if (error || !data) {
      return alert('تعذر تسجيل التذكير' + (error ? ': ' + error.message : '، يرجى المحاولة مرة أخرى.'));
    }

    if (onRefresh) await onRefresh();

    if (isTomorrow) {
      window.open(getTomorrowReminderUrl(b), '_blank');
    } else {
      const mapPart = googleMapsUrl ? '\nموقع المنشأة: ' + googleMapsUrl : '';
      const msg = 'مرحبا ' + b.client_name + '، نذكرك بموعدك اليوم في ' + provider.business_name + ' على الساعة ' + b.booking_time + '.' + mapPart;
      window.open(getWhatsAppUrl(b, msg), '_blank');
    }
  };

  const updateStatus = async (b, newStatus) => {
    if (newStatus === 'confirmed') {
      const note = String(b.ai_note || '');
      const isVerifiedOk = note.includes('✅');
      if (!isVerifiedOk) {
        const proceed = window.confirm(
          '⚠️ تنبيه: لم يتم التحقق من سلامة هذا الوصل بالذكاء الاصطناعي بعد (أو الوصل غير مطابق).\n\nاضغط "إلغاء" للضغط على زر (إعادة فحص الوصل) أولاً، أو "موافق" إذا راجعت الوصل يدوياً وتؤكده على مسؤوليتك.'
        );
        if (!proceed) return;
      }
    }

    setUpdatingId(b.id);
    const { data, error } = await supabase
      .from('bookings')
      .update({ status: newStatus })
      .eq('id', b.id)
      .eq('provider_id', provider.id)
      .select('id')
      .maybeSingle();

    setUpdatingId(null);

    if (error || !data) {
      return alert('لم يتم حفظ التغيير' + (error ? ': ' + error.message : '، تأكد من صلاحيات التحديث.'));
    }

    if (onRefresh) await onRefresh();

    if (newStatus === 'confirmed') {
      window.open(getWhatsAppUrl(b), '_blank');
    } else {
      alert('تم رفض الحجز.');
    }
  };

  const handleQuickCheckIn = async (booking) => {
    if (booking.status !== 'confirmed') {
      return alert('يجب تأكيد الموعد قبل تسجيل الحضور.');
    }
    if (booking.checked_in_at) return alert('تم تسجيل الحضور لهذا الموعد مسبقاً.');

    setUpdatingId(booking.id);
    const { data, error } = await supabase
      .from('bookings')
      .update({ checked_in_at: new Date().toISOString() })
      .eq('id', booking.id)
      .eq('provider_id', provider.id)
      .eq('status', 'confirmed')
      .is('checked_in_at', null)
      .select('id')
      .maybeSingle();
    setUpdatingId(null);

    if (error || !data) {
      return alert('تعذر تسجيل الحضور' + (error ? ': ' + error.message : '، ربما تم تسجيله مسبقاً.'));
    }
    if (onRefresh) await onRefresh();
  };

  const handleAddService = async (e) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('services').insert([{
      provider_id: provider.id,
      title: title,
      total_price: Number(price),
      deposit_amount: Number(deposit)
    }]);
    setSaving(false);

    if (error) return alert('خطأ في الإضافة: ' + error.message);
    preCacheTranslations([title]);
    setTitle('');
    setPrice('');
    setDeposit('');
    onRefresh();
  };

  const handleDeleteService = async (serviceId) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الخدمة؟')) return;
    const { error } = await supabase.from('services').delete().eq('id', serviceId);
    if (error) return alert('خطأ في الحذف: ' + error.message);
    onRefresh();
  };

  const addPaymentMethod = () => {
    if (!newAccount.trim()) return alert('أدخل رقم الحساب البنكي (RIB) أو رقم الهاتف.');
    setPaymentMethods([...paymentMethods, { bank: newBank, account: newAccount.trim() }]);
    setNewAccount('');
  };

  const removePaymentMethod = (idx) => {
    setPaymentMethods(paymentMethods.filter((_, i) => i !== idx));
  };

  const buildHoursRange = () => {
    const result = [];
    for (let h = 0; h <= 23; h++) {
      for (const m of ['00', '30']) {
        const slot = String(h).padStart(2, '0') + ':' + m;
        if (slot >= workStart && slot <= workEnd) {
          if (hasBreak && slot >= breakStart && slot < breakEnd) continue;
          result.push(slot);
        }
      }
    }
    return result.length > 0 ? result : [workStart, workEnd];
  };

  const handleAddManualBooking = async (e) => {
    e.preventDefault();
    if (!manualName.trim() || !manualPhone.trim() || !manualDate || !manualTime) {
      return alert('يرجى إدخال الاسم والهاتف والتاريخ والساعة.');
    }

    const conflict = bookings.find(
      (b) => b.booking_date === manualDate && b.booking_time === manualTime && b.status !== 'rejected'
    );
    if (conflict) {
      return alert(`تنبيه: هذا التوقيت (${manualTime}) محجوز مسبقاً للعميل ${conflict.client_name}.`);
    }

    setSavingManual(true);
    const { error } = await supabase.from('bookings').insert([{
      provider_id: provider.id,
      service_id: manualServiceId || (services.at(0) ? services.at(0).id : null),
      client_name: manualName.trim(),
      client_phone: manualPhone.trim(),
      booking_date: manualDate,
      booking_time: manualTime,
      staff_id: manualStaffId || null,
      staff_name: manualStaffName || null,
      status: 'confirmed',
      ai_note: 'حجز يدوي مباشر من لوحة صاحب المشروع'
    }]);
    setSavingManual(false);

    if (error) return alert('خطأ أثناء تسجيل الموعد: ' + error.message);

    alert('تم تسجيل الموعد اليدوي وتأكيده بنجاح.');
    setManualName('');
    setManualPhone('');
    setManualTime('');
    setManualStaffId('');
    setManualStaffName('');
    setShowManualModal(false);
    if (onRefresh) onRefresh();
  };

  const handlePortfolioUpload = async (e) => {
    const file = e.target.files ? e.target.files.item(0) : null;
    if (!file) return;
    if (portfolioUrls.length >= 4) {
      return alert('الحد الأقصى هو 4 صور لمعرض الأعمال.');
    }
    setUploadingPortfolio(true);
    try {
      const ext = file.name.split('.').pop();
      const fileName = 'portfolio/' + provider.id + '_' + Date.now() + '.' + ext;
      const { error: upErr } = await supabase.storage.from('public-assets').upload(fileName, file);
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from('public-assets').getPublicUrl(fileName);
      setPortfolioUrls((prev) => [...prev, urlData.publicUrl]);
    } catch (err) {
      alert('تعذر رفع الصورة: ' + err.message);
    } finally {
      setUploadingPortfolio(false);
      e.target.value = '';
    }
  };

  const removePortfolioImage = (idx) => {
    setPortfolioUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (paymentMethods.length === 0) return alert('يجب إضافة طريقة دفع واحدة على الأقل.');
    if (workStart >= workEnd) return alert('وقت نهاية العمل يجب أن يكون بعد وقت البداية.');
    setSavingSettings(true);

    const generatedHours = buildHoursRange();
    const firstPay = paymentMethods.at(0);
    const updatesPayload = {
      business_name: bizName.trim(),
      owner_name: ownerName.trim(),
      city: city.trim(),
      phone: phone.trim(),
      email: email.trim().toLowerCase(),
      bank_name: firstPay.bank,
      rib: firstPay.account,
      payment_methods: paymentMethods,
      working_hours: generatedHours,
      logo_url: logoUrl.trim() || null,
      google_maps_url: googleMapsUrl.trim() || null,
      bio: bio.trim() || null,
      portfolio_urls: portfolioUrls,
      buffer_minutes: bufferMinutes,
      intake_question: intakeQuestion.trim() || null,
      intake_question_2: intakeQuestion2.trim() || null,
      happy_hour_discount: Number(happyHourDiscount) || 0,
      happy_hour_slots: happyHourSlots.split(',').map((slot) => slot.trim()).filter((slot) => /^\d{2}:\d{2}$/.test(slot)),
      add_ons: addOns,
    };

    const { data: updatedProvider, error } = await supabase
      .from('providers')
      .update(updatesPayload)
      .eq('id', provider.id)
      .select('id')
      .maybeSingle();

    setSavingSettings(false);
    if (error || !updatedProvider) return alert('خطأ أثناء الحفظ: ' + (error?.message || 'تعذر تحديث الحساب.'));
    preCacheTranslations([bizName, bio]);
    alert('تم حفظ أوقات العمل والإعدادات بنجاح.');
    onRefresh();
  };
  const pageFont = {
    fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif",
    direction: 'rtl',
    color: '#0f172a'
  };

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    margin: '6px 0 12px',
    borderRadius: 12,
    border: '1.5px solid #e2e8f0',
    background: '#f8fafc',
    color: '#0f172a',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
    fontSize: 13
  };

  const sectionCard = {
    background: 'var(--surface-soft)',
    border: '1px solid var(--border)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14
  };

  const primaryBtn = {
    background: '#4f46e5',
    color: '#ffffff',
    border: '1px solid #4f46e5',
    borderRadius: 999,
    padding: '10px 14px',
    fontWeight: 800,
    fontSize: 13,
    cursor: 'pointer',
    fontFamily: 'inherit',
    boxShadow: 'none',
    transition: 'transform 0.16s ease, box-shadow 0.16s ease'
  };

  const secondaryBtn = {
    background: 'rgba(148, 163, 184, 0.14)',
    color: 'var(--text)',
    border: '1px solid rgba(148, 163, 184, 0.24)',
    borderRadius: 999,
    padding: '8px 12px',
    fontWeight: 700,
    fontSize: 12,
    cursor: 'pointer',
    fontFamily: 'inherit',
    transition: 'transform 0.16s ease, border-color 0.16s ease'
  };

  if (selectedClientPhone) {
    const targetNorm = formatMoroccanPhone(selectedClientPhone);
    const clientBookings = bookings
      .filter((b) => formatMoroccanPhone(b.client_phone) === targetNorm || String(b.client_phone) === String(selectedClientPhone))
      .sort((a, b) => String(b.booking_date + b.booking_time).localeCompare(String(a.booking_date + a.booking_time)));

    const latestRecord = clientBookings.at(0) || {};
    const displayName = latestRecord.client_name || 'عميل';
    const displayPhone = latestRecord.client_phone || selectedClientPhone;

    const confirmedList = clientBookings.filter((b) => b.status === 'confirmed');
    const totalSpent = confirmedList.reduce((sum, b) => {
      const srv = services.find((s) => String(s.id) === String(b.service_id));
      return sum + (srv ? Number(srv.total_price || 0) : 0);
    }, 0);

    const commitmentRate = clientBookings.length > 0
      ? Math.round((confirmedList.length / clientBookings.length) * 100)
      : 0;

    const serviceCounts = {};
    clientBookings.forEach((b) => {
      const srv = services.find((s) => String(s.id) === String(b.service_id));
      const srvName = srv ? srv.title : 'خدمة عامة';
      serviceCounts[srvName] = (serviceCounts[srvName] || 0) + 1;
    });
    const favoriteService = Object.entries(serviceCounts).sort((a, b) => b.at(1) - a.at(1)).at(0)?.at(0) || '—';

    const timeCounts = {};
    clientBookings.forEach((b) => {
      if (b.booking_time) timeCounts[b.booking_time] = (timeCounts[b.booking_time] || 0) + 1;
    });
    const favoriteTime = Object.entries(timeCounts).sort((a, b) => b.at(1) - a.at(1)).at(0)?.at(0) || '—';

    const tier = confirmedList.length >= 5
      ? { label: 'فئة بلاتينية', badgeBg: '#e0e7ff', badgeColor: '#312e81' }
      : confirmedList.length >= 3
      ? { label: 'فئة ذهبية', badgeBg: '#fef3c7', badgeColor: '#92400e' }
      : confirmedList.length >= 1
      ? { label: 'عميل منتظم', badgeBg: '#ecfdf5', badgeColor: '#065f46' }
      : { label: 'عميل جديد', badgeBg: '#f1f5f9', badgeColor: '#475569' };
    return (
      <div className="card-modern dashboard-page" style={{ ...pageFont, maxWidth: 1152, margin: '0 auto', overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
        <div style={{ background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)', color: '#ffffff', padding: '18px 20px 22px' }}>
          <button
            type="button"
            onClick={() => setSelectedClientPhone(null)}
            className="btn-modern-secondary"
            style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.28)', borderRadius: 10, padding: '6px 12px', fontSize: 12, marginBottom: 16 }}
          >
            العودة إلى لوحة التحكم
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 900, border: '2px solid rgba(255,255,255,0.4)' }}>
              {String(displayName).charAt(0)}
            </div>
            <div>
              <span style={{ background: tier.badgeBg, color: tier.badgeColor, padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                {tier.label}
              </span>
              <h3 style={{ margin: '6px 0 2px', fontSize: 19, fontWeight: 800 }}>{displayName}</h3>
              <div style={{ fontSize: 13, color: '#e0e7ff', direction: 'ltr', textAlign: 'right', fontFamily: 'monospace' }}>
                {displayPhone}
              </div>
            </div>
          </div>
        </div>

        <div style={{ padding: 18, paddingBottom: 128 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
            <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 14, padding: 12 }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>الحجوزات المؤكدة</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#4f46e5', marginTop: 4 }}>
                {confirmedList.length} <span style={{ fontSize: 12, color: '#94a3b8', fontWeight: 600 }}>من {clientBookings.length}</span>
              </div>
            </div>

            <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 14, padding: 12 }}>
              <div style={{ fontSize: 11, color: '#065f46', fontWeight: 700 }}>إجمالي التعاملات</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: '#059669', marginTop: 4 }}>
                {totalSpent} <span style={{ fontSize: 12, fontWeight: 700 }}>درهم</span>
              </div>
            </div>

            <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 14, padding: 12 }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>الخدمة الأكثر طلباً</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>{favoriteService}</div>
            </div>

            <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 14, padding: 12 }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>نسبة الالتزام والتوقيت</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                {commitmentRate}% — {favoriteTime}
              </div>
            </div>
          </div>

          <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a', marginBottom: 10, borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
            سجل المواعيد ({clientBookings.length})
          </div>

          {clientBookings.map((item) => {
            const srv = services.find((s) => String(s.id) === String(item.service_id));
            const ticketCode = '3RB-' + String(item.id || '').slice(0, 8).toUpperCase();
            return (
              <div key={item.id} className="card-modern" style={{ borderRight: '3px solid ' + (item.status === 'confirmed' ? '#10b981' : item.status === 'rejected' ? '#dc2626' : '#f59e0b'), padding: 12, marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, color: '#4f46e5', background: '#eef2ff', padding: '2px 8px', borderRadius: 6, border: '1px solid #c7d2fe' }}>
                    {ticketCode}
                  </span>
                  <span style={{
                    padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                    background: item.status === 'confirmed' ? '#ecfdf5' : item.status === 'rejected' ? '#fef2f2' : '#fffbeb',
                    color: item.status === 'confirmed' ? '#065f46' : item.status === 'rejected' ? '#991b1b' : '#92400e'
                  }}>
                    {item.status === 'confirmed' ? 'مؤكد' : item.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}
                  </span>
                </div>

                <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>
                  {srv ? srv.title : 'خدمة محجوزة'}
                </div>
                <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                  التاريخ: {item.booking_date} | الساعة: {item.booking_time}
                  {srv ? ` | القيمة: ${srv.total_price} درهم` : ''}
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  {item.receipt_url && (
                    <button
                      type="button"
                      onClick={() => openReceiptSecure(item.receipt_url)}
                      className="btn-modern-secondary"
                      style={{ padding: '5px 10px', fontSize: 11 }}
                    >
                      عرض الوصل
                    </button>
                  )}
                  {item.status !== 'confirmed' && (
                    <button
                      type="button"
                      disabled={updatingId === item.id}
                      onClick={() => updateStatus(item, 'confirmed')}
                      className="btn-modern-accent"
                      style={{ padding: '5px 12px', fontSize: 11 }}
                    >
                      تأكيد الموعد
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  if (!sessionVerified) {
    return (
      <div className="card-modern dashboard-page" role={sessionError ? 'alert' : 'status'} style={{ maxWidth: 1152, margin: '12px auto', padding: 22, textAlign: 'center' }}>
        {sessionError || 'جارٍ التحقق من جلسة الدخول...'}
      </div>
    );
  }

  const todayIso = getLocalIsoDate();
  const nowStamp = Date.now();
  const todayBookingsCount = bookings.filter((booking) => booking.booking_date === todayIso).length;
  const upcomingBookingsCount = bookings.filter((booking) => {
    if (booking.status !== 'confirmed' || !booking.booking_date || !booking.booking_time) return false;
    const appointment = new Date(`${booking.booking_date}T${booking.booking_time}:00`);
    return !Number.isNaN(appointment.getTime()) && appointment.getTime() > nowStamp;
  }).length;
  const dashboardStats = [
    { label: 'حجوزات اليوم', value: todayBookingsCount, detail: todayIso },
    { label: 'الحجوزات القادمة', value: upcomingBookingsCount, detail: 'مؤكدة وغير منتهية' },
    { label: 'إجمالي الخدمات', value: services.length, detail: 'خدمات منشورة' }
  ];
  const pendingBookingsCount = bookings.filter((booking) => booking.status === 'pending').length;
  const subscriptionExpiresAt = provider.plan_expires_at ? new Date(provider.plan_expires_at) : null;
  const isPremiumSubscriptionActive = String(provider.plan_type || '').toLowerCase() === 'premium'
    && (!subscriptionExpiresAt || !(new Date() > subscriptionExpiresAt));
  const navigationItems = [
    { id: 'bookings', label: 'الحجوزات', icon: '◷' },
    { id: 'services', label: 'الخدمات', icon: '◇' },
    { id: 'staff', label: 'الفريق', icon: '♙' },
    { id: 'reports', label: 'التقارير', icon: '▤' },
    { id: 'subscription', label: 'الاشتراك', icon: '♛' },
    { id: 'settings', label: 'الإعدادات', icon: '⚙' }
  ];
  const isMissingRib = !provider?.rib || !String(provider.rib).trim();
  const isMissingPhone = !provider?.phone || !String(provider.phone).trim();
  const profileCompletionMessage = isMissingRib && isMissingPhone
    ? 'خطوة أخيرة لتفعيل استقبال العربون: يرجى إضافة رقم الهاتف والحساب البنكي (RIB) الخاص بمتجرك.'
    : isMissingRib
      ? 'يرجى إضافة رقم الحساب البنكي (RIB) لتتمكن من استقبال تحويلات العربون من الزبائن.'
      : 'يرجى إضافة رقم الهاتف (واتساب) للتواصل السريع مع زبائنك.';

  return (
    <div className="card-modern dashboard-page dashboard-shell" style={{ ...pageFont, display: 'flex', width: '100%', maxWidth: 'none', minHeight: '100vh', margin: 0, overflow: 'visible', borderRadius: 0, border: 'none', background: '#f8fafc' }}>
      <style>{`
        .dashboard-shell .dashboard-sidebar {
          position: sticky;
          top: 0;
          align-self: flex-start;
          display: flex;
          flex: 0 0 84px;
          flex-direction: column;
          align-items: center;
          width: 84px;
          height: 100vh;
          box-sizing: border-box;
          padding: 18px 8px;
          border-inline-end: 1px solid rgba(255,255,255,0.08);
          background: #0f172a;
          color: #e2e8f0;
          z-index: 20;
        }
        .dashboard-shell .dashboard-sidebar__brand {
          display: grid;
          place-items: center;
          width: 42px;
          height: 42px;
          margin-bottom: 26px;
          border-radius: 14px;
          background: #4f46e5;
          color: #fff;
          font-size: 19px;
          font-weight: 900;
        }
        .dashboard-shell .dashboard-rail-nav {
          display: flex;
          flex: 1;
          flex-direction: column;
          align-items: center;
          gap: 10px;
          width: 100%;
        }
        .dashboard-shell .dashboard-rail-item,
        .dashboard-shell .dashboard-rail-action {
          position: relative;
          display: flex !important;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 5px;
          width: 100%;
          min-height: 58px;
          padding: 6px 2px !important;
          border: 0;
          border-radius: 13px !important;
          background: transparent;
          color: #94a3b8;
          font: inherit;
          font-size: 10px;
          font-weight: 700;
          cursor: pointer;
        }
        .dashboard-shell .dashboard-rail-item[aria-current="page"] {
          background: rgba(99,102,241,0.2);
          color: #fff;
        }
        .dashboard-shell .dashboard-rail-item__icon,
        .dashboard-shell .dashboard-rail-action__icon {
          font-size: 20px;
          line-height: 1;
        }
        .dashboard-shell .dashboard-rail-item__badge {
          position: absolute;
          top: 2px;
          inset-inline-start: 8px;
          min-width: 16px;
          padding: 1px 4px;
          border-radius: 999px;
          background: #4f46e5;
          color: #fff;
          font-size: 9px;
          line-height: 1.4;
        }
        .dashboard-shell .dashboard-rail-actions {
          display: flex;
          flex-direction: column;
          gap: 5px;
          width: 100%;
          padding-top: 12px;
          border-top: 1px solid rgba(255,255,255,0.1);
        }
        .dashboard-shell .dashboard-main {
          flex: 1;
          min-width: 0;
        }
        .dashboard-shell .dashboard-workspace {
          width: 100%;
          max-width: 1150px;
          margin: 0 auto;
          padding: 24px;
          padding-bottom: 84px;
          box-sizing: border-box;
        }
        .dashboard-shell .dashboard-subscription-section {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .dashboard-shell .dashboard-mobile-nav {
          display: none;
        }
        .dashboard-shell .btn-modern-primary,
        .dashboard-shell .btn-modern-accent {
          border-color: #4f46e5 !important;
          background: #4f46e5 !important;
          color: #fff !important;
        }
        .dashboard-shell .btn-modern-secondary {
          border-color: rgba(148,163,184,0.24) !important;
          background: rgba(148,163,184,0.14) !important;
          color: #334155 !important;
        }
        :root[data-theme="dark"] .dashboard-shell .btn-modern-secondary {
          color: #e2e8f0 !important;
        }
        :root[data-theme="dark"] .dashboard-shell .dashboard-subscription-section [style*="background: rgb(255, 255, 255)"] {
          border-color: #374151 !important;
          background: #181c22 !important;
          color: #f9fafb !important;
        }
        :root[data-theme="dark"] .dashboard-shell .dashboard-subscription-section [style*="color: rgb(15, 23, 42)"],
        :root[data-theme="dark"] .dashboard-shell .dashboard-subscription-section [style*="color: rgb(30, 41, 59)"],
        :root[data-theme="dark"] .dashboard-shell .dashboard-subscription-section [style*="color: rgb(71, 85, 105)"] {
          color: #e2e8f0 !important;
        }
        @media (max-width: 767px) {
          .dashboard-shell .dashboard-sidebar {
            display: none;
          }
          .dashboard-shell .dashboard-mobile-nav {
            position: fixed;
            right: 0;
            bottom: 0;
            left: 0;
            z-index: 50;
            display: flex;
            justify-content: space-around;
            gap: 2px;
            padding: 7px 6px calc(7px + env(safe-area-inset-bottom));
            border-top: 1px solid rgba(255,255,255,0.1);
            background: #0f172a;
          }
          .dashboard-shell .dashboard-mobile-nav .dashboard-rail-item {
            flex: 1 1 0 !important;
            min-width: 0;
            min-height: 54px;
            color: #94a3b8;
            font-size: 10px;
          }
          .dashboard-shell .dashboard-mobile-nav .dashboard-rail-item[aria-current="page"] {
            background: rgba(99,102,241,0.2);
            color: #fff;
          }
          .dashboard-shell .dashboard-mobile-nav .dashboard-rail-item__icon {
            font-size: 19px;
          }
          .dashboard-shell .dashboard-workspace {
            padding: 18px 14px 84px;
          }
        }
      `}</style>
      <aside className="dashboard-sidebar" aria-label="التنقل الرئيسي">
        <div className="dashboard-sidebar__brand" aria-hidden="true">
          {String(provider.business_name || 'ع').charAt(0)}
        </div>
        <nav className="dashboard-rail-nav">
          {navigationItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className="dashboard-rail-item"
              onClick={() => {
                setActiveSection(item.id);
                setTab(item.id);
              }}
              aria-current={activeSection === item.id ? 'page' : undefined}
              aria-label={item.label}
              title={item.label}
            >
              <span className="dashboard-rail-item__icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'bookings' && pendingBookingsCount > 0 && (
                <span className="dashboard-rail-item__badge">{pendingBookingsCount}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="dashboard-rail-actions">
          <button type="button" className="dashboard-rail-action" onClick={handleCopyLink} aria-label={copied ? 'تم نسخ رابط المتجر' : 'نسخ رابط المتجر'} title={copied ? 'تم النسخ' : 'نسخ رابط المتجر'}>
            <span className="dashboard-rail-action__icon" aria-hidden="true">{copied ? '✓' : '⧉'}</span>
            <span>{copied ? 'تم النسخ' : 'نسخ الرابط'}</span>
          </button>
          <button type="button" className="dashboard-rail-action" onClick={handleLogout} aria-label="خروج" title="خروج">
            <span className="dashboard-rail-action__icon" aria-hidden="true">↪</span>
            <span>خروج</span>
          </button>
        </div>
      </aside>

      <div className="dashboard-main">
        <div className="dashboard-header">
          <div>
            <span className="dashboard-header__eyebrow">لوحة إدارة الأعمال</span>
            <h3>{provider.business_name}</h3>
          </div>

          {logoUrl ? (
            <img src={logoUrl} alt="Logo" />
          ) : (
            <div className="dashboard-header__avatar">
              {String(provider.business_name || 'ع').charAt(0)}
            </div>
          )}
        </div>

        <nav className="dashboard-mobile-nav" aria-label="التنقل الرئيسي">
          {navigationItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className="dashboard-rail-item"
              onClick={() => {
                setActiveSection(item.id);
                setTab(item.id);
              }}
              aria-current={activeSection === item.id ? 'page' : undefined}
              aria-label={item.label}
            >
              <span className="dashboard-rail-item__icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'bookings' && pendingBookingsCount > 0 && (
                <span className="dashboard-rail-item__badge">{pendingBookingsCount}</span>
              )}
            </button>
          ))}
        </nav>

        <main className="dashboard-workspace">
          {(isMissingRib || isMissingPhone) && activeSection !== 'settings' && (

            <div
              className="profile-completion-banner"
              role="status"
              aria-live="polite"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 14,
                marginBottom: 18,
                padding: '16px 18px',
                border: '1px solid #c7d2fe',
                borderInlineStart: '5px solid #f59e0b',
                borderRadius: 16,
                background: 'linear-gradient(110deg, #fffbeb 0%, #eef2ff 100%)',
                color: '#312e81',
                boxShadow: '0 8px 24px rgba(79,70,229,0.08)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: '1 1 280px' }}>
                <span aria-hidden="true" style={{ fontSize: 24, lineHeight: 1 }}>⚠</span>
                <span style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.8 }}>
                  {profileCompletionMessage}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('settings');
                  setTab('settings');
                  setShouldScrollToBankDetails(true);
                }}
                style={{
                  background: '#f59e0b',
                  color: '#0f172a',
                  fontWeight: 800,
                  borderRadius: '10px',
                  padding: '8px 16px',
                  border: 'none',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                إكمال البيانات الآن ←
              </button>
            </div>
          )}
          {activeSection === 'bookings' && (
            <>
              <section className="dashboard-stats" aria-label="ملخص لوحة التحكم">
                {dashboardStats.map((stat) => (
                  <article key={stat.label} className="dashboard-stat-card">
                    <span>{stat.label}</span>
                    <strong>{stat.value}</strong>
                    <small>{stat.detail}</small>
                  </article>
                ))}
              </section>

              {upcomingReminders.length > 0 && (
                <div className="timeline-reminders" style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 18, padding: 14, marginBottom: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#92400e', marginBottom: 8 }}>
                    مواعيد قريبة (خلال ساعتين)
                  </div>
                  {upcomingReminders.map((rem) => (
                    <div key={rem.id} className="timeline-card" style={{ background: '#ffffff', border: '1px solid #fef3c7', borderRadius: 14, padding: 12, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 13 }}>
                        <strong style={{ color: '#0f172a' }}>{rem.client_name}</strong>
                        <div style={{ color: '#64748b', fontSize: 12 }}>{rem.booking_date} · الساعة {rem.booking_time}</div>
                      </div>
                      <button
                        type="button"
                        disabled={updatingId === rem.id}
                        onClick={() => handleSendReminder(rem, false)}
                        className="timeline-reminder-button"
                        aria-label={'إرسال تذكير واتساب إلى ' + rem.client_name}
                        title="تذكير عبر واتساب"
                      >
                        {updatingId === rem.id ? '…' : '↗'}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tomorrowBookings.length > 0 && (
                <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 14, padding: 14, marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81' }}>
                      تذكير مواعيد الغد ({tomorrowBookings.length})
                    </span>
                    <span style={{ fontSize: 11, color: '#4f46e5', fontWeight: 700, fontFamily: 'monospace' }}>
                      {tomorrowIso}
                    </span>
                  </div>
                  {tomorrowBookings.map((tm) => (
                    <div key={tm.id} className="timeline-card" style={{ background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 14, padding: 12, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 13 }}>
                        <strong style={{ color: '#0f172a' }}>{tm.client_name}</strong>
                        <div style={{ color: '#64748b', fontSize: 12 }}>الساعة: {tm.booking_time}</div>
                      </div>
                      <a
                        href={getTomorrowReminderUrl(tm)}
                        target="_blank"
                        rel="noreferrer"
                        className="timeline-reminder-button"
                        aria-label={'إرسال تذكير واتساب إلى ' + tm.client_name}
                        title="تذكير عبر واتساب"
                      >
                        ↗
                      </a>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 14 }}>
                <button type="button" className="btn-modern-secondary" onClick={() => setShowShareModal(true)} aria-label="مشاركة رابط الحجز">
                  مشاركة الرابط
                </button>
                <button
                  type="button"
                  className="btn-modern-secondary"
                  disabled={generatingPoster}
                  onClick={handleDownloadQrPoster}
                  aria-label="إنشاء QR لرابط الحجز"
                  title={generatingPoster ? 'جاري تجهيز QR' : 'QR'}
                >
                  {generatingPoster ? 'جاري تجهيز QR...' : 'إنشاء QR'}
                </button>
              </div>

              {showShareModal && (
                <div className="dashboard-share-modal" role="presentation" onClick={() => setShowShareModal(false)}>
                  <section className="dashboard-share-modal__panel" role="dialog" aria-modal="true" aria-label="مشاركة رابط الحجز" onClick={(event) => event.stopPropagation()}>
                    <button type="button" className="dashboard-share-modal__close" onClick={() => setShowShareModal(false)} aria-label="إغلاق">×</button>
                    <h3>مشاركة رابط الحجز</h3>
                    <p>{bookingLink}</p>
                    <div className="dashboard-share-modal__actions">
                      <button type="button" onClick={handleShareWhatsApp}>مشاركة الرابط</button>
                      <button type="button" disabled={generatingAd} onClick={handleGenerateAdAI}>
                        {generatingAd ? 'جاري إنشاء النص...' : 'إنشاء نص ترويجي'}
                      </button>
                    </div>
                    {generatedAd && (
                      <div className="dashboard-share-modal__ad">
                        <p>{generatedAd}</p>
                        <button type="button" onClick={handleCopyAd}>{copiedAd ? 'تم النسخ' : 'نسخ النص'}</button>
                        <a href={buildWhatsAppBaseUrl('') + '?text=' + encodeURIComponent(generatedAd)} target="_blank" rel="noreferrer">إرسال عبر واتساب</a>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </>
          )}

        {activeSection === 'subscription' && (
          <section className="dashboard-subscription-section" aria-label="الاشتراك">
            {tab === 'premium' ? (
              <>
                <button
                  type="button"
                  className="btn-modern-secondary"
                  onClick={() => setTab('subscription')}
                  style={{ marginBottom: 14 }}
                >
                  العودة إلى الباقات
                </button>
                <PremiumTab provider={provider} bookings={bookings} services={services} />
              </>
            ) : (
              <>
                <SubscriptionBanner
                  provider={provider}
                  onUpgradeClick={() => setTab('premium')}
                />
                {isPremiumSubscriptionActive && (
                  <button
                    type="button"
                    className="btn-modern-secondary"
                    onClick={() => setTab('premium')}
                  >
                    عرض تفاصيل باقة Pro
                  </button>
                )}
              </>
            )}
          </section>
        )}

        {activeSection === 'staff' && (
          <>
          <section className="dashboard-team-panel">
            <div className="dashboard-team-panel__header">
              <div>
                <span>فريق العمل والأخصائيون</span>
                <h2>إدارة الوصول وجدول الأخصائيين</h2>
                <p>لكل أخصائي رمز دخول خاص به، ويمكنه عرض حجوزاته فقط.</p>
              </div>
              <button type="button" className="btn-modern-accent" onClick={() => setIsStaffDrawerOpen(true)}>
                إدارة الفريق
              </button>
            </div>

            {staffLoadError && <p role="alert" className="dashboard-team-panel__empty">{staffLoadError}</p>}
            {activeStaffList.length === 0 ? (
              <div className="dashboard-team-panel__empty">
                لم تتم إضافة أي أخصائيين بعد.
              </div>
            ) : (
              <div className="dashboard-team-list">
                {activeStaffList.map((member) => (
                  <article key={member.id}>
                    <div className="dashboard-team-list__avatar">
                      {String(member.name || '?').charAt(0)}
                    </div>
                    <div>
                      <strong>{member.name}</strong>
                      <span>{member.specialty || 'أخصائي'}</span>
                    </div>
                    <span className={member.is_active === false ? 'is-inactive' : ''}>
                      {member.is_active === false ? 'غير نشط' : 'نشط'}
                    </span>
                  </article>
                ))}
              </div>
            )}
          </section>
          <form onSubmit={handleSaveSettings} style={sectionCard}>
            <strong style={{ display: 'block', marginBottom: 6, fontSize: 13.5, color: '#312e81' }}>
              أوقات العمل اليومية
            </strong>
            <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 12px' }}>
              حدد ساعة بداية ونهاية العمل، وفترة الاستراحة إن وجدت:
            </p>
            <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
              <label style={{ flex: 1, fontSize: 11.5, fontWeight: 700, color: '#334155' }}>
                من الساعة
                <select style={{ ...inputStyle, background: '#ffffff', direction: 'ltr', textAlign: 'center' }} value={workStart} onChange={(event) => setWorkStart(event.target.value)}>
                  {ALL_HALF_HOURS.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
                </select>
              </label>
              <label style={{ flex: 1, fontSize: 11.5, fontWeight: 700, color: '#334155' }}>
                إلى الساعة
                <select style={{ ...inputStyle, background: '#ffffff', direction: 'ltr', textAlign: 'center' }} value={workEnd} onChange={(event) => setWorkEnd(event.target.value)}>
                  {ALL_HALF_HOURS.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
                </select>
              </label>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, color: '#4f46e5', cursor: 'pointer' }}>
              <input type="checkbox" checked={hasBreak} onChange={(event) => setHasBreak(event.target.checked)} />
              إضافة فترة استراحة
            </label>
            {hasBreak && (
              <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                <label style={{ flex: 1, fontSize: 11, fontWeight: 700, color: '#64748b' }}>
                  بداية الاستراحة
                  <select style={{ ...inputStyle, background: '#ffffff', direction: 'ltr', textAlign: 'center' }} value={breakStart} onChange={(event) => setBreakStart(event.target.value)}>
                    {ALL_HALF_HOURS.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
                  </select>
                </label>
                <label style={{ flex: 1, fontSize: 11, fontWeight: 700, color: '#64748b' }}>
                  نهاية الاستراحة
                  <select style={{ ...inputStyle, background: '#ffffff', direction: 'ltr', textAlign: 'center' }} value={breakEnd} onChange={(event) => setBreakEnd(event.target.value)}>
                    {ALL_HALF_HOURS.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
                  </select>
                </label>
              </div>
            )}
            <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>وقت التحضير بعد الموعد</label>
            <select style={{ ...inputStyle, background: '#ffffff' }} value={bufferMinutes} onChange={(event) => setBufferMinutes(Number(event.target.value))}>
              {[0, 5, 10, 15, 30].map((minutes) => <option key={minutes} value={minutes}>{minutes} دقيقة</option>)}
            </select>
            <button type="submit" disabled={savingSettings} className="btn-modern-accent" style={{ padding: '8px 14px', fontSize: 11.5 }}>
              {savingSettings ? 'جاري الحفظ...' : 'حفظ أوقات العمل'}
            </button>
          </form>
          </>
        )}

        {activeSection === 'reports' && (
          <div>
            <StatsTab bookings={bookings} services={services} provider={provider} />

            <div style={{ ...sectionCard, marginTop: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 13, color: '#312e81' }}>تحليل الأداء والتوصيات</strong>
                <button
                  type="button"
                  disabled={analyzingStats}
                  onClick={handleAnalyzeStatsAI}
                  style={{ ...primaryBtn, padding: '6px 12px', fontSize: 11 }}
                >
                  {analyzingStats ? 'جاري التحليل...' : 'توليد تقرير ذكي'}
                </button>
              </div>
              {statsAdvice ? (
                <div style={{ background: 'var(--surface)', padding: 12, borderRadius: 10, fontSize: 13, color: '#1e293b', lineHeight: 1.7, whiteSpace: 'pre-line', border: '1px solid var(--border)' }}>
                  {statsAdvice}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 12, color: '#64748b' }}>
                  اضغط للحصول على توصيات عملية لتحسين الإيرادات وتنظيم المواعيد بناءً على بياناتك.
                </p>
              )}
            </div>

            {inactiveClients.length > 0 && (
              <div style={sectionCard}>
                <strong style={{ display: 'block', fontSize: 13, color: '#312e81', marginBottom: 4 }}>
                  العملاء غير النشطين (أكثر من 30 يوماً)
                </strong>
                <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 10px' }}>
                  إرسال دعوة متابعة مخصصة عبر واتساب لتشجيعهم على الحجز مجدداً:
                </p>
                {inactiveClients.map((cl, idx) => (
                  <div key={idx} style={{ background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 10, padding: 10, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ fontSize: 12 }}>
                      <strong style={{ color: '#0f172a', fontSize: 13 }}>{cl.name}</strong>
                      <div style={{ color: '#64748b' }}>آخر زيارة: {cl.lastDate}</div>
                    </div>
                    <button
                      type="button"
                      disabled={generatingRetentionPhone === cl.phone}
                      onClick={() => handleSendRetentionAI(cl)}
                      style={{ ...secondaryBtn, padding: '6px 10px', fontSize: 11, whiteSpace: 'nowrap' }}
                    >
                      {generatingRetentionPhone === cl.phone ? 'جاري الصياغة...' : 'إرسال دعوة'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {activeSection === 'bookings' && (() => {
          const now = new Date();
          const pad2 = (n) => String(n).padStart(2, '0');
          const currentStamp = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

          const isArchivedBooking = (b) => {
            const bStamp = `${b.booking_date || ''} ${b.booking_time || '00:00'}`;
            return bStamp <= currentStamp;
          };

          const activeBookings = bookings.filter((b) => !isArchivedBooking(b));
          const archivedBookings = bookings.filter((b) => isArchivedBooking(b));
          const pendingList = activeBookings
            .filter((b) => b.status === 'pending')
            .sort((a, b) =>
              String((a.booking_date || '') + (a.booking_time || '')).localeCompare(
                String((b.booking_date || '') + (b.booking_time || ''))
              ) || String(b.created_at || '').localeCompare(String(a.created_at || ''))
            );

          const confirmedList = activeBookings
            .filter((b) => b.status === 'confirmed')
            .sort((a, b) =>
              String((a.booking_date || '') + (a.booking_time || '')).localeCompare(
                String((b.booking_date || '') + (b.booking_time || ''))
              )
            );

          const rejectedList = activeBookings
            .filter((b) => b.status === 'rejected')
            .sort((a, b) =>
              String((b.booking_date || '') + (b.booking_time || '')).localeCompare(
                String((a.booking_date || '') + (a.booking_time || ''))
              ) || String(b.created_at || '').localeCompare(String(a.created_at || ''))
            );

          const archiveConfirmedList = archivedBookings
            .filter((b) => b.status === 'confirmed')
            .sort((a, b) => String(b.booking_date + b.booking_time).localeCompare(String(a.booking_date + a.booking_time)));

          const archiveRejectedList = archivedBookings
            .filter((b) => b.status !== 'confirmed')
            .sort((a, b) => String(b.booking_date + b.booking_time).localeCompare(String(a.booking_date + a.booking_time)));

          const filteredBookings =
            bookingFilter === 'pending' ? pendingList :
            bookingFilter === 'confirmed' ? confirmedList :
            bookingFilter === 'rejected' ? rejectedList :
            archiveSubFilter === 'confirmed' ? archiveConfirmedList : archiveRejectedList;
          const displayedBookings = filteredBookings
            .filter((booking) => bookingFilter === 'archive' || booking.booking_date === scheduleDate)
            .filter((booking) => scheduleStaff === 'all' || booking.staff_name === scheduleStaff);
          const timelineBookings = bookings
            .filter((booking) => booking.booking_date === scheduleDate)
            .filter((booking) => timelineStatusFilter === 'all' || booking.status === timelineStatusFilter);
          const timelineStaffColumns = activeStaffList
            .filter((member) => member.is_active !== false)
            .map((member) => ({ ...member, columnId: String(member.id) }));
          if (timelineBookings.some((booking) => booking.staff_id == null)) {
            timelineStaffColumns.push({ columnId: 'unassigned', name: 'أخرى / غير محدد', isUnassigned: true });
          }
          const visibleTimelineStaffColumns = selectedTimelineStaff === 'all'
            ? timelineStaffColumns
            : timelineStaffColumns.filter((member) => member.columnId === selectedTimelineStaff);
          const mobileTimelineColumn = visibleTimelineStaffColumns[0]?.columnId;
          const timelinePalette = [
            { background: '#e1f5f3', border: '#0f9b8e', text: '#124c48' },
            { background: '#fff0df', border: '#e99032', text: '#603b16' },
            { background: '#e5f2ff', border: '#3992df', text: '#1e4568' },
            { background: '#ffe8ed', border: '#dc6682', text: '#652d3b' },
            { background: '#eee9ff', border: '#7963d8', text: '#3e326e' },
            { background: '#e4f4e9', border: '#3d9b61', text: '#244c32' }
          ];
          const getTimelineColor = (booking) => {
            const key = String(booking.id || booking.service_id || booking.staff_id || 'general');
            const hash = Array.from(key).reduce((sum, character) => (sum * 31 + character.charCodeAt(0)) >>> 0, 7);
            return timelinePalette[hash % timelinePalette.length];
          };
          const shiftTimelineDate = (amount) => {
            const date = new Date(`${scheduleDate}T12:00:00`);
            date.setDate(date.getDate() + amount);
            setScheduleDate(getLocalIsoDate(date));
          };
          const openTimelineBooking = (member, hour, minute) => {
            const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
            setManualDate(scheduleDate);
            setManualTime(time);
            setManualStaffId(member.isUnassigned ? '' : String(member.id || ''));
            setManualStaffName(member.isUnassigned ? '' : member.name || '');
            setShowManualModal(true);
          };
          const timelineToday = getLocalIsoDate(timelineNow);
          const currentMinutes = timelineNow.getHours() * 60 + timelineNow.getMinutes();
          const showCurrentTime = scheduleDate === timelineToday && currentMinutes >= 8 * 60 && currentMinutes <= 21 * 60;
          const currentTimeOffset = ((currentMinutes - 8 * 60) / 60) * 76;
          const timelineDateLabel = new Date(`${scheduleDate}T12:00:00`).toLocaleDateString('ar', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
          });

          return (
            <div className="dashboard-bookings-calendar">
              <style>{`
                .dashboard-bookings-calendar { padding-bottom: 112px; }
                .timeline-toolbar { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:10px; padding:12px 14px; border:1px solid var(--border); border-radius:18px; background:var(--surface); color:var(--text); box-shadow:0 5px 18px rgba(15,23,42,.045); }
                .timeline-view-switch { display:flex; gap:4px; padding:4px; border:1px solid var(--border); border-radius:999px; background:var(--surface-soft); }
                .timeline-view-switch button,.timeline-date-stepper button { border:0; border-radius:999px; padding:8px 13px; font:inherit; font-size:12px; font-weight:800; cursor:pointer; color:var(--muted); background:transparent; white-space:nowrap; }
                .timeline-view-switch button.is-active { color:#fff; background:#4f46e5; box-shadow:0 2px 6px rgba(49,46,129,.2); }
                .timeline-controls { display:flex; align-items:center; justify-content:flex-end; flex:1 1 660px; flex-wrap:wrap; gap:10px; }
                .timeline-date-stepper { display:flex; align-items:center; gap:6px; }
                .timeline-date-stepper button { border:1px solid var(--border); background:var(--surface); color:var(--text); }
                .timeline-date-stepper button.timeline-today { border:1px solid rgba(99,102,241,.4); border-radius:8px; background:rgba(99,102,241,.22); color:#e0e7ff; }
                .timeline-date-stepper strong { min-width:185px; text-align:center; color:var(--text); font-size:13px; }
                .timeline-staff-filter { min-height:36px; max-width:210px; padding:0 12px; border:1px solid var(--border); border-radius:999px; background:var(--surface); color:var(--text); font:inherit; font-size:12px; font-weight:750; }
                .timeline-status-filter { display:flex; align-items:center; gap:4px; padding:3px; border:1px solid var(--border); border-radius:999px; background:var(--surface-soft); }
                .timeline-status-filter button { border:0; border-radius:999px; padding:7px 10px; background:transparent; color:var(--muted); font:inherit; font-size:11px; font-weight:800; cursor:pointer; white-space:nowrap; }
                .timeline-status-filter button.is-active { background:var(--surface); color:var(--text); box-shadow:0 1px 5px rgba(15,23,42,.12); }
                .timeline-status-dot { display:inline-block; width:7px; height:7px; margin-inline-end:4px; border-radius:50%; vertical-align:1px; }
                .timeline-status-dot.confirmed { background:#10b981; }
                .timeline-status-dot.pending { background:#f59e0b; }
                .timeline-grid-scroll { overflow-x:auto; border:1px solid var(--border); border-radius:16px; background:var(--surface); }
                .timeline-grid { display:flex; direction:ltr; width:max-content; min-width:100%; }
                .timeline-grid-axis { flex:0 0 58px; width:58px; }
                .timeline-grid-axis-head,.timeline-staff-head { height:78px; box-sizing:border-box; position:sticky; top:0; z-index:3; display:flex; align-items:center; justify-content:center; border-bottom:1px solid var(--border); background:var(--surface); }
                .timeline-grid-axis-body,.timeline-staff-body { height:988px; position:relative; box-sizing:border-box; background-color:var(--surface); background-image:linear-gradient(to bottom, var(--border) 1px, transparent 1px); background-size:100% 76px; }
                .timeline-grid-axis-body { border-right:1px solid var(--border); }
                .timeline-hour { position:absolute; top:-8px; right:6px; color:var(--muted); font:700 10px/16px system-ui,sans-serif; direction:ltr; }
                .timeline-half-hour-line { position:absolute; right:0; left:0; z-index:0; border-top:1px dashed rgba(148,163,184,.45); pointer-events:none; }
                .timeline-staff-column { min-width:175px; flex:1 1 175px; border-right:1px solid var(--border); }
                .timeline-staff-head { gap:10px; justify-content:flex-start; padding:8px 12px; color:var(--text); font-size:12px; font-weight:800; }
                .timeline-staff-head img,.timeline-staff-head .timeline-avatar { width:48px; height:48px; flex:0 0 48px; object-fit:cover; border:3px solid #c7d2fe; border-radius:50%; box-shadow:0 2px 8px rgba(79,70,229,.16); display:inline-flex; align-items:center; justify-content:center; background:linear-gradient(135deg,#6366f1,#ec4899); color:#fff; font-size:17px; font-weight:850; }
                .timeline-staff-head-copy { display:flex; min-width:0; flex-direction:column; gap:4px; }
                .timeline-staff-head-copy strong { overflow:hidden; color:var(--text); font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
                .timeline-staff-head-copy small { overflow:hidden; color:var(--muted); font-size:10px; font-weight:650; text-overflow:ellipsis; white-space:nowrap; }
                .timeline-staff-body { overflow:hidden; background-position:top left; }
                .timeline-empty-slot { position:absolute; z-index:0; right:0; left:0; width:100%; height:38px; padding:0; border:0; border-radius:0; background:transparent; cursor:pointer; }
                .timeline-empty-slot:hover { background:rgba(99,102,241,.055); }
                .timeline-booking-block { position:absolute; right:4px; left:4px; z-index:1; width:auto; overflow:hidden; box-sizing:border-box; display:flex; flex-direction:column; justify-content:center; align-items:center; gap:2px; padding:6px 8px; border:1px solid; border-inline-start:4px solid #0284c7; border-radius:10px; text-align:center; cursor:pointer; font:inherit; transition:transform .16s ease,box-shadow .16s ease; }
                .timeline-booking-block:hover { z-index:2; transform:translateY(-1px); box-shadow:0 7px 18px rgba(15,23,42,.16); }
                .timeline-booking-block strong,.timeline-booking-block span,.timeline-booking-block small { display:block; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
                .timeline-booking-block small { direction:ltr; }
                html[data-theme="dark"] .dashboard-shell .timeline-booking-block div { color: #0f172a !important; opacity: 1 !important; }
                html[data-theme="dark"] .dashboard-shell .timeline-booking-block .timeline-booking-time { color: #0369a1 !important; }
              html[data-theme="dark"] .dashboard-shell .profile-completion-banner { background: rgba(245, 158, 11, 0.16) !important; border: 1px solid rgba(245, 158, 11, 0.45) !important; }
html[data-theme="dark"] .dashboard-shell .profile-completion-banner, html[data-theme="dark"] .dashboard-shell .profile-completion-banner * { color: #fde68a !important; }
html[data-theme="dark"] .dashboard-shell .profile-completion-banner button { background: #f59e0b !important; color: #0f172a !important; }

                .timeline-booking-block .timeline-checkin-badge { display:inline-flex; align-items:center; justify-content:center; width:17px; height:17px; margin-inline-start:5px; border-radius:50%; background:#fff; color:#047857; font-size:11px; vertical-align:middle; }
               .timeline-current-time { position:absolute; right:0; left:0; z-index:2; height:1.5px; background:rgba(99,102,241,0.55); pointer-events:none; }
.timeline-current-time-dot { position:absolute; top:-4px; right:3px; width:9px; height:9px; border:2px solid #fff; border-radius:50%; background:#6366f1; }
                @keyframes timeline-pulse { 50% { box-shadow:0 0 0 7px rgba(239,68,68,0); } }
                .timeline-booking-status { display:inline-block; padding:2px 6px; border-radius:999px; background:var(--surface); color:var(--text); font-size:9px; font-weight:850; }
                .timeline-empty { padding:28px 14px; text-align:center; color:var(--muted); font-size:13px; }
                .timeline-detail-backdrop { position:fixed; inset:0; z-index:10000; display:flex; align-items:center; justify-content:center; padding:16px; background:rgba(15,23,42,.58); }
                .timeline-detail-panel { width:min(520px,100%); max-height:85vh; overflow:auto; border:1px solid var(--border); border-radius:20px; padding:20px; background:var(--surface); color:var(--text); box-shadow:0 24px 70px rgba(15,23,42,.3); direction:rtl; }
                .timeline-detail-panel h3 { margin:0 0 5px; font-size:19px; }
                .timeline-detail-panel p { margin:7px 0; color:var(--muted); font-size:13px; line-height:1.55; }
                .timeline-detail-close { float:left; width:32px; height:32px; border:1px solid var(--border); border-radius:50%; background:var(--surface); color:var(--text); font-size:20px; cursor:pointer; }
                .timeline-detail-section { margin-top:14px; padding-top:12px; border-top:1px solid var(--border); }
                .timeline-detail-section h4 { margin:0 0 7px; font-size:12px; color:var(--text); }
                .timeline-detail-actions { display:flex; flex-wrap:wrap; gap:7px; margin-top:16px; }
                .timeline-detail-actions button,.timeline-detail-actions a { flex:1 1 auto; text-align:center; text-decoration:none; }
                @media (max-width:767px) {
                  .timeline-toolbar { align-items:stretch; padding:10px; }
                  .timeline-view-switch { flex:1 1 100%; justify-content:center; }
                  .timeline-view-switch button { flex:1; padding:8px 7px; font-size:11px; }
                  .timeline-controls { justify-content:center; flex:1 1 100%; }
                  .timeline-date-stepper { justify-content:center; flex:1 1 100%; }
                  .timeline-date-stepper strong { min-width:0; flex:1; font-size:11px; }
                  .timeline-staff-filter { max-width:none; flex:1 1 140px; }
                  .timeline-status-filter { justify-content:center; flex:1 1 100%; }
                  .timeline-grid { width:100%; min-width:0; }
                  .timeline-grid-axis { flex-basis:48px; width:48px; }
                  .timeline-staff-column { display:none; min-width:0; }
                  .timeline-staff-column.is-mobile-selected { display:block; flex:1 1 100%; }
                  .timeline-staff-head { font-size:11px; }
                  .timeline-detail-panel { padding:16px; }
                }
              `}</style>
              <div className="timeline-toolbar">
                <div className="timeline-view-switch" role="group" aria-label="طريقة عرض الحجوزات">
                  <button type="button" className={scheduleView === 'timeline' ? 'is-active' : ''} onClick={() => setScheduleView('timeline')}>الجدول الزمني للفريق</button>
                  <button type="button" className={scheduleView === 'list' ? 'is-active' : ''} onClick={() => setScheduleView('list')}>قائمة الحجوزات</button>
                </div>
                <div className="timeline-controls">
                  <div className="timeline-date-stepper" aria-label="التنقل بين التواريخ">
                    <button type="button" className="timeline-today" onClick={() => setScheduleDate(getLocalIsoDate())}>اليوم</button>
                    <button type="button" onClick={() => shiftTimelineDate(-1)} aria-label="اليوم السابق">‹</button>
                    <strong>{timelineDateLabel}</strong>
                    <button type="button" onClick={() => shiftTimelineDate(1)} aria-label="اليوم التالي">›</button>
                  </div>
                  <select
                    className="timeline-staff-filter"
                    aria-label="تصفية حسب الأخصائي"
                    value={selectedTimelineStaff}
                    onChange={(event) => setSelectedTimelineStaff(event.target.value)}
                  >
                    <option value="all">جميع الفريق</option>
                    {timelineStaffColumns.map((member) => (
                      <option key={member.columnId} value={member.columnId}>{member.name}</option>
                    ))}
                  </select>
                  <div className="timeline-status-filter" role="group" aria-label="تصفية الحجوزات حسب الحالة">
                    <button type="button" className={timelineStatusFilter === 'all' ? 'is-active' : ''} onClick={() => setTimelineStatusFilter('all')}>الكل</button>
                    <button type="button" className={timelineStatusFilter === 'confirmed' ? 'is-active' : ''} onClick={() => setTimelineStatusFilter('confirmed')}>
                      <span className="timeline-status-dot confirmed" />المؤكدة
                    </button>
                    <button type="button" className={timelineStatusFilter === 'pending' ? 'is-active' : ''} onClick={() => setTimelineStatusFilter('pending')}>
                      <span className="timeline-status-dot pending" />المعلقة
                    </button>
                  </div>
                </div>
              </div>

              {scheduleView === 'timeline' && (
                <>
                  {visibleTimelineStaffColumns.length === 0 ? (
                    <div className="timeline-empty">لا يوجد فريق عمل أو حجوزات غير محددة لهذا اليوم.</div>
                  ) : (
                    <div className="timeline-grid-scroll">
                      <div className="timeline-grid" style={{ minHeight: 1066 }}>
                        <div className="timeline-grid-axis">
                          <div className="timeline-grid-axis-head" aria-hidden="true" />
                          <div className="timeline-grid-axis-body">
                            {Array.from({ length: 13 }, (_, index) => (
                              <div className="timeline-half-hour-line" key={index} style={{ top: `${index * 76 + 38}px` }} />
                            ))}
                            {Array.from({ length: 14 }, (_, index) => (
                              <time className="timeline-hour" key={index} style={{ top: `${index * 76}px` }}>{String(index + 8).padStart(2, '0')}:00</time>
                            ))}
                            {showCurrentTime && <div className="timeline-current-time" style={{ top: `${currentTimeOffset}px` }}><span className="timeline-current-time-dot" /></div>}
                          </div>
                        </div>
                        {visibleTimelineStaffColumns.map((member) => {
                          const memberBookings = timelineBookings.filter((booking) => (
                            member.isUnassigned ? booking.staff_id == null : String(booking.staff_id) === String(member.id)
                          ));
                          const todayBookingCount = bookings.filter((booking) => (
                            booking.booking_date === scheduleDate && (member.isUnassigned
                              ? booking.staff_id == null
                              : String(booking.staff_id) === String(member.id))
                          )).length;
                          return (
                            <div
                              className={`timeline-staff-column${mobileTimelineColumn === member.columnId ? ' is-mobile-selected' : ''}`}
                              key={member.columnId}
                            >
                              <div className="timeline-staff-head">
                                {member.avatar_url
                                  ? <img src={member.avatar_url} alt="" />
                                  : <span className="timeline-avatar">{member.isUnassigned ? '؟' : String(member.name || '?').charAt(0)}</span>}
                                <span className="timeline-staff-head-copy">
                                  <strong>{member.name}</strong>
                                  <small>{member.specialty || `${todayBookingCount} مواعيد`}</small>
                                </span>
                              </div>
                              <div className="timeline-staff-body">
                                {Array.from({ length: 13 }, (_, index) => (
                                  <div className="timeline-half-hour-line" key={`half-${index}`} style={{ top: `${index * 76 + 38}px` }} />
                                ))}
                                {Array.from({ length: 26 }, (_, slotIndex) => {
                                  const hour = 8 + Math.floor(slotIndex / 2);
                                  const minute = slotIndex % 2 === 0 ? 0 : 30;
                                  return (
                                    <button
                                      type="button"
                                      key={slotIndex}
                                      className="timeline-empty-slot"
                                      style={{ top: `${slotIndex * 38}px` }}
                                      onClick={() => openTimelineBooking(member, hour, minute)}
                                      aria-label={`إضافة حجز ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} مع ${member.name}`}
                                    />
                                  );
                                })}
                                {showCurrentTime && (
                                  <div className="timeline-current-time" style={{ top: `${currentTimeOffset}px` }} />
                                )}
                                {memberBookings.map((booking) => {
                                  const [hourValue, minuteValue] = String(booking.booking_time || '').split(':').map(Number);
                                  const startMinutes = hourValue * 60 + (minuteValue || 0);
                                  if (!Number.isFinite(startMinutes) || startMinutes < 8 * 60 || startMinutes >= 21 * 60) return null;
                                  const service = services.find((item) => String(item.id) === String(booking.service_id));
                                  const duration = Number(service?.duration_minutes) || 45;
                                  const endMinutes = startMinutes + duration;
                                  const endTime = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
                                  const color = getTimelineColor(booking);
                                  const checkedIn = Boolean(booking.checked_in_at);
                                  const srvTitle = service?.title || 'خدمة عامة';
                                  return (
                                    <div
                                      role="button"
                                      tabIndex={0}
                                      key={booking.id}
                                      className="timeline-booking-block timeline-booking-card"
                                      onClick={() => setSelectedTimelineBooking(booking)}
                                      onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                          event.preventDefault();
                                          event.currentTarget.click();
                                        }
                                      }}
                                                                           style={{
                                        position: 'absolute',
                                        left: '4px',
                                        right: '4px',
                                        width: 'auto',
                                        top: `${((startMinutes - 8 * 60) / 60) * 76}px`,
                                        minHeight: `${Math.max(72, (duration / 60) * 76)}px`,
                                        background: color.background,
                                        border: `1px solid ${color.border}`,
                                        borderRight: `4px solid ${color.border}`,
                                        borderRadius: '10px',
                                        padding: '6px 8px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        justifyContent: 'center',
                                        alignItems: 'center',
                                        textAlign: 'center',
                                        direction: 'rtl',
                                        gap: '3px',
                                        zIndex: 2
                                      }}
                                      aria-label={`${booking.client_name || 'عميل'}، ${booking.booking_time} إلى ${endTime}، ${srvTitle}`}
                                    >
                                      <div className="timeline-booking-time" style={{ color: '#0369a1', fontSize: '11px', fontWeight: 800, lineHeight: 1.2, direction: 'ltr' }}>
                                        {booking.booking_time} - {endTime} {checkedIn ? '✓' : ''}
                                      </div>
                                      <div style={{ color: '#0f172a', fontSize: '13.5px', fontWeight: 900, lineHeight: 1.2 }}>
                                        {booking.client_name || 'عميل'}
                                      </div>
                                      <div style={{ color: '#334155', fontSize: '11.5px', fontWeight: 700, lineHeight: 1.2 }}>
                                        {srvTitle}
                                      </div>
                                    </div>

                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
              {selectedTimelineBooking && (() => {
                const booking = selectedTimelineBooking;
                const service = services.find((item) => String(item.id) === String(booking.service_id));
                const bookingAddOns = Array.isArray(booking.add_ons) ? booking.add_ons : [];
                const intakeAnswers = booking.intake_answers && typeof booking.intake_answers === 'object'
                  ? Object.entries(booking.intake_answers).filter(([, answer]) => answer != null && answer !== '')
                  : [];
                const detailStatus = booking.checked_in_at ? '✓ حضر' : booking.status === 'confirmed' ? 'مؤكد' : booking.status === 'rejected' ? 'مرفوض' : 'معلق';
                return (
                  <div className="timeline-detail-backdrop" role="presentation" onClick={() => setSelectedTimelineBooking(null)}>
                    <section className="timeline-detail-panel" role="dialog" aria-modal="true" aria-label="تفاصيل الحجز" onClick={(event) => event.stopPropagation()}>
                      <button type="button" className="timeline-detail-close" onClick={() => setSelectedTimelineBooking(null)} aria-label="إغلاق">×</button>
                      <span className="timeline-booking-status">{detailStatus}</span>
                      <h3>{booking.client_name || 'عميل'}</h3>
                      <p>{booking.client_phone || 'لا يوجد رقم هاتف مسجل'}</p>
                      <p><strong>الخدمة:</strong> {service?.title || 'خدمة عامة'} · <strong>الموعد:</strong> {booking.booking_date}، {booking.booking_time}</p>
                      <p><strong>الأخصائي:</strong> {booking.staff_name || activeStaffList.find((member) => String(member.id) === String(booking.staff_id))?.name || 'غير محدد'}</p>
                      {booking.total_price != null && <p><strong>المبلغ:</strong> {booking.total_price} درهم</p>}
                      {booking.transaction_ref && <p><strong>مرجع العملية:</strong> {booking.transaction_ref}</p>}
                      {bookingAddOns.length > 0 && (
                        <div className="timeline-detail-section">
                          <h4>الإضافات</h4>
                          {bookingAddOns.map((addOn, index) => (
                            <p key={`${addOn?.id || addOn?.title || 'add-on'}-${index}`}>
                              {addOn?.title || addOn?.name || 'إضافة'}{addOn?.price != null ? ` · ${addOn.price} درهم` : ''}
                            </p>
                          ))}
                        </div>
                      )}
                      {intakeAnswers.length > 0 && (
                        <div className="timeline-detail-section">
                          <h4>إجابات العميل</h4>
                          {intakeAnswers.map(([question, answer]) => (
                            <p key={question}><strong>{question}:</strong> {typeof answer === 'object' ? JSON.stringify(answer) : String(answer)}</p>
                          ))}
                        </div>
                      )}
                      {booking.receipt_url && (
                        <div className="timeline-detail-section">
                          <h4>وصل الدفع</h4>
                          <button type="button" onClick={() => openReceiptSecure(booking.receipt_url)} style={{ ...secondaryBtn, padding: '7px 12px' }}>فتح الوصل</button>
                        </div>
                      )}
                      <div className="timeline-detail-actions">
                        <button type="button" onClick={() => openEditBookingModal(booking)} className="btn-modern-accent" style={{ padding: '8px 12px' }}>تعديل الموعد</button>
                        {booking.status === 'pending' && (
                          <>
                            <button type="button" disabled={updatingId === booking.id} onClick={() => { updateStatus(booking, 'confirmed'); setSelectedTimelineBooking(null); }} className="btn-modern-accent" style={{ padding: '8px 12px' }}>تأكيد الحجز</button>
                            <button type="button" disabled={updatingId === booking.id} onClick={() => { updateStatus(booking, 'rejected'); setSelectedTimelineBooking(null); }} style={{ ...secondaryBtn, color: '#b91c1c', borderColor: '#fecaca', padding: '8px 12px' }}>رفض</button>
                          </>
                        )}
                        {booking.status === 'confirmed' && !booking.checked_in_at && (
                          <button type="button" disabled={updatingId === booking.id} onClick={() => { handleQuickCheckIn(booking); setSelectedTimelineBooking(null); }} style={{ ...secondaryBtn, padding: '8px 12px' }}>تسجيل الحضور</button>
                        )}
                        {booking.client_phone && (
                          <a href={getQuickReminderUrl(booking)} target="_blank" rel="noreferrer" style={{ ...secondaryBtn, padding: '8px 12px', color: '#047857', borderColor: '#a7f3d0' }}>تذكير عبر واتساب</a>
                        )}
                      </div>
                    </section>
                  </div>
                );
              })()}
              {editingBooking && (
                <div className="timeline-detail-backdrop" role="presentation" onClick={() => !savingEdit && setEditingBooking(null)}>
                  <section className="timeline-detail-panel" role="dialog" aria-modal="true" aria-label="تعديل الموعد" onClick={(event) => event.stopPropagation()}>
                    <button type="button" className="timeline-detail-close" onClick={() => setEditingBooking(null)} aria-label="إغلاق" disabled={savingEdit}>×</button>
                    <h3 style={{ marginBottom: 16 }}>تعديل الموعد</h3>
                    <form onSubmit={handleSaveBookingEdit}>
                      <label style={{ display: 'grid', gap: 5, marginBottom: 12, color: 'var(--text)', fontSize: 13, fontWeight: 700 }}>
                        التاريخ
                        <input
                          type="date"
                          value={editDate}
                          onChange={(event) => setEditDate(event.target.value)}
                          required
                          style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', font: 'inherit' }}
                        />
                      </label>
                      <label style={{ display: 'grid', gap: 5, marginBottom: 12, color: 'var(--text)', fontSize: 13, fontWeight: 700 }}>
                        الوقت
                        <input
                          type="time"
                          value={editTime}
                          onChange={(event) => setEditTime(event.target.value)}
                          required
                          style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', font: 'inherit', direction: 'ltr' }}
                        />
                      </label>
                      <label style={{ display: 'grid', gap: 5, marginBottom: 12, color: 'var(--text)', fontSize: 13, fontWeight: 700 }}>
                        الخدمة
                        <select
                          value={editServiceId}
                          onChange={(event) => setEditServiceId(event.target.value)}
                          required={services.length > 0}
                          style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', font: 'inherit' }}
                        >
                          <option value="">اختر الخدمة</option>
                          {services.map((serviceOption) => (
                            <option key={serviceOption.id} value={serviceOption.id}>{serviceOption.title}</option>
                          ))}
                        </select>
                      </label>
                      <label style={{ display: 'grid', gap: 5, marginBottom: 16, color: 'var(--text)', fontSize: 13, fontWeight: 700 }}>
                        الأخصائي
                        <select
                          value={editStaffId}
                          onChange={(event) => setEditStaffId(event.target.value)}
                          style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 12, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', font: 'inherit' }}
                        >
                          <option value="">أي أخصائي</option>
                          {activeStaffList.filter((member) => member.is_active !== false).map((member) => (
                            <option key={member.id} value={member.id}>{member.name}</option>
                          ))}
                        </select>
                      </label>
                      <div style={{ display: 'flex', justifyContent: 'flex-start', gap: 8 }}>
                        <button type="submit" disabled={savingEdit} className="btn-modern-accent" style={{ padding: '9px 16px', borderRadius: 999 }}>
                          {savingEdit ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
                        </button>
                        <button type="button" disabled={savingEdit} onClick={() => setEditingBooking(null)} style={{ ...secondaryBtn, padding: '9px 16px' }}>إلغاء</button>
                      </div>
                    </form>
                  </section>
                </div>
              )}
              {/* زر إضافة حجز يدوي سريع */}
              <div style={{ marginBottom: 12 }}>
                <button
                  type="button"
                  onClick={() => setShowManualModal(!showManualModal)}
                  className={showManualModal ? 'btn-modern-secondary' : 'btn-modern-accent'}
                  style={{ padding: '8px 14px', borderRadius: 999, fontSize: 11.5 }}
                >
                  {showManualModal ? 'إغلاق نموذج الحجز اليدوي' : '+ حجز موعد يدوي (هاتفي / مباشر)'}
                </button>

                {showManualModal && (
                  <form onSubmit={handleAddManualBooking} style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 14, padding: 14, marginTop: 10 }}>
                    <strong style={{ display: 'block', fontSize: 13, color: '#312e81', marginBottom: 10 }}>
                      تسجيل موعد جديد مباشرة
                    </strong>
                    <input
                      type="text"
                      placeholder="اسم العميل"
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      style={{ ...inputStyle, background: '#ffffff' }}
                      required
                    />
                    <input
                      type="tel"
                      placeholder="رقم الهاتف (06XXXXXXXX)"
                      value={manualPhone}
                      onChange={(e) => setManualPhone(e.target.value)}
                      style={{ ...inputStyle, background: '#ffffff' }}
                      required
                    />
                    {services.length > 0 && (
                      <select
                        value={manualServiceId}
                        onChange={(e) => setManualServiceId(e.target.value)}
                        style={{ ...inputStyle, background: '#ffffff' }}
                      >
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>{s.title} ({s.total_price} درهم)</option>
                        ))}
                      </select>
                    )}
                    {activeStaffList.some((member) => member.is_active !== false) && (
                      <select
                        value={manualStaffId}
                        onChange={(event) => {
                          const member = activeStaffList.find((item) => String(item.id) === event.target.value);
                          setManualStaffId(event.target.value);
                          setManualStaffName(member?.name || '');
                        }}
                        style={{ ...inputStyle, background: '#ffffff' }}
                      >
                        <option value="">أي أخصائي</option>
                        {activeStaffList.filter((member) => member.is_active !== false).map((member) => (
                          <option key={member.id} value={member.id}>{member.name}</option>
                        ))}
                      </select>
                    )}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="date"
                        value={manualDate}
                        onChange={(e) => setManualDate(e.target.value)}
                        style={{ ...inputStyle, flex: 1, background: '#ffffff' }}
                        required
                      />
                      <input
                        type="time"
                        value={manualTime}
                        onChange={(e) => setManualTime(e.target.value)}
                        style={{ ...inputStyle, flex: 1, background: '#ffffff', direction: 'ltr' }}
                        required
                      />
                    </div>
                    <button type="submit" disabled={savingManual} className="btn-modern-primary" style={{ padding: '8px 14px', borderRadius: 999, fontSize: 11.5 }}>
                      {savingManual ? 'جاري التسجيل...' : 'تأكيد وحفظ الموعد'}
                    </button>
                  </form>
                )}
              </div>
              {/* أداة التحقق من التذاكر (مسح QR أو بحث) */}
              <div style={{ marginBottom: 14 }}>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showScanner;
                    setShowScanner(next);
                    if (!next) stopCamera();
                  }}
                  style={{
                    ...(showScanner ? secondaryBtn : primaryBtn),
                    padding: '8px 14px',
                    borderRadius: 999,
                    fontSize: 11.5
                  }}
                >
                  {showScanner ? 'إغلاق التحقق من التذاكر' : 'التحقق من تذكرة (مسح QR أو بحث)'}
                </button>
                {showScanner && (
                  <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 14, padding: 14, marginTop: 10 }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                      <input
                        type="text"
                        placeholder="رقم التذكرة (3RB-...) أو اسم العميل أو الهاتف"
                        value={ticketQuery}
                        onChange={(e) => setTicketQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && findBookingByText(ticketQuery)}
                        style={{ ...inputStyle, margin: 0, flex: 1, fontSize: 13, background: '#ffffff' }}
                      />
                      <button
                        type="button"
                        onClick={() => findBookingByText(ticketQuery)}
                        style={{ ...primaryBtn, padding: '0 14px' }}
                      >
                        بحث
                      </button>
                    </div>

                    {!scanningCamera ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={startCameraScan}
                          style={{ ...secondaryBtn, flex: 1, padding: 9 }}
                        >
                          فتح الكاميرا
                        </button>
                        <label
                          style={{ ...secondaryBtn, flex: 1, padding: 9, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          رفع صورة التذكرة
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleQrImageUpload}
                            style={{ display: 'none' }}
                          />
                        </label>
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center' }}>
                        <video ref={videoRef} style={{ width: '100%', maxHeight: 240, borderRadius: 10, background: '#000' }} playsInline muted />
                        <button
                          type="button"
                          onClick={stopCamera}
                          style={{ marginTop: 8, background: '#dc2626', color: '#fff', border: 'none', padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                        >
                          إيقاف الكاميرا
                        </button>
                      </div>
                    )}

                    {scanError && (
                      <div style={{ background: '#fef2f2', color: '#b91c1c', padding: 9, borderRadius: 8, fontSize: 12, fontWeight: 700, marginTop: 10, border: '1px solid #fecaca' }}>
                        {scanError}
                      </div>
                    )}

                    {scannedBooking && (
                      <div style={{ background: '#ffffff', border: '1.5px solid #4f46e5', borderRadius: 12, padding: 12, marginTop: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <button
                            type="button"
                            onClick={() => setSelectedClientPhone(scannedBooking.client_phone)}
                            style={{ background: 'none', border: 'none', padding: 0, fontSize: 15, fontWeight: 800, color: '#4f46e5', cursor: 'pointer', textDecoration: 'underline', fontFamily: 'inherit' }}
                          >
                            {scannedBooking.client_name}
                          </button>
                          <span style={{
                            padding: '3px 9px', borderRadius: 6, fontSize: 11, fontWeight: 700,
                            background: scannedBooking.status === 'confirmed' ? '#ecfdf5' : scannedBooking.status === 'rejected' ? '#fef2f2' : '#fffbeb',
                            color: scannedBooking.status === 'confirmed' ? '#065f46' : scannedBooking.status === 'rejected' ? '#991b1b' : '#92400e'
                          }}>
                            {scannedBooking.status === 'confirmed' ? 'مؤكد' : scannedBooking.status === 'rejected' ? 'مرفوض' : 'قيد المعالجة'}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: '#334155', fontWeight: 600 }}>
                          التاريخ: {scannedBooking.booking_date} | الساعة: {scannedBooking.booking_time}
                        </div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2, fontFamily: 'monospace' }}>
                          {scannedBooking.client_phone}
                        </div>
                        {scannedBooking.status !== 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => updateStatus(scannedBooking, 'confirmed')}
                            className="btn-modern-accent"
                            style={{ marginTop: 10, padding: '8px 14px', borderRadius: 999, fontSize: 11.5 }}
                          >
                            تأكيد الحجز
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              {scheduleView === 'list' && <>
              {/* التبويبات الأربعة: قيد المعالجة / مؤكد / مرفوض / الأرشيف */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5, marginBottom: 12, background: '#f1f5f9', padding: 4, borderRadius: 12, border: '1px solid #e2e8f0' }}>
                {[
                  { id: 'pending', label: `قيد المعالجة (${pendingList.length})` },
                  { id: 'confirmed', label: `مؤكد (${confirmedList.length})` },
                  { id: 'rejected', label: `مرفوض (${rejectedList.length})` },
                  { id: 'archive', label: `الأرشيف (${archivedBookings.length})` }
                ].map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setBookingFilter(flt.id)}
                    style={{
                      padding: '8px 4px',
                      borderRadius: 9,
                      border: 'none',
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      background: bookingFilter === flt.id ? '#ffffff' : 'transparent',
                      color: bookingFilter === flt.id ? '#4f46e5' : '#64748b',
                      boxShadow: bookingFilter === flt.id ? '0 2px 6px rgba(15,23,42,0.08)' : 'none'
                    }}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>

              {/* الفرع الداخلي للأرشيف (مؤكد / مرفوض) */}
              {bookingFilter === 'archive' && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 12, background: '#eef2ff', padding: 4, borderRadius: 10, border: '1px solid #c7d2fe' }}>
                  <button
                    type="button"
                    onClick={() => setArchiveSubFilter('confirmed')}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      background: archiveSubFilter === 'confirmed' ? '#4f46e5' : 'transparent',
                      color: archiveSubFilter === 'confirmed' ? '#ffffff' : '#312e81'
                    }}
                  >
                    مؤكد منتهي ({archiveConfirmedList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setArchiveSubFilter('rejected')}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      background: archiveSubFilter === 'rejected' ? '#4f46e5' : 'transparent',
                      color: archiveSubFilter === 'rejected' ? '#ffffff' : '#312e81'
                    }}
                  >
                    مرفوض / ملغى ({archiveRejectedList.length})
                  </button>
                </div>
              )}

              {displayedBookings.length === 0 && (
                <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13, padding: 28, background: '#f8fafc', borderRadius: 12, border: '1px solid #e2e8f0' }}>
                  لا توجد حجوزات في هذا القسم حالياً.
                </div>
              )}

              {displayedBookings.map((b) => {
                const service = services.find((item) => String(item.id) === String(b.service_id));
                const statusLabel = bookingFilter === 'archive' && b.status === 'confirmed'
                  ? 'مكتمل'
                  : b.status === 'confirmed'
                    ? 'مؤكد'
                    : b.status === 'rejected'
                      ? 'ملغى'
                      : 'قيد الانتظار';
                return (
                <div key={b.id} className="card-modern dashboard-booking-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedClientPhone(b.client_phone)}
                      style={{ background: 'none', border: 'none', padding: 0, fontSize: 15, fontWeight: 800, color: '#4f46e5', cursor: 'pointer', textDecoration: 'underline', fontFamily: 'inherit' }}
                    >
                      {b.client_name}
                    </button>

                    <span className={`dashboard-booking-card__badge dashboard-booking-card__badge--${b.status}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <div className="dashboard-booking-card__details">
                    <span><strong>الخدمة:</strong> {service?.title || 'خدمة عامة'}</span>
                    <span><strong>الأخصائي:</strong> {b.staff_name || 'غير محدد'}</span>
                    <span><strong>الموعد:</strong> {b.booking_date} · {b.booking_time}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2, fontFamily: 'monospace' }}>
                    {b.client_phone}
                  </div>
                  {(() => {
                    const plan = String(provider.plan_type || 'trial').toLowerCase();
                    const isExpired = provider.plan_expires_at ? new Date() > new Date(provider.plan_expires_at) : false;
                    const hasAiAccess = !isExpired && (plan === 'premium' || plan === 'trial');
                    const aiSummary = receiptReports[b.id] || b.ai_note;
                    const isAutoApproved = b.status === 'confirmed' && aiSummary && aiSummary.includes('✅');
                    const isRescheduleReq = aiSummary && aiSummary.includes('طلب تعديل موعد');

                    return (
                      <>
                        {b.receipt_url && (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                            <button
                              type="button"
                              onClick={() => openReceiptSecure(b.receipt_url)}
                              style={{ ...secondaryBtn, padding: '6px 10px', fontSize: 11 }}
                            >
                              عرض الوصل
                            </button>

                            {hasAiAccess && (
                              <button
                                type="button"
                                disabled={checkingReceiptId === b.id}
                                onClick={() => handleVerifyReceiptAI(b)}
                                style={{ ...secondaryBtn, padding: '6px 10px', fontSize: 11 }}
                              >
                                {checkingReceiptId === b.id ? 'جاري الفحص...' : 'إعادة فحص الوصل'}
                              </button>
                            )}
                          </div>
                        )}

                        {aiSummary && (
                          <div
                            style={{
                              marginTop: 10,
                              padding: '10px 12px',
                              borderRadius: 10,
                              fontSize: 12,
                              lineHeight: 1.6,
                              fontWeight: 600,
                              background: isRescheduleReq ? '#eef2ff' : isAutoApproved ? '#ecfdf5' : '#fef2f2',
                              border: isRescheduleReq ? '1px solid #c7d2fe' : isAutoApproved ? '1px solid #a7f3d0' : '1px solid #fecaca',
                              color: isRescheduleReq ? '#312e81' : isAutoApproved ? '#065f46' : '#991b1b'
                            }}
                          >
                            <div style={{ fontSize: 11, fontWeight: 800, marginBottom: 2 }}>
                              {isRescheduleReq ? 'طلب تعديل موعد من العميل:' : isAutoApproved ? 'تم التحقق والتأكيد تلقائياً:' : 'ملاحظة النظام / التدقيق:'}
                            </div>
                            <div>{aiSummary}</div>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <div className="dashboard-booking-card__actions">
                    <button
                      type="button"
                      onClick={() => openEditBookingModal(b)}
                      className="btn-modern-accent"
                      style={{ flex: '1 1 100%', padding: '9px 12px', borderRadius: 999, fontSize: 12 }}
                    >
                      تعديل الموعد
                    </button>
                    {b.status !== 'confirmed' && (
                      <button
                        type="button"
                        disabled={updatingId === b.id}
                        onClick={() => updateStatus(b, 'confirmed')}
                        className="btn-modern-accent"
                        style={{ flex: 1, padding: '8px 12px', fontSize: 12 }}
                      >
                        {updatingId === b.id ? 'جاري التنفيذ...' : 'قبول وتأكيد'}
                      </button>
                    )}

                    {b.status === 'confirmed' && (
                      <a
                        href={getWhatsAppUrl(b)}
                        target="_blank"
                        rel="noreferrer"
                        style={{ ...secondaryBtn, flex: 1, textAlign: 'center', textDecoration: 'none', padding: '8px 10px', fontSize: 12 }}
                      >
                        مراسلة عبر واتساب
                      </a>
                    )}

                    {isUpcomingBooking(b) && formatMoroccanPhone(b.client_phone) && (
                      <a
                        href={getQuickReminderUrl(b)}
                        target="_blank"
                        rel="noreferrer"
                        style={{ ...secondaryBtn, flex: 1, textAlign: 'center', textDecoration: 'none', padding: '8px 10px', fontSize: 12, color: '#047857', borderColor: '#a7f3d0' }}
                      >
                        تذكير مجاني عبر واتساب
                      </a>
                    )}

                    {b.status === 'confirmed' && bookingFilter !== 'archive' && (
                      <button
                        type="button"
                        disabled={updatingId === b.id}
                        onClick={() => handleSendReminder(b, false)}
                        style={{ ...secondaryBtn, padding: '8px 10px', fontSize: 12, color: b.reminder_sent ? '#94a3b8' : '#0f172a' }}
                      >
                        {b.reminder_sent ? 'تم التذكير' : 'تذكير'}
                      </button>
                    )}

                    {b.status !== 'rejected' && bookingFilter !== 'archive' && (
                      <button
                        type="button"
                        disabled={updatingId === b.id}
                        onClick={() => updateStatus(b, 'rejected')}
                        style={{ ...secondaryBtn, padding: '8px 10px', fontSize: 12, color: '#b91c1c', borderColor: '#fecaca' }}
                      >
                        رفض
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
              </>}
            </div>
          );
        })()}
        {activeSection === 'reports' && (() => {
          const rangeDays = analyticsRange === '7d' ? 7 : analyticsRange === '30d' ? 30 : null;
          const cutoffIso = (() => {
            if (!rangeDays) return null;
            const d = new Date();
            d.setDate(d.getDate() - rangeDays);
            return d.toISOString().split('T').at(0);
          })();

          const scopedBookings = cutoffIso
            ? bookings.filter((b) => (b.booking_date || '') >= cutoffIso)
            : bookings;

          const confirmedOnly = scopedBookings.filter((b) => b.status === 'confirmed');
          const pendingOnly = scopedBookings.filter((b) => b.status === 'pending');
          const rejectedOnly = scopedBookings.filter((b) => b.status === 'rejected');
          const validBookings = scopedBookings.filter((b) => b.status !== 'rejected');

          const serviceLookup = {};
          (services || []).forEach((s) => {
            serviceLookup[String(s.id)] = {
              title: s.title,
              totalPrice: Number(s.total_price || s.price || 0),
              deposit: Number(s.deposit_amount || 0),
              count: 0,
              revenue: 0
            };
          });

          let totalExpectedRevenue = 0;
          let totalCollectedDeposits = 0;

          confirmedOnly.forEach((b) => {
            const srv = serviceLookup[String(b.service_id)];
            if (srv) {
              totalExpectedRevenue += srv.totalPrice;
              totalCollectedDeposits += srv.deposit;
            }
          });

          validBookings.forEach((b) => {
            const srv = serviceLookup[String(b.service_id)];
            if (srv) {
              srv.count += 1;
              if (b.status === 'confirmed') srv.revenue += srv.totalPrice;
            }
          });

          const rankedServices = Object.values(serviceLookup).sort((a, b) => b.count - a.count);
          const maxServiceCount = Math.max(1, ...rankedServices.map((s) => s.count));

          const clientMap = {};
          validBookings.forEach((b) => {
            const key = String(b.client_phone || b.client_name || '').replace(/\D/g, '') || String(b.client_name || '').trim();
            if (!key) return;
            if (!clientMap[key]) {
              clientMap[key] = { name: b.client_name, phone: b.client_phone, count: 0, spent: 0 };
            }
            clientMap[key].count += 1;
            const srv = serviceLookup[String(b.service_id)];
            if (srv && b.status === 'confirmed') {
              clientMap[key].spent += srv.totalPrice;
            }
          });

          const allUniqueClients = Object.values(clientMap);
          const returningClientsCount = allUniqueClients.filter((c) => c.count > 1).length;
          const retentionRate = allUniqueClients.length > 0
            ? Math.round((returningClientsCount / allUniqueClients.length) * 100)
            : 0;

          const confirmRate = scopedBookings.length > 0
            ? Math.round((confirmedOnly.length / scopedBookings.length) * 100)
            : 0;

          const hourCounts = {};
          validBookings.forEach((b) => {
            const hr = String(b.booking_time || '').split(':').at(0);
            if (hr) hourCounts[hr] = (hourCounts[hr] || 0) + 1;
          });
          const peakHourEntry = Object.entries(hourCounts).sort((a, b) => b.at(1) - a.at(1)).at(0);
          const peakHourLabel = peakHourEntry ? `${peakHourEntry.at(0)}:00` : '--:--';

          const last14Days = Array.from({ length: 14 }, (_, idx) => {
            const d = new Date();
            d.setDate(d.getDate() - (13 - idx));
            const iso = d.toISOString().split('T').at(0);
            const label = `${d.getDate()}/${d.getMonth() + 1}`;
            const count = validBookings.filter((b) => b.booking_date === iso).length;
            return { iso, label, count };
          });
          const maxTrendCount = Math.max(1, ...last14Days.map((d) => d.count));

          const svgW = 340;
          const svgH = 110;
          const padX = 14;
          const padY = 16;
          const points = last14Days.map((item, i) => {
            const x = padX + (i * (svgW - padX * 2)) / (last14Days.length - 1);
            const y = svgH - padY - ((item.count / maxTrendCount) * (svgH - padY * 2));
            return { x, y, ...item };
          });
          const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
          const areaPath = `${linePath} L ${points.at(-1).x.toFixed(1)} ${svgH - 6} L ${points.at(0).x.toFixed(1)} ${svgH - 6} Z`;

          const totalAll = Math.max(1, scopedBookings.length);
          const confPct = Math.round((confirmedOnly.length / totalAll) * 100);
          const pendPct = Math.round((pendingOnly.length / totalAll) * 100);
          const rejPct = Math.max(0, 100 - confPct - pendPct);
          return (
            <div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 12, background: '#f1f5f9', padding: 4, borderRadius: 12, border: '1px solid #e2e8f0' }}>
                {[
                  { id: '7d', label: 'آخر 7 أيام' },
                  { id: '30d', label: 'آخر 30 يوماً' },
                  { id: 'all', label: 'جميع الأوقات' }
                ].map((rng) => (
                  <button
                    key={rng.id}
                    type="button"
                    onClick={() => setAnalyticsRange(rng.id)}
                    style={{
                      flex: 1,
                      padding: '7px 6px',
                      borderRadius: 9,
                      border: 'none',
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      background: analyticsRange === rng.id ? '#ffffff' : 'transparent',
                      color: analyticsRange === rng.id ? '#4f46e5' : '#64748b',
                      boxShadow: analyticsRange === rng.id ? '0 2px 6px rgba(15,23,42,0.08)' : 'none'
                    }}
                  >
                    {rng.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 14 }}>
                <div className="card-modern" style={{ padding: 13, background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)', color: '#ffffff' }}>
                  <div style={{ fontSize: 11, color: '#c7d2fe', fontWeight: 700 }}>العائد المتوقع (المؤكد)</div>
                  <div style={{ fontSize: 20, fontWeight: 900, marginTop: 4 }}>{totalExpectedRevenue} <span style={{ fontSize: 12 }}>درهم</span></div>
                  <div style={{ fontSize: 10.5, color: '#a5b4fc', marginTop: 2 }}>العربون المحصّل: {totalCollectedDeposits} درهم</div>
                </div>

                <div className="card-modern" style={{ padding: 13, background: '#ecfdf5', border: '1px solid #a7f3d0' }}>
                  <div style={{ fontSize: 11, color: '#065f46', fontWeight: 700 }}>معدل التأكيد والالتزام</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#059669', marginTop: 4 }}>{confirmRate}%</div>
                  <div style={{ fontSize: 10.5, color: '#047857', marginTop: 2 }}>ساعة الذروة: <span style={{ fontFamily: 'monospace' }}>{peakHourLabel}</span></div>
                </div>

                <div className="card-modern" style={{ padding: 13, background: '#f8faff' }}>
                  <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>قاعدة العملاء الفريدين</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#0f172a', marginTop: 4 }}>{allUniqueClients.length} <span style={{ fontSize: 12 }}>عميل</span></div>
                  <div style={{ fontSize: 10.5, color: '#4f46e5', marginTop: 2 }}>زبائن متكررون: {returningClientsCount}</div>
                </div>

                <div className="card-modern" style={{ padding: 13, background: '#f8faff' }}>
                  <div style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>نسبة الاحتفاظ بالعملاء</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: '#4f46e5', marginTop: 4 }}>{retentionRate}%</div>
                  <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>إجمالي الحجوزات: {scopedBookings.length}</div>
                </div>
              </div>

              <div className="card-modern" style={{ padding: 15, marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 13.5, color: '#312e81' }}>منحنى تطور الحجوزات (آخر 14 يوماً)</strong>
                  <span style={{ fontSize: 11, color: '#4f46e5', background: '#eef2ff', padding: '2px 8px', borderRadius: 999, fontWeight: 800 }}>
                    نشاط يومي
                  </span>
                </div>

                <svg viewBox={`0 0 ${svgW} ${svgH}`} style={{ width: '100%', height: 125, overflow: 'visible' }}>
                  <defs>
                    <linearGradient id="arboonAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4f46e5" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  <path d={areaPath} fill="url(#arboonAreaGrad)" />
                  <path d={linePath} fill="none" stroke="#4f46e5" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                  {points.map((pt, idx) => (
                    <g key={idx}>
                      <circle cx={pt.x} cy={pt.y} r={pt.count > 0 ? 3.8 : 2.2} fill={pt.count > 0 ? '#10b981' : '#94a3b8'} stroke="#ffffff" strokeWidth="1.5" />
                      {pt.count > 0 && (
                        <text x={pt.x} y={pt.y - 7} textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#312e81">
                          {pt.count}
                        </text>
                      )}
                    </g>
                  ))}
                </svg>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#64748b', fontWeight: 700, marginTop: 2, direction: 'ltr' }}>
                  <span>{last14Days.at(0)?.label}</span>
                  <span>{last14Days.at(4)?.label}</span>
                  <span>{last14Days.at(9)?.label}</span>
                  <span>{last14Days.at(-1)?.label}</span>
                </div>
              </div>
              <div className="card-modern" style={{ padding: 15, marginBottom: 14 }}>
                <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 12 }}>
                  توزيع حالات المواعيد
                </strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div
                    style={{
                      width: 92,
                      height: 92,
                      borderRadius: '50%',
                      background: scopedBookings.length === 0
                        ? '#e2e8f0'
                        : `conic-gradient(#10b981 0% ${confPct}%, #f59e0b ${confPct}% ${confPct + pendPct}%, #ef4444 ${confPct + pendPct}% 100%)`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#ffffff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: 14, fontWeight: 900, color: '#0f172a' }}>{scopedBookings.length}</span>
                      <span style={{ fontSize: 9.5, color: '#64748b', fontWeight: 700 }}>إجمالي</span>
                    </div>
                  </div>

                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#065f46' }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: '#10b981' }} /> مؤكدة
                      </span>
                      <strong>{confirmedOnly.length} ({confPct}%)</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#92400e' }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: '#f59e0b' }} /> قيد المعالجة
                      </span>
                      <strong>{pendingOnly.length} ({pendPct}%)</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#991b1b' }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: '#ef4444' }} /> مرفوضة / ملغاة
                      </span>
                      <strong>{rejectedOnly.length} ({rejPct}%)</strong>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card-modern" style={{ padding: 15, marginBottom: 14 }}>
                <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 12 }}>
                  الخدمات الأكثر طلباً وعوائدها
                </strong>

                {rankedServices.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: '#64748b', textAlign: 'center', padding: 10 }}>
                    لا توجد خدمات مسجلة لتحليلها بعد.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    {rankedServices.map((srv, idx) => {
                      const pct = Math.round((srv.count / maxServiceCount) * 100);
                      return (
                        <div key={idx}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                            <strong style={{ color: '#0f172a' }}>{srv.title}</strong>
                            <span style={{ color: '#4f46e5', fontWeight: 800 }}>
                              {srv.count} حجز • <span style={{ color: '#059669' }}>{srv.revenue} درهم</span>
                            </span>
                          </div>
                          <div style={{ width: '100%', height: 8, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${srv.count === 0 ? 4 : pct}%`,
                                height: '100%',
                                borderRadius: 999,
                                background: idx === 0
                                  ? 'linear-gradient(90deg, #10b981 0%, #059669 100%)'
                                  : 'linear-gradient(90deg, #6366f1 0%, #4f46e5 100%)',
                                transition: 'width 0.4s ease'
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {(() => {
                const dayNames = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
                const dayStats = dayNames.map((name, idx) => ({ name, count: 0, idx }));
                validBookings.forEach((b) => {
                  if (!b.booking_date) return;
                  const dObj = new Date(b.booking_date + 'T12:00:00');
                  if (!isNaN(dObj.getTime())) {
                    dayStats[dObj.getDay()].count += 1;
                  }
                });
                const maxDayCount = Math.max(1, ...dayStats.map((d) => d.count));

                return (
                  <div className="card-modern" style={{ padding: 15, marginBottom: 14 }}>
                    <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 12 }}>
                      توزيع الإقبال حسب أيام الأسبوع
                    </strong>
                    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, height: 115, paddingTop: 14, borderBottom: '1px solid #e2e8f0' }}>
                      {dayStats.map((d) => {
                        const barHeightPct = d.count === 0 ? 6 : Math.max(16, Math.round((d.count / maxDayCount) * 100));
                        const isTopDay = d.count > 0 && d.count === maxDayCount;
                        return (
                          <div key={d.idx} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: isTopDay ? '#059669' : '#4f46e5', marginBottom: 3 }}>
                              {d.count}
                            </span>
                            <div
                              style={{
                                width: '68%',
                                height: `${barHeightPct}%`,
                                borderRadius: '7px 7px 0 0',
                                background: d.count === 0
                                  ? '#e2e8f0'
                                  : isTopDay
                                    ? 'linear-gradient(180deg, #10b981 0%, #059669 100%)'
                                    : 'linear-gradient(180deg, #6366f1 0%, #4f46e5 100%)'
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginTop: 6 }}>
                      {dayStats.map((d) => (
                        <div key={d.idx} style={{ flex: 1, textAlign: 'center', fontSize: 10, fontWeight: 700, color: '#475569' }}>
                          {d.name}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="card-modern" style={{ padding: 15 }}>
                <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 10 }}>
                  أفضل العملاء وفاءً وإنفاقاً
                </strong>

                {allUniqueClients.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: '#64748b', textAlign: 'center', padding: 14 }}>
                    ستظهر بيانات العملاء هنا بمجرد استقبال الحجوزات.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {allUniqueClients
                      .sort((a, b) => b.count - a.count || b.spent - a.spent)
                      .slice(0, 5)
                      .map((cl, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '9px 12px',
                            background: '#f8faff',
                            borderRadius: 10,
                            border: '1px solid #e0e7ff'
                          }}
                        >
                          <div>
                            <button
                              type="button"
                              onClick={() => setSelectedClientPhone(cl.phone)}
                              style={{ background: 'none', border: 'none', padding: 0, fontSize: 13, fontWeight: 800, color: '#4f46e5', cursor: 'pointer', textDecoration: 'underline', fontFamily: 'inherit' }}
                            >
                              {cl.name}
                            </button>
                            <div style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace' }}>{cl.phone}</div>
                          </div>
                          <div style={{ textAlign: 'left' }}>
                            <span style={{ display: 'inline-block', background: '#eef2ff', color: '#312e81', border: '1px solid #c7d2fe', padding: '3px 9px', borderRadius: 999, fontSize: 11, fontWeight: 800 }}>
                              {cl.count} حجز
                            </span>
                            {cl.spent > 0 && (
                              <div style={{ fontSize: 10.5, color: '#059669', fontWeight: 800, marginTop: 2 }}>
                                {cl.spent} درهم
                              </div>
                            )}
                          </div>

                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {activeSection === 'services' && (
          <div>
            <div style={sectionCard}>
              <strong style={{ display: 'block', marginBottom: 4, fontSize: 13, color: '#312e81' }}>
                اقتراح خدمات بالذكاء الاصطناعي
              </strong>
              <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 10px' }}>
                أدخل مجال نشاطك لاقتراح قائمة خدمات وأسعار مناسبة:
              </p>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  placeholder="مثال: عيادة، مكتب استشارات، مركز خدمات..."
                  style={{ ...inputStyle, margin: 0, flex: 2, background: '#ffffff' }}
                  value={serviceCategory}
                  onChange={(e) => setServiceCategory(e.target.value)}
                />
                <button
                  type="button"
                  disabled={suggestingServices}
                  onClick={handleSuggestServicesAI}
                  style={{ ...primaryBtn, flex: 1, padding: '0 10px', fontSize: 12, whiteSpace: 'nowrap' }}
                >
                  {suggestingServices ? 'جاري...' : 'اقتراح'}
                </button>
              </div>
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #c7d2fe' }}>
                <label
                  className="btn-modern-secondary"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    width: '100%',
                    padding: '10px 12px',
                    fontSize: 12.5,
                    color: '#4f46e5',
                    borderColor: 'var(--border)',
                    background: 'var(--surface)',
                    boxSizing: 'border-box',
                    cursor: scanningMenuImg ? 'wait' : 'pointer'
                  }}
                >
                  <span>{scanningMenuImg ? 'جاري قراءة الخدمات من الصورة بالذكاء الاصطناعي...' : 'استيراد الخدمات من صورة قائمة الأسعار'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={scanningMenuImg}
                    onChange={handleScanMenuImageAI}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>

              {suggestedServices.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  {suggestedServices.map((srv, idx) => (
                    <div key={idx} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: 10, marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ fontSize: 12 }}>
                        <strong style={{ display: 'block', color: '#0f172a', fontSize: 13 }}>{srv.title}</strong>
                        <span style={{ color: '#64748b' }}>
                          الثمن: {srv.total_price} درهم | العربون: <strong style={{ color: '#059669' }}>{srv.deposit_amount} درهم</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={addingSuggestedIdx === idx}
                        onClick={() => handleAddSuggestedService(srv, idx)}
                        className="btn-modern-accent"
                        style={{ padding: '6px 10px', fontSize: 11, whiteSpace: 'nowrap' }}
                      >
                        {addingSuggestedIdx === idx ? 'جاري...' : 'إضافة'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={handleAddService} style={sectionCard}>
              <strong style={{ display: 'block', marginBottom: 10, fontSize: 13, color: '#312e81' }}>إضافة خدمة جديدة</strong>
              <input type="text" placeholder="اسم الخدمة" style={{ ...inputStyle, background: '#ffffff' }} value={title} onChange={(e) => setTitle(e.target.value)} required />
              <div style={{ display: 'flex', gap: 8 }}>
                <input type="number" placeholder="الثمن الإجمالي (درهم)" style={{ ...inputStyle, background: '#ffffff' }} value={price} onChange={(e) => setPrice(e.target.value)} required />
                <input type="number" placeholder="مبلغ العربون (درهم)" style={{ ...inputStyle, background: '#ffffff' }} value={deposit} onChange={(e) => setDeposit(e.target.value)} required />
              </div>
              <button type="submit" disabled={saving} className="btn-modern-accent" style={{ padding: '8px 14px', borderRadius: 999, fontSize: 11.5 }}>
                {saving ? 'جاري الحفظ...' : 'حفظ الخدمة'}
              </button>
            </form>

            {services.map((s) => (
              <div key={s.id} className="card-modern" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, marginBottom: 8 }}>
                <div>
                  <strong style={{ display: 'block', fontSize: 14, color: '#0f172a' }}>{s.title}</strong>
                  <small style={{ color: '#64748b', fontSize: 12 }}>الثمن: {s.total_price} درهم | العربون: <strong style={{ color: '#059669' }}>{s.deposit_amount} درهم</strong></small>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteService(s.id)}
                  style={{ ...secondaryBtn, padding: '6px 10px', fontSize: 11, color: '#b91c1c', borderColor: '#fecaca' }}
                >
                  حذف
                </button>
              </div>
            ))}
            <form onSubmit={handleSaveSettings}>
              <div style={sectionCard}>
                <strong style={{ display: 'block', marginBottom: 10, fontSize: 13.5, color: '#312e81' }}>
                  خصومات الساعات الهادئة
                </strong>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>نسبة الخصم</label>
                <select style={{ ...inputStyle, background: '#ffffff' }} value={happyHourDiscount} onChange={(event) => setHappyHourDiscount(Number(event.target.value))}>
                  {[0, 5, 10, 15, 20, 25, 30, 50].map((discount) => <option key={discount} value={discount}>{discount ? `${discount}% خصم` : 'غير مفعّل'}</option>)}
                </select>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>الساعات (مثال: 10:00, 14:30)</label>
                <input type="text" dir="ltr" placeholder="10:00, 14:30" style={{ ...inputStyle, background: '#ffffff', textAlign: 'left' }} value={happyHourSlots} onChange={(event) => setHappyHourSlots(event.target.value)} />
              </div>
              <div style={sectionCard}>
                <strong style={{ display: 'block', marginBottom: 10, fontSize: 13.5, color: '#312e81' }}>
                  الإضافات الاختيارية
                </strong>
                {addOns.map((addOn, index) => (
                  <div key={addOn.id || index} className="dashboard-addon-editor">
                    <input
                      type="text"
                      aria-label={`اسم الإضافة ${index + 1}`}
                      value={addOn.name || ''}
                      onChange={(event) => setAddOns((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))}
                      style={{ ...inputStyle, margin: '6px 0', background: '#ffffff' }}
                    />
                    <input
                      type="number"
                      min="0"
                      aria-label={`سعر الإضافة ${index + 1}`}
                      value={addOn.price ?? 0}
                      onChange={(event) => setAddOns((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, price: Number(event.target.value) || 0 } : item))}
                      style={{ ...inputStyle, margin: '6px 0', background: '#ffffff' }}
                    />
                    <select
                      aria-label={`الخدمة المرتبطة بالإضافة ${index + 1}`}
                      value={addOn.service_id || ''}
                      onChange={(event) => setAddOns((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, service_id: event.target.value || null } : item))}
                      style={{ ...inputStyle, margin: '6px 0', background: '#ffffff' }}
                    >
                      <option value="">متاح لكل الخدمات</option>
                      {services.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}
                    </select>
                    <button type="button" className="btn-modern-secondary" onClick={() => setAddOns((current) => current.filter((_, itemIndex) => itemIndex !== index))}>
                      حذف الإضافة
                    </button>
                  </div>
                ))}
                <div className="dashboard-addon-editor">
                  <input type="text" placeholder="اسم الإضافة" style={{ ...inputStyle, margin: '6px 0', background: '#ffffff' }} value={newAddOnName} onChange={(event) => setNewAddOnName(event.target.value)} />
                  <input type="number" min="0" placeholder="السعر" style={{ ...inputStyle, margin: '6px 0', background: '#ffffff' }} value={newAddOnPrice} onChange={(event) => setNewAddOnPrice(event.target.value)} />
                  <select value={newAddOnService} onChange={(event) => setNewAddOnService(event.target.value)} style={{ ...inputStyle, margin: '6px 0', background: '#ffffff' }}>
                    <option value="">متاح لكل الخدمات</option>
                    {services.map((service) => <option key={service.id} value={service.id}>مرتبط بـ: {service.title}</option>)}
                  </select>
                  <button type="button" className="btn-modern-secondary" onClick={() => {
                    if (!newAddOnName.trim() || Number(newAddOnPrice) < 0 || newAddOnPrice === '') return;
                    setAddOns((current) => [...current, { id: (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${current.length}`), name: newAddOnName.trim(), price: Number(newAddOnPrice), service_id: newAddOnService || null }]);
                    setNewAddOnName('');
                    setNewAddOnPrice('');
                    setNewAddOnService('');
                  }}>
                    إضافة
                  </button>
                </div>
              </div>
              <button type="submit" disabled={savingSettings} className="btn-modern-accent" style={{ padding: '8px 14px', fontSize: 11.5 }}>
                {savingSettings ? 'جاري الحفظ...' : 'حفظ الخدمات والإضافات'}
              </button>
            </form>
          </div>
        )}
        {activeSection === 'settings' && (
          <>
            <HolidaysSection provider={provider} onRefresh={onRefresh} />
            <form onSubmit={handleSaveSettings}>
              <div style={sectionCard}>
                <strong style={{ display: 'block', marginBottom: 10, fontSize: 13.5, color: '#312e81' }}>
                  هوية المشروع والموقع الجغرافي
                </strong>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12, background: 'var(--surface)', padding: 10, borderRadius: 12, border: '1px solid var(--border)' }}>
                  {logoUrl ? (
                    <img src={logoUrl} alt="Logo" style={{ width: 52, height: 52, borderRadius: '50%', objectFit: 'cover', border: '2px solid #4f46e5' }} />
                  ) : (
                    <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800 }}>
                      {String(bizName || 'ع').charAt(0)}
                    </div>
                  )}
                  <div style={{ flex: 1 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4, color: '#334155' }}>
                      {uploadingLogo ? 'جاري رفع الشعار...' : 'شعار المشروع'}
                    </label>
                    <label className="upload-dropzone" htmlFor="dashboard-logo-upload">
                      <span className="upload-dropzone__icon" aria-hidden="true">{uploadingLogo ? '…' : '↑'}</span>
                      <span className="upload-dropzone__copy">
                        <strong>{uploadingLogo ? 'جاري رفع الشعار...' : 'اختيار شعار جديد'}</strong>
                        <span>PNG أو JPG أو WEBP</span>
                      </span>
                      <input
                        id="dashboard-logo-upload"
                        className="upload-dropzone__input"
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        disabled={uploadingLogo}
                      />
                    </label>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>رابط الموقع على خرائط جوجل</label>
                  <button
                    type="button"
                    onClick={handleGenerateGpsLink}
                    disabled={locating}
                    className="btn-modern-accent"
                    style={{ padding: '4px 10px', fontSize: 11, borderRadius: 8 }}
                  >
                    {locating ? 'جاري التحديد...' : 'تحديد تلقائي (GPS)'}
                  </button>
                </div>
                <input
                  type="text"
                  placeholder={buildMapsQueryUrl('31.63', '-8.00')}
                  style={{ ...inputStyle, background: '#ffffff', direction: 'ltr', textAlign: 'left' }}
                  value={googleMapsUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    const match = val.match(/https?:\/\/[^\s]+/);
                    setGoogleMapsUrl(match ? match.at(0) : val);
                  }}
                />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>نبذة تعريفية عن مشروعك</label>
                  <button
                    type="button"
                    onClick={handleImproveBioAI}
                    disabled={improvingBio}
                    style={{ ...secondaryBtn, padding: '4px 10px', fontSize: 11, color: '#4f46e5', borderColor: '#c7d2fe' }}
                  >
                    {improvingBio ? 'جاري الصياغة...' : 'تحسين الصياغة'}
                  </button>
                </div>
                <textarea
                  rows="3"
                  placeholder="اكتب وصف منشأتك وخدماتها وموقعها..."
                  style={{ ...inputStyle, background: '#ffffff', resize: 'vertical' }}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />

                <div style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                      معرض أعمال المشروع (حتى 4 صور)
                    </label>
                    <span style={{ fontSize: 11, color: '#4f46e5', fontWeight: 700 }}>
                      {portfolioUrls.length} / 4
                    </span>
                  </div>

                  {portfolioUrls.length < 4 && (
                    <label className="upload-dropzone" htmlFor="dashboard-portfolio-upload" style={{ marginBottom: 8 }}>
                      <span className="upload-dropzone__icon" aria-hidden="true">{uploadingPortfolio ? '…' : '+'}</span>
                      <span className="upload-dropzone__copy">
                        <strong>{uploadingPortfolio ? 'جاري رفع الصورة...' : 'إضافة صورة إلى المعرض'}</strong>
                        <span>يمكنك إضافة حتى 4 صور</span>
                      </span>
                      <input
                        id="dashboard-portfolio-upload"
                        className="upload-dropzone__input"
                        type="file"
                        accept="image/*"
                        onChange={handlePortfolioUpload}
                        disabled={uploadingPortfolio}
                      />
                    </label>
                  )}

                  {uploadingPortfolio && (
                    <div style={{ fontSize: 12, color: '#4f46e5', fontWeight: 700, marginBottom: 8 }}>
                      جاري رفع الصورة...
                    </div>
                  )}

                  {portfolioUrls.length > 0 && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                      {portfolioUrls.map((imgUrl, idx) => (
                        <div key={idx} style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid #cbd5e1', aspectRatio: '1 / 1' }}>
                          <img src={imgUrl} alt={`Work ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <button
                            type="button"
                            onClick={() => removePortfolioImage(idx)}
                            style={{ position: 'absolute', top: 3, right: 3, background: 'rgba(220,38,38,0.9)', color: '#fff', border: 'none', borderRadius: '50%', width: 20, height: 20, fontSize: 11, fontWeight: 800, cursor: 'pointer', lineHeight: '20px', padding: 0 }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div ref={bankDetailsRef} style={{ ...sectionCard, scrollMarginTop: 16 }}>
                <strong style={{ display: 'block', marginBottom: 10, fontSize: 13.5, color: '#312e81' }}>الحسابات البنكية وطرق الدفع</strong>
                {paymentMethods.map((pm, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface)', padding: '9px 12px', borderRadius: 10, border: '1px solid var(--border)', marginBottom: 8 }}>
                    <div style={{ fontSize: 13 }}>
                      <strong>{pm.bank}</strong>: <span style={{ direction: 'ltr', display: 'inline-block', fontFamily: 'monospace' }}>{pm.account}</span>
                    </div>
                    <button type="button" onClick={() => removePaymentMethod(idx)} style={{ ...secondaryBtn, padding: '4px 10px', fontSize: 11, color: '#b91c1c', borderColor: '#fecaca' }}>
                      حذف
                    </button>
                  </div>
                ))}

                <select style={{ ...inputStyle, background: '#ffffff' }} value={newBank} onChange={(e) => setNewBank(e.target.value)}>
                  <option value="CIH Bank">CIH Bank</option>
                  <option value="التجاري وفا بنك">التجاري وفا بنك</option>
                  <option value="البنك الشعبي">البنك الشعبي</option>
                  <option value="Bank of Africa (BMCE)">Bank of Africa (BMCE)</option>
                  <option value="البريد بنك">البريد بنك</option>
                  <option value="CashPlus / Wafacash">كاش بلوس / وفاكاش</option>
                  <option value="Orange Money / inwi money">أورنج موني / إنوي موني</option>
                </select>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="text" placeholder="رقم RIB أو رقم الهاتف" style={{ ...inputStyle, margin: 0, flex: 2, background: '#ffffff' }} value={newAccount} onChange={(e) => setNewAccount(e.target.value)} />
                  <button type="button" onClick={addPaymentMethod} style={{ ...primaryBtn, flex: 1 }}>
                    إضافة
                  </button>
                </div>
              </div>

              <div style={sectionCard}>
                <strong style={{ display: 'block', marginBottom: 6, fontSize: 15, color: '#312e81' }}>
                  أسئلة الحجز
                </strong>
                <p style={{ margin: '0 0 12px', fontSize: 11.5, color: '#64748b', lineHeight: 1.6 }}>
                  أضف أسئلة اختيارية تظهر للعملاء قبل تأكيد موعدهم.
                </p>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>سؤال اختياري قبل الموعد (الأول)</label>
                <input type="text" maxLength={140} placeholder="مثال: ما سبب الزيارة؟" style={{ ...inputStyle, background: '#ffffff' }} value={intakeQuestion} onChange={(event) => setIntakeQuestion(event.target.value)} />
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>سؤال اختياري إضافي</label>
                <input type="text" maxLength={140} placeholder="مثال: هل لديك ملاحظات خاصة؟" style={{ ...inputStyle, background: '#ffffff' }} value={intakeQuestion2} onChange={(event) => setIntakeQuestion2(event.target.value)} />

              </div>
              <div style={sectionCard}>
                <strong style={{ display: 'block', marginBottom: 10, fontSize: 13.5, color: '#312e81' }}>بيانات الحساب والمدينة</strong>
                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>اسم المشروع</label>
                <input type="text" style={{ ...inputStyle, background: '#ffffff' }} value={bizName} onChange={(e) => setBizName(e.target.value)} required />

                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>المدينة</label>
                <input
                  type="text"
                  list="arboon-dashboard-cities"
                  placeholder="اختر أو اكتب اسم مدينتك (مثال: مراكش، الدار البيضاء...)"
                  style={{ ...inputStyle, background: '#ffffff' }}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                />
                <datalist id="arboon-dashboard-cities">
                  <option value="الدار البيضاء" />
                  <option value="الرباط" />
                  <option value="مراكش" />
                  <option value="طنجة" />
                  <option value="فاس" />
                  <option value="أكادير" />
                  <option value="مكناس" />
                  <option value="وجدة" />
                  <option value="القنيطرة" />
                  <option value="تطوان" />
                  <option value="سلا" />
                  <option value="المحمدية" />
                  <option value="الجديدة" />
                  <option value="بني ملال" />
                  <option value="الناظور" />
                  <option value="العيون" />
                  <option value="خريبكة" />
                  <option value="آسفي" />
                  <option value="تازة" />
                  <option value="الحسيمة" />
                </datalist>

                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>اسم المسؤول</label>
                <input type="text" style={{ ...inputStyle, background: '#ffffff' }} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />

                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>رقم الهاتف</label>
                <input type="tel" style={{ ...inputStyle, background: '#ffffff' }} value={phone} onChange={(e) => setPhone(e.target.value)} required />

                <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>البريد الإلكتروني للتواصل</label>
                <input type="email" style={{ ...inputStyle, background: '#ffffff' }} value={email} onChange={(e) => setEmail(e.target.value)} />

              </div>

              <button type="submit" disabled={savingSettings} className="btn-modern-accent" style={{ padding: '8px 14px', borderRadius: 999, fontSize: 11.5 }}>
                {savingSettings ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
              </button>
            </form>
          </>
        )}
        </main>
      </div>

      <StaffDrawer
        isOpen={isStaffDrawerOpen}
        onClose={() => setIsStaffDrawerOpen(false)}
        projectId={provider.id}
        projectSlug={provider.slug}
        onStaffUpdated={(updated) => {
          setActiveStaffList(updated);
          setStaffLoadError('');
        }}
      />
    </div>
  );
}
