import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import { preCacheTranslations } from './i18n.js';
import { fetchProviderStaff } from './staffRepository.js';

export default function StaffDrawer({ isOpen, onClose, projectId, projectSlug, onStaffUpdated }) {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('18:00');
  const [saving, setSaving] = useState(false);
  const [editingPinId, setEditingPinId] = useState(null);
  const [pinDraft, setPinDraft] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    if (isOpen && projectId) {
      fetchStaff();
    }
  }, [isOpen, projectId]);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const { data, error } = await fetchProviderStaff(projectId);
      if (error) throw error;
      setStaffList(data || []);
      setLoadError('');
      if (onStaffUpdated) onStaffUpdated(data || []);
    } catch (error) {
      setLoadError('تعذر تحميل فريق العمل: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!name.trim() || !/^\d{4,6}$/.test(pinCode)) {
      alert('يرجى إدخال رمز مرور رقمياً من 4 إلى 6 خانات.');
      return;
    }
    setSaving(true);

    const { data: insertedStaff, error } = await supabase.from('staff').insert([
      {
        provider_id: projectId,
        name: name.trim(),
        specialty: specialty.trim() || null,
        work_start: workStart,
        work_end: workEnd,
        is_active: true
      }
    ]).select('id').single();

    if (error) {
      alert('خطأ أثناء إضافة الأخصائي: ' + error.message);
    } else {
      const { error: pinError } = await supabase.rpc('set_staff_pin', {
        p_staff_id: insertedStaff.id,
        p_pin: pinCode
      });
      if (pinError) {
        await supabase.from('staff').delete().eq('id', insertedStaff.id).eq('provider_id', projectId);
        alert('تعذر حفظ رمز الأخصائي: ' + pinError.message);
      } else {
        preCacheTranslations([name.trim(), specialty.trim()]);
        setName('');
        setSpecialty('');
        setPinCode('');
        setShowAddForm(false);
        await fetchStaff();
      }
    }
    setSaving(false);
  };

  const handleSavePin = async (staffId) => {
    if (!/^\d{4,6}$/.test(pinDraft)) {
      alert('يرجى إدخال رمز مرور رقمياً من 4 إلى 6 خانات.');
      return;
    }

    setSavingPin(true);
    const { error } = await supabase.rpc('set_staff_pin', {
      p_staff_id: staffId,
      p_pin: pinDraft
    });
    setSavingPin(false);

    if (error) {
      alert('تعذر تحديث رمز الأخصائي: ' + error.message);
      return;
    }

    setEditingPinId(null);
    setPinDraft('');
    await fetchStaff();
  };

  const toggleActiveStatus = async (staff) => {
    const updatedStatus = !staff.is_active;
    const { error } = await supabase
      .from('staff')
      .update({ is_active: updatedStatus })
      .eq('id', staff.id)
      .eq('provider_id', projectId);
    if (error) {
      alert('تعذر تحديث حالة الأخصائي: ' + error.message);
      return;
    }
    await fetchStaff();
  };

  const handleDeleteStaff = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا الأخصائي؟ ستبقى حجوزاته السابقة محفوظة.')) return;
    const { error } = await supabase.from('staff').delete().eq('id', id).eq('provider_id', projectId);
    if (error) {
      alert('تعذر حذف الأخصائي: ' + error.message);
      return;
    }
    await fetchStaff();
  };

  const copyDirectLink = (staffId) => {
    const url = `${window.location.origin}/staff?p=${projectSlug}&staff=${staffId}`;
    navigator.clipboard.writeText(url);
    setCopiedId(staffId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (!isOpen) return null;

  const inputStyle = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: 10,
    border: '1.5px solid #cbd5e1',
    background: '#ffffff',
    color: '#0f172a',
    fontSize: 13,
    fontFamily: 'inherit',
    boxSizing: 'border-box',
    marginBottom: 10
  };
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        justifyContent: 'flex-end',
        direction: 'rtl',
        fontFamily: "'Cairo', -apple-system, BlinkMacSystemFont, sans-serif"
      }}
      className="staff-drawer-overlay"
      onClick={onClose}
    >
      <div
        className="staff-drawer-panel"
        style={{
          width: '100%',
          maxWidth: 420,
          height: '100%',
          background: '#ffffff',
          boxShadow: '-8px 0 30px rgba(15, 23, 42, 0.18)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            background: '#181b20',
            color: '#ffffff',
            padding: '18px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900 }}>فريق العمل والأخصائيون</h3>
            <p style={{ margin: '3px 0 0', fontSize: 11.5, color: '#e0e7ff' }}>
              يظهر اختيار الموظف للزبائن تلقائياً عند وجود أكثر من شخص
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.18)',
              border: '1px solid rgba(255,255,255,0.3)',
              color: '#ffffff',
              borderRadius: 10,
              width: 34,
              height: 34,
              fontSize: 18,
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            ×
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
          {loadError && <p role="alert" style={{ color: '#b91c1c', fontSize: 12 }}>{loadError}</p>}
          {!showAddForm ? (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 12,
                border: '1.5px dashed #6366f1',
                background: '#eef2ff',
                color: '#312e81',
                fontWeight: 800,
                fontSize: 13.5,
                cursor: 'pointer',
                fontFamily: 'inherit',
                marginBottom: 16
              }}
            >
              + إضافة أخصائي جديد
            </button>
          ) : (
            <form
              onSubmit={handleAddStaff}
              style={{
                background: '#f8faff',
                border: '1px solid #c7d2fe',
                borderRadius: 14,
                padding: 14,
                marginBottom: 16
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong style={{ fontSize: 13, color: '#312e81' }}>بيانات الأخصائي الجديد</strong>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  style={{ background: 'none', border: 'none', color: '#64748b', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  إلغاء
                </button>
              </div>

              <input
                type="text"
                required
                placeholder="الاسم الكامل (مثال: أحمد المنصوري)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={inputStyle}
              />

              <input
                type="text"
                placeholder="التخصص الدقيق - اختياري (مثال: حلاق / أخصائي بشرة)"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                style={inputStyle}
              />

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="رمز الدخول الرقمي (4–6 خانات)"
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                style={inputStyle}
              />

              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                    بداية الدوام
                  </label>
                  <input
                    type="time"
                    value={workStart}
                    onChange={(e) => setWorkStart(e.target.value)}
                    style={{ ...inputStyle, marginBottom: 0, direction: 'ltr', textAlign: 'center' }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 3 }}>
                    نهاية الدوام
                  </label>
                  <input
                    type="time"
                    value={workEnd}
                    onChange={(e) => setWorkEnd(e.target.value)}
                    style={{ ...inputStyle, marginBottom: 0, direction: 'ltr', textAlign: 'center' }}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="btn-modern-accent"
                style={{ width: '100%', padding: 10, fontSize: 13 }}
              >
                {saving ? 'جاري الحفظ...' : 'حفظ وإضافة للفريق'}
              </button>
            </form>
          )}
          {loading ? (
            <div style={{ textAlign: 'center', padding: 30, color: '#64748b', fontSize: 13 }}>
              جاري تحميل الطاقم...
            </div>
          ) : staffList.length === 0 ? (
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 14,
                padding: 20,
                textAlign: 'center'
              }}
            >
              <strong style={{ display: 'block', fontSize: 14, color: '#0f172a', marginBottom: 6 }}>
                تعمل المنصة حالياً بنظام الشخص الواحد
              </strong>
              <p style={{ margin: 0, fontSize: 12, color: '#64748b', lineHeight: 1.6 }}>
                أضف موظفاً ثانياً لتفعيل القائمة المنسدلة لاختيار الأخصائي وتوزيع الحجوزات تلقائياً في صفحة الحجز.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {staffList.map((member) => (
                <div
                  key={member.id}
                  style={{
                    border: '1px solid ' + (member.is_active ? '#cbd5e1' : '#e2e8f0'),
                    background: member.is_active ? '#ffffff' : '#f8fafc',
                    opacity: member.is_active ? 1 : 0.72,
                    borderRadius: 14,
                    padding: 13
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 14.5, color: '#0f172a' }}>{member.name}</strong>
                        {!member.is_active && (
                          <span
                            style={{
                              background: '#fef3c7',
                              color: '#92400e',
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontSize: 10.5,
                              fontWeight: 800
                            }}
                          >
                            في إجازة
                          </span>
                        )}
                      </div>
                      {member.specialty && (
                        <div style={{ fontSize: 12, color: '#4f46e5', fontWeight: 700, marginTop: 2 }}>
                          {member.specialty}
                        </div>
                      )}
                      <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 6, fontFamily: 'monospace' }}>
                        الدوام: {member.work_start?.slice(0, 5)} - {member.work_end?.slice(0, 5)}
                        {' • دخول محمي بالرمز'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                      <button
                        type="button"
                        onClick={() => toggleActiveStatus(member)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 999,
                          border: 'none',
                          fontSize: 11,
                          fontWeight: 800,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          background: member.is_active ? '#ecfdf5' : '#e2e8f0',
                          color: member.is_active ? '#065f46' : '#475569'
                        }}
                      >
                        {member.is_active ? 'نشط (متاح)' : 'موقوف (إجازة)'}
                      </button>

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => copyDirectLink(member.id)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: 8,
                            border: '1px solid #c7d2fe',
                            background: '#eef2ff',
                            color: '#312e81',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                            fontFamily: 'inherit'
                          }}
                        >
                          {copiedId === member.id ? 'تم النسخ ✓' : 'نسخ بوابة الأخصائي'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteStaff(member.id)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: 8,
                            border: '1px solid #fecaca',
                            background: '#fef2f2',
                            color: '#b91c1c',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                            fontFamily: 'inherit'
                          }}
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  </div>
                  {editingPinId === member.id ? (
                    <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinDraft}
                        onChange={(event) => setPinDraft(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="رمز جديد 4–6 خانات"
                        style={{ ...inputStyle, margin: 0, flex: 1 }}
                      />
                      <button
                        type="button"
                        disabled={savingPin}
                        onClick={() => handleSavePin(member.id)}
                        className="btn-modern-accent"
                        style={{ padding: '8px 12px', fontSize: 11 }}
                      >
                        {savingPin ? 'جاري الحفظ...' : 'حفظ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPinId(null);
                          setPinDraft('');
                        }}
                        className="btn-modern-secondary"
                        style={{ padding: '8px 12px', fontSize: 11 }}
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPinId(member.id);
                        setPinDraft('');
                      }}
                      className="btn-modern-secondary"
                      style={{ marginTop: 10, padding: '6px 10px', fontSize: 11 }}
                    >
                      تحديث رمز الدخول
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
