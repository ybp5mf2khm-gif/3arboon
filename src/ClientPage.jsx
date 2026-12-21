import { supabase, publicSupabase } from './supabaseClient';
import { generateQrDataUrl } from './qrGenerator';
import React, { useState, useEffect } from 'react';

export default function ClientPage({ onBack }) {
  const [mode, setMode] = useState('login');
  const [activeTab, setActiveTab] = useState('offers');
  const [bookingTab, setBookingTab] = useState('upcoming');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [client, setClient] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [myBookings, setMyBookings] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('arboon_client_favorites') || '[]');
      return new Set(Array.isArray(saved) ? saved.map(String) : []);
    } catch {
      return new Set();
    }
  });

  const [offerQuery, setOfferQuery] = useState('');
  const [aiOfferReply, setAiOfferReply] = useState('');
  const [searchingOffers, setSearchingOffers] = useState(false);
  const [rescheduleId, setRescheduleId] = useState(null);
  const [newBookingDate, setNewBookingDate] = useState('');
  const [newBookingTime, setNewBookingTime] = useState('');
  const [updatingBooking, setUpdatingBooking] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [ticketQrUrl, setTicketQrUrl] = useState('');
   const [nowTick, setNowTick] = useState(Date.now());
  const [etaInfo, setEtaInfo] = useState(null);
  const [calculatingEta, setCalculatingEta] = useState(false);

  useEffect(() => {
    if (!selectedTicket) {
      setEtaInfo(null);
      return;
    }
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [selectedTicket]);

  const extractProviderCoords = (offerObj) => {
    if (!offerObj) return null;
    if (offerObj.latitude && offerObj.longitude) {
      return { lat: Number(offerObj.latitude), lng: Number(offerObj.longitude) };
    }
    const raw = String(offerObj.google_maps_url || '');
    const m = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (m) {
      return { lat: Number(m.at(1)), lng: Number(m.at(2)) };
    }
    return null;
  };

  const handleCalculateEta = (destCoords) => {
    if (!destCoords) return;
    if (!navigator.geolocation) {
      return alert('متصفحك لا يدعم تحديد الموقع الجغرافي.');
    }
    setCalculatingEta(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCalculatingEta(false);
        const lat1 = pos.coords.latitude;
        const lon1 = pos.coords.longitude;
        const lat2 = destCoords.lat;
        const lon2 = destCoords.lng;

        const R = 6371;
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        const straightKm = R * c;
        const roadKm = Math.max(0.5, Number((straightKm * 1.32).toFixed(1)));
        const travelMins = Math.max(5, Math.round((roadKm / 28) * 60));

        const [hh = '10', mm = '00'] = String(selectedTicket.booking_time || '10:00').split(':');
        const apptDate = new Date(`${selectedTicket.booking_date}T${hh.padStart(2, '0')}:${mm.padStart(2, '0')}:00`);
        const leaveTimestamp = apptDate.getTime() - (travelMins + 10) * 60 * 1000;
        const leaveDate = new Date(leaveTimestamp);
        const leaveTimeStr = `${String(leaveDate.getHours()).padStart(2, '0')}:${String(leaveDate.getMinutes()).padStart(2, '0')}`;
        const shouldLeaveNow = Date.now() >= leaveTimestamp;

        setEtaInfo({
          roadKm,
          travelMins,
          leaveTimeStr,
          shouldLeaveNow
        });
      },
      () => {
        setCalculatingEta(false);
        alert('يرجى تفعيل GPS في الهاتف والسماح للمتصفح بالوصول إلى موقعك.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (!selectedTicket) {
      setTicketQrUrl('');
      return;
    }
    const code = '3RB-' + String(selectedTicket.id).slice(0, 8).toUpperCase();
    generateQrDataUrl(code)
      .then((url) => setTicketQrUrl(url))
      .catch(() => setTicketQrUrl(''));
  }, [selectedTicket]);

  useEffect(() => {
    let active = true;
    const applySession = (session) => {
      if (!active) return;
      const user = session?.user || null;
      setAuthUser(user);
      if (!user) {
        setClient(null);
        setMyBookings([]);
        return;
      }
      const profile = {
        id: user.id,
        email: user.email || '',
        full_name: user.user_metadata?.full_name || '',
        phone: user.user_metadata?.phone || ''
      };
      setClient(profile);
      setProfileName(profile.full_name);
      setProfilePhone(profile.phone);
      if (profile.phone) loadClientData(profile.phone);
    };

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setAuthMessage('تعذر التحقق من جلسة الدخول: ' + error.message);
        return;
      }
      applySession(data.session);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('arboon_client_favorites', JSON.stringify([...favorites]));
  }, [favorites]);

  const loadClientData = async (clientPhone) => {
    const cleanPhone = String(clientPhone || '').replace(/\s+/g, '');

    const { data: bks } = await supabase.rpc('get_client_bookings_by_phone', {
      p_phone: cleanPhone
    });

    const formattedBookings = (bks || []).map((row) => ({
      ...row,
      providers: {
        business_name: row.business_name,
        slug: row.slug,
        phone: row.provider_phone
      },
      services: {
        title: row.service_title,
        deposit_amount: row.deposit_amount,
        total_price: row.total_price
      }
    }));
    setMyBookings(formattedBookings);

    const { data: activeProvs } = await publicSupabase
      .from('providers')
      .select('id, business_name, city, slug, bio, logo_url, google_maps_url, latitude, longitude, services(id, title, total_price, deposit_amount), reviews(rating)')
      .eq('is_active', true);
    setOffers(activeProvs || []);
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    const cleanName = profileName.trim();
    const cleanPhone = profilePhone.trim().replace(/\s+/g, '');
    if (cleanName.length < 2) {
      setAuthMessage('يرجى إدخال الاسم الكامل.');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 8) {
      setAuthMessage('يرجى إدخال رقم هاتف صالح للتواصل والواتساب.');
      return;
    }

    setSavingProfile(true);
    setAuthMessage('');
    try {
      const { data, error } = await supabase.auth.updateUser({
        data: {
          ...(authUser?.user_metadata || {}),
          full_name: cleanName,
          phone: cleanPhone
        }
      });
      if (error) throw error;

      const updatedUser = data.user || authUser;
      const updatedProfile = {
        id: updatedUser.id,
        email: updatedUser.email || '',
        full_name: updatedUser.user_metadata?.full_name || cleanName,
        phone: updatedUser.user_metadata?.phone || cleanPhone
      };
      setAuthUser(updatedUser);
      setClient(updatedProfile);
      setProfileName(updatedProfile.full_name);
      setProfilePhone(updatedProfile.phone);
      setEditingProfile(false);
      await loadClientData(updatedProfile.phone);
      setAuthMessage('تم حفظ بياناتك بنجاح.');
    } catch (error) {
      setAuthMessage('تعذر حفظ بياناتك: ' + error.message);
    } finally {
      setSavingProfile(false);
    }
  };
  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    setAuthMessage('');
    const cleanPhone = phone.trim().replace(/\s+/g, '');
    const normalizedEmail = email.trim().toLowerCase();

    try {
      if (fullName.trim().length < 2 || cleanPhone.replace(/\D/g, '').length < 8) {
        throw new Error('يرجى إدخال الاسم الكامل ورقم هاتف صالح.');
      }
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone: cleanPhone
          }
        }
      });

      if (error) throw error;
      if (data.session) {
        setAuthMessage('تم إنشاء حسابك وتسجيل دخولك بنجاح.');
      } else {
        setAuthMessage('تم إنشاء حسابك. تحقق من بريدك الإلكتروني لتفعيل الحساب ثم سجّل الدخول.');
      }
    } catch (err) {
      setAuthMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setAuthMessage('');

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password
      });

      if (error) throw error;
      setAuthMessage('تم تسجيل الدخول بنجاح.');
    } catch (err) {
      setAuthMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setAuthMessage('أدخل بريدك الإلكتروني أولاً ثم اضغط نسيت كلمة المرور.');
      return;
    }
    setResettingPassword(true);
    setAuthMessage('');
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password?role=client`
      });
      if (error) throw error;
      setAuthMessage('أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
    } catch (err) {
      setAuthMessage(err.message);
    } finally {
      setResettingPassword(false);
    }
  };

  const toggleFavorite = (providerId) => {
    setFavorites((current) => {
      const next = new Set(current);
      const key = String(providerId);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSmartOfferSearch = async (e) => {
    e.preventDefault();
    const q = offerQuery.trim();
    if (!q) {
      setAiOfferReply('');
      return;
    }
    setSearchingOffers(true);
    try {
      const offersText = offers.map((p) => {
        const srvs = (p.services || []).map((s) => s.title + ' (' + s.total_price + ' درهم، عربون ' + s.deposit_amount + ' درهم)').join('، ');
        return '- ' + p.business_name + (p.city ? ' (' + p.city + ')' : '') + ': ' + (srvs || 'خدمات متنوعة');
      }).join('\n');

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'match_service',
          businessName: 'عروض منصة عربون',
          clientNeed: q,
          servicesList: offersText || 'لا توجد عروض حالياً'
        }
      });

      if (error) throw error;
      if (data && data.error) throw new Error(data.error);
      if (data && data.result) {
        setAiOfferReply(data.result);
      }
    } catch {
      setAiOfferReply('تصفح العروض المتاحة بالأسفل واختر الأنسب لك.');
    } finally {
      setSearchingOffers(false);
    }
  };

  const handleRescheduleBooking = async (booking) => {
    if (!newBookingDate || !newBookingTime) {
      return alert('يرجى اختيار التاريخ والساعة الجديدة.');
    }
    setUpdatingBooking(true);
    try {
      const { data: res, error } = await supabase.rpc('update_client_booking_secure', {
        p_booking_id: booking.id,
        p_client_phone: client?.phone || '',
        p_action: 'reschedule',
        p_new_date: newBookingDate,
        p_new_time: newBookingTime
      });

      if (error) throw error;
      if (res?.status === 'conflict') {
        setUpdatingBooking(false);
        return alert('عذراً، هذا التوقيت محجوز مسبقاً. يرجى اختيار ساعة أخرى.');
      }
      if (res?.status !== 'ok') {
        throw new Error('تعذر التحقق من ملكية الحجز.');
      }

      alert('تم إرسال طلب تعديل الموعد إلى صاحب المحل بانتظار التأكيد.');
      setRescheduleId(null);
      if (client) await loadClientData(client.phone);
    } catch {
      alert('تعذر تعديل الموعد حالياً، يرجى المحاولة لاحقاً.');
    } finally {
      setUpdatingBooking(false);
    }
  };

  const handleCancelBooking = async (booking) => {
    if (!window.confirm('هل أنت متأكد من رغبتك في إلغاء هذا الموعد؟ سيتم تحرير التوقيت لزبون آخر.')) {
      return;
    }
    setUpdatingBooking(true);
    try {
      const { data: res, error } = await supabase.rpc('update_client_booking_secure', {
        p_booking_id: booking.id,
        p_client_phone: client?.phone || '',
        p_action: 'cancel'
      });

      if (error || res?.status !== 'ok') {
        throw new Error('تعذر إلغاء الموعد');
      }

      alert('تم إلغاء الموعد وإتاحة التوقيت.');
      if (client) await loadClientData(client.phone);
    } catch {
      alert('تعذر إلغاء الموعد حالياً، يرجى المحاولة لاحقاً.');
    } finally {
      setUpdatingBooking(false);
    }
  };

  const getWhatsAppProviderUrl = (b) => {
    const prov = b.providers;
    if (!prov || !prov.phone) return null;
    let ph = String(prov.phone).replace(/\D/g, '');
    if (ph.startsWith('0')) ph = '212' + ph.slice(1);
    else if (!ph.startsWith('212')) ph = '212' + ph;

    const srvTitle = b.services ? b.services.title : '';
    const msg = 'مرحبا ' + prov.business_name + '، أنا ' + (client ? client.full_name : '') + ' بخصوص حجزي (' + srvTitle + ') يوم ' + b.booking_date + ' الساعة ' + b.booking_time;
    const host = ['wa', 'me'].join('.');
    return `https://${host}/${ph}?text=` + encodeURIComponent(msg);
  };

  const getMapsLink = (p) => {
    const raw = String(p.google_maps_url || '').trim();
    if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
    const host = ['www', 'google', 'com'].join('.');
    const coords = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
    if (coords) {
      const u = new URL(`https://${host}/maps`);
      u.searchParams.set('q', `${coords.at(1)},${coords.at(2)}`);
      return u.toString();
    }
    if (p.latitude && p.longitude) {
      const u = new URL(`https://${host}/maps`);
      u.searchParams.set('q', `${p.latitude},${p.longitude}`);
      return u.toString();
    }
    return null;
  };
  const pageFont = {
    fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif",
    direction: 'rtl',
    color: '#0f172a'
  };

  if (client) {
    const confirmedCount = myBookings.filter((b) => b.status === 'confirmed').length;
    const favoriteOffers = offers.filter((offer) => favorites.has(String(offer.id)));
    const orderedBookings = [...myBookings].sort((a, b) => {
      const aTime = new Date(`${a.booking_date}T${a.booking_time || '00:00'}`).getTime();
      const bTime = new Date(`${b.booking_date}T${b.booking_time || '00:00'}`).getTime();
      return bTime - aTime;
    });
    const seenRebookKeys = new Set();
    const recentRebookItems = orderedBookings
      .filter((booking) => booking.status !== 'rejected')
      .filter((booking) => {
        const key = `${booking.provider_id}-${booking.service_id}-${booking.staff_id || ''}`;
        if (seenRebookKeys.has(key)) return false;
        seenRebookKeys.add(key);
        return true;
      })
      .slice(0, 4);
    const upcomingBookings = orderedBookings.filter((booking) => {
      const bookingTime = new Date(`${booking.booking_date}T${booking.booking_time || '00:00'}`).getTime();
      return bookingTime >= Date.now() && !['rejected', 'cancelled'].includes(booking.status);
    });
    const pastBookings = orderedBookings.filter((booking) => !upcomingBookings.includes(booking));

    return (
      <div className="client-page max-w-6xl mx-auto px-4 pt-6 bg-gray-50" style={{ ...pageFont, width: '100%', maxWidth: 1120, boxSizing: 'border-box', margin: '0 auto', overflow: 'hidden', borderRadius: 24, padding: '24px 24px 48px', background: '#f9fafb' }}>
        <div style={{ position: 'relative', overflow: 'hidden', background: '#ffffff', color: '#111827', padding: '24px 20px 20px', border: '1px solid #e5e7eb', borderRadius: 24, marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 1 }}>
            <div>
              <span style={{ display: 'inline-block', background: 'rgba(99, 102, 241, 0.2)', padding: '3px 11px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, color: '#c7d2fe', border: '1px solid rgba(99, 102, 241, 0.35)', marginBottom: 6 }}>
                فضاء الزبائن
              </span>
              <h3 style={{ margin: '0 0 2px', fontSize: 19.5, fontWeight: 900, color: '#111827' }}>مرحباً، {client.full_name}</h3>
              <small style={{ color: '#6b7280', fontSize: 12 }}>{client.email || 'حساب بريد إلكتروني'} · {client.phone || 'لا يوجد هاتف'}</small>
            </div>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  setProfileName(client.full_name || '');
                  setProfilePhone(client.phone || '');
                  setEditingProfile((current) => !current);
                  setAuthMessage('');
                }}
                className="btn-modern-secondary"
                style={{ background: '#ffffff', color: '#374151', border: '1px solid #d1d5db', borderRadius: 999, padding: '7px 14px', fontSize: 12 }}
              >
                {editingProfile ? 'إلغاء التعديل' : 'تعديل بياناتي'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { error } = await supabase.auth.signOut();
                  if (error) {
                    setAuthMessage('تعذر تسجيل الخروج: ' + error.message);
                    return;
                  }
                  setClient(null);
                  setAuthUser(null);
                  setMyBookings([]);
                }}
                className="btn-modern-secondary"
                style={{ background: '#ffffff', color: '#374151', border: '1px solid #d1d5db', borderRadius: 999, padding: '7px 14px', fontSize: 12 }}
              >
                تسجيل الخروج
              </button>
            </div>
          </div>

          {editingProfile && (
            <form onSubmit={handleSaveProfile} style={{ marginTop: 16, padding: 14, borderRadius: 16, background: '#f9fafb', border: '1px solid #e5e7eb' }}>
              <label htmlFor="client-profile-name" style={{ display: 'block', marginBottom: 5, fontSize: 12, fontWeight: 700, color: '#334155' }}>الاسم الكامل</label>
              <input
                id="client-profile-name"
                type="text"
                autoComplete="name"
                minLength={2}
                required
                className="input-modern"
                style={{ background: '#ffffff', marginBottom: 10 }}
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
              />
              <label htmlFor="client-profile-phone" style={{ display: 'block', marginBottom: 5, fontSize: 12, fontWeight: 700, color: '#334155' }}>رقم الهاتف والواتساب</label>
              <input
                id="client-profile-phone"
                type="tel"
                autoComplete="tel"
                required
                className="input-modern"
                style={{ background: '#ffffff', marginBottom: 10 }}
                value={profilePhone}
                onChange={(event) => setProfilePhone(event.target.value)}
              />
              <button type="submit" disabled={savingProfile} className="btn-modern-primary" style={{ padding: '9px 16px', borderRadius: 999 }}>
                {savingProfile ? 'جاري الحفظ...' : 'حفظ بياناتي'}
              </button>
            </form>
          )}
          {authMessage && <p role="status" style={{ margin: '10px 0 0', color: '#475569', fontSize: 12 }}>{authMessage}</p>}

          <div style={{ display: 'flex', gap: 10, marginTop: 16, position: 'relative', zIndex: 1 }}>
            <div style={{ flex: 1, background: 'rgba(148, 163, 184, 0.15)', border: '1px solid rgba(148, 163, 184, 0.28)', borderRadius: 16, padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: 'var(--text)' }}>{myBookings.length}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>إجمالي الحجوزات</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(16, 185, 129, 0.14)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 16, padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#15803d' }}>{confirmedCount}</div>
              <div style={{ fontSize: 11, color: '#a7f3d0' }}>مواعيد مؤكدة</div>
            </div>
          </div>
        </div>

        <div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 20, background: '#f1f5f9', padding: 5, borderRadius: 14, border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <button
              type="button"
              onClick={() => setActiveTab('offers')}
              style={{
                flex: 1,
                padding: '10px 8px',
                borderRadius: 999,
                border: 'none',
                fontWeight: 800,
                fontSize: 13,
                background: activeTab === 'offers' ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'transparent',
                color: activeTab === 'offers' ? '#ffffff' : '#64748b',
                boxShadow: activeTab === 'offers' ? '0 4px 10px rgba(79,70,229,0.28)' : 'none',
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'all 0.2s ease'
              }}
            >
              العروض المتاحة ({offers.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              style={{
                flex: 1,
                padding: '10px 8px',
                borderRadius: 999,
                border: 'none',
                fontWeight: 800,
                fontSize: 13,
                background: activeTab === 'bookings' ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'transparent',
                color: activeTab === 'bookings' ? '#ffffff' : '#64748b',
                boxShadow: activeTab === 'bookings' ? '0 4px 10px rgba(79,70,229,0.28)' : 'none',
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'all 0.2s ease'
              }}
            >
              حجوزاتي ({myBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('favorites')}
              style={{
                flex: 1,
                minWidth: 110,
                padding: '10px 8px',
                borderRadius: 999,
                border: 'none',
                fontWeight: 800,
                fontSize: 13,
                background: activeTab === 'favorites' ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'transparent',
                color: activeTab === 'favorites' ? '#ffffff' : '#64748b',
                boxShadow: activeTab === 'favorites' ? '0 4px 10px rgba(79,70,229,0.28)' : 'none',
                cursor: 'pointer',
                fontFamily: 'inherit'
              }}
            >
              مفضلتي ({favoriteOffers.length})
            </button>
          </div>
          {activeTab === 'offers' ? (
            <div>
              {authUser && recentRebookItems.length > 0 && (
                <section aria-label="حجوزاتك الأخيرة">
                  <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 900, color: 'var(--text)' }}>
                    حجوزاتك الأخيرة • احجز مجدداً بنقرة واحدة
                  </h3>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                      gap: 12,
                      marginBottom: 22,
                      overflowX: 'auto'
                    }}
                  >
                    {recentRebookItems.map((booking) => {
                      const providerOffer = offers.find((offer) => String(offer.id) === String(booking.provider_id));
                      const providerName = booking.providers?.business_name || providerOffer?.business_name || 'مشروع';
                      const firstLetter = String(providerName).trim().charAt(0) || 'ع';
                      const service = providerOffer?.services?.find((item) => String(item.id) === String(booking.service_id));
                      const providerSlug = booking.providers?.slug || providerOffer?.slug;

                      return (
                        <article
                          key={`${booking.provider_id}-${booking.service_id}-${booking.staff_id || ''}`}
                          className="card-modern"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            minWidth: 0,
                            padding: 12,
                            border: '1px solid var(--border)',
                            borderRadius: 16,
                            background: 'var(--surface)',
                            color: 'var(--text)'
                          }}
                        >
                          {providerOffer?.logo_url ? (
                            <img
                              src={providerOffer.logo_url}
                              alt=""
                              loading="lazy"
                              style={{ width: 38, height: 38, flexShrink: 0, borderRadius: '50%', objectFit: 'cover' }}
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 38,
                                height: 38,
                                flexShrink: 0,
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                                color: '#ffffff',
                                fontWeight: 900
                              }}
                            >
                              {firstLetter}
                            </span>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }}>
                              {providerName}
                            </strong>
                            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 3, color: 'var(--muted)', fontSize: 12 }}>
                              {booking.services?.title || booking.service_title || service?.title || 'الخدمة'}
                              {booking.staff_name && ` · ${booking.staff_name}`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const params = new URLSearchParams({
                                p: providerSlug || '',
                                rebook: '1',
                                service: booking.service_id || ''
                              });
                              if (booking.staff_id) params.set('staff', booking.staff_id);
                              window.location.href = `/?${params.toString()}`;
                            }}
                            style={{
                              flexShrink: 0,
                              border: 'none',
                              background: '#4f46e5',
                              color: '#ffffff',
                              borderRadius: '999px',
                              padding: '6px 12px',
                              fontSize: 11.5,
                              fontWeight: 800,
                              whiteSpace: 'nowrap',
                              cursor: 'pointer',
                              fontFamily: 'inherit'
                            }}
                          >
                            إعادة الحجز ↻
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
              {offers.length > 0 && (
                <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 14, marginBottom: 20 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81', marginBottom: 8 }}>
                    مستشار العروض الذكي (اكتب الخدمة التي تبحث عنها):
                  </div>
                  <form onSubmit={handleSmartOfferSearch} style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      placeholder="مثال: تنظيف بشرة، حلاقة، مكياج..."
                      value={offerQuery}
                      onChange={(e) => setOfferQuery(e.target.value)}
                      className="input-modern"
                      style={{ flex: 2, padding: '9px 12px', fontSize: 12.5, background: '#ffffff' }}
                    />
                    <button
                      type="submit"
                      disabled={searchingOffers}
                      className="btn-modern-primary"
                      style={{ padding: '0 14px', borderRadius: 11, fontSize: 12.5, whiteSpace: 'nowrap', background: '#4f46e5', color: '#ffffff', border: '1px solid #4f46e5' }}
                    >
                      {searchingOffers ? 'جاري...' : 'رشّح لي'}
                    </button>
                  </form>
                  {aiOfferReply && (
                    <div style={{ marginTop: 10, background: '#ffffff', border: '1px solid #c7d2fe', borderRadius: 11, padding: 10, fontSize: 12.5, color: '#1e293b', lineHeight: 1.6 }}>
                      {aiOfferReply}
                    </div>
                  )}
                </div>
              )}

              {offers.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13.5, padding: 28, background: '#f8fafc', borderRadius: 14, border: '1px solid #e2e8f0' }}>
                  لا توجد مشاريع أو عروض مفعّلة حالياً.
                </div>
              ) : (
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gridAutoRows: '1fr', gap: 20 }}
                >
                {offers.map((prov) => {
                  const mapsUrl = getMapsLink(prov);
                  const firstLetter = String(prov.business_name || 'ع').trim().charAt(0);
                  const ratings = (prov.reviews || []).map((review) => Number(review.rating)).filter(Number.isFinite);
                  const ratingAverage = ratings.length
                    ? (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1)
                    : 'جديد';
                  const favorite = favorites.has(String(prov.id));

                  return (
                    <article key={prov.id} className="card-modern card-modern-hover" style={{ position: 'relative', display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', minWidth: 0 }}>
                      <button
                        type="button"
                        aria-label={favorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                        aria-pressed={favorite}
                        onClick={() => toggleFavorite(prov.id)}
                        style={{ position: 'absolute', top: 20, left: 20, zIndex: 2, width: 38, height: 38, borderRadius: '50%', border: '1px solid rgba(226,232,240,.45)', background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(6px)', color: '#ffffff', fontSize: 23, cursor: 'pointer' }}
                      >
                        {favorite ? '♥' : '♡'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { window.location.href = '/?p=' + prov.slug; }}
                        style={{ display: 'flex', flex: 1, flexDirection: 'column', width: '100%', padding: 0, border: 0, background: 'transparent', color: 'inherit', textAlign: 'right', cursor: 'pointer', fontFamily: 'inherit' }}
                      >
                        <div style={{ width: '100%', boxSizing: 'border-box', padding: '12px 12px 0 12px' }}>
                          <div style={{ width: '100%', height: '155px', flexShrink: 0, borderRadius: '16px', background: prov.logo_url ? 'linear-gradient(135deg, #ede9fe, #fce7f3)' : 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                            {prov.logo_url ? (
                              <img src={prov.logo_url} alt={prov.business_name} loading="lazy" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 64, minWidth: 64, height: 64, flexShrink: 0, borderRadius: '50%', background: 'linear-gradient(135deg, #4f46e5, #6366f1)', color: '#ffffff', fontSize: 28, fontWeight: 900 }}>{firstLetter}</span>
                            )}
                          </div>
                        </div>
                        <div style={{ flex: 1, padding: 16 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                            <strong style={{ fontSize: 16, fontWeight: 900 }}>{prov.business_name}</strong>
                            <span style={{ color: '#d97706', fontWeight: 800, whiteSpace: 'nowrap' }}>★ {ratingAverage}</span>
                          </div>
                          <div style={{ color: '#64748b', fontSize: 12.5, marginTop: 5 }}>{prov.city || 'المغرب'} · {mapsUrl ? 'الموقع متاح' : 'خدمات ومواعيد'}</div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                            {(prov.services || []).slice(0, 3).map((srv) => (
                              <span key={srv.id} style={{ padding: '5px 8px', borderRadius: 999, background: '#f5f3ff', color: '#5b21b6', fontSize: 11.5, fontWeight: 700 }}>{srv.title}</span>
                            ))}
                            {(prov.services || []).length === 0 && <span style={{ color: '#64748b', fontSize: 12 }}>خدمات متنوعة</span>}
                          </div>
                        </div>
                      </button>
                    </article>
                  );
                })}
                </div>
              )}
            </div>
          ) : activeTab === 'favorites' ? (
            <div>
              {favoriteOffers.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#64748b', padding: 28, borderRadius: 14, border: '1px solid #e2e8f0' }}>
                  لم تضف أي محل إلى مفضلتك بعد.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gridAutoRows: '1fr', gap: 20 }}>
                  {favoriteOffers.map((prov) => (
                    <article key={prov.id} className="card-modern" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
                      <button type="button" onClick={() => { window.location.href = '/?p=' + prov.slug; }} style={{ display: 'flex', flex: 1, flexDirection: 'column', width: '100%', border: 0, background: 'transparent', padding: 0, textAlign: 'right', cursor: 'pointer', fontFamily: 'inherit', color: 'inherit' }}>
                        <div style={{ width: '100%', boxSizing: 'border-box', padding: '12px 12px 0 12px' }}>
                          <div style={{ width: '100%', height: '155px', flexShrink: 0, borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', background: prov.logo_url ? 'linear-gradient(135deg, #ede9fe, #fce7f3)' : 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)' }}>
                            {prov.logo_url ? (
                              <img src={prov.logo_url} alt={prov.business_name} loading="lazy" style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 64, minWidth: 64, height: 64, flexShrink: 0, borderRadius: '50%', background: 'linear-gradient(135deg, #4f46e5, #6366f1)', color: '#ffffff', fontSize: 28, fontWeight: 900 }}>
                                {String(prov.business_name || 'ع').trim().charAt(0)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={{ flex: 1, padding: 16 }}>
                          <strong>{prov.business_name}</strong>
                          <div style={{ color: '#64748b', fontSize: 12, marginTop: 5 }}>{prov.city || 'المغرب'}</div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                            {(prov.services || []).slice(0, 3).map((service) => (
                              <span key={service.id} style={{ padding: '5px 8px', borderRadius: 999, background: '#f5f3ff', color: '#5b21b6', fontSize: 11.5, fontWeight: 700 }}>{service.title}</span>
                            ))}
                            {(prov.services || []).length === 0 && <span style={{ color: '#64748b', fontSize: 12 }}>خدمات متنوعة</span>}
                          </div>
                        </div>
                      </button>
                      <button type="button" onClick={() => toggleFavorite(prov.id)} style={{ alignSelf: 'flex-start', margin: '0 16px 16px', border: 'none', background: '#fff1f2', color: '#be123c', borderRadius: 10, padding: '8px 12px', cursor: 'pointer', fontFamily: 'inherit' }}>إزالة من المفضلة</button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div role="tablist" aria-label="تصنيف المواعيد" style={{ display: 'flex', gap: 8, padding: 5, marginBottom: 16, background: 'rgba(148, 163, 184, 0.15)', border: '1px solid rgba(148, 163, 184, 0.28)', borderRadius: 999 }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingTab === 'upcoming'}
                  onClick={() => setBookingTab('upcoming')}
                  style={{ flex: 1, minWidth: 0, border: 0, borderRadius: 999, padding: '10px 12px', background: bookingTab === 'upcoming' ? 'rgba(99, 102, 241, 0.12)' : 'transparent', color: bookingTab === 'upcoming' ? 'var(--text)' : 'var(--muted)', boxShadow: bookingTab === 'upcoming' ? '0 1px 3px rgba(17,24,39,.12)' : 'none', fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  المواعيد القادمة ({upcomingBookings.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingTab === 'past'}
                  onClick={() => setBookingTab('past')}
                  style={{ flex: 1, minWidth: 0, border: 0, borderRadius: 999, padding: '10px 12px', background: bookingTab === 'past' ? 'rgba(99, 102, 241, 0.12)' : 'transparent', color: bookingTab === 'past' ? 'var(--text)' : 'var(--muted)', boxShadow: bookingTab === 'past' ? '0 1px 3px rgba(17,24,39,.12)' : 'none', fontSize: 13, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  المواعيد السابقة ({pastBookings.length})
                </button>
              </div>
              {(bookingTab === 'upcoming' ? upcomingBookings : pastBookings).length === 0 ? (
                <div style={{ textAlign: 'center', color: '#6b7280', fontSize: 13.5, padding: 32, background: '#ffffff', borderRadius: 18, border: '1px solid #e5e7eb' }}>
                  {bookingTab === 'upcoming' ? 'لا توجد مواعيد قادمة حالياً.' : 'لا توجد مواعيد سابقة.'}
                </div>
              ) : (
                (bookingTab === 'upcoming' ? upcomingBookings : pastBookings).map((b) => {
                  const waUrl = getWhatsAppProviderUrl(b);
                  const matchedProvider = offers.find((offer) => String(offer.id) === String(b.provider_id));
                  const provSlug = b.providers?.slug || matchedProvider?.slug;
                  const bookingTime = new Date(`${b.booking_date}T${b.booking_time || '00:00'}`).getTime();
                  const isPast = bookingTime < Date.now() || ['rejected', 'cancelled'].includes(b.status);
                  const statusStyle = b.status === 'confirmed'
                    ? { label: 'مؤكد', background: '#f0fdf4', border: '#bbf7d0', color: '#166534' }
                    : b.status === 'rejected'
                      ? { label: 'مرفوض', background: '#fef2f2', border: '#fecaca', color: '#991b1b' }
                      : b.status === 'cancelled'
                        ? { label: 'ملغي', background: '#f3f4f6', border: '#e5e7eb', color: '#4b5563' }
                        : { label: 'قيد المراجعة', background: '#fffbeb', border: '#fde68a', color: '#92400e' };
                  const dateValue = new Date(`${b.booking_date}T${b.booking_time || '00:00'}`);
                  const formattedDate = Number.isNaN(dateValue.getTime())
                    ? `${b.booking_date || ''} · ${b.booking_time || ''}`
                    : dateValue.toLocaleString('ar-MA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
                  const canManageBooking = !isPast && !['rejected', 'cancelled'].includes(b.status);

                  return (
                    <article key={b.id} className="card-modern" style={{ padding: 18, marginBottom: 12, background: '#ffffff', border: '1px solid #e5e7eb', borderRadius: 18, boxShadow: '0 1px 3px rgba(17,24,39,.04)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                        <strong style={{ fontSize: 16, fontWeight: 800, color: '#111827', minWidth: 0 }}>
                          {b.providers ? b.providers.business_name : 'مشروع'}
                        </strong>
                        <span style={{
                          flexShrink: 0,
                          padding: '5px 11px',
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 800,
                          background: statusStyle.background,
                          border: `1px solid ${statusStyle.border}`,
                          color: statusStyle.color
                        }}>
                          {statusStyle.label}
                        </span>
                      </div>

                      <div style={{ fontSize: 13, color: '#4b5563', marginTop: 8 }}>
                        {b.services?.title || 'الخدمة غير محددة'}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 12.5, flexWrap: 'wrap' }}>
                        <span style={{ color: '#374151', fontWeight: 700 }}>
                          {formattedDate}
                        </span>
                        <span style={{ fontSize: 11, color: '#6b7280', background: '#f9fafb', padding: '4px 9px', borderRadius: 999, border: '1px solid #e5e7eb', fontFamily: 'monospace' }}>
                          #{String(b.id).slice(0, 6).toUpperCase()}
                        </span>
                      </div>

                      {b.services?.deposit_amount != null && (
                        <div style={{ marginTop: 8, color: '#6b7280', fontSize: 12 }}>
                          العربون: <strong style={{ color: '#374151' }}>{b.services.deposit_amount} درهم</strong>
                        </div>
                      )}

                      {b.status === 'confirmed' && (
                        <div style={{ marginTop: 10 }}>
                          {b.checked_in_at ? (
                            <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 12, padding: '9px 10px', fontSize: 12, color: '#4b5563', fontWeight: 700, textAlign: 'center' }}>
                              ✓ تم استخدام هذه التذكرة وتسجيل الحضور
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedTicket(b)}
                              className="btn-modern-primary"
                              style={{ width: '100%', padding: '9px 12px', fontSize: 12.5, borderRadius: 999 }}
                            >
                              عرض التذكرة الرقمية ورمز QR
                            </button>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: 8, marginTop: 12 }}>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-modern-accent"
                            style={{ textAlign: 'center', textDecoration: 'none', padding: '9px 10px', fontSize: 12, borderRadius: 999 }}
                          >
                            مراسلة المحل
                          </a>
                        )}

                        {canManageBooking && (
                          <button
                            type="button"
                            onClick={() => {
                              if (rescheduleId === b.id) {
                                setRescheduleId(null);
                              } else {
                                setRescheduleId(b.id);
                                setNewBookingDate(b.booking_date);
                                setNewBookingTime(b.booking_time);
                              }
                            }}
                            className="btn-modern-secondary"
                            style={{ color: '#374151', borderColor: '#d1d5db', background: '#ffffff', padding: '9px 10px', fontSize: 12, borderRadius: 999 }}
                          >
                            {rescheduleId === b.id ? 'إغلاق التعديل' : 'تعديل الموعد'}
                          </button>
                        )}

                        {canManageBooking && (
                          <button
                            type="button"
                            disabled={updatingBooking}
                            onClick={() => handleCancelBooking(b)}
                            className="btn-modern-secondary"
                            style={{ padding: '9px 10px', fontSize: 12, color: '#991b1b', borderColor: '#fecaca', background: '#fffafa', borderRadius: 999 }}
                          >
                            إلغاء
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!provSlug}
                          onClick={() => {
                            if (!provSlug) return;
                            const params = new URLSearchParams({ p: provSlug, rebook: '1' });
                            if (b.service_id) params.set('service', b.service_id);
                            if (b.staff_id) params.set('staff', b.staff_id);
                            window.location.href = `/?${params.toString()}`;
                          }}
                          className="btn-modern-secondary"
                          style={{ color: '#374151', borderColor: '#d1d5db', background: '#ffffff', padding: '9px 10px', fontSize: 12, borderRadius: 999 }}
                        >
                          إعادة الحجز ↻
                        </button>
                      </div>
                      {canManageBooking && rescheduleId === b.id && (
                        <div style={{ marginTop: 10, padding: 12, background: 'rgba(148, 163, 184, 0.15)', border: '1px solid rgba(148, 163, 184, 0.28)', borderRadius: 14 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)', marginBottom: 8 }}>
                            اختر التاريخ والساعة الجديدة:
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: 8, marginBottom: 8 }}>
                            <input
                              type="date"
                              min={new Date().toISOString().split('T').at(0)}
                              value={newBookingDate}
                              onChange={(e) => setNewBookingDate(e.target.value)}
                              className="input-modern"
                              style={{ minWidth: 0, background: 'rgba(99, 102, 241, 0.12)', color: 'var(--text)', padding: 8, fontSize: 12.5, borderRadius: 12 }}
                            />
                            <input
                              type="time"
                              value={newBookingTime}
                              onChange={(e) => setNewBookingTime(e.target.value)}
                              className="input-modern"
                              style={{ minWidth: 0, background: 'rgba(99, 102, 241, 0.12)', color: 'var(--text)', padding: 8, fontSize: 12.5, direction: 'ltr', borderRadius: 12 }}
                            />
                          </div>
                          <button
                            type="button"
                            disabled={updatingBooking}
                            onClick={() => handleRescheduleBooking(b)}
                            className="btn-modern-primary"
                            style={{ width: '100%', padding: 9, fontSize: 12.5, borderRadius: 999 }}
                          >
                            {updatingBooking ? 'جاري الحفظ...' : 'تأكيد الموعد الجديد'}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onBack}
            className="btn-modern-secondary"
            style={{ width: '100%', marginTop: 14, padding: 12 }}
          >
            العودة للصفحة الرئيسية
          </button>
        </div>

        {selectedTicket && (
          <div
            onClick={() => setSelectedTicket(null)}
            className="theme-modal"
            role="presentation"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="card-modern theme-modal__content client-ticket-modal"
              role="dialog"
              aria-modal="true"
              aria-label="تذكرة الحجز"
            >
              <span style={{ display: 'inline-block', background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '3px 12px', borderRadius: 999, fontSize: 11, fontWeight: 800, marginBottom: 8 }}>
                تذكرة دخول صالحة لمرة واحدة
              </span>
              <h3 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 900, color: '#0f172a' }}>
                {selectedTicket.providers?.business_name || 'مشروع'}
              </h3>
              <div style={{ fontSize: 13, color: '#4f46e5', fontWeight: 800, marginBottom: 12 }}>
                3RB-{String(selectedTicket.id).slice(0, 8).toUpperCase()}
              </div>
{(() => {
                const [hh = '10', mm = '00'] = String(selectedTicket.booking_time || '10:00').split(':');
                const targetMs = new Date(`${selectedTicket.booking_date}T${hh.padStart(2, '0')}:${mm.padStart(2, '0')}:00`).getTime();
                const diffMs = targetMs - nowTick;

                if (isNaN(targetMs)) return null;

                let statusLabel = '';
                let badgeBg = '#eef2ff';
                let badgeColor = '#312e81';

                if (diffMs <= 0 && diffMs > -3600000) {
                  statusLabel = 'موعدك جارٍ الآن — نتمنى لك زيارة موفقة';
                  badgeBg = '#ecfdf5';
                  badgeColor = '#065f46';
                } else if (diffMs <= -3600000) {
                  statusLabel = 'انتهى توقيت هذا الموعد';
                  badgeBg = '#f1f5f9';
                  badgeColor = '#64748b';
                } else {
                  const totalMins = Math.floor(diffMs / 60000);
                  const days = Math.floor(totalMins / 1440);
                  const hours = Math.floor((totalMins % 1440) / 60);
                  const mins = totalMins % 60;
                  const parts = [];
                  if (days > 0) parts.push(`${days} يوم`);
                  if (hours > 0) parts.push(`${hours} ساعة`);
                  parts.push(`${mins} دقيقة`);
                  statusLabel = `المتبقي لموعدك: ${parts.join(' و ')}`;
                  if (totalMins <= 120) {
                    badgeBg = '#fffbeb';
                    badgeColor = '#92400e';
                  }
                }

                return (
                  <div style={{ background: badgeBg, color: badgeColor, padding: '6px 12px', borderRadius: 10, fontSize: 12, fontWeight: 800, marginBottom: 12 }}>
                    {statusLabel}
                  </div>
                );
              })()}
              {ticketQrUrl ? (
                <img
                  src={ticketQrUrl}
                  alt="QR Ticket"
                  style={{ width: 170, height: 170, borderRadius: 12, border: '1px solid #e2e8f0', padding: 8, background: '#ffffff', margin: '0 auto 12px', display: 'block' }}
                />
              ) : (
                <div style={{ width: 170, height: 170, borderRadius: 12, border: '1px solid #e2e8f0', margin: '0 auto 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#64748b' }}>
                  جاري توليد الرمز...
                </div>
              )}

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 10, fontSize: 12.5, textAlign: 'right', marginBottom: 14, lineHeight: 1.7 }}>
                <div><strong>الزبون:</strong> {selectedTicket.client_name}</div>
                <div><strong>الخدمة:</strong> {selectedTicket.services?.title || '-'}</div>
                {selectedTicket.staff_name && <div><strong>الأخصائي:</strong> {selectedTicket.staff_name}</div>}
                <div><strong>الموعد:</strong> {selectedTicket.booking_date} الساعة {selectedTicket.booking_time}</div>
              </div>
              {(() => {
                const matchedOffer = offers.find((o) => o.slug === selectedTicket.providers?.slug);
                const mapLink = matchedOffer ? getMapsLink(matchedOffer) : null;

                const handleDownloadTicketIcs = () => {
                  const cleanDate = String(selectedTicket.booking_date || '').replace(/-/g, '');
                  const [hh = '10', mm = '00'] = String(selectedTicket.booking_time || '10:00').split(':');
                  const startStr = `${cleanDate}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
                  const endHour = String(Math.min(23, Number(hh) + 1)).padStart(2, '0');
                  const endStr = `${cleanDate}T${endHour}${mm.padStart(2, '0')}00`;
                  const biz = selectedTicket.providers?.business_name || 'منصة عربون';
                  const srv = selectedTicket.services?.title || 'موعد محجوز';

                  const icsContent = [
                    'BEGIN:VCALENDAR',
                    'VERSION:2.0',
                    'PRODID:-//3arboon//Booking//AR',
                    'BEGIN:VEVENT',
                    `UID:3RB-${String(selectedTicket.id).slice(0, 8).toUpperCase()}@3arboon.ma`,
                    `DTSTAMP:${startStr}`,
                    `DTSTART:${startStr}`,
                    `DTEND:${endStr}`,
                    `SUMMARY:موعد في ${biz} (${srv})`,
                    `DESCRIPTION:تذكرة رقم 3RB-${String(selectedTicket.id).slice(0, 8).toUpperCase()}${mapLink ? ' - الموقع: ' + mapLink : ''}`,
                    mapLink ? `LOCATION:${mapLink}` : '',
                    'BEGIN:VALARM',
                    'TRIGGER:-PT2H',
                    'ACTION:DISPLAY',
                    `DESCRIPTION:تذكير: موعدك في ${biz} بعد ساعتين`,
                    'END:VALARM',
                    'END:VEVENT',
                    'END:VCALENDAR'
                  ].filter(Boolean).join('\r\n');

                  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
                  const userAgent = navigator.userAgent || '';
                  const isAndroid = /Android/i.test(userAgent);
                  const isAppleMobile = /iPhone|iPad|iPod/i.test(userAgent)
                    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

                  if (isAndroid) {
                    const calHost = ['calendar', 'google', 'com'].join('.');
                    const calUrl = new URL(`https://${calHost}/calendar/render`);
                    calUrl.search = new URLSearchParams({
                      action: 'TEMPLATE',
                      text: `موعد في ${biz} (${srv})`,
                      dates: `${startStr}/${endStr}`,
                      details: `تذكرة رقم 3RB-${String(selectedTicket.id).slice(0, 8).toUpperCase()}${mapLink ? ` · الموقع: ${mapLink}` : ''}`,
                      location: mapLink || biz
                    }).toString();
                    window.location.assign(calUrl.toString());
                    return;
                  }

                  if (isAppleMobile) {
                    window.location.assign(`data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`);
                    return;
                  }

                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `3arboon-${cleanDate}.ics`;
                  a.click();
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                };

                return (
                  <div className="ticket-actions" style={{ marginBottom: 10 }}>
                          {extractProviderCoords(matchedOffer) && (
                      <div>
                        <button
                          type="button"
                          disabled={calculatingEta}
                          onClick={() => handleCalculateEta(extractProviderCoords(matchedOffer))}
                          className="btn-modern-secondary"
                          style={{ width: '100%', padding: '9px 12px', fontSize: 12.5, color: '#312e81', borderColor: '#c7d2fe', background: '#f8faff', borderRadius: 999 }}
                        >
                          {calculatingEta ? 'جاري حساب المسافة من موقعك...' : 'حساب المسافة ووقت المغادرة من منزلي'}
                        </button>

                        {etaInfo && (
                          <div style={{
                            marginTop: 8,
                            padding: '10px 12px',
                            borderRadius: 12,
                            fontSize: 12,
                            lineHeight: 1.6,
                            textAlign: 'right',
                            background: etaInfo.shouldLeaveNow ? '#fffbeb' : '#ecfdf5',
                            border: etaInfo.shouldLeaveNow ? '1px solid #fde68a' : '1px solid #a7f3d0',
                            color: etaInfo.shouldLeaveNow ? '#92400e' : '#065f46'
                          }}>
                            <div><strong>المسافة التقريبية:</strong> {etaInfo.roadKm} كم (حوالي {etaInfo.travelMins} دقيقة)</div>
                            <div>
                              {etaInfo.shouldLeaveNow
                                ? 'تنبيه: حان وقت خروجك الآن للوصول في الموعد المحدد!'
                                : `يُفضّل مغادرة المنزل على الساعة ${etaInfo.leaveTimeStr} للوصول بارتياح.`}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {mapLink && (
                      <a
                        href={mapLink}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-modern-accent"
                        style={{ display: 'block', textDecoration: 'none', padding: '10px 12px', fontSize: 13, borderRadius: 999 }}
                      >
                        فتح موقع المحل على الخريطة ↗
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleDownloadTicketIcs}
                      className="btn-modern-primary"
                      style={{ width: '100%', padding: '10px 12px', fontSize: 12.5, borderRadius: 999 }}
                    >
                      إضافة إلى التقويم (تذكير قبل الموعد بساعتين)
                    </button>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="btn-modern-secondary"
                style={{ width: '100%', padding: 10, fontSize: 13, borderRadius: 999 }}
              >
                إغلاق التذكرة
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="client-page card-modern max-w-6xl mx-auto px-4 pt-6" style={{ ...pageFont, width: '100%', maxWidth: 1152, margin: '0 auto', overflow: 'hidden', borderRadius: 24, padding: '24px 16px 112px' }}>
      <div className="rounded-3xl" style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)', color: '#ffffff', padding: '26px 20px 22px', textAlign: 'center', borderRadius: 24 }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 140, height: 140, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', color: '#e0e7ff', padding: '4px 14px', borderRadius: 999, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
          فضاء الزبائن
        </span>
        <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 900 }}>تتبع الحجوزات والعروض</h2>
        <p style={{ margin: 0, color: '#e0e7ff', fontSize: 13 }}>سجّل دخولك لتصفح العروض وتتبع حالة مواعيدك</p>
      </div>

      <div style={{ padding: '22px clamp(16px, 4vw, 28px)', maxWidth: 560, width: '100%', margin: '0 auto' }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 20, background: '#f1f5f9', padding: 5, borderRadius: 14, border: '1px solid #e2e8f0' }}>
          <button
            type="button"
            onClick={() => setMode('login')}
            style={{
              flex: 1,
              padding: '10px 8px',
              borderRadius: 10,
              border: 'none',
              fontWeight: 800,
              fontSize: 13.5,
              background: mode === 'login' ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'transparent',
              color: mode === 'login' ? '#ffffff' : '#64748b',
              boxShadow: mode === 'login' ? '0 4px 10px rgba(79,70,229,0.28)' : 'none',
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'all 0.2s ease'
            }}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            style={{
              flex: 1,
              padding: '10px 8px',
              borderRadius: 10,
              border: 'none',
              fontWeight: 800,
              fontSize: 13.5,
              background: mode === 'register' ? 'linear-gradient(135deg, #4f46e5, #6366f1)' : 'transparent',
              color: mode === 'register' ? '#ffffff' : '#64748b',
              boxShadow: mode === 'register' ? '0 4px 10px rgba(79,70,229,0.28)' : 'none',
              cursor: 'pointer',
              fontFamily: 'inherit',
              transition: 'all 0.2s ease'
            }}
          >
            حساب جديد
          </button>
        </div>

        <form onSubmit={mode === 'login' ? handleLogin : handleRegister} autoComplete="on">
          {mode === 'register' && (
            <div>
              <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#334155', marginBottom: 5 }}>الاسم الكامل *</label>
              <input
                type="text"
                placeholder="أدخل اسمك الكامل"
                className="input-modern"
                style={{ background: '#ffffff', marginBottom: 12 }}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          )}

          <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#334155', marginBottom: 5 }}>البريد الإلكتروني *</label>
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="name@example.com"
            className="input-modern"
            style={{ background: '#ffffff', marginBottom: 12 }}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          {mode === 'register' && (
            <>
              <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#334155', marginBottom: 5 }}>رقم الهاتف (للتواصل والواتساب) *</label>
              <input
                type="tel"
                name="tel"
                autoComplete="tel"
                placeholder="06XXXXXXXX"
                className="input-modern"
                style={{ background: '#ffffff', marginBottom: 12 }}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </>
          )}

          <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#334155', marginBottom: 5 }}>كلمة المرور *</label>
          <input
            type="password"
            name="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={6}
            placeholder="6 أحرف على الأقل"
            className="input-modern"
            style={{ background: '#ffffff', marginBottom: 10 }}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {mode === 'login' && (
            <button
              type="button"
              disabled={resettingPassword}
              onClick={handleResetPassword}
              style={{ display: 'block', border: 0, background: 'transparent', color: '#4f46e5', fontWeight: 800, fontSize: 12.5, padding: '4px 0 14px', cursor: 'pointer', fontFamily: 'inherit' }}
            >
              {resettingPassword ? 'جاري إرسال الرابط...' : 'نسيت كلمة المرور؟'}
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-modern-accent"
            style={{ width: '100%', padding: 14, fontSize: 14.5 }}
          >
            {loading ? 'جاري التحقق...' : mode === 'login' ? 'دخول لحسابي' : 'إنشاء حساب زبون'}
          </button>

          {authMessage && (
            <p role="status" style={{ margin: '12px 0 0', padding: '10px 12px', borderRadius: 10, background: '#f8faff', border: '1px solid #e0e7ff', color: '#334155', fontSize: 12.5, lineHeight: 1.6 }}>
              {authMessage}
            </p>
          )}

          <button
            type="button"
            onClick={onBack}
            className="btn-modern-secondary"
            style={{ width: '100%', padding: 12, marginTop: 10, fontSize: 13.5 }}
          >
            العودة للرئيسية
          </button>
        </form>
      </div>
    </div>
  );
}
