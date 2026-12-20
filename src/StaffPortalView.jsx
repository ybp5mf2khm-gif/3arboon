import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';

const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const SERVICE_COLORS = [
  { color: '#0d9488', background: 'rgba(13, 148, 136, 0.13)' },
  { color: '#d97706', background: 'rgba(217, 119, 6, 0.13)' },
  { color: '#4f46e5', background: 'rgba(79, 70, 229, 0.13)' },
  { color: '#e11d48', background: 'rgba(225, 29, 72, 0.13)' },
  { color: '#059669', background: 'rgba(5, 150, 105, 0.13)' }
];

const getServiceColor = (serviceId) => {
  const id = String(serviceId || '');
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }
  return SERVICE_COLORS[hash % SERVICE_COLORS.length];
};

const getBookingMinutes = (bookingTime) => {
  const match = String(bookingTime || '').match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
};

export default function StaffPortalView({ staffMember, provider, staffPin, onLogout }) {
  const [bookings, setBookings] = useState([]);
  const [servicesMap, setServicesMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState('');
  const [filterMode, setFilterMode] = useState('upcoming');
  const [viewMode, setViewMode] = useState('timeline');
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!staffMember?.id || !provider?.id) return;

    const fetchData = async () => {
      setLoading(true);

      const { data: srvs, error: servicesError } = await supabase
        .from('services')
        .select('id, title, duration_minutes')
        .eq('provider_id', provider.id);

      if (servicesError) {
        setError('تعذر تحميل بيانات الخدمات.');
        setLoading(false);
        return;
      }

      const sMap = {};
      (srvs || []).forEach((s) => {
        sMap[String(s.id)] = { title: s.title, duration: s.duration_minutes };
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

  useEffect(() => {
    if (!selectedBooking) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedBooking(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedBooking]);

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

  const specificTimelineDate = filterMode === 'today'
    ? today
    : filterMode === 'tomorrow'
      ? tomorrow
      : filterMode === 'custom'
        ? filterDate
        : '';
  const timelineDays = filterMode === 'upcoming'
    ? [...new Set(visibleBookings.map((booking) => booking.booking_date))]
    : specificTimelineDate
      ? [specificTimelineDate]
      : [];
  const shiftTimelineDate = (offset) => {
    const date = new Date(`${specificTimelineDate}T12:00:00`);
    date.setDate(date.getDate() + offset);
    setFilterDate(getLocalDate(date));
    setFilterMode('custom');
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
          <label>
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
                اليوم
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
            <div className="staff-schedule__filter-tools">
              <div className="staff-schedule__view-toggle" role="group" aria-label="طريقة عرض المواعيد">
                <button
                  type="button"
                  aria-pressed={viewMode === 'timeline'}
                  className={viewMode === 'timeline' ? 'is-active' : ''}
                  onClick={() => setViewMode('timeline')}
                >
                  الجدول الزمني
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'list'}
                  className={viewMode === 'list' ? 'is-active' : ''}
                  onClick={() => setViewMode('list')}
                >
                  قائمة
                </button>
              </div>
              {viewMode === 'timeline' && specificTimelineDate && (
                <div className="staff-timeline__date-nav" aria-label="التنقل بين الأيام">
                  <button type="button" aria-label="اليوم السابق" onClick={() => shiftTimelineDate(-1)}>‹</button>
                  <strong>
                    {new Date(`${specificTimelineDate}T12:00:00`).toLocaleDateString('ar', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short'
                    })}
                  </strong>
                  <button type="button" aria-label="اليوم التالي" onClick={() => shiftTimelineDate(1)}>›</button>
                </div>
              )}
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
        </div>

        {error ? (
          <div className="staff-schedule__empty" role="alert">{error}</div>
        ) : loading ? (
          <div className="staff-schedule__empty">جارٍ تحميل مواعيدك...</div>
        ) : visibleBookings.length === 0 && (viewMode !== 'timeline' || filterMode === 'upcoming') ? (
          <div className="staff-schedule__empty">لا توجد مواعيد مسجلة لك حالياً.</div>
        ) : viewMode === 'timeline' ? (
          <div className="staff-timeline">
            {timelineDays.map((day) => {
              const dayBookings = visibleBookings.filter((booking) => booking.booking_date === day);
              return (
                <section className="staff-timeline__day" key={day} aria-label={`مواعيد ${day}`}>
                  {timelineDays.length > 1 && <h2>{day}</h2>}
                  <div className="staff-timeline__calendar">
                    <div className="staff-timeline__labels" aria-hidden="true">
                      {Array.from({ length: 13 }, (_, index) => (
                        <span key={index}>{`${String(index + 8).padStart(2, '0')}:00`}</span>
                      ))}
                      <span className="staff-timeline__end-label">21:00</span>
                    </div>
                    <div className="staff-timeline__track" aria-label="جدول المواعيد من 08:00 إلى 21:00">
                      {dayBookings.length === 0 && (
                        <p className="staff-timeline__empty">لا توجد مواعيد في هذا اليوم.</p>
                      )}
                      {dayBookings.map((b) => {
                        const service = servicesMap[String(b.service_id)] || {};
                        const startMinutes = getBookingMinutes(b.booking_time);
                        if (startMinutes === null) return null;
                        const duration = Number(service.duration) || 45;
                        const theme = getServiceColor(b.service_id);
                        const startLabel = `${String(Math.floor(startMinutes / 60)).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}`;
                        const endMinutes = (startMinutes + duration) % (24 * 60);
                        const endLabel = `${String(Math.floor(endMinutes / 60)).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
                        return (
                          <button
                            type="button"
                            key={b.id}
                            className="staff-timeline__booking"
                            style={{
                              '--service-color': theme.color,
                              backgroundColor: theme.background,
                              top: `${Math.max(0, startMinutes - 8 * 60) * (68 / 60)}px`,
                              height: `${duration * (68 / 60)}px`
                            }}
                            onClick={() => setSelectedBooking(b)}
                            aria-label={`${startLabel} - ${endLabel}، ${b.client_name}، ${service.title || 'الخدمة'}`}
                          >
                            <span className="staff-timeline__booking-time" dir="ltr">
                              {startLabel} - {endLabel}
                              {b.checked_in_at && <span className="staff-timeline__check" aria-label="تم الحضور">✓</span>}
                            </span>
                            <strong>{b.client_name}</strong>
                            {service.title && <span className="staff-timeline__service">{service.title}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="staff-schedule__list">
            {visibleBookings.map((b) => {
              const srvTitle = servicesMap[String(b.service_id)]?.title || '';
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

      {selectedBooking && (() => {
        const service = servicesMap[String(selectedBooking.service_id)] || {};
        const waUrl = getWhatsAppUrl(selectedBooking);
        const notes = selectedBooking.intake_answers && typeof selectedBooking.intake_answers === 'object'
          ? Object.entries(selectedBooking.intake_answers).filter(([, answer]) => answer)
          : [];
        const addOns = Array.isArray(selectedBooking.add_ons)
          ? selectedBooking.add_ons.filter((addOn) => addOn && typeof addOn.title === 'string' && addOn.title.trim())
          : [];
        return (
          <div className="staff-booking-modal__backdrop" onClick={() => setSelectedBooking(null)}>
            <section
              className="staff-booking-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="staff-booking-modal-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="staff-booking-modal__header">
                <div>
                  <p>{selectedBooking.booking_date} · {selectedBooking.booking_time}</p>
                  <h2 id="staff-booking-modal-title">{selectedBooking.client_name}</h2>
                </div>
                <button type="button" aria-label="إغلاق التفاصيل" onClick={() => setSelectedBooking(null)}>×</button>
              </div>
              <p className="staff-booking-modal__service">{service.title || 'الخدمة'}</p>
              <span className={`staff-schedule-card__status staff-schedule-card__status--${selectedBooking.checked_in_at ? 'done' : selectedBooking.status}`}>
                {selectedBooking.checked_in_at ? '✓ تم الحضور' : selectedBooking.status === 'confirmed' ? 'مؤكد' : 'قيد المراجعة'}
              </span>
              {(addOns.length > 0 || notes.length > 0) && (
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
              {selectedBooking.client_phone && waUrl && (
                <a className="staff-booking-modal__whatsapp" href={waUrl} target="_blank" rel="noreferrer">مراسلة واتساب</a>
              )}
            </section>
          </div>
        );
      })()}
    </section>
  );
}
