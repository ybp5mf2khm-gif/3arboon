import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from './supabaseClient';
import { generateQrDataUrl } from './qrGenerator';

export default function BookingPage({ provider = {}, services = [], reviews = [], onSuccess, onSelectClient }) {
  const defaultHours = (Array.isArray(provider.working_hours) && provider.working_hours.length > 0)
    ? provider.working_hours
    : ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30'];

  const sortedWorkHours = [...defaultHours].sort();
  const workRangeStart = sortedWorkHours.at(0) || '09:00';
  const workRangeEnd = sortedWorkHours.at(-1) || '18:00';

  const startHourNum = Number(workRangeStart.split(':').at(0)) || 9;
  const endHourNum = Number(workRangeEnd.split(':').at(0)) || 18;
  const hourOptions = Array.from(
    { length: Math.max(1, endHourNum - startHourNum + 1) },
    (_, i) => String(startHourNum + i).padStart(2, '0')
  );
  const minuteOptions = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

  const paymentList = (Array.isArray(provider.payment_methods) && provider.payment_methods.length > 0)
    ? provider.payment_methods
    : (provider.rib ? [{ bank: provider.bank_name || 'CIH Bank', account: provider.rib }] : []);
  const bookingParams = new URLSearchParams(window.location.search);
  const isRebook = bookingParams.get('rebook') === '1';
  const rebookServiceId = bookingParams.get('service');
  const [serviceId, setServiceId] = useState(services && services.length > 0 ? services.at(0).id : '');
  const [viewMode, setViewMode] = useState('profile');
  const [showRebookBanner, setShowRebookBanner] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [failedGalleryImages, setFailedGalleryImages] = useState(() => new Set());
  const [currentStep, setCurrentStep] = useState('service');
  const [showAddOnsModal, setShowAddOnsModal] = useState(false);
  const [hasShownAddOnsModal, setHasShownAddOnsModal] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [selectedHour, setSelectedHour] = useState('');
  const [selectedMinute, setSelectedMinute] = useState('00');

  const [staffList, setStaffList] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [dayBookingsData, setDayBookingsData] = useState([]);
  const [timeNotice, setTimeNotice] = useState(null);
  const [bookedTimes, setBookedTimes] = useState([]);
  const [checkingSlots, setCheckingSlots] = useState(false);
  const [showCustomTime, setShowCustomTime] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [parsingVoice, setParsingVoice] = useState(false);
  const [voiceSummary, setVoiceSummary] = useState('');
  const mediaRecorderRef = React.useRef(null);
  const audioChunksRef = React.useRef([]);

  useEffect(() => {
    if (!isRebook || !provider?.id || (rebookServiceId && services.length === 0)) return;
    const hasRequestedService = rebookServiceId
      ? services.some((service) => String(service.id) === String(rebookServiceId))
      : true;
    if (hasRequestedService && rebookServiceId) {
      setServiceId(String(rebookServiceId));
      setSelectedAddOns([]);
    }
    setCurrentStep(hasRequestedService ? 'datetime' : 'service');
    setViewMode('wizard');
    setShowRebookBanner(true);
  }, [isRebook, provider?.id, rebookServiceId, services]);

  const handleToggleVoiceBooking = async () => {
    if (isListeningVoice && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsListeningVoice(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return alert('متصفحك لا يدعم تسجيل الصوت.');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (audioBlob.size < 500) return;

        setParsingVoice(true);
        try {
          const base64Audio = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = String(reader.result || '');
              const idx = res.indexOf(',');
              resolve(idx !== -1 ? res.slice(idx + 1) : res);
            };
            reader.onerror = reject;
            reader.readAsDataURL(audioBlob);
          });

          const todayIso = new Date().toISOString().split('T').at(0);
          const srvListStr = (services || [])
            .map((s) => `ID: ${s.id} | الاسم: ${s.title} | الثمن: ${s.total_price} درهم`)
            .join('\n');
          const stfListStr = (bookingStaffList || [])
            .map((st) => `ID: ${st.id} | الاسم: ${st.name} | التخصص: ${st.specialty || ''}`)
            .join('\n');

          const { data, error } = await supabase.functions.invoke('ai-assistant', {
            body: {
              action: 'parse_voice_booking',
              audioBase64: base64Audio,
              mimeType: audioBlob.type || 'audio/webm',
              todayIso,
              availableServices: srvListStr,
              availableStaff: stfListStr
            }
          });

          if (error) throw error;
          if (data?.error) throw new Error(data.error);

          const cleanJson = String(data?.result || '{}').replace(/```json|```/gi, '').trim();
          const parsed = JSON.parse(cleanJson);

          if (parsed.transcript) setVoiceTranscript(parsed.transcript);
          if (parsed.service_id && services.some((s) => String(s.id) === String(parsed.service_id))) {
            setServiceId(String(parsed.service_id));
            setSelectedAddOns([]);
          }
          if (parsed.staff_id && typeof setSelectedStaffId === 'function') {
            setSelectedStaffId(String(parsed.staff_id));
          }
          if (parsed.date && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)) {
            setDate(parsed.date);
          }
          if (parsed.time && /^\d{2}:\d{2}$/.test(parsed.time)) {
            const [hh, mm] = parsed.time.split(':');
            handleDropdownTimeChange(hh, mm);
          }
         // استبدل setClientName و setClientPhone بـ setName و setPhone:
if (parsed.client_name) {
  setName(parsed.client_name);
}
if (parsed.client_phone) {
  setPhone(parsed.client_phone);
}


          setVoiceSummary(parsed.summary || 'تم تعبئة بيانات الحجز من طلبك الصوتي بنجاح.');
        } catch (err) {
          alert('تعذر تحليل الصوت: ' + err.message);
        } finally {
          setParsingVoice(false);
        }
      };

      setVoiceTranscript('');
      setVoiceSummary('');
      recorder.start();
      setIsListeningVoice(true);
    } catch {
      alert('يرجى السماح للمتصفح بالوصول إلى الميكروفون للتحدث.');
    }
  };

  const [name, setName] = useState(() => localStorage.getItem('arboon_guest_name') || '');
  const [phone, setPhone] = useState(() => localStorage.getItem('arboon_guest_phone') || '');
  const [intakeAnswer, setIntakeAnswer] = useState('');
  const [intakeAnswer2, setIntakeAnswer2] = useState('');
  const [selectedAddOns, setSelectedAddOns] = useState([]);
  const [clientSession, setClientSession] = useState(() => {
    try {
      const saved = localStorage.getItem('arboon_client_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authMode, setAuthMode] = useState('register');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authUser, setAuthUser] = useState(null);
  const [clientAuthMessage, setClientAuthMessage] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);

  useEffect(() => {
    if (clientSession) {
      setName(clientSession.full_name || '');
      setPhone(clientSession.phone || '');
    }
  }, [clientSession]);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setClientAuthMessage('تعذر التحقق من جلسة الدخول: ' + error.message);
        return;
      }
      setAuthUser(data.session?.user || null);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user || null);
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authUser) return;
    const profile = {
      id: authUser.id,
      email: authUser.email || '',
      full_name: authUser.user_metadata?.full_name || '',
      phone: authUser.user_metadata?.phone || ''
    };
    setClientSession(profile);
    setPhone(profile.phone || '');
    setName(profile.full_name || '');
  }, [authUser]);

  const handleQuickClientAuth = async (e) => {
    e.preventDefault();
    const normalizedEmail = authEmail.trim().toLowerCase();
    const cleanPhone = authPhone.trim().replace(/\s+/g, '');
    if (!normalizedEmail || authPassword.length < 6) {
      return setClientAuthMessage('يرجى إدخال بريد إلكتروني وكلمة مرور من 6 أحرف على الأقل.');
    }
    if (authMode === 'register' && authName.trim().length < 2) {
      return setClientAuthMessage('يرجى إدخال الاسم الكامل.');
    }
    if (authMode === 'register' && cleanPhone.replace(/\D/g, '').length < 8) {
      return setClientAuthMessage('يرجى إدخال رقم هاتف صالح للتواصل والواتساب.');
    }

    setAuthLoading(true);
    setClientAuthMessage('');
    try {
      if (authMode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: authPassword,
          options: {
            data: {
              full_name: authName.trim(),
              phone: cleanPhone
            }
          }
        });
        if (error) throw error;
        setClientAuthMessage(data.session
          ? 'تم إنشاء حسابك وتسجيل دخولك بنجاح.'
          : 'تم إنشاء حسابك. تحقق من بريدك الإلكتروني لتفعيل الحساب ثم سجّل الدخول.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: authPassword
        });
        if (error) throw error;
        setClientAuthMessage('تم تسجيل الدخول بنجاح.');
      }
    } catch (err) {
      setClientAuthMessage('تعذر بدء تسجيل الدخول: ' + err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async () => {
    const normalizedEmail = authEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      setClientAuthMessage('أدخل بريدك الإلكتروني أولاً ثم اضغط نسيت كلمة المرور.');
      return;
    }
    setResettingPassword(true);
    setClientAuthMessage('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password?role=client`
      });
      if (error) throw error;
      setClientAuthMessage('أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
    } catch (err) {
      setClientAuthMessage('تعذر إرسال رابط إعادة التعيين: ' + err.message);
    } finally {
      setResettingPassword(false);
    }
  };
  const [file, setFile] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [bookedInfo, setBookedInfo] = useState(null);
  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduling, setRescheduling] = useState(false);
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [copiedAcc, setCopiedAcc] = useState('');

  const [showAssistant, setShowAssistant] = useState(false);
  const [question, setQuestion] = useState('');
  const [askingReceptionist, setAskingReceptionist] = useState(false);
  const [receptionistReply, setReceptionistReply] = useState('');

  const [clientNeed, setClientNeed] = useState('');
  const [matchingService, setMatchingService] = useState(false);
  const [serviceMatchReply, setServiceMatchReply] = useState('');

  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [sendingRev, setSendingRev] = useState(false);
  const [summarizingReviews, setSummarizingReviews] = useState(false);
  const [reviewsSummary, setReviewsSummary] = useState('');
  const [previewPortfolioImg, setPreviewPortfolioImg] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [isFavorite, setIsFavorite] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('arboon_client_favorites') || '[]').includes(String(provider.id));
    } catch {
      return false;
    }
  });

  const portfolioList = Array.isArray(provider.portfolio_urls) ? provider.portfolio_urls : [];
  const galleryImages = [...new Set([provider.logo_url, ...portfolioList].filter((url) => typeof url === 'string' && url.trim()))];
  useEffect(() => {
    if (lightboxIndex === null) return undefined;
    if (galleryImages.length === 0) {
      setLightboxIndex(null);
      return undefined;
    }

    const handleLightboxKeyDown = (event) => {
      if (event.key === 'Escape') setLightboxIndex(null);
      if (event.key === 'ArrowRight') {
        setLightboxIndex((index) => (index + 1) % galleryImages.length);
      }
      if (event.key === 'ArrowLeft') {
        setLightboxIndex((index) => (index - 1 + galleryImages.length) % galleryImages.length);
      }
    };

    window.addEventListener('keydown', handleLightboxKeyDown);
    return () => window.removeEventListener('keydown', handleLightboxKeyDown);
  }, [lightboxIndex, galleryImages.length]);
  const selectedSrv = services.find((s) => String(s.id) === String(serviceId));
  const bookingStaffList = staffList;
  const providerAddOns = Array.isArray(provider.add_ons) ? provider.add_ons : [];
  const applicableAddOns = providerAddOns.filter((addOn) => !addOn.service_id || String(addOn.service_id) === String(serviceId));
  const happyHourSlots = Array.isArray(provider.happy_hour_slots) ? provider.happy_hour_slots : [];
  const happyHourDiscount = Number(provider.happy_hour_discount) || 0;
  const selectedAddOnTotal = applicableAddOns
    .filter((addOn) => selectedAddOns.includes(String(addOn.id)))
    .reduce((sum, addOn) => sum + (Number(addOn.price) || 0), 0);
  const isHappyHour = happyHourDiscount > 0 && happyHourSlots.includes(time);
  const selectedTotal = Number(selectedSrv?.total_price || selectedSrv?.price || 0) + selectedAddOnTotal;
  const serviceCategories = ['all', ...new Set(services.map((service) => (
    String(service.category || service.category_name || 'أخرى').trim() || 'أخرى'
  )))];
  const visibleServices = activeCategory === 'all'
    ? services
    : services.filter((service) => (
      String(service.category || service.category_name || 'أخرى').trim() || 'أخرى'
    ) === activeCategory);
  const formatDuration = (minutes) => {
    const total = Number(minutes) || 0;
    if (!total) return 'غير محددة';
    const hours = Math.floor(total / 60);
    const remaining = total % 60;
    return [hours ? `${hours} س` : '', remaining ? `${remaining} د` : ''].filter(Boolean).join(' و ');
  };
  const currentMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const toMinutes = (value) => {
    const [hours, minutes] = String(value || '00:00').split(':').map(Number);
    return (hours || 0) * 60 + (minutes || 0);
  };
  const openingMinutes = toMinutes(workRangeStart);
  const closingMinutes = toMinutes(workRangeEnd);
  const isOpenNow = currentMinutes >= openingMinutes && currentMinutes <= closingMinutes;

  const handleShareProvider = async () => {
    const shareData = {
      title: provider.business_name || 'محل عربون',
      text: `احجز موعدك في ${provider.business_name || 'المحل'}`,
      url: window.location.href
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setMsg('تم نسخ رابط المحل.');
      }
    } catch (error) {
      if (error?.name !== 'AbortError') setMsg('تعذر مشاركة رابط المحل.');
    }
  };

  const handleToggleFavorite = () => {
    setIsFavorite((current) => {
      const next = !current;
      try {
        const saved = JSON.parse(localStorage.getItem('arboon_client_favorites') || '[]');
        const favorites = new Set(Array.isArray(saved) ? saved.map(String) : []);
        if (next) favorites.add(String(provider.id));
        else favorites.delete(String(provider.id));
        localStorage.setItem('arboon_client_favorites', JSON.stringify([...favorites]));
      } catch {
        setMsg('تعذر حفظ المحل في المفضلة.');
      }
      return next;
    });
  };

  useEffect(() => {
    if (!file) {
      setReceiptPreview('');
      return undefined;
    }

    const previewUrl = URL.createObjectURL(file);
    setReceiptPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [file]);

  const pageFont = {
    fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif",
    direction: 'rtl',
    color: 'var(--text)'
  };

  useEffect(() => {
    if (!provider?.id) return;
    supabase
      .from('staff')
      .select('*')
     .eq('provider_id', provider.id)
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (data) {
          setStaffList(data);
          const urlStaff = new URLSearchParams(window.location.search).get('staff');
          if (urlStaff && data.some((s) => String(s.id) === String(urlStaff))) {
            setSelectedStaffId(urlStaff);
          }
        }
      });
  }, [provider?.id]);

  const chosenStaffObj = bookingStaffList.find((s) => String(s.id) === String(selectedStaffId));
  const effectiveStart = chosenStaffObj?.work_start ? chosenStaffObj.work_start.slice(0, 5) : workRangeStart;
  const effectiveEnd = chosenStaffObj?.work_end ? chosenStaffObj.work_end.slice(0, 5) : workRangeEnd;

  useEffect(() => {
    if (!date || !provider.id) {
      setBookedTimes([]);
      setDayBookingsData([]);
      return;
    }

    const fetchBookedSlots = async () => {
      setCheckingSlots(true);
      const { data, error } = await supabase.rpc('get_public_booked_slots', {
        p_provider_id: provider.id,
        p_date: date
      });

      setCheckingSlots(false);

      if (!error && Array.isArray(data)) {
        setDayBookingsData(data);

        const byTime = {};
        data.forEach((item) => {
          if (!byTime[item.booking_time]) byTime[item.booking_time] = [];
          byTime[item.booking_time].push(item);
        });

        const taken = Object.keys(byTime).filter((tSlot) => {
          const slotBookings = byTime[tSlot];
          if (bookingStaffList.length <= 1) return true;
          if (selectedStaffId) {
            return slotBookings.some(
              (b) => String(b.staff_id) === String(selectedStaffId) || (!b.staff_id && !b.staff_name)
            );
          }
          const activeInSlot = bookingStaffList.filter((st) => {
            const stStart = st.work_start ? st.work_start.slice(0, 5) : workRangeStart;
            const stEnd = st.work_end ? st.work_end.slice(0, 5) : workRangeEnd;
            return tSlot >= stStart && tSlot <= stEnd;
          });
          return slotBookings.length >= Math.max(1, activeInSlot.length);
        });

        setBookedTimes(taken);
        if (taken.includes(time)) {
          setTime('');
        }
      }
    };

    fetchBookedSlots();
  }, [date, provider.id, selectedStaffId, bookingStaffList]);
  const timeToMinutes = (tStr) => {
    const [hh, mm] = String(tStr || '00:00').split(':').map(Number);
    return (hh || 0) * 60 + (mm || 0);
  };

  const blockedSlots = Array.isArray(provider.blocked_slots) ? provider.blocked_slots : [];
  const bufferMinutes = Number(provider.buffer_minutes) || 0;
  const selectedDuration = Number(selectedSrv?.duration_minutes) || 30;
  const isWithinBlockedSlot = (candidate) => blockedSlots.some((slot) => (
    slot.date === date &&
    (!slot.staff_id || !selectedStaffId || String(slot.staff_id) === String(selectedStaffId)) &&
    timeToMinutes(candidate) < timeToMinutes(slot.end) &&
    timeToMinutes(candidate) + selectedDuration > timeToMinutes(slot.start)
  ));
  const isBookingConflict = (candidate) => dayBookingsData.some((booking) => {
    if (booking.status === 'rejected') return false;
    if (selectedStaffId && booking.staff_id && String(booking.staff_id) !== String(selectedStaffId)) return false;
    const bookedStart = timeToMinutes(booking.booking_time);
    const service = services.find((item) => String(item.id) === String(booking.service_id));
    const bookedDuration = Number(service?.duration_minutes) || 30;
    const candidateStart = timeToMinutes(candidate);
    return candidateStart < bookedStart + bookedDuration + bufferMinutes &&
      candidateStart + selectedDuration + bufferMinutes > bookedStart;
  });
  const availableTimeSlots = hourOptions.flatMap((hh) =>
    ['00', '30']
      .map((mm) => `${hh}:${mm}`)
      .filter((slot) => (
        timeToMinutes(slot) >= timeToMinutes(effectiveStart) &&
        timeToMinutes(slot) <= timeToMinutes(effectiveEnd) &&
        !bookedTimes.includes(slot) &&
        !isWithinBlockedSlot(slot) &&
        !isBookingConflict(slot)
      ))
  );

  const findNearestAvailableTime = (targetTime) => {
    const targetMins = timeToMinutes(targetTime);
    const startMins = timeToMinutes(effectiveStart);
    const endMins = timeToMinutes(effectiveEnd);
    const allCandidates = [];

    hourOptions.forEach((hh) => {
      minuteOptions.forEach((mm) => {
        const candidate = `${hh}:${mm}`;
        const cMins = timeToMinutes(candidate);
        if (cMins >= startMins && cMins <= endMins && !bookedTimes.includes(candidate)) {
          allCandidates.push(candidate);
        }
      });
    });

    if (allCandidates.length === 0) return null;

    return allCandidates.reduce((best, curr) => {
      const diffCurr = Math.abs(timeToMinutes(curr) - targetMins);
      const diffBest = Math.abs(timeToMinutes(best) - targetMins);
      return diffCurr < diffBest ? curr : best;
    }, allCandidates.at(0));
  };

  const handleDropdownTimeChange = (newH, newM) => {
    setSelectedHour(newH);
    setSelectedMinute(newM);

    if (!newH) {
      setTime('');
      setTimeNotice(null);
      return;
    }

    const fullTime = `${newH}:${newM}`;
    const chosenMins = timeToMinutes(fullTime);
    const startMins = timeToMinutes(effectiveStart);
    const endMins = timeToMinutes(effectiveEnd);

    if (chosenMins < startMins || chosenMins > endMins) {
      const nearest = findNearestAvailableTime(fullTime);
      setTime('');
      setTimeNotice({
        type: 'outside',
        text: `الساعة ${fullTime} خارج أوقات الدوام (${effectiveStart} — ${effectiveEnd}).`,
        suggested: nearest
      });
      return;
    }

    if (bookedTimes.includes(fullTime) || isWithinBlockedSlot(fullTime) || isBookingConflict(fullTime)) {
      const nearest = findNearestAvailableTime(fullTime);
      setTime('');
      setTimeNotice({
        type: 'busy',
        text: `عذراً، الموعد في الساعة ${fullTime} غير متاح أو يتعارض مع مدة خدمة أخرى.`,
        suggested: nearest
      });
      return;
    }

    setTime(fullTime);
    setTimeNotice(null);
  };

  useEffect(() => {
    if (!bookedInfo) {
      setQrImageUrl('');
      return;
    }
    const payload = `3ARBOON | ${bookedInfo.ticketCode} | ${bookedInfo.clientName} | ${bookedInfo.date} ${bookedInfo.time}`;
    generateQrDataUrl(payload).then((url) => setQrImageUrl(url)).catch(() => {});
  }, [bookedInfo]);

  const rawPhone = String(provider.phone || '').replace(/\D/g, '');
  let providerWaPhone = rawPhone;
  if (providerWaPhone.startsWith('0')) {
    providerWaPhone = '212' + providerWaPhone.slice(1);
  } else if (providerWaPhone && !providerWaPhone.startsWith('212')) {
    providerWaPhone = '212' + providerWaPhone;
  }

  const buildWhatsAppUrl = (text) => {
    const waHost = ['wa', 'me'].join('.');
    const waUrl = new URL(`https://${waHost}/${providerWaPhone}`);
    waUrl.searchParams.set('text', text);
    return waUrl.toString();
  };

  const inquiryWaText =
    'مرحبا ' + (provider.business_name || '') + '، أود الاستفسار بخصوص حجز موعد' +
    (selectedSrv ? ' لخدمة: ' + selectedSrv.title : '') +
    (date ? ' يوم ' + date : '') +
    (time ? ' الساعة ' + time : '');
  const waitlistWaText = `مرحباً ${provider.business_name}، أرغب في الانضمام للائحة الانتظار ليوم ${date} لخدمة (${selectedSrv?.title || ''})${chosenStaffObj ? ` مع ${chosenStaffObj.name}` : ''} في حال توفر موعد شاغر.`;

  const copyAccount = (acc) => {
    navigator.clipboard.writeText(acc);
    setCopiedAcc(acc);
    setTimeout(() => setCopiedAcc(''), 2500);
  };

    const isProviderPlanExpired = (() => {
    if (!provider.plan_expires_at) return false;
    const exp = new Date(provider.plan_expires_at).getTime();
    return !isNaN(exp) && Date.now() > exp;
  })();

  const mapsUrl = (() => {
    const raw = String(provider.google_maps_url || '').trim();
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const mapsHost = ['www', 'google', 'com'].join('.');
    const coords = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (coords) {
      const gUrl = new URL(`https://${mapsHost}/maps`);
      gUrl.searchParams.set('q', `${coords.at(1)},${coords.at(2)}`);
      return gUrl.toString();
    }
    if (provider.latitude && provider.longitude) {
      const gUrl = new URL(`https://${mapsHost}/maps`);
      gUrl.searchParams.set('q', `${provider.latitude},${provider.longitude}`);
      return gUrl.toString();
    }
    return null;
  })();

  const servicesSummaryText = services.length > 0
    ? services.map((s) => '- ' + s.title + ': الثمن ' + (s.total_price || s.price || 0) + ' درهم، العربون ' + s.deposit_amount + ' درهم').join('\n')
    : 'لا توجد خدمات مسجلة حالياً';

  const handleAskReceptionistAI = async (e) => {
    e.preventDefault();
    if (!question.trim()) return alert('يرجى كتابة سؤالك أولاً.');
    setAskingReceptionist(true);
    try {
      const contextInfo =
        'اسم المحل: ' + (provider.business_name || '') + '\n' +
        'معلومات المحل: ' + (provider.bio || 'غير متوفر') + '\n' +
        'أوقات العمل: من ' + workRangeStart + ' إلى ' + workRangeEnd + '\n' +
        'طرق الدفع: ' + (paymentList.map((p) => p.bank).join('، ') || 'تحويل بنكي') + '\n' +
        'الخدمات والأسعار:\n' + servicesSummaryText;

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'ask_receptionist',
          businessName: provider.business_name,
          providerContext: contextInfo,
          question: question.trim()
        }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        setReceptionistReply(data.result);
      }
    } catch (err) {
      alert('تعذر الرد حالياً: ' + err.message);
    } finally {
      setAskingReceptionist(false);
    }
  };

  const handleMatchServiceAI = async (e) => {
    e.preventDefault();
    if (!clientNeed.trim()) return alert('يرجى وصف الخدمة التي تبحث عنها.');
    setMatchingService(true);
    try {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'match_service',
          businessName: provider.business_name,
          clientNeed: clientNeed.trim(),
          servicesList: servicesSummaryText
        }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        setServiceMatchReply(data.result);
      }
    } catch (err) {
      alert('تعذر ترشيح الخدمة: ' + err.message);
    } finally {
      setMatchingService(false);
    }
  };

  const handleSummarizeReviewsAI = async () => {
    if (reviews.length === 0) return;
    setSummarizingReviews(true);
    try {
      const revText = reviews
        .map((r) => '(' + (r.rating || 5) + '/5) ' + (r.comment || 'تقييم بدون تعليق'))
        .join(' | ');

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'summarize_reviews',
          businessName: provider.business_name,
          reviewsList: revText
        }
      });
      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        setReviewsSummary(data.result);
      }
    } catch (err) {
      alert('تعذر تلخيص التقييمات: ' + err.message);
    } finally {
      setSummarizingReviews(false);
    }
  };

  const avgRating = reviews.length > 0
    ? (reviews.reduce((sum, r) => sum + Number(r.rating || 5), 0) / reviews.length).toFixed(1)
    : null;

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!revName.trim()) return alert('يرجى إدخال الاسم.');
    setSendingRev(true);

    const { error } = await supabase.from('reviews').insert([{
      provider_id: provider.id,
      client_name: revName.trim(),
      rating: Number(revRating),
      comment: revComment.trim()
    }]);

    setSendingRev(false);
    if (error) return alert('تعذر إرسال التقييم: ' + error.message);

    alert('شكراً لك، تم تسجيل تقييمك بنجاح.');
    setRevName('');
    setRevComment('');
    setRevRating(5);
    if (onSuccess) onSuccess();
  };
  const weeklyOff = Array.isArray(provider.weekly_off) ? provider.weekly_off : [];
  const closedDates = Array.isArray(provider.closed_dates) ? provider.closed_dates : [];
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const todayIso = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
  const dateOptions = Array.from({ length: 7 }, (_, index) => {
    const optionDate = new Date(today);
    optionDate.setDate(today.getDate() + index);
    const iso = [optionDate.getFullYear(), String(optionDate.getMonth() + 1).padStart(2, '0'), String(optionDate.getDate()).padStart(2, '0')].join('-');
    return {
      iso,
      weekday: optionDate.toLocaleDateString('ar-MA', { weekday: 'short' }),
      day: optionDate.getDate(),
      closed: closedDates.includes(iso) || weeklyOff.includes(optionDate.getDay())
    };
  });
  const isDateClosed = (value) => {
    if (!value) return false;
    if (closedDates.includes(value)) return true;
    const closedDate = new Date(value + 'T12:00:00');
    return !isNaN(closedDate.getTime()) && weeklyOff.includes(closedDate.getDay());
  };

  const isSelectedDateClosed = isDateClosed(date);
  const handleWizardContinue = () => {
    if (currentStep === 'service') {
      if (!selectedSrv) {
        setMsg('يرجى اختيار خدمة للمتابعة.');
        return;
      }
      setMsg('');
      setCurrentStep(bookingStaffList.length > 0 ? 'staff' : 'datetime');
      return;
    }

    if (currentStep === 'staff') {
      setMsg('');
      setCurrentStep('datetime');
      return;
    }

    if (currentStep !== 'datetime') return;
    if (!date) {
      setMsg('يرجى اختيار تاريخ الموعد.');
      return;
    }
    if (isSelectedDateClosed) {
      setMsg('المحل مغلق في هذا التاريخ. يرجى اختيار يوم آخر.');
      return;
    }
    if (!time || checkingSlots) {
      setMsg(checkingSlots ? 'يرجى الانتظار حتى يتم فحص المواعيد.' : 'يرجى اختيار ساعة متاحة.');
      return;
    }

    setMsg('');
    if (applicableAddOns.length > 0 && !hasShownAddOnsModal) {
      setHasShownAddOnsModal(true);
      setShowAddOnsModal(true);
      return;
    }
    setCurrentStep('confirm');
  };

  const compressReceiptImage = (rawFile) =>
    new Promise((resolve) => {
      if (!rawFile || !rawFile.type.startsWith('image/')) return resolve(rawFile);
      const img = new Image();
      const objUrl = URL.createObjectURL(rawFile);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(rawFile);
            resolve(new File([blob], 'receipt.jpg', { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.7
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(rawFile);
      };
      img.src = objUrl;
    });

  const buildGoogleCalendarUrl = (info) => {
    const cleanDate = String(info.date || '').replace(/-/g, '');
    const [hh, mm] = String(info.time || '09:00').split(':').map((n) => Number(n) || 0);
    const startH = String(hh).padStart(2, '0');
    const startM = String(mm).padStart(2, '0');
    const endTotalMins = hh * 60 + mm + 30;
    const endH = String(Math.min(23, Math.floor(endTotalMins / 60))).padStart(2, '0');
    const endM = String(endTotalMins % 60).padStart(2, '0');

    const datesParam = `${cleanDate}T${startH}${startM}00/${cleanDate}T${endH}${endM}00`;
    const title = `موعد: ${info.serviceTitle} - ${provider.business_name || 'عربون'}`;
    const details = `رقم التذكرة: ${info.ticketCode}\nالخدمة: ${info.serviceTitle}\nالعربون المدفوع: ${info.depositAmount} درهم\nتم الحجز عبر منصة عربون (3arboon)`;
    const location = provider.business_name || '';

    const calHost = ['calendar', 'google', 'com'].join('.');
    const calUrl = new URL(`https://${calHost}/calendar/render`);
    calUrl.search = new URLSearchParams({
      action: 'TEMPLATE',
      text: title,
      dates: datesParam,
      details: details,
      location: location
    }).toString();
    return calUrl.toString();
  };

    const getSmartCalendarProps = (info) => {
    const cleanDate = String(info.date || '').replace(/-/g, '');
    const [hh, mm] = String(info.time || '09:00').split(':').map((n) => Number(n) || 0);
    const startStr = `${cleanDate}T${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}00`;
    const endTotal = hh * 60 + mm + 30;
    const endStr = `${cleanDate}T${String(Math.min(23, Math.floor(endTotal / 60))).padStart(2, '0')}${String(endTotal % 60).padStart(2, '0')}00`;
    const locText = mapsUrl ? `${provider.business_name || ''} (${mapsUrl})` : (provider.business_name || '');

    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//3arboon//Booking//AR',
      'BEGIN:VEVENT',
      `UID:${info.ticketCode}@3arboon.ma`,
      `DTSTAMP:${startStr}`,
      `DTSTART:${startStr}`,
      `DTEND:${endStr}`,
      `SUMMARY:موعد: ${info.serviceTitle} - ${provider.business_name || 'عربون'}`,
      `DESCRIPTION:رقم التذكرة: ${info.ticketCode} | العربون: ${info.depositAmount} درهم${mapsUrl ? ' | الموقع: ' + mapsUrl : ''}`,
      `LOCATION:${locText}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT2H',
      'ACTION:DISPLAY',
      `DESCRIPTION:تذكير: موعدك في ${provider.business_name || 'عربون'} بعد ساعتين`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    return {
      href: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(icsLines),
      download: `3arboon-${info.ticketCode}.ics`,
      target: '_self'
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) {
      return alert('تعذر التحقق من تسجيل الدخول: ' + authError.message);
    }
    if (!authData.user) {
      return alert('يلزم تسجيل الدخول أو إنشاء حساب بالبريد الإلكتروني قبل إتمام الحجز.');
    }

    const activeAuthUser = authData.user;
    const savedClientProfile = clientSession?.id === activeAuthUser.id ? clientSession : null;
    const clientName = name.trim() || savedClientProfile?.full_name || activeAuthUser.user_metadata?.full_name || '';
    const clientPhone = (phone.trim() || savedClientProfile?.phone || activeAuthUser.user_metadata?.phone || '').replace(/\s+/g, '');
    if (clientName.trim().length < 2) {
      return alert('يرجى إدخال الاسم الكامل لإتمام الحجز.');
    }
    if (clientPhone.replace(/\D/g, '').length < 8) {
      setClientAuthMessage('أدخل رقم هاتف صالحاً للتواصل والواتساب أدناه قبل إتمام الحجز.');
      return;
    }
    if (!date) return alert('يرجى اختيار تاريخ الموعد.');
    if (isSelectedDateClosed) return alert('المحل مغلق في هذا التاريخ. يرجى اختيار يوم آخر.');
    if (!time) return alert('يرجى اختيار ساعة ودقيقة الموعد المتاحة.');
    if (!file) return alert('يرجى إرفاق صورة وصل تحويل العربون.');

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      return alert('يرجى إرفاق صورة صالحة بصيغة JPG أو PNG أو WEBP فقط.');
    }
    if (file.size > 3 * 1024 * 1024) {
      return alert('حجم صورة الوصل كبير جداً. الحد الأقصى المسموح به هو 3 ميجابايت.');
    }

    setLoading(true);
    setMsg('جاري ضغط ورفع وصل التحويل...');

    try {
      const { error: customerError } = await supabase.from('customers').upsert({
        id: activeAuthUser.id,
        email: activeAuthUser.email || null,
        full_name: clientName,
        phone: clientPhone,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
      if (customerError) throw new Error('تعذر حفظ ملف العميل: ' + customerError.message);

      const savedProfile = {
        id: activeAuthUser.id,
        email: activeAuthUser.email || '',
        full_name: clientName,
        phone: clientPhone
      };
      setClientSession(savedProfile);

      const triggerConflictSuggestion = (conflictTime) => {
        const updatedBooked = [...new Set([...bookedTimes, conflictTime])];
        setBookedTimes(updatedBooked);

        const targetMins = timeToMinutes(conflictTime);
        const startMins = timeToMinutes(effectiveStart);
        const endMins = timeToMinutes(effectiveEnd);
        const candidates = [];

        hourOptions.forEach((hh) => {
          minuteOptions.forEach((mm) => {
            const cand = `${hh}:${mm}`;
            const cMins = timeToMinutes(cand);
            if (cMins >= startMins && cMins <= endMins && !updatedBooked.includes(cand)) {
              candidates.push(cand);
            }
          });
        });

        const nearest = candidates.length > 0
          ? candidates.reduce((best, curr) =>
              Math.abs(timeToMinutes(curr) - targetMins) < Math.abs(timeToMinutes(best) - targetMins) ? curr : best
            , candidates.at(0))
          : null;

        setTime('');
        setSelectedHour('');
        setTimeNotice({
          type: 'busy',
          text: `عذراً، حُجزت الساعة ${conflictTime} للتو من طرف زبون آخر.`,
          suggested: nearest
        });
      };

      let finalStaffObj = chosenStaffObj || null;
      if (!finalStaffObj && bookingStaffList.length > 0) {
        const availableStaff = bookingStaffList.filter((st) => {
          const stStart = st.work_start ? st.work_start.slice(0, 5) : workRangeStart;
          const stEnd = st.work_end ? st.work_end.slice(0, 5) : workRangeEnd;
          const inShift = time >= stStart && time <= stEnd;
          const isBusy = dayBookingsData.some(
            (row) => row.booking_time === time && String(row.staff_id) === String(st.id)
          );
          return inShift && !isBusy;
        });

        if (availableStaff.length > 0) {
          finalStaffObj = availableStaff.sort((a, b) => {
            const countA = dayBookingsData.filter((d) => String(d.staff_id) === String(a.id)).length;
            const countB = dayBookingsData.filter((d) => String(d.staff_id) === String(b.id)).length;
            return countA - countB;
          }).at(0);
        }
      }

      const optimizedFile = await compressReceiptImage(file);
      const fileName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`;
      const { error: upErr } = await supabase.storage.from('receipts').upload(fileName, optimizedFile);
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
      const receiptPublicUrl = urlData.publicUrl;

      setMsg('جاري تسجيل الموعد وتوليد التذكرة...');
      const rescheduleToken = window.crypto.randomUUID();
      const { data: insertedBooking, error: insErr } = await supabase.rpc('create_booking_secure', {
        p_booking: {
          provider_id: provider.id,
          service_id: serviceId,
          client_name: clientName,
          client_phone: clientPhone,
          booking_date: date,
          booking_time: time,
          staff_id: finalStaffObj ? finalStaffObj.id : null,
          staff_name: finalStaffObj ? finalStaffObj.name : null,
          receipt_url: receiptPublicUrl,
          reschedule_token: rescheduleToken,
          intake_answers: {
            [provider.intake_question || '']: intakeAnswer.trim(),
            [provider.intake_question_2 || '']: intakeAnswer2.trim()
          },
          add_ons: applicableAddOns.filter((addOn) => selectedAddOns.includes(String(addOn.id))),
          total_price: Math.round(selectedTotal * (isHappyHour ? (100 - happyHourDiscount) / 100 : 1)),
          status: 'pending'
        }
      });

      if (insErr) {
        await supabase.storage.from('receipts').remove([fileName]).catch(() => {});

        if (insErr.code === '23505' || String(insErr.message || '').includes('unique_active')) {
          triggerConflictSuggestion(time);
          setMsg('');
          setLoading(false);
          return;
        }
        throw insErr;
      }

      const shortCode = insertedBooking && insertedBooking.id
        ? String(insertedBooking.id).slice(0, 8).toUpperCase()
        : String(Date.now()).slice(-6);

      const newTicketObj = {
        bookingId: insertedBooking ? insertedBooking.id : null,
        ticketCode: '3RB-' + shortCode,
        rescheduleToken: insertedBooking?.reschedule_token || rescheduleToken,
        clientName,
        staffName: finalStaffObj ? finalStaffObj.name : '',
        clientPhone,
        serviceTitle: selectedSrv ? selectedSrv.title : '',
        depositAmount: selectedSrv ? selectedSrv.deposit_amount : '',
        date,
        time,
        autoConfirmed: false,
        aiReport: ''
      };

      setBookedInfo(newTicketObj);
      localStorage.setItem('arboon_guest_name', clientName);
      localStorage.setItem('arboon_guest_phone', clientPhone);
      setBookedTimes((prev) => [...prev, time]);
      setMsg('');
      setTime('');
      setSelectedHour('');
      setSelectedMinute('00');
      setFile(null);
      if (onSuccess) onSuccess();

      if (receiptPublicUrl && insertedBooking && insertedBooking.id) {
        const expectedAmt = selectedSrv ? selectedSrv.deposit_amount : 'غير محدد';
        supabase.functions.invoke('ai-assistant', {
          body: {
            action: 'verify_receipt',
            bookingId: insertedBooking.id,
            receiptUrl: receiptPublicUrl,
            expectedAmount: expectedAmt
          }
        }).catch(() => {});
      }
    } catch (err) {
      setMsg('خطأ: ' + err.message);
    } finally {
      setLoading(false);
    }
  };
  const handleReschedule = async (event) => {
    event.preventDefault();
    if (!bookedInfo?.rescheduleToken || !rescheduleDate || !rescheduleTime) return;
    setRescheduling(true);
    const { data, error } = await supabase.rpc('reschedule_booking_secure', {
      p_reschedule_token: bookedInfo.rescheduleToken,
      p_booking_date: rescheduleDate,
      p_booking_time: rescheduleTime
    });
    setRescheduling(false);
    if (error) {
      setMsg('تعذر تعديل الموعد: ' + error.message);
      return;
    }
    if (data !== true) {
      setMsg('الوقت المختار غير متاح أو أن رابط إعادة الجدولة لم يعد صالحاً.');
      return;
    }
    setBookedInfo((current) => ({ ...current, date: rescheduleDate, time: rescheduleTime }));
    setShowReschedule(false);
    setMsg('تم تحديث موعدك بنجاح.');
  };
  const downloadTicketImage = async (info) => {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1040;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#312e81';
    ctx.fillRect(0, 0, 720, 1040);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(32, 32, 656, 976, 28);
    ctx.fill();

    const grad = ctx.createLinearGradient(32, 32, 688, 217);
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(1, '#4f46e5');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(32, 32, 656, 185, [28, 28, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#c7d2fe';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('منصة عربون • 3ARBOON', 360, 84);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(provider.business_name || 'بطاقة حجز رقمية', 360, 136);

    ctx.fillStyle = '#6ee7b7';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('رقم التذكرة: ' + info.ticketCode, 360, 186);

    ctx.fillStyle = info.autoConfirmed ? '#dcfce7' : '#fef3c7';
    ctx.beginPath();
    ctx.roundRect(140, 245, 440, 50, 14);
    ctx.fill();

    ctx.fillStyle = info.autoConfirmed ? '#065f46' : '#92400e';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(
      info.autoConfirmed ? 'موعد مؤكد ومدفوع العربون' : 'في انتظار مراجعة المحل',
      360,
      278
    );

    ctx.textAlign = 'right';
    const rows = [
      ['الزبون:', info.clientName],
      ['الخدمة:', info.serviceTitle],
      ...(info.staffName ? [['الأخصائي:', info.staffName]] : []),
      ['التاريخ:', info.date],
      ['الساعة:', info.time],
      ['العربون:', info.depositAmount + ' درهم مغربي']
    ];

    let yPos = 350;
    rows.forEach(([label, val]) => {
      ctx.fillStyle = '#64748b';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(label, 630, yPos);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(String(val || ''), 480, yPos);

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(80, yPos + 20);
      ctx.lineTo(640, yPos + 20);
      ctx.stroke();

      yPos += 62;
    });

    try {
      const qrSrc = qrImageUrl || await generateQrDataUrl(
        `3ARBOON | ${info.ticketCode} | ${info.clientName} | ${info.date} ${info.time}`
      );
      if (qrSrc) {
        await new Promise((resolve) => {
          const qrImg = new Image();
          qrImg.onload = () => {
            ctx.strokeStyle = '#c7d2fe';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(265, 725, 190, 190, 16);
            ctx.stroke();
            ctx.drawImage(qrImg, 275, 735, 170, 170);
            resolve();
          };
          qrImg.onerror = resolve;
          qrImg.src = qrSrc;
        });
      }
    } catch {}

    ctx.textAlign = 'center';
    ctx.fillStyle = '#475569';
    ctx.font = '19px sans-serif';
    ctx.fillText('يرجى إبراز هذه البطاقة أو مسح الرمز عند الوصول', 360, 950);
    ctx.fillStyle = '#4f46e5';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(info.ticketCode + ' • 3arboon.ma', 360, 982);

    const link = document.createElement('a');
    link.download = `3arboon-ticket-${info.ticketCode}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };
  if (bookedInfo) {
    const safeTicket = String(bookedInfo.ticketCode || '3RB-0000');
    const safeClient = String(bookedInfo.clientName || '');
    const safeService = String(bookedInfo.serviceTitle || '');
    const safeDeposit = String(bookedInfo.depositAmount || '');
    const safeDate = String(bookedInfo.date || '');
    const safeTime = String(bookedInfo.time || '');
    const safeStaff = String(bookedInfo.staffName || '');

    return (
      <div className="card-modern booking-page booking-ticket" style={{ ...pageFont, maxWidth: 720, margin: '12px auto', overflow: 'hidden' }}>
        <div style={{ background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)', color: '#ffffff', padding: '26px 20px', textAlign: 'center' }}>
          <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', padding: '4px 14px', borderRadius: 999, fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>
            تذكرة موعد رقمية
          </span>
          <h3 style={{ margin: '10px 0 6px', fontSize: 21, fontWeight: 800 }}>
            {bookedInfo.autoConfirmed ? 'تم تأكيد حجزك بنجاح' : 'تم إرسال طلب الحجز'}
          </h3>
          <div style={{ display: 'inline-block', background: 'rgba(16, 185, 129, 0.18)', border: '1px solid rgba(110, 231, 183, 0.45)', color: '#6ee7b7', padding: '5px 14px', borderRadius: 10, fontSize: 13.5, fontWeight: 800, fontFamily: 'monospace', marginTop: 4 }}>
            {safeTicket}
          </div>
        </div>

        <div style={{ padding: 20 }}>
          <div style={{
            padding: '11px 14px',
            borderRadius: 12,
            fontSize: 12.5,
            fontWeight: 700,
            textAlign: 'center',
            marginBottom: 16,
            background: bookedInfo.autoConfirmed ? '#ecfdf5' : '#fffbeb',
            border: bookedInfo.autoConfirmed ? '1px solid #a7f3d0' : '1px solid #fde68a',
            color: bookedInfo.autoConfirmed ? '#065f46' : '#92400e'
          }}>
            {bookedInfo.autoConfirmed
              ? 'تم التحقق من وصل العربون وتأكيد الموعد تلقائياً.'
              : 'طلبك قيد المراجعة وسيتم إشعارك فور تأكيد الوصل.'}
          </div>

          <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 14, marginBottom: 16, fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #e0e7ff' }}>
              <span style={{ color: '#64748b' }}>الزبون:</span>
              <strong style={{ color: '#0f172a' }}>{safeClient}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #e0e7ff' }}>
              <span style={{ color: '#64748b' }}>الخدمة:</span>
              <strong style={{ color: '#0f172a' }}>{safeService}</strong>
            </div>
            {safeStaff && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #e0e7ff' }}>
                <span style={{ color: '#64748b' }}>الأخصائي:</span>
                <strong style={{ color: '#4f46e5' }}>{safeStaff}</strong>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid #e0e7ff' }}>
              <span style={{ color: '#64748b' }}>التاريخ والوقت:</span>
              <strong style={{ color: '#0f172a' }}>{safeDate} | {safeTime}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0' }}>
              <span style={{ color: '#64748b' }}>مبلغ العربون:</span>
              <strong style={{ color: '#059669' }}>{safeDeposit} درهم</strong>
            </div>
          </div>

          {qrImageUrl && (
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <img
                src={qrImageUrl}
                alt="QR Code"
                style={{ width: 150, height: 150, margin: '0 auto 8px', display: 'block', borderRadius: 16, border: '2px solid #e0e7ff', padding: 8, background: '#ffffff', boxShadow: '0 6px 16px rgba(79,70,229,0.08)' }}
              />
              <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>يُرجى إبراز هذا الرمز عند الوصول للمحل</span>
            </div>
          )}

          <div className="ticket-actions">
            <button
              type="button"
              onClick={() => downloadTicketImage(bookedInfo)}
              className="btn-modern-primary"
              style={{ width: '100%' }}
            >
              تحميل التذكرة كصورة (PNG)
            </button>
            {(() => {
              const calProps = getSmartCalendarProps(bookedInfo);
              return (
                <>
                  <a
                    href={calProps.href}
                    download={calProps.download}
                    target={calProps.target}
                    rel="noreferrer"
                    className="btn-modern-accent"
                    style={{ display: 'block', textAlign: 'center', textDecoration: 'none', padding: 12 }}
                  >
                    إضافة للتقويم (تذكير قبل الموعد بساعتين)
                  </a>

                  {mapsUrl && (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-modern-secondary"
                      style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
                    >
                      فتح موقع المحل على الخريطة ↗
                    </a>
                  )}
                </>
              );
            })()}

                

            {providerWaPhone && (
              <a
                href={buildWhatsAppUrl(`مرحبا ${provider.business_name || ''}، قمت بحجز موعد (${safeTicket}) ليوم ${safeDate} الساعة ${safeTime}.`)}
                target="_blank"
                rel="noreferrer"
                className="btn-modern-secondary"
                style={{ textAlign: 'center', textDecoration: 'none' }}
              >
                إرسال التذكرة عبر واتساب
              </a>
            )}

            {bookedInfo.rescheduleToken && (
              <>
                <button type="button" className="btn-modern-secondary" onClick={() => {
                  setRescheduleDate(bookedInfo.date);
                  setRescheduleTime(bookedInfo.time);
                  setShowReschedule((shown) => !shown);
                }}>
                  تعديل موعد الحجز
                </button>
                {showReschedule && (
                  <form className="ticket-reschedule-form" onSubmit={handleReschedule}>
                    <label>التاريخ<input type="date" min={todayIso} value={rescheduleDate} onChange={(event) => setRescheduleDate(event.target.value)} required /></label>
                    <label>الوقت<input type="time" value={rescheduleTime} onChange={(event) => setRescheduleTime(event.target.value)} required /></label>
                    <button type="submit" className="btn-modern-primary" disabled={rescheduling}>{rescheduling ? 'جارٍ التعديل...' : 'حفظ الموعد الجديد'}</button>
                  </form>
                )}
              </>
            )}
            {msg && <div role="status" className="ticket-feedback">{msg}</div>}
            <button
              type="button"
              onClick={() => setBookedInfo(null)}
              style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: 8, fontFamily: 'inherit' }}
            >
              حجز موعد جديد
            </button>
            {onSelectClient && (
              <button type="button" className="btn-modern-secondary" onClick={onSelectClient}>
                حسابي / حجوزاتي
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
  const wizardSteps = [
    { id: 'service', label: 'الخدمات' },
    { id: 'staff', label: 'الأخصائي' },
    { id: 'datetime', label: 'التاريخ والوقت' },
    { id: 'confirm', label: 'التأكيد' }
  ];
  const activeStepIndex = wizardSteps.findIndex((step) => step.id === currentStep);
  const displayedTotal = Math.round(selectedTotal * (isHappyHour ? (100 - happyHourDiscount) / 100 : 1));
  const continueDisabled = currentStep === 'service'
    ? !selectedSrv
    : currentStep === 'datetime'
      ? !date || !time || checkingSlots || isSelectedDateClosed
      : false;
  const continueLabel = currentStep === 'confirm' ? 'تأكيد الحجز وإرسال الوصل' : 'متابعة ←';
  const backStep = () => {
    if (activeStepIndex <= 0) {
      setViewMode('profile');
      return;
    }
    const previousStep = wizardSteps[Math.max(0, activeStepIndex - 1)];
    if (previousStep) {
      setMsg('');
      setCurrentStep(previousStep.id);
    }
  };
  const startBooking = (nextServiceId = serviceId) => {
    if (nextServiceId) setServiceId(nextServiceId);
    setSelectedAddOns([]);
    setMsg('');
    setCurrentStep('service');
    setViewMode('wizard');
  };
  const renderContinueButton = (className = 'booking-wizard__continue') => (
    <button
      type={currentStep === 'confirm' ? 'submit' : 'button'}
      form={currentStep === 'confirm' ? 'arboon-booking-form' : undefined}
      className={className}
      onClick={currentStep === 'confirm' ? undefined : handleWizardContinue}
      disabled={currentStep === 'confirm' ? loading || isProviderPlanExpired : continueDisabled}
    >
      {currentStep === 'confirm' ? (loading ? 'جاري إرسال الحجز...' : continueLabel) : continueLabel}
    </button>
  );

  if (viewMode === 'profile') {
    const hasCoordinates = provider.latitude !== null && provider.latitude !== undefined && provider.latitude !== ''
      && provider.longitude !== null && provider.longitude !== undefined && provider.longitude !== ''
      && Number.isFinite(Number(provider.latitude)) && Number.isFinite(Number(provider.longitude));
    const googleMapsUrl = String(provider.google_maps_url || '');
    const mapUrlCoordinates = googleMapsUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)
      || googleMapsUrl.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
    const lat = hasCoordinates
      ? Number(provider.latitude)
      : mapUrlCoordinates
        ? Number(mapUrlCoordinates[1])
        : 31.6295;
    const lng = hasCoordinates
      ? Number(provider.longitude)
      : mapUrlCoordinates
        ? Number(mapUrlCoordinates[2])
        : -7.9811;
    const hasMapInfo = provider.latitude !== null && provider.latitude !== undefined && provider.latitude !== ''
      || Boolean(provider.google_maps_url)
      || Boolean(provider.city);
    const directionsUrl = provider.google_maps_url
      || `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    const weekDays = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const isWeeklyOff = (dayIndex) => weeklyOff.some((day) => String(day) === String(dayIndex) || day === weekDays[dayIndex]);
    const openHours = sortedWorkHours.length > 0
      ? `${sortedWorkHours[0]} – ${sortedWorkHours.at(-1)}`
      : 'غير محددة';

    return (
      <div className="booking-wizard store-profile" style={{ ...pageFont, '--booking-surface': 'var(--surface)', '--booking-soft': 'var(--surface-soft)', '--booking-text': 'var(--text)', '--booking-muted': 'var(--muted)', '--booking-border': 'var(--border)' }}>
        <style>{`
          .store-profile { max-width: 1120px; margin: 20px auto; padding: 0 20px 112px; box-sizing: border-box; color: var(--booking-text); }
          .store-profile__hero { display: grid; gap: 18px; margin-bottom: 20px; }
          .store-profile__hero-copy { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; }
          .store-profile__title { margin: 0; font-size: clamp(25px, 4vw, 36px); line-height: 1.3; }
          .store-profile__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin-top: 8px; color: var(--booking-muted); font-size: 14px; }
          .store-profile__rating { color: var(--booking-text); font-weight: 800; }
          .store-profile__map { color: var(--accent); font-weight: 750; text-decoration: none; }
          .store-profile__gallery { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: 150px; gap: 10px; }
          .store-profile__gallery-item { min-width: 0; min-height: 0; overflow: hidden; padding: 0; border: 0; border-radius: 16px; background: var(--booking-soft); cursor: pointer; }
          .store-profile__gallery-item img { width: 100%; height: 100%; display: block; object-fit: cover; border-radius: 16px; cursor: pointer; }
          .store-profile__gallery-fallback { width: 100%; height: 100%; display: grid; place-items: center; background: radial-gradient(circle at 75% 20%, color-mix(in srgb, var(--accent) 45%, transparent), transparent 36%), linear-gradient(135deg, color-mix(in srgb, var(--accent) 82%, #172554), #111827); color: #fff; font-size: clamp(30px, 8vw, 58px); font-weight: 900; }
          .store-profile__lightbox { position: fixed; inset: 0; z-index: 1000; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-rows: auto minmax(0, 1fr) auto; align-items: center; justify-items: center; gap: 16px; padding: 24px; box-sizing: border-box; background: rgba(0, 0, 0, .94); color: #fff; }
          .store-profile__lightbox-image { grid-column: 2; grid-row: 2; max-width: min(100%, 1200px); max-height: 82vh; object-fit: contain; }
          .store-profile__lightbox-close { grid-column: 3; grid-row: 1; justify-self: end; }
          .store-profile__lightbox-nav, .store-profile__lightbox-close { min-width: 44px; min-height: 44px; border: 1px solid rgba(255,255,255,.55); border-radius: 999px; background: rgba(255,255,255,.12); color: #fff; font: inherit; font-size: 24px; cursor: pointer; }
          .store-profile__lightbox-count { grid-column: 2; grid-row: 3; font-weight: 750; }
          .store-profile__lightbox-previous { grid-column: 1; grid-row: 2; }
          .store-profile__lightbox-next { grid-column: 3; grid-row: 2; }
          .store-profile__directions { display: inline-flex; min-height: 42px; align-items: center; justify-content: center; padding: 9px 16px; border-radius: 999px; background: var(--accent); color: var(--page); font-weight: 800; text-align: center; text-decoration: none; }
          .store-profile__location-map { width: 100%; height: 240px; border: 0; border-radius: 16px; }
          .store-profile__cover { min-height: 280px; display: grid; place-items: center; border-radius: 22px; background: radial-gradient(circle at 75% 20%, color-mix(in srgb, var(--accent) 45%, transparent), transparent 36%), linear-gradient(135deg, color-mix(in srgb, var(--accent) 82%, #172554), #111827); color: #fff; text-align: center; }
          .store-profile__cover span { font-size: clamp(30px, 8vw, 58px); font-weight: 900; }
          .store-profile__anchors { position: sticky; top: 0; z-index: 20; display: flex; gap: 8px; overflow-x: auto; padding: 12px 0; margin-bottom: 24px; border-bottom: 1px solid var(--booking-border); background: var(--booking-surface); scrollbar-width: thin; }
          .store-profile__anchors a { flex: 0 0 auto; padding: 9px 15px; border: 1px solid var(--booking-border); border-radius: 999px; color: var(--booking-text); font-size: 13px; font-weight: 750; text-decoration: none; }
          .store-profile__layout { display: grid; grid-template-columns: minmax(0, 1fr) 350px; gap: 28px; align-items: start; }
          .store-profile__main { display: grid; gap: 22px; min-width: 0; }
          .store-profile__section, .store-profile__summary { padding: 22px; border: 1px solid var(--booking-border); border-radius: 22px; background: var(--booking-surface); color: var(--booking-text); box-shadow: var(--shadow-card); scroll-margin-top: 82px; }
          .store-profile__section h2 { margin: 0 0 16px; font-size: 21px; }
          .store-profile__service { display: flex; align-items: center; gap: 14px; padding: 15px 0; border-top: 1px solid var(--booking-border); }
          .store-profile__service:first-of-type { border-top: 0; }
          .store-profile__service-info { flex: 1; min-width: 0; }
          .store-profile__service-info strong, .store-profile__service-info span { display: block; }
          .store-profile__service-info span { margin-top: 5px; color: var(--booking-muted); font-size: 13px; }
          .store-profile__deposit { padding: 6px 10px; border-radius: 999px; background: var(--booking-soft); color: var(--booking-text); font-size: 12px; font-weight: 750; white-space: nowrap; }
          .store-profile__pill-button { min-height: 39px; padding: 8px 17px; border: 0; border-radius: 999px; background: var(--accent); color: var(--page); font: inherit; font-weight: 800; cursor: pointer; white-space: nowrap; }
          .store-profile__team { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 18px; }
          .store-profile__staff { display: grid; justify-items: center; gap: 7px; text-align: center; }
          .store-profile__avatar { width: 76px; height: 76px; display: grid; place-items: center; overflow: hidden; border: 1px solid var(--booking-border); border-radius: 50%; background: var(--booking-soft); color: var(--booking-text); font-size: 23px; font-weight: 800; }
          .store-profile__avatar img { width: 100%; height: 100%; object-fit: cover; }
          .store-profile__staff span { color: var(--booking-muted); font-size: 12px; }
          .store-profile__review { padding: 15px 0; border-top: 1px solid var(--booking-border); }
          .store-profile__review:first-of-type { border-top: 0; }
          .store-profile__review-head { display: flex; justify-content: space-between; gap: 12px; }
          .store-profile__review-rating { color: var(--accent); font-weight: 800; white-space: nowrap; }
          .store-profile__review p { margin: 8px 0 0; color: var(--booking-muted); line-height: 1.7; white-space: pre-wrap; }
          .store-profile__form { display: grid; gap: 12px; padding-top: 18px; margin-top: 10px; border-top: 1px solid var(--booking-border); }
          .store-profile__form label { display: grid; gap: 6px; font-size: 13px; font-weight: 700; }
          .store-profile__form input, .store-profile__form textarea, .store-profile__form select { width: 100%; box-sizing: border-box; }
          .store-profile__hours { display: grid; grid-template-columns: 1fr auto; gap: 10px; }
          .store-profile__hours-row { display: contents; }
          .store-profile__hours-row span:last-child { color: var(--booking-muted); text-align: left; }
          .store-profile__summary { position: sticky; top: 24px; }
          .store-profile__summary h2 { margin: 0; font-size: 20px; }
          .store-profile__summary-rating { padding: 14px 0; margin: 13px 0; border-block: 1px solid var(--booking-border); font-weight: 750; }
          .store-profile__summary p { margin: 8px 0; color: var(--booking-muted); line-height: 1.7; }
          .store-profile__summary .store-profile__pill-button { width: 100%; margin-top: 14px; }
          @media (max-width: 899px) {
            .store-profile { margin-top: 6px; padding: 0 14px 120px; }
            .store-profile__gallery { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: 130px; gap: 7px; }
            .store-profile__cover { min-height: 220px; border-radius: 17px; }
            .store-profile__layout { grid-template-columns: 1fr; gap: 18px; }
            .store-profile__summary { position: static; grid-row: 1; }
            .store-profile__section, .store-profile__summary { padding: 17px; border-radius: 18px; }
            .store-profile__service { flex-wrap: wrap; }
            .store-profile__service-info { flex-basis: calc(100% - 130px); }
            .store-profile__deposit { margin-inline-start: auto; }
            .store-profile__anchors { margin-bottom: 18px; }
          }
          @media (max-width: 480px) {
            .store-profile__gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 120px; }
            .store-profile__lightbox { grid-template-columns: 44px minmax(0, 1fr) 44px; gap: 8px; padding: 12px; }
            .store-profile__lightbox-nav { min-width: 40px; min-height: 40px; }
            .store-profile__lightbox-close { min-width: 40px; min-height: 40px; }
            .store-profile__service { gap: 9px; }
            .store-profile__service-info { flex-basis: 100%; }
            .store-profile__deposit { margin-inline-start: 0; }
          }
        `}</style>
        <header className="store-profile__hero">
          <div className="store-profile__hero-copy">
            <div>
              <h1 className="store-profile__title">{provider.business_name || 'المحل'}</h1>
              <div className="store-profile__meta">
                <span className="store-profile__rating">{avgRating ? `★ ${avgRating}` : 'لا توجد تقييمات بعد'}{avgRating && <span style={{ fontWeight: 500 }}> ({reviews.length} تقييم)</span>}</span>
                {provider.city && <span>{provider.city}</span>}
                {mapsUrl && <a className="store-profile__map" href={mapsUrl} target="_blank" rel="noreferrer">عرض الموقع على الخريطة ↗</a>}
              </div>
            </div>
          </div>
          {galleryImages.length > 0 ? (
            <div className="store-profile__gallery" aria-label="صور المحل">
              {galleryImages.slice(0, 5).map((image, index) => (
                <button type="button" className="store-profile__gallery-item" key={`${image}-${index}`} onClick={() => setLightboxIndex(index)} aria-label={`عرض الصورة ${index + 1} بحجم كامل`}>
                  {failedGalleryImages.has(image) ? (
                    <span className="store-profile__gallery-fallback" aria-label={provider.business_name || 'المحل'}>
                      {String(provider.business_name || 'عربون').charAt(0)}
                    </span>
                  ) : (
                    <img
                      src={image}
                      alt={`${provider.business_name || 'المحل'}${index ? ` - صورة ${index + 1}` : ''}`}
                      onError={() => setFailedGalleryImages((failed) => new Set(failed).add(image))}
                    />
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="store-profile__cover" aria-label={`غلاف ${provider.business_name || 'المحل'}`}>
              <span>{provider.business_name || 'عربون'}</span>
            </div>
          )}
        </header>

        <nav className="store-profile__anchors" aria-label="أقسام ملف المحل">
          <a href="#store-services">الخدمات</a>
          <a href="#store-team">فريق العمل</a>
          <a href="#store-reviews">التقييمات</a>
          <a href="#store-about">حول وأوقات العمل</a>
        </nav>

        <div className="store-profile__layout">
          <main className="store-profile__main">
            <section className="store-profile__section" id="store-services" aria-labelledby="store-services-title">
              <h2 id="store-services-title">الخدمات</h2>
              {services.length === 0 ? <p style={{ color: 'var(--booking-muted)' }}>لا توجد خدمات متاحة حالياً.</p> : services.map((service) => (
                <article className="store-profile__service" key={service.id}>
                  <div className="store-profile__service-info">
                    <strong>{service.title}</strong>
                    <span>{formatDuration(service.duration_minutes || service.duration)} · {service.total_price || service.price || 0} درهم</span>
                  </div>
                  <span className="store-profile__deposit">{Number(service.deposit_amount) > 0 ? `العربون ${service.deposit_amount} درهم` : 'الدفع عند الحجز'}</span>
                  <button type="button" className="store-profile__pill-button" onClick={() => startBooking(service.id)}>احجز</button>
                </article>
              ))}
            </section>

            <section className="store-profile__section" id="store-team" aria-labelledby="store-team-title">
              <h2 id="store-team-title">فريق العمل</h2>
              {bookingStaffList.length > 0 ? (
                <div className="store-profile__team">
                  {bookingStaffList.map((staff) => {
                    const avatar = staff.avatar_url || staff.photo_url || staff.image_url;
                    return (
                      <article className="store-profile__staff" key={staff.id}>
                        <div className="store-profile__avatar">{avatar ? <img src={avatar} alt="" /> : String(staff.name || 'أ').charAt(0)}</div>
                        <strong>{staff.name}</strong>
                        <span>{staff.specialty || 'أخصائي'}</span>
                      </article>
                    );
                  })}
                </div>
              ) : <p style={{ color: 'var(--booking-muted)' }}>سيتم عرض أعضاء الفريق هنا عند توفرهم.</p>}
            </section>

            <section className="store-profile__section" id="store-reviews" aria-labelledby="store-reviews-title">
              <h2 id="store-reviews-title">التقييمات</h2>
              <p style={{ margin: '0 0 8px', color: 'var(--booking-muted)' }}>
                {avgRating ? <><strong style={{ color: 'var(--booking-text)' }}>★ {avgRating}</strong> من 5 · {reviews.length} تقييم</> : 'لا توجد تقييمات بعد'}
              </p>
              {reviewsSummary && <p role="status" style={{ padding: 12, borderRadius: 14, background: 'var(--booking-soft)' }}>{reviewsSummary}</p>}
              {reviews.length > 0 && <button type="button" className="btn-modern-secondary" style={{ borderRadius: 999, marginBottom: 8 }} onClick={handleSummarizeReviewsAI} disabled={summarizingReviews}>{summarizingReviews ? 'جارٍ التلخيص...' : 'تلخيص التقييمات'}</button>}
              {reviews.length > 0 ? reviews.map((review, index) => (
                <article className="store-profile__review" key={review.id || `${review.client_name}-${index}`}>
                  <div className="store-profile__review-head">
                    <strong>{review.client_name || 'عميل'}</strong>
                    <span className="store-profile__review-rating">★ {Number(review.rating) || 0}/5</span>
                  </div>
                  {review.comment && <p>{review.comment}</p>}
                </article>
              )) : <p style={{ color: 'var(--booking-muted)' }}>كن أول من يشارك تجربته مع هذا المحل.</p>}
              <form className="store-profile__form" onSubmit={handleAddReview}>
                <strong>شاركنا تقييمك</strong>
                <label>الاسم<input className="input-modern" value={revName} onChange={(event) => setRevName(event.target.value)} required /></label>
                <label>التقييم<select className="input-modern" value={revRating} onChange={(event) => setRevRating(Number(event.target.value))}><option value={5}>5 - ممتاز</option><option value={4}>4 - جيد جداً</option><option value={3}>3 - جيد</option><option value={2}>2 - مقبول</option><option value={1}>1 - ضعيف</option></select></label>
                <label>تعليقك<textarea className="input-modern" rows={3} value={revComment} onChange={(event) => setRevComment(event.target.value)} /></label>
                <button type="submit" className="store-profile__pill-button" disabled={sendingRev}>{sendingRev ? 'جارٍ الإرسال...' : 'إرسال التقييم'}</button>
              </form>
            </section>

            <section className="store-profile__section" id="store-about" aria-labelledby="store-about-title">
              <h2 id="store-about-title">حول وأوقات العمل</h2>
              <p style={{ marginTop: 0, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{provider.bio || 'لا توجد نبذة مضافة لهذا المحل.'}</p>
              <h3 style={{ margin: '20px 0 12px', fontSize: 16 }}>أوقات العمل</h3>
              <div className="store-profile__hours">
                {weekDays.map((day, index) => (
                  <div className="store-profile__hours-row" key={day}>
                    <span>{day}</span><span>{isWeeklyOff(index) ? 'مغلق' : openHours}</span>
                  </div>
                ))}
              </div>
              {hasMapInfo && (
                <div style={{ marginTop: 22 }}>
                  <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>الموقع</h3>
                  <div style={{ position: 'relative', width: '100%', height: '230px', borderRadius: '16px', overflow: 'hidden' }}>
                    <iframe
                      title={`موقع ${provider.business_name || 'المحل'} على الخريطة`}
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.008}%2C${lat - 0.006}%2C${lng + 0.008}%2C${lat + 0.006}&layer=mapnik&marker=${lat}%2C${lng}`}
                      style={{ border: 0, width: '100%', height: '290px', display: 'block', pointerEvents: 'none' }}
                      loading="lazy"
                    />
                    <a
                      href={directionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`افتح موقع ${provider.business_name || 'المحل'} في خرائط جوجل`}
                      style={{ position: 'absolute', inset: 0, zIndex: 1 }}
                    />
                  </div>
                  {provider.city && <p style={{ margin: '12px 0' }}>{provider.city}</p>}
                  <a className="store-profile__directions" href={directionsUrl} target="_blank" rel="noreferrer">
                    الحصول على الاتجاهات في خرائط جوجل
                  </a>
                </div>
              )}
            </section>
          </main>

          <aside className="store-profile__summary" aria-label="ملخص المحل والحجز">
            <h2>{provider.business_name || 'المحل'}</h2>
            <div className="store-profile__summary-rating">{avgRating ? `★ ${avgRating} / 5 · ${reviews.length} تقييم` : 'لا توجد تقييمات بعد'}</div>
            <p>{provider.city || 'المدينة غير محددة'}</p>
            {mapsUrl && <a className="store-profile__map" href={mapsUrl} target="_blank" rel="noreferrer">عرض الموقع على الخريطة ↗</a>}
            <button type="button" className="store-profile__pill-button" onClick={() => startBooking()}>احجز الآن</button>
          </aside>
        </div>
        {lightboxIndex !== null && galleryImages[lightboxIndex] && (
          <div className="store-profile__lightbox" role="dialog" aria-modal="true" aria-label="معرض صور المحل">
            <button type="button" className="store-profile__lightbox-close" onClick={() => setLightboxIndex(null)} aria-label="إغلاق">×</button>
            <button
              type="button"
              className="store-profile__lightbox-nav store-profile__lightbox-previous"
              onClick={() => setLightboxIndex((index) => (index - 1 + galleryImages.length) % galleryImages.length)}
              aria-label="الصورة السابقة"
            >
              ‹
            </button>
            <img className="store-profile__lightbox-image" src={galleryImages[lightboxIndex]} alt={`${provider.business_name || 'المحل'} - صورة ${lightboxIndex + 1}`} />
            <button
              type="button"
              className="store-profile__lightbox-nav store-profile__lightbox-next"
              onClick={() => setLightboxIndex((index) => (index + 1) % galleryImages.length)}
              aria-label="الصورة التالية"
            >
              ›
            </button>
            <span className="store-profile__lightbox-count">{lightboxIndex + 1} / {galleryImages.length}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="booking-wizard" style={{ ...pageFont, '--booking-surface': 'var(--surface)', '--booking-soft': 'var(--surface-soft)', '--booking-text': 'var(--text)', '--booking-muted': 'var(--muted)', '--booking-border': 'var(--border)' }}>
      <style>{`
        .booking-wizard { width: 100%; max-width: 1120px; margin: 20px auto; padding: 0 20px 36px; box-sizing: border-box; color: var(--booking-text); }
        .booking-wizard__topbar { display: flex; align-items: center; gap: 20px; padding: 12px 0 22px; border-bottom: 1px solid var(--booking-border); margin-bottom: 24px; }
        .booking-wizard__back { border: 0; background: transparent; color: var(--booking-text); font: inherit; font-weight: 700; white-space: nowrap; cursor: pointer; }
        .booking-wizard__back:disabled { opacity: .4; cursor: default; }
        .booking-wizard__crumbs { display: flex; justify-content: space-between; gap: 10px; width: 100%; overflow-x: auto; }
        .booking-wizard__crumb { color: var(--booking-muted); font-size: 13px; font-weight: 650; white-space: nowrap; }
        .booking-wizard__crumb.is-active { color: var(--accent); font-weight: 850; }
        .booking-wizard__layout { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 28px; align-items: start; }
        .booking-wizard__main { min-width: 0; }
        .booking-wizard__heading { margin: 0 0 18px; font-size: clamp(22px, 3vw, 29px); line-height: 1.35; }
        .booking-wizard__subheading { margin: -10px 0 20px; color: var(--booking-muted); font-size: 14px; }
        .booking-wizard__card { padding: 20px; border: 1px solid var(--booking-border); border-radius: 20px; background: var(--booking-surface); color: var(--booking-text); box-shadow: var(--shadow-card); }
        .booking-wizard__service, .booking-wizard__staff { display: flex; align-items: center; gap: 15px; padding: 17px; margin-bottom: 12px; border: 1px solid var(--booking-border); border-radius: 18px; background: var(--booking-surface); color: var(--booking-text); }
        .booking-wizard__service.is-selected, .booking-wizard__staff.is-selected { border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 15%, transparent); }
        .booking-wizard__service-info, .booking-wizard__staff-info { flex: 1; min-width: 0; }
        .booking-wizard__service-info strong, .booking-wizard__staff-info strong { display: block; font-size: 16px; }
        .booking-wizard__service-info span, .booking-wizard__staff-info span { display: block; margin-top: 5px; color: var(--booking-muted); font-size: 13px; }
        .booking-wizard__deposit { padding: 6px 10px; border-radius: 999px; background: var(--booking-soft); color: var(--booking-text); font-size: 12px; font-weight: 750; white-space: nowrap; }
        .booking-wizard__select { width: 42px; height: 42px; flex: 0 0 42px; border: 1px solid var(--booking-border); border-radius: 50%; background: var(--booking-soft); color: var(--booking-text); font-size: 21px; font-weight: 800; cursor: pointer; }
        .booking-wizard__select.is-selected { border-color: var(--accent); background: var(--accent); color: var(--page); }
        .booking-wizard__staff-avatar { width: 52px; height: 52px; flex: 0 0 52px; display: grid; place-items: center; overflow: hidden; border-radius: 50%; background: var(--booking-soft); color: var(--booking-text); font-size: 18px; font-weight: 800; }
        .booking-wizard__staff-avatar img { width: 100%; height: 100%; object-fit: cover; }
        .booking-wizard__date-strip { display: flex; gap: 9px; overflow-x: auto; padding: 2px 1px 14px; margin-bottom: 12px; }
        .booking-wizard__date { min-width: 68px; min-height: 78px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; border: 1px solid var(--booking-border); border-radius: 16px; background: var(--booking-surface); color: var(--booking-text); cursor: pointer; }
        .booking-wizard__date.is-selected { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--booking-surface)); }
        .booking-wizard__date:disabled { opacity: .45; cursor: not-allowed; }
        .booking-wizard__date span, .booking-wizard__date small { color: var(--booking-muted); font-size: 11px; }
        .booking-wizard__date strong { font-size: 19px; }
        .booking-wizard__time { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; margin: 0 0 9px; border: 1px solid var(--booking-border); border-radius: 14px; background: var(--booking-surface); color: var(--booking-text); font: inherit; font-weight: 750; cursor: pointer; }
        .booking-wizard__time.is-selected { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--booking-surface)); }
        .booking-wizard__time small { color: var(--booking-muted); font-weight: 600; }
        .booking-wizard__summary { position: sticky; top: 24px; padding: 20px; border: 1px solid var(--booking-border); border-radius: 22px; background: var(--booking-surface); color: var(--booking-text); box-shadow: var(--shadow-card); }
        .booking-wizard__provider { display: flex; align-items: center; gap: 13px; padding-bottom: 18px; border-bottom: 1px solid var(--booking-border); }
        .booking-wizard__provider img, .booking-wizard__provider-avatar { width: 54px; height: 54px; flex: 0 0 54px; display: grid; place-items: center; border-radius: 16px; object-fit: cover; background: var(--booking-soft); color: var(--booking-text); font-size: 21px; font-weight: 800; }
        .booking-wizard__provider strong { display: block; font-size: 15px; }
        .booking-wizard__provider span { display: block; margin-top: 4px; color: var(--booking-muted); font-size: 12px; }
        .booking-wizard__summary-list { display: grid; gap: 13px; padding: 17px 0; }
        .booking-wizard__summary-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; font-size: 13px; }
        .booking-wizard__summary-row span { color: var(--booking-muted); }
        .booking-wizard__summary-row strong { text-align: left; }
        .booking-wizard__price { padding-top: 15px; border-top: 1px solid var(--booking-border); }
        .booking-wizard__price strong { font-size: 22px; }
        .booking-wizard__summary .booking-wizard__continue { width: 100%; margin-top: 16px; }
        .booking-wizard__continue { min-height: 48px; padding: 11px 22px; border: 0; border-radius: 999px; background: var(--accent); color: var(--page); font: inherit; font-weight: 800; cursor: pointer; }
        .booking-wizard__continue:disabled { opacity: .5; cursor: not-allowed; }
        .booking-wizard__inline-error { padding: 11px 14px; margin: 0 0 16px; border: 1px solid color-mix(in srgb, #ef4444 35%, var(--booking-border)); border-radius: 13px; background: color-mix(in srgb, #ef4444 8%, var(--booking-surface)); color: var(--booking-text); font-size: 13px; }
        .booking-wizard__field { display: block; margin: 0 0 12px; color: var(--booking-text); font-size: 13px; font-weight: 700; }
        .booking-wizard__field input, .booking-wizard__field textarea { margin-top: 6px; }
        .booking-wizard__auth { padding: 16px; margin-bottom: 18px; border: 1px solid var(--booking-border); border-radius: 17px; background: var(--booking-soft); }
        .booking-wizard__auth-switch { display: flex; gap: 8px; margin: 12px 0; }
        .booking-wizard__auth-switch button { flex: 1; padding: 9px 12px; border: 1px solid var(--booking-border); border-radius: 999px; background: var(--booking-surface); color: var(--booking-text); font: inherit; cursor: pointer; }
        .booking-wizard__auth-switch button.is-active { border-color: var(--accent); background: var(--accent); color: var(--page); }
        .booking-wizard__modal-backdrop { position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center; padding: 20px; background: rgba(0,0,0,.55); }
        .booking-wizard__modal { width: min(100%, 520px); max-height: min(85vh, 700px); overflow: auto; padding: 22px; border: 1px solid var(--booking-border); border-radius: 22px; background: var(--booking-surface); color: var(--booking-text); box-shadow: 0 24px 80px rgba(0,0,0,.28); }
        .booking-wizard__modal-actions { display: flex; gap: 10px; margin-top: 20px; }
        .booking-wizard__modal-actions > * { flex: 1; }
        @media (max-width: 899px) {
          .booking-wizard { margin-top: 6px; padding: 0 14px 120px; }
          .booking-wizard__topbar { gap: 12px; padding-bottom: 15px; margin-bottom: 18px; }
          .booking-wizard__crumb { font-size: 11px; }
          .booking-wizard__layout { grid-template-columns: 1fr; gap: 0; }
          .booking-wizard__summary { display: none; }
          .booking-wizard__card { padding: 16px; }
          .booking-wizard__service, .booking-wizard__staff { padding: 13px; gap: 10px; }
          .booking-wizard__deposit { font-size: 11px; }
          .booking-wizard__mobile-bar { position: fixed; inset-inline: 0; bottom: 0; z-index: 1000; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); border-top: 1px solid var(--booking-border); background: var(--booking-surface); box-shadow: 0 -8px 26px rgba(0,0,0,.1); }
          .booking-wizard__mobile-total span { display: block; color: var(--booking-muted); font-size: 11px; }
          .booking-wizard__mobile-total strong { display: block; margin-top: 2px; font-size: 15px; }
          .booking-wizard__mobile-bar .booking-wizard__continue { min-width: 150px; }
        }
        @media (min-width: 900px) { .booking-wizard__mobile-bar { display: none; } }
      `}</style>
      <header className="booking-wizard__topbar">
        <button type="button" className="booking-wizard__back" onClick={backStep} aria-label="العودة للخطوة السابقة">← رجوع</button>
        <nav className="booking-wizard__crumbs" aria-label="خطوات الحجز">
          {wizardSteps.map((step, index) => (
            <span key={step.id} className={`booking-wizard__crumb${step.id === currentStep ? ' is-active' : ''}`} aria-current={step.id === currentStep ? 'step' : undefined}>
              {index > 0 && <span aria-hidden="true"> &gt; </span>}{step.label}
            </span>
          ))}
        </nav>
      </header>

      <div className="booking-wizard__layout">
        <main className="booking-wizard__main">
          {showRebookBanner && <div role="status" style={{ padding: '11px 14px', margin: '0 0 16px', border: '1px solid var(--booking-border)', borderRadius: 14, background: 'var(--booking-soft)', color: 'var(--booking-text)', fontSize: 13 }}>تم تجهيز تفضيلاتك السابقة — اختر التاريخ والوقت الجديد فقط</div>}
          {msg && currentStep !== 'confirm' && <div className="booking-wizard__inline-error" role="status">{msg}</div>}

          {currentStep === 'service' && (
            <section aria-labelledby="booking-step-title">
              <h1 id="booking-step-title" className="booking-wizard__heading">اختر الخدمة المناسبة</h1>
              <p className="booking-wizard__subheading">اختر الخدمة التي ترغب بحجزها.</p>
              {services.length === 0 ? <div className="booking-wizard__card">لا توجد خدمات متاحة حالياً.</div> : services.map((service) => {
                const selected = String(service.id) === String(serviceId);
                return (
                  <article key={service.id} className={`booking-wizard__service${selected ? ' is-selected' : ''}`}>
                    <div className="booking-wizard__service-info"><strong>{service.title}</strong><span>{formatDuration(service.duration_minutes || service.duration)} · {service.total_price || service.price || 0} درهم</span></div>
                    <span className="booking-wizard__deposit">{service.deposit_amount ? `العربون ${service.deposit_amount} درهم` : 'الدفع عند الحجز'}</span>
                    <button type="button" className={`booking-wizard__select${selected ? ' is-selected' : ''}`} aria-label={selected ? `تم اختيار ${service.title}` : `اختيار ${service.title}`} aria-pressed={selected} onClick={() => { setServiceId(service.id); setSelectedAddOns([]); setMsg(''); }}>{selected ? '✓' : '+'}</button>
                  </article>
                );
              })}
            </section>
          )}

          {currentStep === 'staff' && (
            <section aria-labelledby="booking-step-title">
              <h1 id="booking-step-title" className="booking-wizard__heading">اختر الأخصائي</h1>
              <p className="booking-wizard__subheading">يمكنك اختيار أخصائي أو ترك الاختيار لنا.</p>
              <article className={`booking-wizard__staff${!selectedStaffId ? ' is-selected' : ''}`}>
                <div className="booking-wizard__staff-avatar" aria-hidden="true">✦</div>
                <div className="booking-wizard__staff-info"><strong>أي أخصائي متاح</strong><span>نختار لك أقرب موعد متاح</span></div>
                <button type="button" className={`booking-wizard__select${!selectedStaffId ? ' is-selected' : ''}`} aria-label="اختيار أي أخصائي متاح" aria-pressed={!selectedStaffId} onClick={() => { setSelectedStaffId(''); setTime(''); setMsg(''); }}>{!selectedStaffId ? '✓' : '+'}</button>
              </article>
              {bookingStaffList.map((staff) => {
                const selected = String(staff.id) === String(selectedStaffId);
                const avatar = staff.avatar_url || staff.photo_url || staff.image_url;
                return (
                  <article key={staff.id} className={`booking-wizard__staff${selected ? ' is-selected' : ''}`}>
                    <div className="booking-wizard__staff-avatar">{avatar ? <img src={avatar} alt="" /> : String(staff.name || 'أ').charAt(0)}</div>
                    <div className="booking-wizard__staff-info"><strong>{staff.name}</strong><span>{staff.specialty || 'أخصائي'}{staff.work_start && staff.work_end ? ` · ${staff.work_start.slice(0, 5)}–${staff.work_end.slice(0, 5)}` : ''}</span></div>
                    <button type="button" className={`booking-wizard__select${selected ? ' is-selected' : ''}`} aria-label={selected ? `تم اختيار ${staff.name}` : `اختيار ${staff.name}`} aria-pressed={selected} onClick={() => { setSelectedStaffId(selected ? '' : String(staff.id)); setTime(''); setTimeNotice(null); setMsg(''); }}>{selected ? '✓' : '+'}</button>
                  </article>
                );
              })}
            </section>
          )}

          {currentStep === 'datetime' && (
            <section aria-labelledby="booking-step-title">
              <h1 id="booking-step-title" className="booking-wizard__heading">اختر التاريخ والوقت</h1>
              <p className="booking-wizard__subheading">اختر يوماً ثم موعداً يناسبك.</p>
              <div className="booking-wizard__date-strip" role="group" aria-label="اختر يوماً">
                {dateOptions.map((option) => (
                  <button key={option.iso} type="button" className={`booking-wizard__date${date === option.iso ? ' is-selected' : ''}`} aria-pressed={date === option.iso} disabled={option.closed} onClick={() => { setDate(option.iso); setTime(''); setSelectedHour(''); setSelectedMinute('00'); setTimeNotice(null); setMsg(''); }}>
                    <span>{option.weekday}</span><strong>{option.day}</strong>{option.closed && <small>مغلق</small>}
                  </button>
                ))}
              </div>
              <label className="booking-wizard__field">تاريخ آخر<input type="date" min={todayIso} value={date} onChange={(event) => { setDate(event.target.value); setTime(''); setSelectedHour(''); setSelectedMinute('00'); setTimeNotice(null); setMsg(''); }} className="input-modern" /></label>
              <div className="booking-wizard__card">
                {date && isSelectedDateClosed ? <p role="status">المحل مغلق في هذا اليوم. يرجى اختيار تاريخ آخر.</p>
                  : !date ? <p style={{ margin: 0, color: 'var(--booking-muted)' }}>اختر تاريخاً لعرض الأوقات المتاحة.</p>
                    : checkingSlots ? <p role="status">جاري فحص المواعيد المتاحة...</p>
                      : availableTimeSlots.length > 0 ? (
                        <div role="group" aria-label="الأوقات المتاحة">
                          {availableTimeSlots.map((slot) => (
                            <button key={slot} type="button" className={`booking-wizard__time${time === slot ? ' is-selected' : ''}`} aria-pressed={time === slot} onClick={() => { const [hour, minute] = slot.split(':'); handleDropdownTimeChange(hour, minute); setShowCustomTime(false); setMsg(''); }}>
                              <span>{slot}</span><small>{happyHourDiscount > 0 && happyHourSlots.includes(slot) ? `خصم ${happyHourDiscount}%` : time === slot ? 'تم الاختيار' : 'متاح'}</small>
                            </button>
                          ))}
                        </div>
                      ) : <p role="status" style={{ margin: 0 }}>لا توجد مواعيد متاحة في هذا اليوم، يرجى اختيار تاريخ آخر.</p>}
                {timeNotice && <div className="booking-wizard__inline-error" role="status" style={{ marginTop: 12 }}>{timeNotice.text}{timeNotice.suggested && <button type="button" className="btn-modern-secondary" style={{ marginInlineStart: 10 }} onClick={() => { const [hour, minute] = timeNotice.suggested.split(':'); handleDropdownTimeChange(hour, minute); }}>أقرب وقت: {timeNotice.suggested}</button>}</div>}
                {time && <p role="status" style={{ margin: '12px 0 0', color: 'var(--booking-muted)' }}>الموعد المحدد: {date} · {time}</p>}
              </div>
              {date && !checkingSlots && !isSelectedDateClosed && (
                <div className="booking-wizard__card" style={{ marginTop: 12, padding: 16 }}>
                  <strong style={{ display: 'block', marginBottom: 10 }}>لم تجد التوقيت المناسب في هذا اليوم؟</strong>
                  <button
                    type="button"
                    className="btn-modern-secondary"
                    disabled={!providerWaPhone}
                    onClick={() => window.open(buildWhatsAppUrl(waitlistWaText), '_blank', 'noopener,noreferrer')}
                    style={{ borderRadius: 999 }}
                  >
                    انضم للائحة الانتظار (إشعار عبر واتساب)
                  </button>
                </div>
              )}
              <button type="button" className="btn-modern-secondary" style={{ marginTop: 12, borderRadius: 999 }} onClick={() => setShowCustomTime((shown) => !shown)} aria-expanded={showCustomTime}>{showCustomTime ? 'إخفاء اختيار وقت آخر' : 'اختيار وقت آخر'}</button>
              {showCustomTime && <div style={{ display: 'flex', gap: 10, marginTop: 10 }}><label className="booking-wizard__field" style={{ flex: 1 }}>الساعة<select className="input-modern" value={selectedHour} onChange={(event) => handleDropdownTimeChange(event.target.value, selectedMinute)}><option value="">--</option>{hourOptions.map((hour) => <option key={hour} value={hour}>{hour}</option>)}</select></label><label className="booking-wizard__field" style={{ flex: 1 }}>الدقيقة<select className="input-modern" value={selectedMinute} disabled={!selectedHour} onChange={(event) => handleDropdownTimeChange(selectedHour, event.target.value)}>{minuteOptions.map((minute) => <option key={minute} value={minute}>{minute}</option>)}</select></label></div>}
            </section>
          )}

          {currentStep === 'confirm' && (
            <section aria-labelledby="booking-step-title">
              <h1 id="booking-step-title" className="booking-wizard__heading">تأكيد الحجز</h1>
              <p className="booking-wizard__subheading">أكمل بياناتك وأرفق وصل تحويل العربون لإرسال طلب الحجز.</p>
              <form id="arboon-booking-form" onSubmit={handleSubmit} className="booking-wizard__card">
                <section className="booking-wizard__auth" aria-label="تسجيل الدخول أو إنشاء حساب">
                  {!authUser ? <>
                    <strong>يلزم تسجيل الدخول قبل الحجز</strong>
                    <p style={{ margin: '6px 0', color: 'var(--booking-muted)', fontSize: 13 }}>أنشئ حساباً أو سجّل الدخول بحساب العميل للمتابعة.</p>
                    <div className="booking-wizard__auth-switch"><button type="button" className={authMode === 'register' ? 'is-active' : ''} onClick={() => setAuthMode('register')}>حساب جديد</button><button type="button" className={authMode === 'login' ? 'is-active' : ''} onClick={() => setAuthMode('login')}>لدي حساب مسبقاً</button></div>
                    {authMode === 'register' && <input type="text" placeholder="الاسم الكامل *" value={authName} onChange={(event) => setAuthName(event.target.value)} className="input-modern" style={{ marginBottom: 9 }} />}
                    <input type="email" placeholder="البريد الإلكتروني *" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} className="input-modern" style={{ marginBottom: 9 }} autoComplete="email" />
                    {authMode === 'register' && <input type="tel" placeholder="رقم الهاتف *" value={authPhone} onChange={(event) => setAuthPhone(event.target.value)} className="input-modern" style={{ marginBottom: 9 }} autoComplete="tel" />}
                    <input type="password" minLength={6} placeholder="كلمة المرور (6 أحرف على الأقل) *" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} className="input-modern" style={{ marginBottom: 9 }} autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} />
                    {authMode === 'login' && <button type="button" disabled={resettingPassword} onClick={handleResetPassword} style={{ display: 'block', marginBottom: 10, border: 0, background: 'transparent', color: 'var(--accent)', font: 'inherit', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>{resettingPassword ? 'جاري إرسال الرابط...' : 'نسيت كلمة المرور؟'}</button>}
                    <button type="button" disabled={authLoading} onClick={handleQuickClientAuth} className="btn-modern-primary" style={{ width: '100%', borderRadius: 999 }}>{authLoading ? 'جاري المعالجة...' : authMode === 'register' ? 'إنشاء الحساب بالبريد الإلكتروني' : 'تسجيل الدخول'}</button>
                    {clientAuthMessage && <p role="status" style={{ margin: '10px 0 0', color: 'var(--booking-muted)', fontSize: 12 }}>{clientAuthMessage}</p>}
                  </> : <>
                    <strong style={{ display: 'block', marginBottom: 10 }}>حساب موثّق عبر Supabase Auth</strong><p style={{ margin: 0, color: 'var(--booking-muted)', fontSize: 13 }}>{authUser.email || clientSession?.email}</p>
                    <button type="button" onClick={async () => { const { error } = await supabase.auth.signOut(); if (error) { setClientAuthMessage('تعذر تسجيل الخروج: ' + error.message); return; } localStorage.removeItem('arboon_client_session'); setClientSession(null); setName(''); setPhone(''); }} className="btn-modern-secondary" style={{ marginTop: 10, borderRadius: 999 }}>تغيير الحساب</button>
                  </>}
                </section>

                {authUser && <><label className="booking-wizard__field">الاسم الكامل<input type="text" required minLength={2} value={name} onChange={(event) => setName(event.target.value)} className="input-modern" autoComplete="name" /></label><label className="booking-wizard__field">رقم الهاتف والواتساب<input type="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} className="input-modern" autoComplete="tel" placeholder="06XXXXXXXX" /></label></>}

                {(provider.intake_question || provider.intake_question_2) && <section style={{ margin: '18px 0' }} aria-label="معلومات قبل الموعد"><h2 style={{ fontSize: 16 }}>معلومات قبل الموعد</h2>{provider.intake_question && <label className="booking-wizard__field">{provider.intake_question}<textarea rows="3" value={intakeAnswer} onChange={(event) => setIntakeAnswer(event.target.value)} className="input-modern" /></label>}{provider.intake_question_2 && <label className="booking-wizard__field">{provider.intake_question_2}<textarea rows="3" value={intakeAnswer2} onChange={(event) => setIntakeAnswer2(event.target.value)} className="input-modern" /></label>}</section>}

                <section style={{ margin: '18px 0' }} aria-label="تفاصيل تحويل العربون"><h2 style={{ fontSize: 16 }}>تحويل العربون</h2>{paymentList.length > 0 ? paymentList.map((payment, index) => <div key={`${payment.account}-${index}`} className="booking-wizard__service" style={{ marginBottom: 9 }}><div className="booking-wizard__service-info"><strong>{payment.bank}</strong><span dir="ltr">{payment.account}</span></div><button type="button" className="btn-modern-secondary" style={{ borderRadius: 999 }} onClick={() => copyAccount(payment.account)}>{copiedAcc === payment.account ? 'تم النسخ' : 'نسخ'}</button></div>) : <p style={{ color: 'var(--booking-muted)', fontSize: 13 }}>لا توجد بيانات تحويل مسجلة لهذا المحل.</p>}<p style={{ color: 'var(--booking-muted)', fontSize: 13 }}>مبلغ العربون المطلوب: <strong>{selectedSrv?.deposit_amount || 0} درهم</strong></p></section>

                <label className="booking-wizard__field" htmlFor="booking-receipt-upload">إرفاق صورة وصل التحويل</label>
                <label className="upload-dropzone" htmlFor="booking-receipt-upload" style={{ marginBottom: 16 }}>{receiptPreview ? <img className="upload-preview" src={receiptPreview} alt="معاينة صورة وصل التحويل" /> : <span className="upload-dropzone__icon" aria-hidden="true">↑</span>}<span className="upload-dropzone__copy"><strong>{file ? 'تم اختيار صورة الوصل' : 'اضغط لاختيار صورة وصل التحويل'}</strong><span>{file ? file.name : 'JPG أو PNG أو WEBP — حتى 3 ميجابايت'}</span></span><input id="booking-receipt-upload" className="upload-dropzone__input" type="file" accept="image/jpeg,image/png,image/webp,image/jpg" onChange={(event) => setFile(event.target.files ? event.target.files.item(0) : null)} /></label>
                {msg && <div role="status" className="booking-wizard__inline-error">{msg}</div>}
                {isProviderPlanExpired ? <div role="status" className="booking-wizard__inline-error">استقبال الحجوزات الإلكترونية متوقف مؤقتاً لهذا المحل.</div> : <button type="submit" disabled={loading || isSelectedDateClosed} className="booking-wizard__continue" style={{ width: '100%' }}>{loading ? 'جاري إرسال الحجز...' : 'تأكيد الحجز وإرسال الوصل'}</button>}
                {providerWaPhone && <a href={buildWhatsAppUrl(inquiryWaText)} target="_blank" rel="noreferrer" className="btn-modern-secondary" style={{ display: 'block', marginTop: 12, borderRadius: 999, textAlign: 'center', textDecoration: 'none' }}>تواصل مع المحل للاستفسار</a>}
              </form>
            </section>
          )}
        </main>

        <aside className="booking-wizard__summary" aria-label="ملخص الحجز">
          <div className="booking-wizard__provider">{provider.logo_url ? <img src={provider.logo_url} alt="" /> : <span className="booking-wizard__provider-avatar">{String(provider.business_name || 'ع').charAt(0)}</span>}<div><strong>{provider.business_name || 'صفحة الحجز'}</strong><span>{provider.city || 'الموقع غير محدد'}</span></div></div>
          <div className="booking-wizard__summary-list">
            <div className="booking-wizard__summary-row"><span>الخدمة</span><strong>{selectedSrv?.title || 'لم يتم الاختيار'}</strong></div>
            <div className="booking-wizard__summary-row"><span>الأخصائي</span><strong>{chosenStaffObj?.name || (bookingStaffList.length ? 'أي أخصائي متاح' : '—')}</strong></div>
            <div className="booking-wizard__summary-row"><span>التاريخ والوقت</span><strong>{date ? `${date}${time ? ` · ${time}` : ''}` : 'لم يتم الاختيار'}</strong></div>
            {selectedAddOns.length > 0 && <div className="booking-wizard__summary-row"><span>الإضافات</span><strong>{applicableAddOns.filter((addOn) => selectedAddOns.includes(String(addOn.id))).map((addOn) => addOn.name).join('، ')}</strong></div>}
          </div>
          <div className="booking-wizard__summary-row booking-wizard__price"><span>الإجمالي</span><strong>{selectedSrv ? `${displayedTotal} درهم` : '—'}</strong></div>
          <div className="booking-wizard__summary-row" style={{ marginTop: 12 }}><span>العربون</span><strong>{selectedSrv ? `${selectedSrv.deposit_amount || 0} درهم` : '—'}</strong></div>
          {renderContinueButton()}
        </aside>
      </div>

      <div className="booking-wizard__mobile-bar"><div className="booking-wizard__mobile-total"><span>الإجمالي · العربون {selectedSrv?.deposit_amount || 0} درهم</span><strong>{selectedSrv ? `${displayedTotal} درهم` : '—'}</strong></div>{renderContinueButton()}</div>

      {showAddOnsModal && <div className="booking-wizard__modal-backdrop" role="presentation" onClick={() => setShowAddOnsModal(false)}><section className="booking-wizard__modal" role="dialog" aria-modal="true" aria-labelledby="booking-addons-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="booking-addons-title" className="booking-wizard__heading" style={{ fontSize: 22 }}>هل تود إضافة خدمة إضافية؟</h2><p style={{ color: 'var(--booking-muted)', fontSize: 13 }}>يمكنك اختيار إضافة أو المتابعة بدون إضافات.</p>
        {applicableAddOns.map((addOn) => { const addOnId = String(addOn.id); return <label key={addOnId} className="booking-wizard__service" style={{ cursor: 'pointer' }}><input type="checkbox" checked={selectedAddOns.includes(addOnId)} onChange={(event) => setSelectedAddOns((current) => event.target.checked ? [...current, addOnId] : current.filter((id) => id !== addOnId))} /><div className="booking-wizard__service-info"><strong>{addOn.name}</strong><span>+{Number(addOn.price) || 0} درهم</span></div></label>; })}
        <div className="booking-wizard__modal-actions"><button type="button" className="btn-modern-secondary" style={{ borderRadius: 999 }} onClick={() => { setSelectedAddOns([]); setShowAddOnsModal(false); setCurrentStep('confirm'); }}>لا، شكراً / متابعة</button><button type="button" className="booking-wizard__continue" onClick={() => { setShowAddOnsModal(false); setCurrentStep('confirm'); }}>متابعة</button></div>
      </section></div>}
    </div>
  );
}
