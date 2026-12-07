import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { generateQrDataUrl } from './qrGenerator';

export default function BookingPage({ provider = {}, services = [], reviews = [], onSuccess }) {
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
          const stfListStr = (staffList || [])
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

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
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
  const [authPin, setAuthPin] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (clientSession) {
      setName(clientSession.full_name || '');
      setPhone(clientSession.phone || '');
    }
  }, [clientSession]);

  const handleQuickClientAuth = async (e) => {
    e.preventDefault();
    const cleanPhone = authPhone.trim().replace(/\s+/g, '');
    if (cleanPhone.length < 8 || authPin.trim().length < 4) {
      return alert('يرجى إدخال رقم هاتف صحيح ورمز سري من 4 أرقام على الأقل.');
    }
    if (authMode === 'register' && authName.trim().length < 2) {
      return alert('يرجى إدخال الاسم الكامل.');
    }

    setAuthLoading(true);
    try {
      const { data: res, error } = await supabase.rpc('verify_client_auth', {
        p_mode: authMode,
        p_phone: cleanPhone,
        p_pin: authPin.trim(),
        p_full_name: authName.trim()
      });

      if (error) throw error;
      if (!res || res.status === 'invalid_input') {
        throw new Error('بيانات غير صالحة، تأكد من الرقم والرمز السري.');
      }
      if (res.status === 'exists') {
        setAuthMode('login');
        throw new Error('هذا الرقم مسجل مسبقاً! تم تحويلك لتسجيل الدخول، أدخل رمزك السري.');
      }
      if (res.status === 'not_found') {
        setAuthMode('register');
        throw new Error('هذا الرقم غير مسجل بعد. تم تحويلك لإنشاء حساب جديد.');
      }
      if (res.status === 'wrong_pin') {
        throw new Error('الرمز السري غير صحيح!');
      }

      localStorage.setItem('arboon_client_session', JSON.stringify(res.client));
      setClientSession(res.client);
      setAuthPin('');
    } catch (err) {
      alert(err.message);
    } finally {
      setAuthLoading(false);
    }
  };
  const [file, setFile] = useState(null);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [bookedInfo, setBookedInfo] = useState(null);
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

  const portfolioList = Array.isArray(provider.portfolio_urls) ? provider.portfolio_urls : [];
  const selectedSrv = services.find((s) => String(s.id) === String(serviceId));
  const currentStep = (date && time) ? 3 : serviceId ? 2 : 1;

  const pageFont = {
    fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif",
    direction: 'rtl',
    color: '#0f172a'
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

  const chosenStaffObj = staffList.find((s) => String(s.id) === String(selectedStaffId));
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
          if (staffList.length <= 1) return true;
          if (selectedStaffId) {
            return slotBookings.some(
              (b) => String(b.staff_id) === String(selectedStaffId) || (!b.staff_id && !b.staff_name)
            );
          }
          const activeInSlot = staffList.filter((st) => {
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
  }, [date, provider.id, selectedStaffId, staffList]);
  const timeToMinutes = (tStr) => {
    const [hh, mm] = String(tStr || '00:00').split(':').map(Number);
    return (hh || 0) * 60 + (mm || 0);
  };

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

    if (bookedTimes.includes(fullTime)) {
      const nearest = findNearestAvailableTime(fullTime);
      setTime('');
      setTimeNotice({
        type: 'busy',
        text: `عذراً، الموعد في الساعة ${fullTime} محجوز مسبقاً.`,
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

  const isSelectedDateClosed = (() => {
    if (!date) return false;
    if (closedDates.includes(date)) return true;
    const dObj = new Date(date + 'T12:00:00');
    if (!isNaN(dObj.getTime()) && weeklyOff.includes(dObj.getDay())) return true;
    return false;
  })();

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
    if (!clientSession || !clientSession.phone) {
      return alert('يرجى تسجيل الدخول أو إنشاء حساب زبون في الخطوة 3 لإتمام الحجز ومتابعة مواعيدك.');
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
      if (!finalStaffObj && staffList.length > 0) {
        const availableStaff = staffList.filter((st) => {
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
      const { data: insertedBooking, error: insErr } = await supabase.rpc('create_booking_secure', {
        p_booking: {
          provider_id: provider.id,
          service_id: serviceId,
          client_name: clientSession.full_name || name,
          client_phone: clientSession.phone || phone,
          booking_date: date,
          booking_time: time,
          staff_id: finalStaffObj ? finalStaffObj.id : null,
          staff_name: finalStaffObj ? finalStaffObj.name : null,
          receipt_url: receiptPublicUrl,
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
        clientName: clientSession.full_name || name,
        staffName: finalStaffObj ? finalStaffObj.name : '',
        clientPhone: clientSession.phone || phone,
        serviceTitle: selectedSrv ? selectedSrv.title : '',
        depositAmount: selectedSrv ? selectedSrv.deposit_amount : '',
        date,
        time,
        autoConfirmed: false,
        aiReport: ''
      };

      setBookedInfo(newTicketObj);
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
      <div className="card-modern" style={{ ...pageFont, maxWidth: 470, margin: '12px auto', overflow: 'hidden' }}>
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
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

            <button
              type="button"
              onClick={() => setBookedInfo(null)}
              style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: 12.5, fontWeight: 700, cursor: 'pointer', padding: 8, fontFamily: 'inherit' }}
            >
              حجز موعد جديد
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="card-modern" style={{ ...pageFont, maxWidth: 470, margin: '0 auto', overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>

      <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)', color: '#ffffff', padding: '26px 20px 22px', textAlign: 'center' }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 150, height: 150, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)', pointerEvents: 'none' }} />

        {provider.logo_url ? (
          <img
            src={provider.logo_url}
            alt={provider.business_name}
            style={{ width: 74, height: 74, borderRadius: '50%', objectFit: 'cover', border: '3px solid rgba(255,255,255,0.85)', boxShadow: '0 8px 20px rgba(15,23,42,0.2)', marginBottom: 10 }}
          />
        ) : (
          <div style={{ width: 66, height: 66, borderRadius: 20, background: 'rgba(255,255,255,0.16)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.3)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 900, margin: '0 auto 10px' }}>
            {String(provider.business_name || 'ع').charAt(0)}
          </div>
        )}

        <h2 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 900 }}>
          {provider.business_name || 'صفحة الحجز'}
        </h2>
        {provider.city && (
          <div style={{ marginTop: 4, marginBottom: 4 }}>
            <span style={{
              display: 'inline-block',
              background: 'rgba(255, 255, 255, 0.16)',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              color: '#e0e7ff',
              padding: '2px 12px',
              borderRadius: 999,
              fontSize: 11.5,
              fontWeight: 700
            }}>
              {provider.city}
            </span>
          </div>
        )}


        {provider.bio && (
          <p style={{ margin: '6px auto 12px', fontSize: 12.5, color: '#e0e7ff', maxWidth: 360, lineHeight: 1.6 }}>
            {provider.bio}
          </p>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${1 + (avgRating ? 1 : 0) + (mapsUrl ? 1 : 0)}, 1fr)`, gap: 8, marginTop: 14 }}>
          {avgRating && (
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('arboon-reviews-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="btn-modern-secondary"
              style={{
                background: 'rgba(255, 255, 255, 0.14)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#ffffff',
                padding: '8px 6px',
                borderRadius: 12,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 900, color: '#fde047' }}>{avgRating} / 5</span>
              <span style={{ fontSize: 10.5, color: '#e0e7ff', fontWeight: 600 }}>التقييمات ({reviews.length})</span>
            </button>
          )}

          {mapsUrl && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-modern-secondary"
              style={{
                background: 'rgba(255, 255, 255, 0.14)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#ffffff',
                padding: '8px 6px',
                borderRadius: 12,
                textDecoration: 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 800 }}>الموقع ↗</span>
              <span style={{ fontSize: 10.5, color: '#e0e7ff', fontWeight: 600 }}>خرائط جوجل</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => setShowAssistant(!showAssistant)}
            className="btn-modern-secondary"
            style={{
              background: showAssistant ? '#ffffff' : 'rgba(255, 255, 255, 0.14)',
              backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255, 255, 255, 0.35)',
              color: showAssistant ? '#4f46e5' : '#ffffff',
              padding: '8px 6px',
              borderRadius: 12,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 800 }}>
              {showAssistant ? 'إغلاق المساعد' : 'المساعد الذكي'}
            </span>
            <span style={{ fontSize: 10.5, color: showAssistant ? '#6366f1' : '#e0e7ff', fontWeight: 600 }}>
              استفسار وترشيح
            </span>
          </button>
        </div>
      </div>
      <div style={{ padding: 18 }}>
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

        {portfolioList.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81', marginBottom: 8 }}>
              صور من أعمالنا والمكان
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(4, portfolioList.length)}, 1fr)`, gap: 8 }}>
              {portfolioList.map((imgUrl, idx) => (
                <div
                  key={idx}
                  onClick={() => setPreviewPortfolioImg(imgUrl)}
                  style={{
                    borderRadius: 12,
                    overflow: 'hidden',
                    border: '1.5px solid #e0e7ff',
                    aspectRatio: '1 / 1',
                    cursor: 'pointer',
                    boxShadow: '0 4px 10px rgba(79,70,229,0.08)'
                  }}
                >
                  <img
                    src={imgUrl}
                    alt={`صورة ${idx + 1}`}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {previewPortfolioImg && (
          <div
            onClick={() => setPreviewPortfolioImg('')}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.85)',
              backdropFilter: 'blur(4px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16
            }}
          >
            <div style={{ position: 'relative', maxWidth: 440, width: '100%' }}>
              <img
                src={previewPortfolioImg}
                alt="معاينة"
                style={{ width: '100%', borderRadius: 16, border: '2px solid #ffffff', boxShadow: '0 20px 40px rgba(0,0,0,0.4)' }}
              />
              <button
                type="button"
                onClick={() => setPreviewPortfolioImg('')}
                style={{
                  position: 'absolute',
                  top: -12,
                  right: -12,
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background: '#ffffff',
                  color: '#0f172a',
                  border: 'none',
                  fontWeight: 900,
                  fontSize: 16,
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.25)'
                }}
              >
                ×
              </button>
            </div>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, background: '#f8faff', padding: '10px 16px', borderRadius: 14, border: '1px solid #e0e7ff' }}>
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

        <form onSubmit={handleSubmit}>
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
          <div style={{ marginBottom: 18 }}>
            <label style={{ display: 'block', fontSize: 13.5, fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>
              1. اختر الخدمة المطلوبة
            </label>
            {services.length === 0 ? (
              <div style={{ padding: 14, background: '#f8fafc', borderRadius: 12, fontSize: 13, color: '#64748b', textAlign: 'center', border: '1px solid #e2e8f0' }}>
                لا توجد خدمات متاحة حالياً.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {services.map((srv) => {
                  const isSelected = String(srv.id) === String(serviceId);
                  return (
                    <div
                      key={srv.id}
                      onClick={() => setServiceId(srv.id)}
                      className="card-modern-hover"
                      style={{
                        padding: '13px 15px',
                        borderRadius: 14,
                        border: isSelected ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                        background: isSelected ? '#f8faff' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>{srv.title}</div>
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                          الثمن الإجمالي: {srv.total_price || srv.price || 0} درهم
                        </div>
                      </div>
                      <div style={{ textAlign: 'left' }}>
                        <span style={{
                          display: 'inline-block',
                          background: isSelected ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : '#eef2ff',
                          color: isSelected ? '#ffffff' : '#4f46e5',
                          padding: '5px 11px',
                          borderRadius: 9,
                          fontSize: 12,
                          fontWeight: 800
                        }}>
                          العربون: {srv.deposit_amount} درهم
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {(staffList.length > 1 || selectedStaffId) && (
            <div style={{ marginTop: 12, marginBottom: 16, background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 14, padding: 12 }}>
              <label style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: '#312e81', marginBottom: 6 }}>
                الأخصائي المفضل (اختياري)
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
                {staffList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} {st.specialty ? `— ${st.specialty}` : ''} ({st.work_start?.slice(0, 5)} - {st.work_end?.slice(0, 5)})
                  </option>
                ))}
              </select>
            </div>
          )}
                  {/* الخطوة 2: التاريخ والوقت */}
          <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 16, marginBottom: 18 }}>
            <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 10 }}>
              2. اختر التاريخ والساعة
            </strong>

            <input
              type="date"
              min={new Date().toISOString().split('T').at(0)}
              value={date}
             onChange={(e) => { setDate(e.target.value); setTime(''); setSelectedHour(''); setSelectedMinute(''); setTimeNotice(null); }}
              className="input-modern"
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

                {(() => {
                  const morningSlots = [];
                  const afternoonSlots = [];

                  hourOptions.forEach((hh) => {
                    ['00', '30'].forEach((mm) => {
                      const candidate = `${hh}:${mm}`;
                      const cMins = timeToMinutes(candidate);
                      if (
                        cMins >= timeToMinutes(effectiveStart) &&
                        cMins <= timeToMinutes(effectiveEnd) &&
                        !bookedTimes.includes(candidate)
                      ) {
                        if (Number(hh) < 13) morningSlots.push(candidate);
                        else afternoonSlots.push(candidate);
                      }
                    });
                  });

                  const suggestedMorning = morningSlots.slice(0, 2);
                  const suggestedAfternoon = afternoonSlots.slice(0, 2);

                  return (
                    <div>
                      {(suggestedMorning.length > 0 || suggestedAfternoon.length > 0) ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 10 }}>
                          {suggestedMorning.length > 0 && (
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', marginBottom: 5 }}>
                                فترة الصباح (مواعيد مقترحة):
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, direction: 'ltr' }}>
                                {suggestedMorning.map((slot) => {
                                  const isChosen = time === slot;
                                  return (
                                    <button
                                      key={slot}
                                      type="button"
                                      onClick={() => {
                                        const [sH, sM] = slot.split(':');
                                        handleDropdownTimeChange(sH, sM);
                                        setShowCustomTime(false);
                                      }}
                                      style={{
                                        padding: '10px 8px',
                                        borderRadius: 12,
                                        border: isChosen ? '2px solid #4f46e5' : '1px solid #c7d2fe',
                                        background: isChosen ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : '#ffffff',
                                        color: isChosen ? '#ffffff' : '#312e81',
                                        fontSize: 14,
                                        fontWeight: 900,
                                        fontFamily: 'monospace',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      {slot}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {suggestedAfternoon.length > 0 && (
                            <div>
                              <div style={{ fontSize: 11, fontWeight: 800, color: '#64748b', marginBottom: 5 }}>
                                فترة بعد الزوال (مواعيد مقترحة):
                              </div>
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, direction: 'ltr' }}>
                                {suggestedAfternoon.map((slot) => {
                                  const isChosen = time === slot;
                                  return (
                                    <button
                                      key={slot}
                                      type="button"
                                      onClick={() => {
                                        const [sH, sM] = slot.split(':');
                                        handleDropdownTimeChange(sH, sM);
                                        setShowCustomTime(false);
                                      }}
                                      style={{
                                        padding: '10px 8px',
                                        borderRadius: 12,
                                        border: isChosen ? '2px solid #4f46e5' : '1px solid #c7d2fe',
                                        background: isChosen ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : '#ffffff',
                                        color: isChosen ? '#ffffff' : '#312e81',
                                        fontSize: 14,
                                        fontWeight: 900,
                                        fontFamily: 'monospace',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      {slot}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#b91c1c', marginBottom: 8 }}>
                          لا توجد مواعيد متاحة في هذا اليوم، يرجى اختيار تاريخ آخر.
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowCustomTime(!showCustomTime)}
                        style={{
                          width: '100%',
                          background: 'transparent',
                          border: '1px dashed #c7d2fe',
                          borderRadius: 10,
                          padding: '7px 10px',
                          fontSize: 12,
                          fontWeight: 800,
                          color: '#4f46e5',
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          marginBottom: showCustomTime ? 10 : 0
                        }}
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
                    </div>
                  );
                })()}

                {time && (
                  <div style={{ marginTop: 10, padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, fontSize: 12.5, fontWeight: 800, color: '#065f46', textAlign: 'center' }}>
                    تم اختيار الموعد: <span style={{ fontFamily: 'monospace' }}>{date}</span> الساعة <span style={{ fontFamily: 'monospace' }}>{time}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 16, marginBottom: 18 }}>
            <strong style={{ display: 'block', fontSize: 13.5, color: '#312e81', marginBottom: 12 }}>
              3. البيانات الشخصية وتحويل العربون
            </strong>

            {!clientSession ? (
              <div style={{ background: '#ffffff', border: '1.5px solid #c7d2fe', borderRadius: 14, padding: 14, marginBottom: 14 }}>
                <div style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81', marginBottom: 4 }}>
                  تسجيل الدخول أو إنشاء حساب زبون للمتابعة
                </div>
                <p style={{ fontSize: 11.5, color: '#64748b', margin: '0 0 10px', lineHeight: 1.5 }}>
                  أنشئ حسابك السريع لتأكيد حجزك وتتبع تذكرتك وحالة موعدك في أي وقت:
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
                  type="tel"
                  placeholder="رقم الهاتف (واتساب) 06XXXXXXXX *"
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                  className="input-modern"
                  style={{ marginBottom: 8 }}
                />

                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="اختر رمزاً سرياً (4 أرقام) *"
                  value={authPin}
                  onChange={(e) => setAuthPin(e.target.value)}
                  className="input-modern"
                  style={{ marginBottom: 10, textAlign: 'center', letterSpacing: 4, fontWeight: 800 }}
                />

                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleQuickClientAuth}
                  className="btn-modern-primary"
                  style={{ width: '100%', padding: 11, fontSize: 13 }}
                >
                  {authLoading ? 'جاري التحقق...' : authMode === 'register' ? 'إنشاء الحساب والمتابعة للحجز' : 'تسجيل الدخول والمتابعة'}
                </button>
              </div>
            ) : (
              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 12, padding: '10px 12px', marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: 11, color: '#065f46', fontWeight: 700, display: 'block' }}>مسجل كزبون موثق:</span>
                  <strong style={{ fontSize: 13.5, color: '#0f172a' }}>{clientSession.full_name}</strong>
                  <span style={{ fontSize: 12, color: '#059669', fontFamily: 'monospace', display: 'block' }}>{clientSession.phone}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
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
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files ? e.target.files.item(0) : null)}
              className="input-modern"
              style={{ padding: 9, background: '#ffffff', marginBottom: 14 }}
              required
            />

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
      </div>
    </div>
  );
}
