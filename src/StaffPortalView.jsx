import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function StaffPortalView({ staffMember, provider, staffPin, onLogout }) {
  const [bookings, setBookings] = useState([]);
  const [servicesMap, setServicesMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState('');
  const [filterMode, setFilterMode] = useState('upcoming');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!staffMember?.id || !provider?.id) return;

    const fetchData = async () => {
      setLoading(true);

      const { data: srvs, error: servicesError } = await supabase
        .from('services')
        .select('id, title')
        .eq('provider_id', provider.id);

      if (servicesError) {
        setError('تعذر تحميل بيانات الخدمات.');
        setLoading(false);
        return;
      }

      const sMap = {};
      (srvs || []).forEach((s) => {
        sMap[String(s.id)] = s.title;
      });
      setServicesMap(sMap);

      const { data, error: bookingsError } = await supabase.rpc('get_staff_bookings_secure', {
        p_staff_id: staffMember.id,
        p_pin: staffPin || ''
      });

      if (bookingsError) {
        setError('تعذر تحميل جدول المواعيد.');
        setLoading(false);
        return;
      }

      const activeBookings = (data || [])
        .filter((b) => b.status !== 'rejected')
        .sort((a, b) =>
          String((a.booking_date || '') + (a.booking_time || '')).localeCompare(
            String((b.booking_date || '') + (b.booking_time || ''))
          )
        );

      setBookings(activeBookings);
      setError('');
      setLoading(false);
    };

    fetchData();
  }, [staffMember?.id, staffPin, provider?.id]);

  const today = getLocalDate();
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = getLocalDate(tomorrowDate);
  const todaysBookings = bookings.filter((booking) => booking.booking_date === today);
  const checkedInCount = todaysBookings.filter((booking) => booking.checked_in_at).length;
  const visibleBookings = bookings.filter((booking) => {
    if (filterMode === 'today') return booking.booking_date === today;
    if (filterMode === 'tomorrow') return booking.booking_date === tomorrow;
    if (filterMode === 'custom') return booking.booking_date === filterDate;
    return booking.booking_date >= today;
  });

  const selectQuickFilter = (mode) => {
    setFilterMode(mode);
    setFilterDate('');
  };

  const getWhatsAppUrl = (b) => {
    let ph = String(b.client_phone || '').replace(/\D/g, '');
    if (!ph) return null;
    if (ph.startsWith('0')) ph = '212' + ph.slice(1);
    else if (!ph.startsWith('212')) ph = '212' + ph;
    const msg = `مرحبا ${b.client_name}، معك ${staffMember?.name || ''} من ${provider?.business_name || 'منصة عربون'} بخصوص موعدك يوم ${b.booking_date} الساعة ${b.booking_time}.`;
    const host = ['wa', 'me'].join('.');
    return `https://${host}/${ph}?text=` + encodeURIComponent(msg);
  };

  return (
    <section className="staff-schedule" aria-labelledby="staff-schedule-title">
      <header className="staff-schedule__header">
        <div className="staff-schedule__header-top">
          <div>
            <p>{provider?.business_name || 'منصة عربون'} · جدول الأخصائي</p>
            <h1 id="staff-schedule-title">{staffMember?.name}</h1>
            {staffMember?.specialty && (
              <span>{staffMember.specialty}</span>
            )}
          </div>
          {onLogout && (
            <button type="button" className="staff-schedule__logout" onClick={onLogout}>
              تسجيل الخروج
            </button>
          )}
        </div>
        <div className="staff-schedule__summary" aria-label="ملخص مواعيد اليوم">
          <div>
            <strong>{todaysBookings.length}</strong>
            <span>مواعيد اليوم</span>
          </div>
          <div>
            <strong>{checkedInCount}</strong>
            <span>تم الحضور</span>
          </div>
        </div>
      </header>

      <div className="staff-schedule__content">
        <div className="staff-schedule__filter">
          <label htmlFor="staff-date-filter">
            {filterMode === 'custom' && filterDate
              ? 'مواعيد يوم:'
              : `المواعيد (${visibleBookings.length})`}
          </label>
          <div className="staff-schedule__filter-controls">
            <div className="staff-schedule__quick-filters" role="group" aria-label="تصفية المواعيد">
              <button
                type="button"
                aria-pressed={filterMode === 'today'}
                className={filterMode === 'today' ? 'is-active' : ''}
                onClick={() => selectQuickFilter('today')}
              >
                مواعيد اليوم
              </button>
              <button
                type="button"
                aria-pressed={filterMode === 'tomorrow'}
                className={filterMode === 'tomorrow' ? 'is-active' : ''}
                onClick={() => selectQuickFilter('tomorrow')}
              >
                غداً
              </button>
              <button
                type="button"
                aria-pressed={filterMode === 'upcoming'}
                className={filterMode === 'upcoming' ? 'is-active' : ''}
                onClick={() => selectQuickFilter('upcoming')}
              >
                جميع القادمة
              </button>
            </div>
            <input
              id="staff-date-filter"
              type="date"
              value={filterDate}
              aria-label="اختيار تاريخ المواعيد"
              onChange={(e) => {
                setFilterDate(e.target.value);
                setFilterMode(e.target.value ? 'custom' : 'upcoming');
              }}
            />
          </div>
        </div>

        {error ? (
          <div className="staff-schedule__empty" role="alert">{error}</div>
        ) : loading ? (
          <div className="staff-schedule__empty">جارٍ تحميل مواعيدك...</div>
        ) : visibleBookings.length === 0 ? (
          <div className="staff-schedule__empty">لا توجد مواعيد مسجلة لك حالياً.</div>
        ) : (
          <div className="staff-schedule__list">
            {visibleBookings.map((b) => {
              const srvTitle = servicesMap[String(b.service_id)] || '';
              const waUrl = getWhatsAppUrl(b);
              const notes = b.intake_answers && typeof b.intake_answers === 'object'
                ? Object.entries(b.intake_answers).filter(([, answer]) => answer)
                : [];
              const addOns = Array.isArray(b.add_ons)
                ? b.add_ons.filter((addOn) => addOn && typeof addOn.title === 'string' && addOn.title.trim())
                : [];

              return (
                <article key={b.id} className="staff-schedule-card">
                  <div className="staff-schedule-card__top">
                    <div>
                      <time>{b.booking_time}</time>
                      <span>{b.booking_date}</span>
                    </div>
                    <span className={`staff-schedule-card__status staff-schedule-card__status--${b.checked_in_at ? 'done' : b.status}`}>
                      {b.checked_in_at ? '✓ تم الحضور' : b.status === 'confirmed' ? 'مؤكد' : 'قيد المراجعة'}
                    </span>
                  </div>

                  <h2>{b.client_name}</h2>
                  {srvTitle && <p className="staff-schedule-card__service">{srvTitle}</p>}
                  {(notes.length > 0 || addOns.length > 0) && (
                    <div className="staff-schedule-card__notes">
                      <strong>تفاصيل الموعد</strong>
                      {notes.map(([question, answer]) => (
                        <p key={question}><span>{question}:</span> {answer}</p>
                      ))}
                      {addOns.length > 0 && (
                        <div className="staff-schedule-card__addons" aria-label="الإضافات المختارة">
                          {addOns.map((addOn, index) => (
                            <span className="staff-schedule-card__addon" key={addOn.id || addOn.title + index}>
                              {addOn.title}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {b.client_phone && waUrl && (
                    <a href={waUrl} target="_blank" rel="noreferrer">مراسلة واتساب</a>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
