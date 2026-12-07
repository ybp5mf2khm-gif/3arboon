import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';

export default function StaffPortalView({ staffMember, provider, staffPin }) {
  const [bookings, setBookings] = useState([]);
  const [servicesMap, setServicesMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState('');

  useEffect(() => {
    if (!staffMember?.id || !provider?.id) return;

    const fetchData = async () => {
      setLoading(true);

      const { data: srvs } = await supabase
        .from('services')
        .select('id, title')
        .eq('provider_id', provider.id);

      const sMap = {};
      (srvs || []).forEach((s) => {
        sMap[String(s.id)] = s.title;
      });
      setServicesMap(sMap);

      const { data } = await supabase.rpc('get_staff_bookings_secure', {
        p_staff_id: staffMember.id,
        p_pin: staffPin || ''
      });

      const filtered = (data || [])
        .filter((b) => {
          if (b.status === 'rejected') return false;
          if (filterDate && b.booking_date !== filterDate) return false;
          return true;
        })
        .sort((a, b) =>
          String((a.booking_date || '') + (a.booking_time || '')).localeCompare(
            String((b.booking_date || '') + (b.booking_time || ''))
          )
        );

      setBookings(filtered);
      setLoading(false);
    };

    fetchData();
  }, [staffMember?.id, staffPin, provider?.id, filterDate]);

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
    <div
      className="card-modern"
      style={{
        maxWidth: 470,
        margin: '0 auto',
        overflow: 'hidden',
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
        borderTop: 'none',
        direction: 'rtl',
        fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif"
      }}
    >
      {/* ترويسة الأخصائي */}
      <div
        style={{
          background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)',
          color: '#ffffff',
          padding: '22px 20px'
        }}
      >
        <span
          style={{
            display: 'inline-block',
            background: 'rgba(255,255,255,0.16)',
            padding: '2px 10px',
            borderRadius: 999,
            fontSize: 10.5,
            fontWeight: 700,
            color: '#e0e7ff',
            marginBottom: 4
          }}
        >
          {provider?.business_name || 'منصة عربون'} • جدول الأخصائي
        </span>
        <h3 style={{ margin: 0, fontSize: 20, fontWeight: 900 }}>{staffMember?.name}</h3>
        {staffMember?.specialty && (
          <div style={{ fontSize: 12.5, color: '#c7d2fe', marginTop: 2 }}>{staffMember.specialty}</div>
        )}
      </div>

      {/* محتوى المواعيد */}
      <div style={{ padding: 18 }}>
        <div
          style={{
            background: '#f8faff',
            border: '1px solid #e0e7ff',
            borderRadius: 14,
            padding: 12,
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8
          }}
        >
          <label style={{ fontSize: 12.5, fontWeight: 800, color: '#312e81' }}>
            {filterDate ? 'مواعيد يوم:' : `جميع المواعيد (${bookings.length}):`}
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="input-modern"
              style={{ width: 'auto', padding: '6px 9px', background: '#ffffff', fontSize: 12.5, fontWeight: 700 }}
            />
            {filterDate && (
              <button
                type="button"
                onClick={() => setFilterDate('')}
                style={{
                  padding: '6px 10px',
                  borderRadius: 9,
                  border: '1px solid #c7d2fe',
                  background: '#eef2ff',
                  color: '#312e81',
                  fontSize: 11.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontFamily: 'inherit'
                }}
              >
                الكل
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 24, color: '#64748b', fontSize: 13 }}>
            جاري تحميل مواعيدك...
          </div>
        ) : bookings.length === 0 ? (
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 14,
              padding: 26,
              textAlign: 'center',
              color: '#64748b',
              fontSize: 13,
              fontWeight: 700
            }}
          >
            لا توجد مواعيد مسجلة لك حالياً.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {bookings.map((b) => {
              const srvTitle = servicesMap[String(b.service_id)] || '';
              const waUrl = getWhatsAppUrl(b);

              return (
                <div
                  key={b.id}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRight: '4px solid ' + (b.status === 'confirmed' ? '#10b981' : '#f59e0b'),
                    borderRadius: 14,
                    padding: 14
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: 900, color: '#312e81' }}>
                        {b.booking_time}
                      </span>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', background: '#f1f5f9', padding: '2px 8px', borderRadius: 6 }}>
                        {b.booking_date}
                      </span>
                    </div>
                    <span
                      style={{
                        padding: '3px 10px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 800,
                        background: b.checked_in_at ? '#eef2ff' : b.status === 'confirmed' ? '#ecfdf5' : '#fef3c7',
                        color: b.checked_in_at ? '#312e81' : b.status === 'confirmed' ? '#065f46' : '#92400e'
                      }}
                    >
                      {b.checked_in_at ? '✓ تم الحضور' : b.status === 'confirmed' ? 'مؤكد' : 'قيد المراجعة'}
                    </span>
                  </div>

                  <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>{b.client_name}</div>
                  {srvTitle && (
                    <div style={{ fontSize: 12.5, color: '#4f46e5', fontWeight: 700, marginTop: 2 }}>
                      {srvTitle}
                    </div>
                  )}

                  {b.client_phone && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 8, borderTop: '1px solid #f1f5f9' }}>
                      <span style={{ fontSize: 12, color: '#64748b', fontFamily: 'monospace' }}>
                        {b.client_phone}
                      </span>
                      {waUrl && (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-modern-accent"
                          style={{ textDecoration: 'none', padding: '5px 11px', fontSize: 11.5 }}
                        >
                          مراسلة واتساب
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
