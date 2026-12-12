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
  const [serviceId, setServiceId] = useState(services && services.length > 0 ? services.at(0).id : '');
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
          if (parsed.client_name && typeof setClientName === 'function') {
            setClientName(parsed.client_name);
          }
          if (parsed.client_phone && typeof setClientPhone === 'function') {
            setClientPhone(parsed.client_phone);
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
  const currentStep = (date && time) ? 3 : serviceId ? 2 : 1;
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
      .eq('project_id', provider.id)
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
    const { data: authData, error: authError } = await supabase.auth.getSession();
    if (authError) {
      return alert('تعذر التحقق من تسجيل الدخول: ' + authError.message);
    }
    if (!authData.session?.user) {
      return alert('يلزم تسجيل الدخول أو إنشاء حساب بالبريد الإلكتروني قبل إتمام الحجز.');
    }

    const activeAuthUser = authData.session.user;
    const savedClientProfile = clientSession?.id === activeAuthUser.id ? clientSession : null;
    const clientName = activeAuthUser.user_metadata?.full_name || savedClientProfile?.full_name || name.trim();
    const storedPhone = activeAuthUser.user_metadata?.phone || '';
    let clientPhone = storedPhone.replace(/\D/g, '').length >= 8
      ? storedPhone
      : savedClientProfile?.phone || phone.trim();
    if (clientName.trim().length < 2) {
      return alert('يرجى إدخال الاسم الكامل في ملفك الشخصي لإتمام الحجز.');
    }
    if (clientPhone.replace(/\D/g, '').length < 8) {
      setClientAuthMessage('أدخل رقم هاتف صالحاً للتواصل والواتساب أدناه؛ سيُحفظ في ملفك الشخصي قبل إتمام الحجز.');
      return;
    }
    if (storedPhone.replace(/\D/g, '').length < 8) {
      clientPhone = clientPhone.trim().replace(/\s+/g, '');
      const { data: updatedAuth, error: profileError } = await supabase.auth.updateUser({
        data: {
          ...(activeAuthUser.user_metadata || {}),
          full_name: clientName.trim(),
          phone: clientPhone
        }
      });
      if (profileError) {
        setClientAuthMessage('تعذر حفظ رقم الهاتف في ملفك الشخصي: ' + profileError.message);
        return;
      }
      const updatedUser = updatedAuth.user || activeAuthUser;
      setAuthUser(updatedUser);
      setClientSession({
        id: updatedUser.id,
        email: updatedUser.email || '',
        full_name: updatedUser.user_metadata?.full_name || clientName.trim(),
        phone: updatedUser.user_metadata?.phone || clientPhone
      });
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
          staff_id: finalStaffObj && !finalStaffObj.provider_staff_member ? finalStaffObj.id : null,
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
  return (
    <div className="card-modern booking-page max-w-6xl mx-auto px-4 sm:px-6 pb-28" style={{ ...pageFont, width: '100%', maxWidth: 'none', margin: '0 auto', overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none', paddingBottom: 112 }}>

      <header className="booking-hero">
        <div className="booking-hero__heading">
          <div>
            <span className="booking-hero__eyebrow">احجز موعدك بسهولة</span>
            <h1>{provider.business_name || 'صفحة الحجز'}</h1>
            <div className="booking-hero__meta">
              <button
                type="button"
                className="booking-hero__rating"
                onClick={() => document.getElementById('arboon-reviews-section')?.scrollIntoView({ behavior: 'smooth' })}
                aria-label={avgRating ? `التقييم ${avgRating} من 5، ${reviews.length} تقييمات` : 'لا توجد تقييمات بعد'}
              >
                <span aria-hidden="true">★</span> {avgRating || 'جديد'}{avgRating ? ` (${reviews.length})` : ''}
              </button>
              <span className={`booking-status${isOpenNow ? ' is-open' : ''}`}>
                {isOpenNow ? 'مفتوح الآن' : 'مغلق الآن'}
              </span>
              {provider.city && <span>{provider.city}</span>}
              {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer">العنوان والخريطة ↗</a>}
            </div>
          </div>
          <div className="booking-hero__actions">
            <button
              type="button"
              className={`booking-icon-button${isFavorite ? ' is-active' : ''}`}
              onClick={handleToggleFavorite}
              aria-label={isFavorite ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
              aria-pressed={isFavorite}
            >
              {isFavorite ? '♥' : '♡'}
            </button>
            <button type="button" className="booking-icon-button" onClick={handleShareProvider} aria-label="مشاركة المحل">
              ↗
            </button>
            <button
              type="button"
              onClick={() => setShowAssistant(!showAssistant)}
              className="btn-modern-secondary booking-hero__assistant"
              aria-expanded={showAssistant}
            >
              {showAssistant ? 'إغلاق المساعد' : 'المساعد الذكي'}
            </button>
            {onSelectClient && (
              <button type="button" className="btn-modern-secondary booking-account-link" onClick={onSelectClient}>
                حسابي
              </button>
            )}
          </div>
        </div>
        <div className="booking-gallery" aria-label="معرض صور المحل">
          {[0, 1, 2].map((index) => {
            const image = portfolioList[index];
            return (
              <button
                type="button"
                key={index}
                className={`booking-gallery__item booking-gallery__item--${index + 1}`}
                onClick={() => image && setPreviewPortfolioImg(image)}
                aria-label={image ? `عرض الصورة ${index + 1}` : 'صورة غير متاحة'}
              >
                {image ? (
                  <img src={image} alt={`${provider.business_name || 'المحل'} - صورة ${index + 1}`} />
                ) : (
                  <span>{provider.business_name || 'عربون'}</span>
                )}
              </button>
            );
          })}
          {portfolioList.length > 0 && (
            <button
              type="button"
              className="booking-gallery__all"
              onClick={() => setPreviewPortfolioImg(portfolioList[0])}
            >
              عرض جميع الصور ({portfolioList.length})
            </button>
          )}
        </div>
      </header>
      <div className="booking-content">
        <div className="booking-layout">
          <main className="booking-main">
        {showAssistant && (
          <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 14, marginBottom: 16 }}>
            <div style={{ marginBottom: 12 }}>
              <strong style={{ display: 'block', fontSize: 12.5, color: '#312e81', marginBottom: 6 }}>
                اسأل موظف الاستقبال الذكي
              </strong>
              <form onSubmit={handleAskReceptionistAI} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  placeholder="مثال: ما هي أوقات العمل أو الأسعار؟"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className="input-modern"
                  style={{ flex: 1, padding: '10px 12px', background: '#ffffff' }}
                />
                <button type="submit" disabled={askingReceptionist} className="btn-modern-primary" style={{ padding: '0 16px', fontSize: 12 }}>
                  {askingReceptionist ? '...' : 'اسأل'}
                </button>
              </form>
              {receptionistReply && (
                <div style={{ marginTop: 8, background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 12, padding: 10, fontSize: 12.5, color: '#1e293b', lineHeight: 1.6 }}>
                  {receptionistReply}
                </div>
              )}
            </div>

            <div style={{ borderTop: '1px solid #e0e7ff', paddingTop: 12 }}>
              <strong style={{ display: 'block', fontSize: 12.5, color: '#312e81', marginBottom: 6 }}>
                ترشيح الخدمة الأنسب لك
              </strong>
              <form onSubmit={handleMatchServiceAI} style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  placeholder="صف ما تحتاجه وسنرشح لك الخدمة..."
                  value={clientNeed}
                  onChange={(e) => setClientNeed(e.target.value)}
                  className="input-modern"
                  style={{ flex: 1, padding: '10px 12px', background: '#ffffff' }}
                />
                <button type="submit" disabled={matchingService} className="btn-modern-primary" style={{ padding: '0 16px', fontSize: 12 }}>
                  {matchingService ? '...' : 'رشّح'}
                </button>
              </form>
              {serviceMatchReply && (
                <div style={{ marginTop: 8, background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 12, padding: 10, fontSize: 12.5, color: '#1e293b', lineHeight: 1.6 }}>
                  {serviceMatchReply}
                </div>
              )}
            </div>
          </div>
        )}

        {previewPortfolioImg && (
          <div
            onClick={() => setPreviewPortfolioImg('')}
            className="theme-modal"
            role="presentation"
          >
            <div className="theme-modal__content booking-image-modal-content" role="dialog" aria-modal="true" aria-label="معاينة الصورة" onClick={(event) => event.stopPropagation()}>
              <img
                src={previewPortfolioImg}
                alt="معاينة"
                style={{ width: '100%', display: 'block' }}
              />
              <button
                type="button"
                onClick={() => setPreviewPortfolioImg('')}
                className="theme-modal__close"
                aria-label="إغلاق معاينة الصورة"
              >
                ×
              </button>
            </div>
          </div>
        )}
        <nav className="booking-section-nav" aria-label="أقسام صفحة المحل">
          <a href="#booking-services">الخدمات</a>
          <a href="#booking-team">الفريق</a>
          <a href="#arboon-reviews-section">التعليقات</a>
          <a href="#booking-about">نبذة</a>
        </nav>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, background: 'var(--surface-soft)', padding: '10px 16px', borderRadius: 14, border: '1px solid var(--border)' }}>
          {[
            { num: 1, label: 'الخدمة' },
            { num: 2, label: 'الموعد' },
            { num: 3, label: 'التأكيد' }
          ].map((step) => {
            const active = currentStep >= step.num;
            return (
              <div key={step.num} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <span style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: active ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : '#e2e8f0',
                  color: active ? '#ffffff' : '#64748b',
                  fontSize: 11.5,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: active ? '0 4px 10px rgba(79,70,229,0.3)' : 'none'
                }}>
                  {step.num}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: active ? 800 : 600, color: active ? '#312e81' : '#64748b' }}>
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>

        <form id="arboon-booking-form" onSubmit={handleSubmit}>
             {/* الحجز الصوتي الذكي الأوتوماتيكي */}
          <div style={{ background: 'linear-gradient(135deg, #eef2ff 0%, #f8faff 100%)', border: '1.5px solid #c7d2fe', borderRadius: 16, padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div>
                <strong style={{ display: 'block', fontSize: 13, color: '#312e81' }}>
                  الحجز الصوتي الذكي
                </strong>
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  تحدث بأي لغة (دارجة، عربية، فرنسية، إنجليزية) وسنملأ الحجز تلقائياً
                </span>
              </div>
              <button
                type="button"
                disabled={parsingVoice}
                onClick={handleToggleVoiceBooking}
                className={isListeningVoice ? 'btn-modern-accent' : 'btn-modern-primary'}
                style={{ padding: '9px 14px', fontSize: 12, whiteSpace: 'nowrap' }}
              >
                {isListeningVoice ? 'إيقاف وإرسال' : parsingVoice ? 'جاري التحليل...' : 'تحدث لحجز موعد'}
              </button>
            </div>

            {isListeningVoice && (
              <div style={{ marginTop: 8, fontSize: 11.5, fontWeight: 800, color: '#059669' }}>
                جاري التسجيل... اذكر الخدمة واليوم والساعة ثم اضغط "إيقاف وإرسال"
              </div>
            )}

            {voiceTranscript && (
              <div style={{ marginTop: 8, background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 10, padding: '7px 10px', fontSize: 12, color: '#334155' }}>
                <strong>ما قلته:</strong> "{voiceTranscript}"
              </div>
            )}

            {voiceSummary && (
              <div style={{ marginTop: 6, background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, padding: '7px 10px', fontSize: 12, fontWeight: 800, color: '#065f46' }}>
                ✓ {voiceSummary}
              </div>
            )}
          </div>
          <div id="booking-services" style={{ marginBottom: 18 }}>
            <div className="booking-section-heading">
              <div>
                <span>الخدمات</span>
                <h2>اختر الخدمة المناسبة</h2>
              </div>
              <small>{services.length} خدمة متاحة</small>
            </div>
            <div className="booking-category-pills" aria-label="تصنيفات الخدمات">
              {serviceCategories.map((category) => (
                <button
                  type="button"
                  key={category}
                  className={activeCategory === category ? 'is-active' : ''}
                  aria-pressed={activeCategory === category}
                  onClick={() => setActiveCategory(category)}
                >
                  {category === 'all' ? 'الكل' : category}
                </button>
              ))}
            </div>
            {services.length === 0 ? (
              <div style={{ padding: 14, background: '#f8fafc', borderRadius: 12, fontSize: 13, color: '#64748b', textAlign: 'center', border: '1px solid #e2e8f0' }}>
                لا توجد خدمات متاحة حالياً.
              </div>
            ) : (
              <div className="booking-service-list" role="radiogroup" aria-label="الخدمات المتاحة">
                {visibleServices.map((srv) => {
                  const isSelected = String(srv.id) === String(serviceId);
                  return (
                    <div
                      key={srv.id}
                      className={`booking-service-card${isSelected ? ' is-selected' : ''}`}
                    >
                      <div className="booking-service-card__details">
                        <strong>{srv.title}</strong>
                        <span>{formatDuration(srv.duration_minutes || srv.duration)} · {srv.total_price || srv.price || 0} د.م.</span>
                      </div>
                      <span className="booking-service-card__deposit">{srv.deposit_amount ? `العربون ${srv.deposit_amount} د.م.` : 'الدفع عند الحجز'}</span>
                      <button
                        type="button"
                        className="booking-service-card__select"
                        aria-pressed={isSelected}
                        onClick={(event) => {
                          event.stopPropagation();
                          setServiceId(srv.id);
                          setSelectedAddOns([]);
                          document.getElementById('booking-date-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                      >
                        {isSelected ? '✓ تم الاختيار' : 'حجز'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {applicableAddOns.length > 0 && (
            <section className="booking-extra-card" aria-label="إضافات اختيارية">
              <strong>إضافات اختيارية</strong>
              {applicableAddOns.map((addOn, index) => {
                const addOnId = String(addOn.id || index);
                return (
                  <label key={addOnId} className="booking-addon-option">
                    <input
                      type="checkbox"
                      checked={selectedAddOns.includes(addOnId)}
                      onChange={(event) => setSelectedAddOns((current) => event.target.checked
                        ? [...current, addOnId]
                        : current.filter((id) => id !== addOnId))}
                    />
                    <span>{addOn.name}</span>
                    <strong>+{Number(addOn.price) || 0} درهم</strong>
                  </label>
                );
              })}
            </section>
          )}

          {bookingStaffList.length > 0 && (
            <div id="booking-team" style={{ marginTop: 12, marginBottom: 16, background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 14, padding: 12 }}>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#312e81', marginBottom: 6 }}>
                اختر عضو فريق العمل (اختياري)
              </label>
              <select
                value={selectedStaffId}
                onChange={(e) => {
                  setSelectedStaffId(e.target.value);
                  setTime('');
                  setSelectedHour('');
                  setTimeNotice(null);
                }}
                className="input-modern"
                style={{
                  background: '#ffffff',
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: '#0f172a',
                  cursor: 'pointer',
                  marginBottom: 0
                }}
              >
                <option value="">أي أخصائي متاح (توزيع تلقائي — أسرع موعد)</option>
                {bookingStaffList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} {st.specialty ? `— ${st.specialty}` : ''} ({st.work_start?.slice(0, 5)} - {st.work_end?.slice(0, 5)})
                  </option>
                ))}
              </select>
            </div>
          )}
                  {/* الخطوة 2: التاريخ والوقت */}
          <div id="booking-date-section" style={{ background: 'var(--surface-soft)', border: '1px solid var(--border)', borderRadius: 16, padding: 16, marginBottom: 18 }}>
            <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 10 }}>
              2. اختر التاريخ والساعة
            </strong>

            <div className="booking-date-strip" role="group" aria-label="اختر يوماً">
              {dateOptions.map((option) => (
                <button
                  key={option.iso}
                  type="button"
                  className={`booking-date-chip${date === option.iso ? ' is-selected' : ''}`}
                  aria-pressed={date === option.iso}
                  disabled={option.closed}
                  onClick={() => {
                    setDate(option.iso);
                    setTime('');
                    setSelectedHour('');
                    setSelectedMinute('00');
                    setTimeNotice(null);
                  }}
                >
                  <span>{option.weekday}</span>
                  <strong>{option.day}</strong>
                  {option.closed && <small>مغلق</small>}
                </button>
              ))}
            </div>
            <input
              type="date"
              min={todayIso}
              value={date}
              onChange={(e) => { setDate(e.target.value); setTime(''); setSelectedHour(''); setSelectedMinute('00'); setTimeNotice(null); }}
              className="input-modern"
              aria-label="اختر تاريخاً آخر"
              style={{ background: '#ffffff', marginBottom: 12, fontWeight: 700 }}
              required
            />

            {date && isSelectedDateClosed && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: 11, borderRadius: 12, fontSize: 12.5, fontWeight: 800, textAlign: 'center' }}>
                عذراً، هذا اليوم عطلة رسمية للمحل. يرجى اختيار تاريخ آخر.
              </div>
            )}

            {date && !isSelectedDateClosed && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#334155' }}>
                    {checkingSlots ? 'جاري فحص المواعيد...' : 'أوقات العمل المتاحة:'}
                  </span>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: '#4f46e5', fontFamily: 'monospace' }}>
                    {effectiveStart} — {effectiveEnd}
                  </span>
                </div>

                {checkingSlots ? (
                  <p className="booking-slot-status" role="status">جاري فحص المواعيد المتاحة...</p>
                ) : availableTimeSlots.length > 0 ? (
                  <div className="booking-slot-list" role="group" aria-label="الأوقات المتاحة">
                    {availableTimeSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        className={`booking-slot-chip${time === slot ? ' is-selected' : ''}`}
                        aria-pressed={time === slot}
                        onClick={() => {
                          const [slotHour, slotMinute] = slot.split(':');
                          handleDropdownTimeChange(slotHour, slotMinute);
                          setShowCustomTime(false);
                        }}
                      >
                        {slot}
                        {happyHourDiscount > 0 && happyHourSlots.includes(slot) && (
                          <span className="booking-slot-discount">خصم {happyHourDiscount}%</span>
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="booking-slot-status booking-slot-status--empty">لا توجد مواعيد متاحة في هذا اليوم، يرجى اختيار تاريخ آخر.</p>
                )}

                {timeNotice && (
                  <div className="booking-slot-notice" role="status">
                    <span>{timeNotice.text}</span>
                    {timeNotice.suggested && (
                      <button
                        type="button"
                        className="btn-modern-secondary"
                        onClick={() => {
                          const [suggestedHour, suggestedMinute] = timeNotice.suggested.split(':');
                          handleDropdownTimeChange(suggestedHour, suggestedMinute);
                        }}
                      >
                        أقرب وقت: {timeNotice.suggested}
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  className="booking-custom-time-toggle"
                  onClick={() => setShowCustomTime(!showCustomTime)}
                  aria-expanded={showCustomTime}
                >
                  {showCustomTime ? 'إخفاء اختيار الساعة المخصصة ▲' : 'أو اختر ساعة ودقيقة مخصصة ▼'}
                </button>

                {showCustomTime && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, direction: 'ltr', marginTop: 6 }}>
                          <div style={{ flex: 1 }}>
                            <span style={{ display: 'block', fontSize: 10.5, fontWeight: 700, color: '#64748b', textAlign: 'center', marginBottom: 3 }}>
                              الساعة
                            </span>
                            <select
                              value={selectedHour}
                              onChange={(e) => handleDropdownTimeChange(e.target.value, selectedMinute)}
                              className="input-modern"
                              style={{
                                background: '#ffffff',
                                fontSize: 16,
                                fontWeight: 900,
                                color: '#312e81',
                                textAlign: 'center',
                                fontFamily: 'monospace',
                                cursor: 'pointer'
                              }}
                            >
                              <option value="">--</option>
                              {hourOptions.map((hh) => (
                                <option key={hh} value={hh}>{hh}</option>
                              ))}
                            </select>
                          </div>

                          <span style={{ fontSize: 22, fontWeight: 900, color: '#4f46e5', marginTop: 16 }}>:</span>

                          <div style={{ flex: 1 }}>
                            <span style={{ display: 'block', fontSize: 10.5, fontWeight: 700, color: '#64748b', textAlign: 'center', marginBottom: 3 }}>
                              الدقيقة
                            </span>
                            <select
                              value={selectedMinute}
                              disabled={!selectedHour}
                              onChange={(e) => handleDropdownTimeChange(selectedHour, e.target.value)}
                              className="input-modern"
                              style={{
                                background: '#ffffff',
                                fontSize: 16,
                                fontWeight: 900,
                                color: '#312e81',
                                textAlign: 'center',
                                fontFamily: 'monospace',
                                cursor: selectedHour ? 'pointer' : 'not-allowed',
                                opacity: selectedHour ? 1 : 0.6
                              }}
                            >
                              {minuteOptions.map((mm) => {
                                const candidate = selectedHour ? `${selectedHour}:${mm}` : '';
                                const isBusy = candidate && bookedTimes.includes(candidate);
                                const isOut = candidate && (timeToMinutes(candidate) < timeToMinutes(effectiveStart) || timeToMinutes(candidate) > timeToMinutes(effectiveEnd));
                                return (
                                  <option key={mm} value={mm}>
                                    {mm} {isBusy ? '(محجوز)' : isOut ? '(خارج الدوام)' : ''}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                  </div>
                )}

                {time && (
                  <div style={{ marginTop: 10, padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, fontSize: 12.5, fontWeight: 800, color: '#065f46', textAlign: 'center' }}>
                    تم اختيار الموعد: <span style={{ fontFamily: 'monospace' }}>{date}</span> الساعة <span style={{ fontFamily: 'monospace' }}>{time}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {(provider.intake_question || provider.intake_question_2) && (
            <section className="booking-extra-card" aria-label="معلومات اختيارية قبل الموعد">
              <strong>معلومات اختيارية قبل الموعد</strong>
              {provider.intake_question && (
                <label>
                  <span>{provider.intake_question}</span>
                  <textarea rows="2" value={intakeAnswer} onChange={(event) => setIntakeAnswer(event.target.value)} />
                </label>
              )}
              {provider.intake_question_2 && (
                <label>
                  <span>{provider.intake_question_2}</span>
                  <textarea rows="2" value={intakeAnswer2} onChange={(event) => setIntakeAnswer2(event.target.value)} />
                </label>
              )}
            </section>
          )}

          <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 16, marginBottom: 18 }}>
            <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 12 }}>
              3. البيانات الشخصية وتحويل العربون
            </strong>

            {!authUser ? (
              <div style={{ background: '#ffffff', border: '1.5px solid #c7d2fe', borderRadius: 14, padding: 14, marginBottom: 14 }}>
                <strong style={{ display: 'block', fontSize: 13, color: '#312e81', marginBottom: 6 }}>
                  يلزم تسجيل الدخول قبل الحجز
                </strong>
                <p style={{ fontSize: 11.5, color: '#64748b', margin: '0 0 10px', lineHeight: 1.5 }}>
                  أنشئ حساباً بالبريد الإلكتروني أو سجّل الدخول لمتابعة حجوزاتك وتذاكرك.
                </p>

                <div style={{ display: 'flex', gap: 6, marginBottom: 10, background: '#f1f5f9', padding: 4, borderRadius: 10 }}>
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    style={{
                      flex: 1, padding: '7px 6px', borderRadius: 8, border: 'none', fontSize: 12, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
                      background: authMode === 'register' ? '#4f46e5' : 'transparent',
                      color: authMode === 'register' ? '#ffffff' : '#64748b'
                    }}
                  >
                    حساب جديد
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    style={{
                      flex: 1, padding: '7px 6px', borderRadius: 8, border: 'none', fontSize: 12, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
                      background: authMode === 'login' ? '#4f46e5' : 'transparent',
                      color: authMode === 'login' ? '#ffffff' : '#64748b'
                    }}
                  >
                    لدي حساب مسبقاً
                  </button>
                </div>

                {authMode === 'register' && (
                  <input
                    type="text"
                    placeholder="الاسم الكامل *"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="input-modern"
                    style={{ marginBottom: 8 }}
                  />
                )}

                <input
                  type="email"
                  placeholder="البريد الإلكتروني *"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="input-modern"
                  style={{ marginBottom: 8 }}
                  autoComplete="email"
                />

                {authMode === 'register' && (
                  <input
                    type="tel"
                    placeholder="رقم الهاتف (للتواصل والواتساب) *"
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    className="input-modern"
                    style={{ marginBottom: 8 }}
                    autoComplete="tel"
                  />
                )}

                <input
                  type="password"
                  minLength={6}
                  placeholder="كلمة المرور (6 أحرف على الأقل) *"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="input-modern"
                  style={{ marginBottom: 10 }}
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                />

                {authMode === 'login' && (
                  <button
                    type="button"
                    disabled={resettingPassword}
                    onClick={handleResetPassword}
                    style={{ display: 'block', border: 0, background: 'transparent', color: '#4f46e5', fontWeight: 800, fontSize: 12, padding: '2px 0 10px', cursor: 'pointer', fontFamily: 'inherit' }}
                  >
                    {resettingPassword ? 'جاري إرسال الرابط...' : 'نسيت كلمة المرور؟'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleQuickClientAuth}
                  className="btn-modern-primary"
                  style={{ width: '100%', padding: 11, fontSize: 13 }}
                >
                  {authLoading ? 'جاري المعالجة...' : authMode === 'register' ? 'إنشاء الحساب بالبريد الإلكتروني' : 'تسجيل الدخول'}
                </button>
                {clientAuthMessage && (
                  <p role="status" style={{ margin: '10px 0 0', color: authUser ? '#047857' : '#475569', fontSize: 11.5, lineHeight: 1.6 }}>
                    {clientAuthMessage}
                  </p>
                )}
              </div>
            ) : (
              <div className="booking-verified-client" style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 12, padding: '10px 12px', marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: 11, color: '#065f46', fontWeight: 700, display: 'block' }}>حساب موثّق عبر Supabase Auth</span>
                  <strong style={{ fontSize: 13.5, color: '#0f172a' }}>{clientSession?.full_name || authUser.user_metadata?.full_name || 'عميل عربون'}</strong>
                  <span style={{ fontSize: 12, color: '#059669', display: 'block' }}>{authUser.email || clientSession?.email}</span>
                  <span style={{ fontSize: 12, color: '#059669', fontFamily: 'monospace', display: 'block' }}>{clientSession?.phone || authUser.user_metadata?.phone || phone}</span>
                  {clientAuthMessage && <span role="status" style={{ display: 'block', marginTop: 4, fontSize: 11, color: '#047857' }}>{clientAuthMessage}</span>}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const { error } = await supabase.auth.signOut();
                    if (error) {
                      setClientAuthMessage('تعذر تسجيل الخروج: ' + error.message);
                      return;
                    }
                    localStorage.removeItem('arboon_client_session');
                    setClientSession(null);
                    setName('');
                    setPhone('');
                  }}
                  className="btn-modern-secondary"
                  style={{ padding: '5px 10px', fontSize: 11 }}
                >
                  تغيير الحساب
                </button>
              </div>
            )}
            {authUser && String(authUser.user_metadata?.phone || '').replace(/\D/g, '').length < 8 && (
              <label style={{ display: 'block', margin: '0 0 12px', fontSize: 12, fontWeight: 700, color: '#334155' }}>
                رقم الهاتف والواتساب *
                <input
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="input-modern"
                  style={{ marginTop: 5, background: '#ffffff' }}
                  placeholder="06XXXXXXXX"
                />
              </label>
            )}
            {paymentList.length > 0 && (
              <div style={{ marginTop: 6, marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  حسابات تحويل العربون (<span style={{ color: '#059669' }}>{selectedSrv ? selectedSrv.deposit_amount : 0} درهم</span>):
                </div>
                {paymentList.map((pm, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: 12,
                      padding: '10px 12px',
                      marginBottom: 6,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    <div style={{ fontSize: 12 }}>
                      <strong style={{ display: 'block', color: '#0f172a' }}>{pm.bank}</strong>
                      <span style={{ color: '#475569', fontFamily: 'monospace', direction: 'ltr', display: 'inline-block' }}>
                        {pm.account}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyAccount(pm.account)}
                      className={copiedAcc === pm.account ? 'btn-modern-accent' : 'btn-modern-secondary'}
                      style={{ padding: '6px 12px', fontSize: 11.5, borderRadius: 9 }}
                    >
                      {copiedAcc === pm.account ? 'تم النسخ' : 'نسخ'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <label style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 4 }}>
              إرفاق صورة وصل التحويل
            </label>
            <label className="upload-dropzone" htmlFor="booking-receipt-upload" style={{ marginBottom: 14 }}>
              {receiptPreview ? (
                <img className="upload-preview" src={receiptPreview} alt="معاينة صورة وصل التحويل" />
              ) : (
                <span className="upload-dropzone__icon" aria-hidden="true">↑</span>
              )}
              <span className="upload-dropzone__copy">
                <strong>{file ? 'تم اختيار صورة الوصل' : 'اضغط لاختيار صورة وصل التحويل'}</strong>
                <span>{file ? file.name : 'JPG أو PNG أو WEBP — حتى 3 ميجابايت'}</span>
              </span>
              <input
                id="booking-receipt-upload"
                className="upload-dropzone__input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/jpg"
                onChange={(e) => setFile(e.target.files ? e.target.files.item(0) : null)}
              />
            </label>

            {msg && (
              <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', color: '#3730a3', padding: 10, borderRadius: 12, fontSize: 12, fontWeight: 700, marginBottom: 12, textAlign: 'center' }}>
                {msg}
              </div>
            )}

                        {isProviderPlanExpired ? (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: 12, borderRadius: 12, fontSize: 12.5, fontWeight: 800, textAlign: 'center' }}>
                استقبال الحجوزات الإلكترونية متوقف مؤقتاً لهذا المحل.
              </div>
            ) : (
              <button
                type="submit"
                disabled={loading || isSelectedDateClosed}
                className="btn-modern-accent"
                id="booking-inline-submit"
                style={{ width: '100%', padding: 14, fontSize: 14.5 }}
              >
                {loading ? 'جاري إرسال الحجز...' : 'تأكيد الحجز وإرسال الوصل'}
              </button>
            )}


            {providerWaPhone && (
              <a
                href={buildWhatsAppUrl(inquiryWaText)}
                target="_blank"
                rel="noreferrer"
                className="btn-modern-secondary"
                style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 9, padding: 11 }}
              >
                تواصل مع المحل للاستفسار
              </a>
            )}
          </div>
        </form>
        {!isProviderPlanExpired && (
          <div className="booking-sticky-bar">
            <div className="booking-sticky-bar__total">
              <span>الإجمالي</span>
              <strong>
                {selectedSrv ? Math.round(selectedTotal * (isHappyHour ? (100 - happyHourDiscount) / 100 : 1)) : '—'}{selectedSrv ? ' درهم' : ''}
              </strong>
              {isHappyHour && <small className="booking-discount-note">خصم {happyHourDiscount}%</small>}
            </div>
            <button
              type="submit"
              form="arboon-booking-form"
              className="btn-modern-primary"
              disabled={loading || isSelectedDateClosed || !selectedSrv}
            >
              {loading ? 'جاري الإرسال...' : 'حجز موعد الآن'}
            </button>
          </div>
        )}
        {onSelectClient && (
          <nav className="booking-account-nav" aria-label="حساب العميل">
            <button type="button" onClick={onSelectClient}>حسابي / حجوزاتي</button>
          </nav>
        )}
        <div id="arboon-reviews-section" style={{ borderTop: '1px solid #e2e8f0', paddingTop: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong style={{ fontSize: 14.5, color: '#0f172a' }}>
              آراء وتقييمات الزبائن ({reviews.length})
            </strong>
            {reviews.length > 1 && (
              <button
                type="button"
                disabled={summarizingReviews}
                onClick={handleSummarizeReviewsAI}
                className="btn-modern-secondary"
                style={{ padding: '5px 11px', fontSize: 11.5 }}
              >
                {summarizingReviews ? 'جاري التلخيص...' : 'ملخص الآراء'}
              </button>
            )}
          </div>

          {reviewsSummary && (
            <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 12, padding: 12, fontSize: 12.5, color: '#1e293b', lineHeight: 1.6, marginBottom: 12 }}>
              {reviewsSummary}
            </div>
          )}

          {reviews.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {reviews.slice(0, 5).map((r) => (
                <div key={r.id} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 11 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <strong style={{ fontSize: 13, color: '#0f172a' }}>{r.client_name}</strong>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#4f46e5', background: '#eef2ff', border: '1px solid #c7d2fe', padding: '2px 8px', borderRadius: 7 }}>
                      {r.rating} / 5
                    </span>
                  </div>
                  {r.comment && (
                    <p style={{ margin: 0, fontSize: 12.5, color: '#475569', lineHeight: 1.5 }}>{r.comment}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddReview} style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 14, padding: 14 }}>
            <strong style={{ display: 'block', fontSize: 13, color: '#312e81', marginBottom: 10 }}>
              أضف تقييمك
            </strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="اسمك"
                value={revName}
                onChange={(e) => setRevName(e.target.value)}
                className="input-modern"
                style={{ flex: 2, background: '#ffffff' }}
                required
              />
              <select
                value={revRating}
                onChange={(e) => setRevRating(e.target.value)}
                className="input-modern"
                style={{ flex: 1, background: '#ffffff' }}
              >
                <option value="5">5 / 5</option>
                <option value="4">4 / 5</option>
                <option value="3">3 / 5</option>
                <option value="2">2 / 5</option>
                <option value="1">1 / 5</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="اكتب تعليقك باختصار (اختياري)"
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              className="input-modern"
              style={{ marginTop: 8, marginBottom: 10, background: '#ffffff' }}
            />
            <button type="submit" disabled={sendingRev} className="btn-modern-secondary" style={{ width: '100%', padding: 10 }}>
              {sendingRev ? 'جاري الإرسال...' : 'نشر التقييم'}
            </button>
          </form>
        </div>
          </main>
          <aside className="booking-sidebar" aria-label="معلومات الحجز">
            <div className="booking-sidebar__card">
              <div className="booking-sidebar__identity">
                {provider.logo_url ? (
                  <img src={provider.logo_url} alt="" />
                ) : (
                  <span>{String(provider.business_name || 'ع').charAt(0)}</span>
                )}
                <div>
                  <small>المحل المختار</small>
                  <strong>{provider.business_name || 'صفحة الحجز'}</strong>
                </div>
              </div>
              <div className="booking-sidebar__rating">
                <span aria-hidden="true">★</span>
                <strong>{avgRating || 'جديد'}</strong>
                <span>{reviews.length} تقييم</span>
                {provider.is_featured && <em>مميز</em>}
              </div>
              <button
                type="button"
                className="btn-modern-primary booking-sidebar__book"
                onClick={() => document.getElementById('booking-services')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                حجز موعد الآن
              </button>
              <div className="booking-sidebar__hours">
                <div>
                  <span>ساعات العمل</span>
                  <strong>{workRangeStart} — {workRangeEnd}</strong>
                </div>
                <div>
                  <span>الحالة</span>
                  <strong className={isOpenNow ? 'is-open' : ''}>{isOpenNow ? 'مفتوح الآن' : 'مغلق الآن'}</strong>
                </div>
              </div>
              {(provider.city || mapsUrl) && (
                <div className="booking-sidebar__address">
                  <span>العنوان</span>
                  <strong>{provider.city || 'الموقع متاح على الخريطة'}</strong>
                  {mapsUrl && (
                    <a href={mapsUrl} target="_blank" rel="noreferrer">الاتجاهات ↗</a>
                  )}
                </div>
              )}
              {provider.bio && (
                <div id="booking-about" className="booking-sidebar__about">
                  <span>نبذة</span>
                  <p>{provider.bio}</p>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
