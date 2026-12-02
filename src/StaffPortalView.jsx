import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';

export default function StaffPortalView({ staffMember, provider }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterDate, setFilterDate] = useState(() => new Date().toISOString().split('T')[0]);

  useEffect(() => {
    if (!staffMember?.id) return;
    const fetchMyBookings = async () => {
      setLoading(true);
      let query = supabase
        .from('bookings')
        .select('id, client_name, client_phone, booking_date, booking_time, status, services(title)')
        .eq('staff_id', staffMember.id)
        .neq('status', 'rejected')
        .order('booking_time', { ascending: true });

      if (filterDate) {
        query = query.eq('booking_date', filterDate);
      }

      const { data } = await query;
      setBookings(data || []);
      setLoading(false);
    };
    fetchMyBookings();
  }, [staffMember?.id, filterDate]);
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
            gap: 10
          }}
        >
          <label style={{ fontSize: 13, fontWeight: 800, color: '#312e81' }}>تاريخ المواعيد:</label>
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="input-modern"
            style={{ width: 'auto', padding: '7px 10px', background: '#ffffff', fontSize: 13, fontWeight: 700 }}
          />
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
            لا توجد مواعيد مسجلة لك في هذا التاريخ.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {bookings.map((b) => (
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
                  <span style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: 900, color: '#312e81' }}>
                    {b.booking_time}
                  </span>
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 800,
                      background: b.status === 'confirmed' ? '#ecfdf5' : '#fef3c7',
                      color: b.status === 'confirmed' ? '#065f46' : '#92400e'
                    }}
                  >
                    {b.status === 'confirmed' ? 'مؤكد' : 'قيد المراجعة'}
                  </span>
                </div>
                <div style={{ fontSize: 14.5, fontWeight: 800, color: '#0f172a' }}>{b.client_name}</div>
                {b.services?.title && (
                  <div style={{ fontSize: 12.5, color: '#4f46e5', fontWeight: 700, marginTop: 2 }}>
                    {b.services.title}
                  </div>
                )}
                {b.client_phone && (
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, direction: 'ltr', textAlign: 'right' }}>
                    {b.client_phone}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
