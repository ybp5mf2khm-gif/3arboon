import React, { useEffect, useMemo, useState } from 'react';
import './ScheduleTimeline.css';

const pad2 = (value) => String(value).padStart(2, '0');
const toIsoDate = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const parseLocalDate = (value) => {
  const [year, month, day] = String(value || '').split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};
const toMinutes = (time) => {
  const [hours, minutes] = String(time || '00:00').split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};

function getStatus(booking, now) {
  if (booking.status === 'rejected') return 'rejected';
  if (booking.status === 'pending') return 'pending';
  const bookingDate = new Date(`${booking.booking_date}T${booking.booking_time || '00:00'}:00`);
  return booking.checked_in_at || bookingDate < now ? 'completed' : 'confirmed';
}

export default function ScheduleTimeline({
  bookings = [],
  services = [],
  staff = [],
  provider = {},
  view,
  onViewChange,
  onAddStaff,
  onConfirm,
  onReject,
  onReceipt,
  onCheckIn,
  onReminder,
  onReview,
  onSelectClient,
  onDateChange,
  onStaffChange,
  onBlockTime
}) {
  const [selectedDate, setSelectedDate] = useState(toIsoDate(new Date()));
  const [selectedStaff, setSelectedStaff] = useState('all');
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [quickSlot, setQuickSlot] = useState(null);
  const [blockDuration, setBlockDuration] = useState(60);
  const [now, setNow] = useState(new Date());
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 767px)').matches);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    const mediaQuery = window.matchMedia('(max-width: 767px)');
    const updateMobile = (event) => setIsMobile(event.matches);
    if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', updateMobile);
    else mediaQuery.addListener(updateMobile);
    return () => {
      window.clearInterval(timer);
      if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', updateMobile);
      else mediaQuery.removeListener(updateMobile);
    };
  }, []);

  const serviceMap = useMemo(
    () => Object.fromEntries(services.map((service) => [String(service.id), service])),
    [services]
  );
  const staffColumns = staff;
  const visibleStaff = selectedStaff === 'all'
    ? (isMobile ? staffColumns.slice(0, 1) : staffColumns)
    : staffColumns.filter((member) => member.name === selectedStaff);
  const blockedSlots = Array.isArray(provider.blocked_slots) ? provider.blocked_slots : [];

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
        count: bookings.filter((booking) => booking.booking_date === iso && booking.status !== 'rejected').length
      };
    });
  }, [bookings]);

  const dayBookings = useMemo(
    () => bookings
      .filter((booking) => booking.booking_date === selectedDate)
      .filter((booking) => selectedStaff === 'all' || booking.staff_name === selectedStaff)
      .sort((a, b) => String(a.booking_time || '').localeCompare(String(b.booking_time || ''))),
    [bookings, selectedDate, selectedStaff]
  );
  const formatDateTitle = (iso) => parseLocalDate(iso).toLocaleDateString('ar', {
    weekday: 'long', day: 'numeric', month: 'long'
  });
  const openQuickSlot = (time, member) => setQuickSlot({
    date: selectedDate,
    time,
    staffId: member.id === 'owner' ? null : member.id,
    staffName: member.name
  });
  const createBooking = () => {
    window.dispatchEvent(new CustomEvent('arboon:manual-booking', {
      detail: {
        date: quickSlot.date,
        time: quickSlot.time,
        staff_id: quickSlot.staffId,
        staff_name: quickSlot.staffName
      }
    }));
    setQuickSlot(null);
  };
  const createBlock = () => {
    const startMinutes = toMinutes(quickSlot.time);
    const endMinutes = Math.min(23 * 60, startMinutes + Number(blockDuration));
    const end = `${pad2(Math.floor(endMinutes / 60))}:${pad2(endMinutes % 60)}`;
    onBlockTime?.({
      date: quickSlot.date,
      start: quickSlot.time,
      end,
      staff_id: quickSlot.staffId,
      staff_name: quickSlot.staffName
    });
    setQuickSlot(null);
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
          <button type="button" className={view === 'timeline' ? 'is-active' : ''} onClick={() => onViewChange('timeline')}>خريطة الوقت</button>
          <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => onViewChange('list')}>قائمة البطاقات</button>
        </div>
      </header>

      <nav className="schedule__days" aria-label="التنقل بين الأيام">
        {weekDays.map((day) => (
          <button
            type="button"
            key={day.iso}
            className={`schedule__day ${selectedDate === day.iso ? 'is-active' : ''}`}
            onClick={() => { setSelectedDate(day.iso); onDateChange(day.iso); }}
            aria-pressed={selectedDate === day.iso}
          >
            <span>{day.label}</span><strong>{day.dateLabel}</strong><small>{day.count} مواعيد</small>
          </button>
        ))}
      </nav>

      <div className="schedule__team">
        <div className="schedule__team-heading">
          <span>فريق العمل / الأخصائيون</span>
          <button type="button" onClick={onAddStaff}>+ إضافة أخصائي</button>
        </div>
        {staffColumns.length === 0 && <p className="schedule__empty">لا يوجد فريق عمل مسجل لهذا المشروع بعد.</p>}
        <div className="schedule__staff-list">
          <button type="button" className={`schedule__staff ${selectedStaff === 'all' ? 'is-active' : ''}`} onClick={() => { setSelectedStaff('all'); onStaffChange('all'); }} aria-pressed={selectedStaff === 'all'}>
            <span className="schedule__avatar">الكل</span><small>الكل</small>
          </button>
          {staffColumns.map((member) => (
            <button type="button" key={member.id} disabled={member.is_active === false} className={`schedule__staff ${selectedStaff === member.name ? 'is-active' : ''}`} onClick={() => { setSelectedStaff(member.name); onStaffChange(member.name); }} aria-pressed={selectedStaff === member.name} title={member.name}>
              {member.avatar_url || member.photo_url
                ? <img className="schedule__avatar" src={member.avatar_url || member.photo_url} alt="" />
                : <span className="schedule__avatar">{String(member.name || '?').charAt(0)}</span>}
              <small>{member.name}{member.is_active === false ? ' · غير نشط' : ''}</small>
            </button>
          ))}
        </div>
      </div>

      {view === 'timeline' ? (
        staffColumns.length === 0 ? null : <div className="schedule__grid-wrap">
          <div className={`schedule__grid ${selectedStaff === 'all' ? 'schedule__grid--all' : ''}`} dir="ltr" style={{ '--staff-count': visibleStaff.length }}>
            <div className="schedule__staff-headings">
              <span aria-hidden="true" />
              {visibleStaff.map((member) => <strong key={member.id}>{member.name}</strong>)}
            </div>
            {showCurrentTime && <div className="schedule__now" style={{ top: `calc(38px + ${currentIndicatorTop}%)` }}><span>الآن {pad2(now.getHours())}:{pad2(now.getMinutes())}</span></div>}
            {Array.from({ length: 15 }, (_, index) => {
              const hour = index + 8;
              const time = `${pad2(hour)}:00`;
              return (
                <div className="schedule__slot" key={time}>
                  <time className="schedule__hour">{time}</time>
                  {visibleStaff.map((member) => {
                    const memberBookings = dayBookings.filter((booking) => Number(String(booking.booking_time || '').slice(0, 2)) === hour && (selectedStaff === 'all' ? booking.staff_name === member.name || (!booking.staff_name && member.id === staffColumns[0].id) : true));
                    const memberBlocks = blockedSlots.filter((slot) => slot.date === selectedDate && Number(String(slot.start || '').slice(0, 2)) === hour && (!slot.staff_id || String(slot.staff_id) === String(member.id)));
                    return (
                      <div className="schedule__events" key={member.id} role="group" aria-label={`${member.name} ${time}`}>
                        {member.is_active !== false && <button type="button" className="schedule__empty-slot" aria-label={`خيارات الساعة ${time} للأخصائي ${member.name}`} onClick={() => openQuickSlot(time, member)}>+ حجز أو حظر الوقت</button>}
                        {memberBlocks.map((slot, blockIndex) => (
                          <div key={`${slot.start}-${blockIndex}`} className="schedule__blocked" style={{ minHeight: `${Math.max(28, (toMinutes(slot.end) - toMinutes(slot.start)) * 1.47)}px` }}>
                            غير متاح · {slot.start}–{slot.end}
                          </div>
                        ))}
                        {memberBookings.map((booking) => {
                          const status = getStatus(booking, now);
                          const service = serviceMap[String(booking.service_id)];
                          const duration = Number(service?.duration_minutes) || 60;
                          const startMinute = Number(String(booking.booking_time || '').slice(3, 5)) || 0;
                          const start = toMinutes(booking.booking_time);
                          const end = `${pad2(Math.floor((start + duration) / 60))}:${pad2((start + duration) % 60)}`;
                          return (
                            <button type="button" key={booking.id} className={`schedule__event schedule__event--${status}`} style={{ minHeight: `${Math.max(48, duration * 1.47)}px`, marginTop: startMinute ? `${startMinute * 1.47}px` : undefined }} onClick={() => setSelectedBooking(booking)}>
                              <small>{booking.booking_time} – {end}</small>
                              <strong>{booking.client_name || 'عميل'}</strong>
                              <span>{service?.title || 'خدمة'}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="schedule__list">
          {dayBookings.map((booking) => {
            const service = serviceMap[String(booking.service_id)];
            const status = getStatus(booking, now);
            return <button type="button" key={booking.id} className={`schedule__list-item schedule__event--${status}`} onClick={() => setSelectedBooking(booking)}><time>{booking.booking_time}</time><span><strong>{booking.client_name}</strong><small>{service?.title || 'خدمة'} · {booking.staff_name || 'غير محدد'}</small></span></button>;
          })}
          {dayBookings.length === 0 && <div className="schedule__empty">لا توجد مواعيد لهذا اليوم.</div>}
        </div>
      )}

      {quickSlot && (
        <div className="schedule-modal" role="presentation" onClick={() => setQuickSlot(null)}>
          <section className="schedule-modal__panel" role="dialog" aria-modal="true" aria-label="إجراءات الفترة الزمنية" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="schedule-modal__close" onClick={() => setQuickSlot(null)} aria-label="إغلاق">×</button>
            <h3>الفترة {quickSlot.time} · {quickSlot.staffName}</h3>
            <p>{quickSlot.date}</p>
            <div className="schedule-modal__actions">
              <button type="button" className="schedule-modal__primary" onClick={createBooking}>+ حجز موعد جديد</button>
              <select aria-label="مدة الحظر بالدقائق" value={blockDuration} onChange={(event) => setBlockDuration(Number(event.target.value))}>
                {[30, 60, 90, 120].map((minutes) => <option key={minutes} value={minutes}>{minutes} دقيقة</option>)}
              </select>
              <button type="button" onClick={createBlock}>حظر هذا الوقت (استراحة / غير متاح)</button>
            </div>
          </section>
        </div>
      )}

      {selectedBooking && (() => {
        const booking = selectedBooking;
        const service = serviceMap[String(booking.service_id)];
        const status = getStatus(booking, now);
        return (
          <div className="schedule-modal" role="presentation" onClick={() => setSelectedBooking(null)}>
            <section className="schedule-modal__panel" role="dialog" aria-modal="true" aria-label="تفاصيل الموعد" onClick={(event) => event.stopPropagation()}>
              <button type="button" className="schedule-modal__close" onClick={() => setSelectedBooking(null)} aria-label="إغلاق">×</button>
              <span className={`schedule-modal__status schedule__event--${status}`}>{status === 'pending' ? 'قيد المراجعة' : status === 'completed' ? 'مكتمل' : status === 'rejected' ? 'مرفوض' : 'مؤكد'}</span>
              <h3>{booking.client_name || 'عميل'}</h3>
              <p>{service?.title || 'خدمة'} · {booking.booking_date} · {booking.booking_time}</p>
              {booking.staff_name && <p>الأخصائي: {booking.staff_name}</p>}
              {booking.client_phone && <button type="button" className="schedule-modal__text-button" onClick={() => onSelectClient(booking.client_phone)}>ملف العميل · {booking.client_phone}</button>}
              {booking.intake_answers && Object.entries(booking.intake_answers).filter(([question, answer]) => question && answer).map(([question, answer]) => <p key={question}><strong>{question}:</strong> {answer}</p>)}
              <div className="schedule-modal__actions">
                {booking.status !== 'confirmed' && booking.status !== 'rejected' && <button type="button" className="schedule-modal__primary" onClick={() => { onConfirm(booking); setSelectedBooking(null); }}>قبول الموعد</button>}
                {booking.status !== 'rejected' && <button type="button" className="schedule-modal__danger" onClick={() => { onReject(booking); setSelectedBooking(null); }}>رفض</button>}
                {booking.receipt_url && <button type="button" onClick={() => onReceipt(booking.receipt_url)}>عرض الوصل</button>}
                {booking.status === 'confirmed' && !booking.checked_in_at && <button type="button" onClick={() => { onCheckIn(booking); setSelectedBooking(null); }}>تسجيل الحضور</button>}
                {booking.client_phone && <a className="schedule-modal__whatsapp" href={onReminder(booking)} target="_blank" rel="noreferrer" aria-label="تذكير سريع عبر واتساب" title="تذكير سريع عبر واتساب">واتساب ↗</a>}
                {booking.client_phone && status === 'completed' && <a className="schedule-modal__review" href={onReview(booking)} target="_blank" rel="noreferrer">إرسال رابط التقييم</a>}
              </div>
            </section>
          </div>
        );
      })()}
    </section>
  );
}
