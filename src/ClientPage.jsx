import { supabase, publicSupabase } from './supabaseClient';
import { generateQrDataUrl } from './qrGenerator';
import React, { useState, useEffect } from 'react';

export default function ClientPage({ onBack }) {
  const [mode, setMode] = useState('login');
  const [activeTab, setActiveTab] = useState('offers');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [client, setClient] = useState(null);
  const [myBookings, setMyBookings] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(false);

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
    try {
      const saved = localStorage.getItem('arboon_client_session');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.phone) {
          setClient(parsed);
          loadClientData(parsed.phone);
        }
      }
    } catch {}
  }, []);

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
      .select('id, business_name, city, slug, bio, logo_url, google_maps_url, latitude, longitude, services(id, title, total_price, deposit_amount)')
      .eq('is_active', true);
    setOffers(activeProvs || []);
  };
  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    const cleanPhone = phone.trim().replace(/\s+/g, '');

    try {
      const { data: res, error } = await supabase.rpc('verify_client_auth', {
        p_mode: 'register',
        p_phone: cleanPhone,
        p_pin: pinCode.trim(),
        p_full_name: fullName.trim()
      });

      if (error) throw error;
      if (!res || res.status === 'invalid_input') {
        throw new Error('يرجى إدخال رقم هاتف ورمز سري صحيحين.');
      }
      if (res.status === 'exists') {
        throw new Error('رقم الهاتف مسجل مسبقاً! جرب تسجيل الدخول.');
      }

      setClient(res.client);
      localStorage.setItem('arboon_client_session', JSON.stringify(res.client));
      await loadClientData(cleanPhone);
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    const cleanPhone = phone.trim().replace(/\s+/g, '');

    try {
      const { data: res, error } = await supabase.rpc('verify_client_auth', {
        p_mode: 'login',
        p_phone: cleanPhone,
        p_pin: pinCode.trim()
      });

      if (error) throw error;
      if (!res || res.status === 'not_found') {
        throw new Error('رقم الهاتف غير مسجل. أنشئ حساباً جديداً أولاً.');
      }
      if (res.status === 'wrong_pin') {
        throw new Error('الرمز السري غير صحيح!');
      }

      setClient(res.client);
      localStorage.setItem('arboon_client_session', JSON.stringify(res.client));
      await loadClientData(cleanPhone);
    } catch (err) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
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

    return (
      <div className="card-modern" style={{ ...pageFont, maxWidth: 470, margin: '0 auto', overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
        <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)', color: '#ffffff', padding: '24px 20px 20px' }}>
          <div style={{ position: 'absolute', top: -35, left: -35, width: 130, height: 130, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)', pointerEvents: 'none' }} />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 1 }}>
            <div>
              <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', padding: '2px 10px', borderRadius: 999, fontSize: 10.5, fontWeight: 700, color: '#e0e7ff', marginBottom: 4 }}>
                فضاء الزبائن
              </span>
              <h3 style={{ margin: '0 0 2px', fontSize: 19.5, fontWeight: 900 }}>مرحباً، {client.full_name}</h3>
              <small style={{ color: '#e0e7ff', fontSize: 12 }}>رقم الهاتف: {client.phone}</small>
            </div>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('arboon_client_session');
                setClient(null);
                setPinCode('');
              }}
              className="btn-modern-secondary"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.3)', padding: '7px 14px', fontSize: 12 }}
            >
              تسجيل الخروج
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 16, position: 'relative', zIndex: 1 }}>
            <div style={{ flex: 1, background: 'rgba(255,255,255,0.14)', backdropFilter: 'blur(6px)', border: '1px solid rgba(255,255,255,0.22)', borderRadius: 14, padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 900 }}>{myBookings.length}</div>
              <div style={{ fontSize: 11, color: '#e0e7ff' }}>إجمالي الحجوزات</div>
            </div>
            <div style={{ flex: 1, background: 'rgba(16,185,129,0.22)', backdropFilter: 'blur(6px)', border: '1px solid rgba(110,231,183,0.35)', borderRadius: 14, padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#6ee7b7' }}>{confirmedCount}</div>
              <div style={{ fontSize: 11, color: '#ecfdf5' }}>مواعيد مؤكدة</div>
            </div>
          </div>
        </div>

        <div style={{ padding: 20 }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 18, background: '#f1f5f9', padding: 5, borderRadius: 14, border: '1px solid #e2e8f0' }}>
            <button
              type="button"
              onClick={() => setActiveTab('offers')}
              style={{
                flex: 1,
                padding: '10px 8px',
                borderRadius: 10,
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
                borderRadius: 10,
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
          </div>
          {activeTab === 'offers' ? (
            <div>
              {offers.length > 0 && (
                <div style={{ background: '#f8faff', border: '1px solid #e0e7ff', borderRadius: 16, padding: 14, marginBottom: 16 }}>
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
                      style={{ padding: '0 14px', borderRadius: 11, fontSize: 12.5, whiteSpace: 'nowrap' }}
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
                offers.map((prov) => {
                  const mapsUrl = getMapsLink(prov);
                  const firstLetter = String(prov.business_name || 'ع').trim().charAt(0);

                  return (
                    <div key={prov.id} className="card-modern card-modern-hover" style={{ padding: 15, marginBottom: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {prov.logo_url ? (
                            <img
                              src={prov.logo_url}
                              alt={prov.business_name}
                              style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2px solid #e0e7ff', background: '#ffffff' }}
                            />
                          ) : (
                            <div style={{ width: 48, height: 48, borderRadius: 15, background: 'linear-gradient(135deg, #4f46e5, #6366f1)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18, flexShrink: 0 }}>
                              {firstLetter}
                            </div>
                          )}
                          <div>
                            <strong style={{ display: 'block', fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{prov.business_name}</strong>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 3 }}>
                              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b' }}>
                                {prov.city ? prov.city : 'المغرب'}
                              </span>
                              {mapsUrl && (
                                <a
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ fontSize: 11.5, fontWeight: 700, color: '#4f46e5', textDecoration: 'none' }}
                                >
                                  • الخريطة ↗
                                </a>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => { window.location.href = '/?p=' + prov.slug; }}
                          className="btn-modern-accent"
                          style={{ padding: '8px 14px', fontSize: 12.5, whiteSpace: 'nowrap' }}
                        >
                          احجز الآن
                        </button>
                      </div>

                      {prov.services && prov.services.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 8 }}>
                          {prov.services.map((srv) => (
                            <div key={srv.id} style={{ background: '#f8faff', padding: '9px 12px', borderRadius: 10, border: '1px solid #eef2ff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                              <span style={{ fontWeight: 700, color: '#0f172a' }}>{srv.title}</span>
                              <span style={{ color: '#059669', fontWeight: 700, fontSize: 12 }}>
                                {srv.total_price} درهم (عربون: {srv.deposit_amount})
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <small style={{ color: '#64748b' }}>لم تُضف خدمات بعد.</small>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div>
              {myBookings.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#64748b', fontSize: 13.5, padding: 28, background: '#f8fafc', borderRadius: 14, border: '1px solid #e2e8f0' }}>
                  لا توجد لديك حجوزات مسجلة بهذا الرقم بعد.
                </div>
              ) : (
                myBookings.map((b) => {
                  const waUrl = getWhatsAppProviderUrl(b);
                  const provSlug = b.providers ? b.providers.slug : null;

                  return (
                    <div key={b.id} className="card-modern" style={{ padding: 15, marginBottom: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>
                          {b.providers ? b.providers.business_name : 'مشروع'}
                        </strong>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: 8,
                          fontSize: 11.5,
                          fontWeight: 800,
                          background: b.status === 'confirmed' ? '#ecfdf5' : b.status === 'rejected' ? '#fef2f2' : '#fffbeb',
                          border: b.status === 'confirmed' ? '1px solid #a7f3d0' : b.status === 'rejected' ? '1px solid #fecaca' : '1px solid #fde68a',
                          color: b.status === 'confirmed' ? '#065f46' : b.status === 'rejected' ? '#991b1b' : '#92400e'
                        }}>
                          {b.status === 'confirmed' ? 'مؤكد' : b.status === 'rejected' ? 'مرفوض' : 'قيد المراجعة'}
                        </span>
                      </div>

                      <div style={{ fontSize: 13, color: '#475569', marginTop: 8 }}>
                        <strong>الخدمة:</strong> {b.services ? b.services.title : '-'} | <strong>العربون:</strong> <span style={{ color: '#059669', fontWeight: 700 }}>{b.services ? b.services.deposit_amount : '-'} درهم</span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 12.5 }}>
                        <span style={{ color: '#4f46e5', fontWeight: 700 }}>
                          {b.booking_date} • {b.booking_time}
                        </span>
                        <span style={{ fontSize: 11, color: '#64748b', background: '#f8fafc', padding: '2px 8px', borderRadius: 6, border: '1px solid #e2e8f0', fontFamily: 'monospace' }}>
                          #{String(b.id).slice(0, 6).toUpperCase()}
                        </span>
                      </div>

                      {b.status === 'confirmed' && (
                        <div style={{ marginTop: 10 }}>
                          {b.checked_in_at ? (
                            <div style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: 10, padding: '8px 10px', fontSize: 12, color: '#475569', fontWeight: 700, textAlign: 'center' }}>
                              ✓ تم استخدام هذه التذكرة وتسجيل الحضور
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedTicket(b)}
                              className="btn-modern-primary"
                              style={{ width: '100%', padding: '9px 12px', fontSize: 12.5 }}
                            >
                              عرض التذكرة الرقمية ورمز QR
                            </button>
                          )}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-modern-accent"
                            style={{ flex: 1, textAlign: 'center', textDecoration: 'none', padding: '8px 10px', fontSize: 12 }}
                          >
                            مراسلة المحل
                          </a>
                        )}

                        {b.status !== 'rejected' && (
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
                            style={{ flex: 1, color: '#4f46e5', borderColor: '#c7d2fe', background: '#f8faff', padding: '8px 10px', fontSize: 12 }}
                          >
                            {rescheduleId === b.id ? 'إغلاق التعديل' : 'تعديل الموعد'}
                          </button>
                        )}

                        {b.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={updatingBooking}
                            onClick={() => handleCancelBooking(b)}
                            className="btn-modern-secondary"
                            style={{ padding: '8px 10px', fontSize: 12, color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2' }}
                          >
                            إلغاء
                          </button>
                        )}

                        {b.status === 'rejected' && provSlug && (
                          <button
                            type="button"
                            onClick={() => { window.location.href = '/?p=' + provSlug; }}
                            className="btn-modern-secondary"
                            style={{ flex: 1, color: '#4f46e5', borderColor: '#c7d2fe', background: '#f8faff', padding: '8px 10px', fontSize: 12 }}
                          >
                            حجز موعد جديد
                          </button>
                        )}
                      </div>
                      {rescheduleId === b.id && (
                        <div style={{ marginTop: 10, padding: 12, background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 12 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#312e81', marginBottom: 8 }}>
                            اختر التاريخ والساعة الجديدة:
                          </div>
                          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                            <input
                              type="date"
                              min={new Date().toISOString().split('T').at(0)}
                              value={newBookingDate}
                              onChange={(e) => setNewBookingDate(e.target.value)}
                              className="input-modern"
                              style={{ flex: 1, background: '#ffffff', padding: 8, fontSize: 12.5 }}
                            />
                            <input
                              type="time"
                              value={newBookingTime}
                              onChange={(e) => setNewBookingTime(e.target.value)}
                              className="input-modern"
                              style={{ flex: 1, background: '#ffffff', padding: 8, fontSize: 12.5, direction: 'ltr' }}
                            />
                          </div>
                          <button
                            type="button"
                            disabled={updatingBooking}
                            onClick={() => handleRescheduleBooking(b)}
                            className="btn-modern-primary"
                            style={{ width: '100%', padding: 9, fontSize: 12.5 }}
                          >
                            {updatingBooking ? 'جاري الحفظ...' : 'تأكيد الموعد الجديد'}
                          </button>
                        </div>
                      )}
                    </div>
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
            style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.72)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="card-modern"
              style={{ width: '100%', maxWidth: 360, background: '#ffffff', borderRadius: 20, padding: 20, textAlign: 'center' }}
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
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `3arboon-${cleanDate}.ics`;
                  a.click();
                  URL.revokeObjectURL(url);
                };

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
                          {extractProviderCoords(matchedOffer) && (
                      <div>
                        <button
                          type="button"
                          disabled={calculatingEta}
                          onClick={() => handleCalculateEta(extractProviderCoords(matchedOffer))}
                          className="btn-modern-secondary"
                          style={{ width: '100%', padding: '9px 12px', fontSize: 12.5, color: '#312e81', borderColor: '#c7d2fe', background: '#f8faff' }}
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
                        style={{ display: 'block', textDecoration: 'none', padding: '10px 12px', fontSize: 13 }}
                      >
                        فتح موقع المحل على الخريطة ↗
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleDownloadTicketIcs}
                      className="btn-modern-primary"
                      style={{ width: '100%', padding: '10px 12px', fontSize: 12.5 }}
                    >
                      إضافة للتقويم (تذكير قبل الموعد بساعتين)
                    </button>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() => setSelectedTicket(null)}
                className="btn-modern-secondary"
                style={{ width: '100%', padding: 10, fontSize: 13 }}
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
    <div className="card-modern" style={{ ...pageFont, maxWidth: 470, margin: '0 auto', overflow: 'hidden', borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTop: 'none' }}>
      <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)', color: '#ffffff', padding: '26px 20px 22px', textAlign: 'center' }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 140, height: 140, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <span style={{ display: 'inline-block', background: 'rgba(255,255,255,0.16)', color: '#e0e7ff', padding: '4px 14px', borderRadius: 999, fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
          فضاء الزبائن
        </span>
        <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 900 }}>تتبع الحجوزات والعروض</h2>
        <p style={{ margin: 0, color: '#e0e7ff', fontSize: 13 }}>سجّل دخولك لتصفح العروض وتتبع حالة مواعيدك</p>
      </div>

      <div style={{ padding: 22 }}>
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

        <form onSubmit={mode === 'login' ? handleLogin : handleRegister} autoComplete="off">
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

          <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#334155', marginBottom: 5 }}>رقم الهاتف (واتساب) *</label>
          <input
            type="tel"
            name="arboon_client_phone"
            autoComplete="off"
            placeholder="06XXXXXXXX"
            className="input-modern"
            style={{ background: '#ffffff', marginBottom: 12 }}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />

          <label style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#334155', marginBottom: 5 }}>الرمز السري (6 أرقام) *</label>
          <input
            type="password"
            name="arboon_client_pin"
            autoComplete="new-password"
            inputMode="numeric"
            minLength={6}
            maxLength={6}
            placeholder="••••••"
            className="input-modern"
            style={{ background: '#ffffff', textAlign: 'center', letterSpacing: 6, fontSize: 18, fontWeight: 800, marginBottom: 16 }}
            value={pinCode}
            onChange={(e) => setPinCode(e.target.value)}
            required
          />

          <button
            type="submit"
            disabled={loading}
            className="btn-modern-accent"
            style={{ width: '100%', padding: 14, fontSize: 14.5 }}
          >
            {loading ? 'جاري التحقق...' : mode === 'login' ? 'دخول لحسابي' : 'إنشاء حساب زبون'}
          </button>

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
