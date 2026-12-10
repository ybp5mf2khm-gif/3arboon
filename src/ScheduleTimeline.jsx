import React, { useEffect, useMemo, useState } from 'react';
import './ScheduleTimeline.css';

const pad2 = (value) => String(value).padStart(2, '0');
const toIsoDate = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const parseLocalDate = (value) => {
  const [year, month, day] = String(value || '').split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};

function getStatus(booking, now) {
  if (booking.status === 'rejected') return 'rejected';
  if (booking.status === 'pending') return 'pending';
  const bookingDate = new Date(`${booking.booking_date}T${booking.booking_time || '00:00'}:00`);
  return booking.checked_in_at || bookingDate < now ? 'completed' : 'confirmed';
}

export default function ScheduleTimeline({
  bookings,
  services,
  staff,
  view,
  onViewChange,
  onAddStaff,
  onConfirm,
  onReject,
  onReceipt,
  onCheckIn,
  onReminder,
  onSelectClient,
  onDateChange,
  onStaffChange
}) {
  const [selectedDate, setSelectedDate] = useState(toIsoDate(new Date()));
  const [selectedStaff, setSelectedStaff] = useState('all');
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const serviceMap = useMemo(
    () => Object.fromEntries((services || []).map((service) => [String(service.id), service])),
    [services]
  );
  const weekDays = useMemo(() => {
    const today = parseLocalDate(toIsoDate(new Date()));
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() + index);
      const iso = toIsoDate(date);
      return {
        iso,
        label: index === 0 ? 'اليوم' : index === 1 ? 'غداً' : date.toLocaleDateString('ar', { weekday: 'short' }),
        dateLabel: date.toLocaleDateString('ar', { day: 'numeric', month: 'short' }),
        count: (bookings || []).filter((booking) => booking.booking_date === iso && booking.status !== 'rejected').length
      };
    });
  }, [bookings]);

  const dayBookings = useMemo(
    () => (bookings || [])
      .filter((booking) => booking.booking_date === selectedDate)
      .filter((booking) => selectedStaff === 'all' || booking.staff_name === selectedStaff)
      .sort((a, b) => String(a.booking_time || '').localeCompare(String(b.booking_time || ''))),
    [bookings, selectedDate, selectedStaff]
  );

  const formatDateTitle = (iso) => parseLocalDate(iso).toLocaleDateString('ar', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });

  const openManualBooking = (time) => {
    window.dispatchEvent(new CustomEvent('arboon:manual-booking', {
      detail: { date: selectedDate, time }
    }));
  };

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const openingMinutes = 8 * 60;
  const closingMinutes = 23 * 60;
  const currentIndicatorTop = ((currentMinutes - openingMinutes) / (closingMinutes - openingMinutes)) * 100;
  const showCurrentTime = selectedDate === toIsoDate(now) && currentMinutes >= openingMinutes && currentMinutes <= 22 * 60;

  return (
    <section className="schedule" aria-label="جدول المواعيد">
      <header className="schedule__header">
        <div>
          <h2 className="schedule__title">جدول المواعيد</h2>
          <p className="schedule__subtitle">{formatDateTitle(selectedDate)} · {dayBookings.length} موعد</p>
        </div>
        <div className="schedule__view-switch" role="group" aria-label="طريقة عرض المواعيد">
          <button type="button" className={view === 'timeline' ? 'is-active' : ''} onClick={() => onViewChange('timeline')}>
            خريطة الوقت
          </button>
          <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => onViewChange('list')}>
            قائمة البطاقات
          </button>
        </div>
      </header>

      <nav className="schedule__days" aria-label="التنقل بين الأيام">
        {weekDays.map((day) => (
          <button
            type="button"
            key={day.iso}
            className={`schedule__day ${selectedDate === day.iso ? 'is-active' : ''}`}
            onClick={() => {
              setSelectedDate(day.iso);
              onDateChange(day.iso);
            }}
            aria-pressed={selectedDate === day.iso}
          >
            <span>{day.label}</span>
            <strong>{day.dateLabel}</strong>
            <small>{day.count} مواعيد</small>
          </button>
        ))}
      </nav>

      <div className="schedule__team">
        <div className="schedule__team-heading">
          <span>فريق العمل</span>
          <button type="button" onClick={onAddStaff}>+ إضافة أخصائي</button>
        </div>
        <div className="schedule__staff-list">
          <button
            type="button"
            className={`schedule__staff ${selectedStaff === 'all' ? 'is-active' : ''}`}
            onClick={() => {
              setSelectedStaff('all');
              onStaffChange('all');
            }}
            aria-pressed={selectedStaff === 'all'}
          >
            <span className="schedule__avatar">الكل</span>
            <small>الكل</small>
          </button>
          {staff.length === 0 ? (
            <div className="schedule__solo">أنت تدير المواعيد بصفتك صاحب المشروع</div>
          ) : staff.map((member) => (
            <button
              type="button"
              key={member.id}
              className={`schedule__staff ${selectedStaff === member.name ? 'is-active' : ''}`}
              onClick={() => {
                setSelectedStaff(member.name);
                onStaffChange(member.name);
              }}
              aria-pressed={selectedStaff === member.name}
              title={member.name}
            >
              {member.avatar_url || member.photo_url ? (
                <img className="schedule__avatar" src={member.avatar_url || member.photo_url} alt="" />
              ) : (
                <span className="schedule__avatar">{String(member.name || '?').charAt(0)}</span>
              )}
              <small>{member.name}</small>
            </button>
          ))}
        </div>
      </div>

      {view === 'timeline' ? (
        <div className="schedule__grid-wrap">
          <div className="schedule__grid" dir="ltr">
            {showCurrentTime && (
              <div className="schedule__now" style={{ top: `${currentIndicatorTop}%` }}>
                <span>الآن {pad2(now.getHours())}:{pad2(now.getMinutes())}</span>
              </div>
            )}
            {Array.from({ length: 15 }, (_, index) => {
              const hour = index + 8;
              const time = `${pad2(hour)}:00`;
              const slotBookings = dayBookings.filter((booking) => Number(String(booking.booking_time || '').slice(0, 2)) === hour);
              return (
                <div
                  key={time}
                  className="schedule__slot"
                  role="button"
                  tabIndex={0}
                  aria-label={`إضافة موعد الساعة ${time}`}
                  onClick={() => openManualBooking(time)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openManualBooking(time);
                    }
                  }}
                >
                  <time className="schedule__hour">{time}</time>
                  <div className="schedule__events">
                    {slotBookings.map((booking) => {
                      const status = getStatus(booking, now);
                      const service = serviceMap[String(booking.service_id)];
                      return (
                        <button
                          type="button"
                          key={booking.id}
                          className={`schedule__event schedule__event--${status}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedBooking(booking);
                          }}
                        >
                          <strong>{booking.client_name || 'عميل'}</strong>
                          <span>{service?.title || 'خدمة'}</span>
                          <small>{booking.booking_time} {booking.staff_name ? `· ${booking.staff_name}` : ''}</small>
                        </button>
                      );
                    })}
                    {slotBookings.length === 0 && <span className="schedule__empty-slot">+ حجز</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {selectedBooking && (() => {
        const booking = selectedBooking;
        const service = serviceMap[String(booking.service_id)];
        const status = getStatus(booking, now);
        return (
          <div className="schedule-modal" role="presentation" onClick={() => setSelectedBooking(null)}>
            <section className="schedule-modal__panel" role="dialog" aria-modal="true" aria-label="تفاصيل الموعد" onClick={(event) => event.stopPropagation()}>
              <button type="button" className="schedule-modal__close" onClick={() => setSelectedBooking(null)} aria-label="إغلاق">×</button>
              <span className={`schedule-modal__status schedule__event--${status}`}>
                {status === 'pending' ? 'قيد المراجعة' : status === 'completed' ? 'مكتمل' : status === 'rejected' ? 'مرفوض' : 'مؤكد'}
              </span>
              <h3>{booking.client_name || 'عميل'}</h3>
              <p>{service?.title || 'خدمة'} · {booking.booking_date} · {booking.booking_time}</p>
              {booking.staff_name && <p>الأخصائي: {booking.staff_name}</p>}
              {booking.client_phone && (
                <button type="button" className="schedule-modal__text-button" onClick={() => onSelectClient(booking.client_phone)}>
                  ملف العميل · {booking.client_phone}
                </button>
              )}
              <div className="schedule-modal__actions">
                {booking.status !== 'confirmed' && booking.status !== 'rejected' && (
                  <button type="button" className="schedule-modal__primary" onClick={() => { onConfirm(booking); setSelectedBooking(null); }}>قبول الموعد</button>
                )}
                {booking.status !== 'rejected' && (
                  <button type="button" className="schedule-modal__danger" onClick={() => { onReject(booking); setSelectedBooking(null); }}>رفض</button>
                )}
                {booking.receipt_url && (
                  <button type="button" onClick={() => onReceipt(booking.receipt_url)}>عرض الوصل</button>
                )}
                {booking.status === 'confirmed' && !booking.checked_in_at && (
                  <button type="button" onClick={() => { onCheckIn(booking); setSelectedBooking(null); }}>تسجيل الحضور</button>
                )}
                {booking.client_phone && (
                  <a
                    className="schedule-modal__whatsapp"
                    href={onReminder(booking)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="تذكير سريع عبر واتساب"
                    title="تذكير سريع عبر واتساب"
                  >
                    واتساب ↗
                  </a>
                )}
              </div>
            </section>
          </div>
        );
      })()}
    </section>
  );
}
