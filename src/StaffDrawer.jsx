import React, { useState, useEffect } from 'react';
import { X, UserPlus, Clock, Link2, Check, Trash2, Users } from 'lucide-react';
import { supabase } from './supabaseClient';

export default function StaffDrawer({ isOpen, onClose, projectId, projectSlug, onStaffUpdated }) {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const [name, setName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('18:00');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen && projectId) {
      fetchStaff();
    }
  }, [isOpen, projectId]);

  const fetchStaff = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('staff')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true });

    if (!error && data) {
      setStaffList(data);
      if (onStaffUpdated) onStaffUpdated(data);
    }
    setLoading(false);
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);

    const { error } = await supabase.from('staff').insert([
      {
        project_id: projectId,
        name: name.trim(),
        specialty: specialty.trim() || null,
        work_start: workStart,
        work_end: workEnd,
        is_active: true,
      },
    ]);

    if (!error) {
      setName('');
      setSpecialty('');
      setShowAddForm(false);
      await fetchStaff();
    }
    setSaving(false);
  };

  const toggleActiveStatus = async (staff) => {
    const updatedStatus = !staff.is_active;
    const updatedList = staffList.map((item) =>
      item.id === staff.id ? { ...item, is_active: updatedStatus } : item
    );
    setStaffList(updatedList);

    await supabase
      .from('staff')
      .update({ is_active: updatedStatus })
      .eq('id', staff.id);

    if (onStaffUpdated) onStaffUpdated(updatedList);
  };

  const handleDeleteStaff = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا الأخصائي؟ ستبقى حجوزاته السابقة محفوظة.')) return;
    await supabase.from('staff').delete().eq('id', id);
    await fetchStaff();
  };

  const copyDirectLink = (staffId) => {
    const baseUrl = window.location.origin;
    const url = `${baseUrl}/${projectSlug || projectId}?staff=${staffId}`;
    navigator.clipboard.writeText(url);
    setCopiedId(staffId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs transition-opacity" dir="rtl">
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 flex w-full max-w-md flex-col bg-white shadow-2xl h-full border-r border-slate-200">
        {/* الترويسة */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">فريق العمل والأخصائيون</h2>
              <p className="text-xs text-slate-500">يظهر اختيار الموظف للزبائن تلقائياً عند وجود أكثر من شخص</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* المحتوى */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!showAddForm ? (
            <button
              onClick={() => setShowAddForm(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 py-3 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 transition"
            >
              <UserPlus className="h-4 w-4" />
              <span>إضافة أخصائي جديد</span>
            </button>
          ) : (
            <form onSubmit={handleAddStaff} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">بيانات الأخصائي الجديد</span>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-xs text-slate-400 hover:text-slate-600"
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
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />

              <input
                type="text"
                placeholder="التخصص الدقيق - اختياري (مثال: حلاق / أخصائي بشرة)"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">بداية الدوام</label>
                  <input
                    type="time"
                    value={workStart}
                    onChange={(e) => setWorkStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">نهاية الدوام</label>
                  <input
                    type="time"
                    value={workEnd}
                    onChange={(e) => setWorkEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ وإضافة للفريق'}
              </button>
            </form>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-400">جاري تحميل الطاقم...</div>
          ) : staffList.length === 0 ? (
            <div className="rounded-xl border border-slate-100 bg-slate-50/40 p-6 text-center">
              <p className="text-sm font-medium text-slate-700">تعمل المنصة حالياً بنظام الشخص الواحد</p>
              <p className="mt-1 text-xs text-slate-500">
                أضف موظفاً ثانياً لتفعيل ميزة اختيار الأخصائي وتوزيع الحجوزات تلقائياً.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {staffList.map((member) => (
                <div
                  key={member.id}
                  className={`rounded-xl border p-3.5 transition ${
                    member.is_active
                      ? 'border-slate-200 bg-white'
                      : 'border-slate-200/70 bg-slate-50 opacity-70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{member.name}</h3>
                        {!member.is_active && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                            في إجازة
                          </span>
                        )}
                      </div>
                      {member.specialty && (
                        <p className="text-xs text-slate-500 mt-0.5">{member.specialty}</p>
                      )}
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        <span>
                          {member.work_start?.slice(0, 5)} - {member.work_end?.slice(0, 5)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleActiveStatus(member)}
                        title={member.is_active ? 'إيقاف مؤقت (إجازة)' : 'تفعيل استقبال الحجوزات'}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                          member.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition duration-200 ${
                            member.is_active ? '-translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>

                      <button
                        type="button"
                        onClick={() => copyDirectLink(member.id)}
                        title="نسخ رابط الحجز المباشر لهذا الأخصائي"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition"
                      >
                        {copiedId === member.id ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Link2 className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(member.id)}
                        title="حذف"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
