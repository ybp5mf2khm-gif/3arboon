import React, { useState } from 'react';
import { supabase } from './supabaseClient';

export default function StatsTab({ bookings, services, provider }) {
  
  const [period, setPeriod] = useState('all'); // all | today | month | custom
  const [customDate, setCustomDate] = useState('');

  // حالات مستشار الذكاء الاصطناعي (مخفي افتراضياً بنظام العرض التقدمي)
  const [showAiAdvisor, setShowAiAdvisor] = useState(false);
  const [aiAdvice, setAiAdvice] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);

  const serviceMap = {};
  (services || []).forEach((s) => {
    serviceMap[String(s.id)] = s;
  });

  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonthPrefix = todayStr.slice(0, 7);

  const filteredBookings = (bookings || []).filter((b) => {
    const bDate = String(b.booking_date || '');
    if (period === 'today') return bDate === todayStr;
    if (period === 'month') return bDate.startsWith(currentMonthPrefix);
    if (period === 'custom' && customDate) return bDate === customDate;
    return true;
  });

  let confirmedDeposit = 0;
  let confirmedTotal = 0;
  let pendingDeposit = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;

  const serviceStats = {};
  (services || []).forEach((s) => {
    serviceStats[String(s.id)] = {
      id: s.id,
      title: s.title,
      count: 0,
      depositEarned: 0,
      totalEarned: 0
    };
  });

  // تحليل الأيام والساعات والأخصائيين لاكتشاف الأوقات الهادئة
  const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayCounts = Array(7).fill(0);
  let morningCount = 0; // قبل 13:00
  let eveningCount = 0; // من 13:00 فما فوق
  const staffCounts = {};

  filteredBookings.forEach((b) => {
    const srv = serviceMap[String(b.service_id)];
    const dep = srv ? Number(srv.deposit_amount || 0) : 0;
    const tot = srv ? Number(srv.total_price || srv.price || 0) : 0;

    if (b.status !== 'rejected') {
      if (b.booking_date) {
        const dObj = new Date(b.booking_date + 'T12:00:00');
        if (!isNaN(dObj.getTime())) {
          dayCounts[dObj.getDay()] += 1;
        }
      }
      if (b.booking_time) {
        const hh = Number(String(b.booking_time).split(':').at(0)) || 0;
        if (hh < 13) morningCount += 1;
        else eveningCount += 1;
      }
      if (b.staff_name) {
        staffCounts[b.staff_name] = (staffCounts[b.staff_name] || 0) + 1;
      }
    }

    if (b.status === 'confirmed') {
      confirmedCount += 1;
      confirmedDeposit += dep;
      confirmedTotal += tot;

      if (srv && serviceStats[String(srv.id)]) {
        serviceStats[String(srv.id)].count += 1;
        serviceStats[String(srv.id)].depositEarned += dep;
        serviceStats[String(srv.id)].totalEarned += tot;
      }
    } else if (b.status === 'rejected') {
      rejectedCount += 1;
    } else {
      pendingCount += 1;
      pendingDeposit += dep;
    }
  });

  const sortedServiceStats = Object.values(serviceStats).sort((a, b) => b.count - a.count);
  const totalFiltered = filteredBookings.length;
  const confirmRate = totalFiltered > 0 ? Math.round((confirmedCount / totalFiltered) * 100) : 0;
  const avgOrderValue = confirmedCount > 0 ? Math.round(confirmedTotal / confirmedCount) : 0;

    // استخراج أهدأ يوم عمل وأكثر يوم ازدحاماً (مع استثناء أيام العطلة الأسبوعية)
  const weeklyOff = Array.isArray(provider?.weekly_off) ? provider.weekly_off : [];
  const workingDayIndices = [0, 1, 2, 3, 4, 5, 6].filter((idx) => !weeklyOff.includes(idx));
  const candidateDays = workingDayIndices.length > 0 ? workingDayIndices : Array.from({ length: 7 }, (_, i) => i);

  let minDayIdx = candidateDays[0];
  let maxDayIdx = candidateDays[0];
  candidateDays.forEach((i) => {
    if (dayCounts[i] < dayCounts[minDayIdx]) minDayIdx = i;
    if (dayCounts[i] > dayCounts[maxDayIdx]) maxDayIdx = i;
  });

  const quietestDay = dayNames[minDayIdx];
  const busiestDay = dayNames[maxDayIdx];
  const quietPeriod = morningCount <= eveningCount ? 'الفترة الصباحية (قبل 13:00)' : 'الفترة المسائية (بعد 13:00)';
  const topStaffEntry = Object.entries(staffCounts).sort((a, b) => b[1] - a[1]).at(0);

  const handleGenerateAiAdvice = async () => {
    setLoadingAi(true);
    try {
      const topSrv = sortedServiceStats.at(0);
      const summaryData =
            const offDaysText = weeklyOff.length > 0
        ? weeklyOff.map((d) => dayNames[d]).join('، ')
        : 'لا يوجد';

      const summaryData = [
        `إجمالي الحجوزات: ${totalFiltered} (مؤكد: ${confirmedCount}، معلق: ${pendingCount}، مرفوض: ${rejectedCount})`,
        `إجمالي المداخيل المؤكدة: ${confirmedTotal} درهم (العربون المحصل: ${confirmedDeposit} درهم)`,
        `أكثر يوم ازدحاماً: ${busiestDay} (${dayCounts[maxDayIdx]} حجز) | أهدأ يوم عمل: ${quietestDay} (${dayCounts[minDayIdx]} حجز)`,
        `الأوقات الأقل إقبالاً: ${quietPeriod} (صباحاً: ${morningCount}، مساءً: ${eveningCount})`,
        `الخدمة الأكثر طلباً: ${topSrv && topSrv.count > 0 ? `${topSrv.title} (${topSrv.count} مرة)` : 'لا توجد بيانات كافية بعد'}`,
        `أيام العطلة الأسبوعية (المحل مغلق): ${offDaysText}`,
        topStaffEntry ? `الأخصائي الأكثر حجوزات: ${topStaffEntry[0]} (${topStaffEntry[1]} موعد)` : ''
      ].filter(Boolean).join('\n');

      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'ask_receptionist',
          businessName: 'مستشار الأعمال الذكي - منصة عربون',
          providerContext: summaryData,
          question: 'بصفتك مستشار نمو للمشاريع، حلل هذه الأرقام وقدم 3 نصائح عملية ومختصرة جداً لزيادة حجوزات الأوقات الهادئة ورفع الأرباح.'
        }
      });

      if (error) throw error;
      if (data && data.result) {
        setAiAdvice(data.result);
      } else {
        throw new Error('fallback');
      }
    } catch {
      setAiAdvice(
        `1. تنشيط يوم ${quietestDay}: يُعد يوم ${quietestDay} الأقل إقبالاً لديك؛ أطلق عرضاً خاصاً أو باقة مخفضة في هذا اليوم لجذب الزبائن.\n` +
        `2. استغلال ${quietPeriod}: شارك رابط الحجز المباشر مع تذكير بتوفر مواعيد فورية دون انتظار في هذه الفترة.\n` +
        `3. مضاعفة أرباح الخدمات: ركّز في إعلاناتك على خدمتك الأكثر طلباً وادمجها مع خدمة إضافية بسعر تشجيعي.`
      );
    } finally {
      setLoadingAi(false);
    }
  };
  const handleDownloadCSV = () => {
    const confirmedList = filteredBookings.filter((b) => b.status === 'confirmed');
    if (confirmedList.length === 0) {
      return alert('لا توجد حجوزات مؤكدة في هذه الفترة لتنزيل تقريرها.');
    }

    const headers = ['اسم الزبون', 'الهاتف', 'الخدمة', 'الأخصائي', 'التاريخ', 'الساعة', 'العربون (درهم)', 'الثمن الإجمالي (درهم)'];
    const rows = confirmedList.map((b) => {
      const srv = serviceMap[String(b.service_id)];
      return [
        '"' + String(b.client_name || '').replace(/"/g, '""') + '"',
        '"' + String(b.client_phone || '') + '"',
        '"' + String(srv ? srv.title : 'غير محدد').replace(/"/g, '""') + '"',
        '"' + String(b.staff_name || 'عام').replace(/"/g, '""') + '"',
        b.booking_date || '',
        b.booking_time || '',
        srv ? Number(srv.deposit_amount || 0) : 0,
        srv ? Number(srv.total_price || srv.price || 0) : 0
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '3arboon-profits-' + period + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const sectionCard = {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: 16,
    padding: 15,
    marginBottom: 14
  };

  const filterBtn = (key) => ({
    flex: 1,
    padding: '8px 4px',
    borderRadius: 9,
    border: period === key ? '1px solid #4f46e5' : '1px solid #cbd5e1',
    background: period === key ? '#4f46e5' : '#fff',
    color: period === key ? '#fff' : '#475569',
    fontWeight: 700,
    fontSize: 11,
    cursor: 'pointer',
    fontFamily: 'inherit'
  });

  const periodLabel =
    period === 'today' ? 'اليوم (' + todayStr + ')' :
    period === 'month' ? 'هذا الشهر (' + currentMonthPrefix + ')' :
    (period === 'custom' && customDate) ? 'يوم ' + customDate :
    'منذ البداية';

  return (
    <div>
      {/* شريط الفلترة الزمنية */}
      <div style={{ ...sectionCard, padding: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: '#312e81', marginBottom: 8 }}>
          تصفية الأرباح حسب الفترة:
        </div>
        <div style={{ display: 'flex', gap: 5 }}>
          <button type="button" onClick={() => setPeriod('all')} style={filterBtn('all')}>الكل</button>
          <button type="button" onClick={() => setPeriod('today')} style={filterBtn('today')}>اليوم</button>
          <button type="button" onClick={() => setPeriod('month')} style={filterBtn('month')}>هذا الشهر</button>
          <button type="button" onClick={() => setPeriod('custom')} style={filterBtn('custom')}>يوم محدد</button>
        </div>

        {period === 'custom' && (
          <input
            type="date"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px',
              marginTop: 10,
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              background: '#fff',
              fontSize: 13,
              boxSizing: 'border-box',
              fontFamily: 'inherit'
            }}
          />
        )}
      </div>

      {/* بطاقة الأرباح الرئيسية */}
      <div style={{ background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)', color: '#fff', borderRadius: 16, padding: 18, marginBottom: 14, boxShadow: '0 6px 16px rgba(16,185,129,0.2)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: '#ecfdf5', fontWeight: 700 }}>العربون المؤكد (المحصّل)</span>
          <span style={{ background: 'rgba(255,255,255,0.2)', padding: '2px 8px', borderRadius: 10, fontSize: 10, fontWeight: 700 }}>
            {periodLabel}
          </span>
        </div>
        <div style={{ fontSize: 30, fontWeight: 800, margin: '6px 0 8px' }}>
          {confirmedDeposit} <span style={{ fontSize: 15 }}>درهم</span>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.16)', padding: '8px 12px', borderRadius: 10, fontSize: 12, display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span>إجمالي قيمة الخدمات المؤكدة:</span>
          <strong>{confirmedTotal} درهم</strong>
        </div>
        <div style={{ background: 'rgba(0,0,0,0.15)', padding: '7px 12px', borderRadius: 10, fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
          <span>الباقي يُستخلص عند الحضور:</span>
          <strong>{Math.max(0, confirmedTotal - confirmedDeposit)} درهم</strong>
        </div>
      </div>

      {/* بطاقات المؤشرات السريعة */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 14, padding: 12 }}>
          <div style={{ fontSize: 11, color: '#92400e', fontWeight: 700 }}>عربون قيد الانتظار</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#b45309', marginTop: 4 }}>
            {pendingDeposit} <small style={{ fontSize: 12 }}>درهم</small>
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
            من {pendingCount} حجز معلق
          </div>
        </div>

        <div style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 14, padding: 12 }}>
          <div style={{ fontSize: 11, color: '#312e81', fontWeight: 700 }}>معدل التأكيد ومتوسط الحجز</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: '#4f46e5', marginTop: 4 }}>
            {confirmRate}% <small style={{ fontSize: 11, fontWeight: 600 }}>تأكيد</small>
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
            متوسط الحجز: {avgOrderValue} درهم
          </div>
        </div>
      </div>
      {/* مستشار الذكاء الاصطناعي القابل للطي (مغلق افتراضياً) */}
      <div style={{ background: '#f8faff', border: '1px solid #c7d2fe', borderRadius: 16, marginBottom: 14, overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => {
            const nextState = !showAiAdvisor;
            setShowAiAdvisor(nextState);
            if (nextState && !aiAdvice && totalFiltered > 0) {
              handleGenerateAiAdvice();
            }
          }}
          style={{
            width: '100%',
            padding: '13px 15px',
            background: 'none',
            border: 'none',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: 'pointer',
            fontFamily: 'inherit'
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 800, color: '#312e81' }}>
            مستشار الذكاء الاصطناعي وتحليل الأوقات الهادئة
          </span>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#4f46e5' }}>
            {showAiAdvisor ? 'إغلاق ▴' : 'عرض التحليل ▾'}
          </span>
        </button>

        {showAiAdvisor && (
          <div style={{ padding: '0 15px 15px', borderTop: '1px solid #e0e7ff' }}>
            {totalFiltered === 0 ? (
              <p style={{ margin: '12px 0 0', fontSize: 12.5, color: '#64748b' }}>
                لا توجد حجوزات كافية في هذه الفترة لتحليل الأوقات الهادئة بعد.
              </p>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 12, marginBottom: 10 }}>
                  <div style={{ background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 10, padding: 9 }}>
                    <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 700 }}>أهدأ يوم في الأسبوع</div>
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: '#b45309', marginTop: 2 }}>{quietestDay}</div>
                  </div>
                  <div style={{ background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 10, padding: 9 }}>
                    <div style={{ fontSize: 10.5, color: '#64748b', fontWeight: 700 }}>أكثر يوم ازدحاماً</div>
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: '#059669', marginTop: 2 }}>{busiestDay}</div>
                  </div>
                </div>

                <div style={{ background: '#ffffff', border: '1px solid #e0e7ff', borderRadius: 10, padding: 9, marginBottom: 10, fontSize: 12, color: '#334155' }}>
                  <strong>الفترة الأقل إقبالاً:</strong> {quietPeriod}
                  {topStaffEntry && (
                    <div style={{ marginTop: 4 }}>
                      <strong>الأخصائي الأكثر طلباً:</strong> {topStaffEntry[0]} ({topStaffEntry[1]} موعد)
                    </div>
                  )}
                </div>

                {loadingAi ? (
                  <div style={{ textAlign: 'center', padding: 12, fontSize: 12, color: '#4f46e5', fontWeight: 700 }}>
                    جاري تحليل البيانات وصياغة التوصيات...
                  </div>
                ) : aiAdvice && (
                  <div style={{ background: '#ffffff', border: '1px solid #c7d2fe', borderRadius: 12, padding: 11, fontSize: 12.5, color: '#1e293b', lineHeight: 1.7, whiteSpace: 'pre-line', marginBottom: 10 }}>
                    {aiAdvice}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleGenerateAiAdvice}
                  disabled={loadingAi}
                  className="btn-modern-secondary"
                  style={{ width: '100%', padding: 8, fontSize: 12, color: '#4f46e5', borderColor: '#c7d2fe' }}
                >
                  {loadingAi ? 'جاري التحديث...' : 'تحديث توصيات الذكاء الاصطناعي'}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* ترتيب الخدمات الأكثر ربحاً */}
      {sortedServiceStats.length > 0 && (
        <div style={sectionCard}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a', marginBottom: 10 }}>
            أداء الخدمات المؤكدة
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sortedServiceStats.map((item) => (
              <div key={item.id} style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{item.title}</div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>عدد الحجوزات: {item.count}</div>
                </div>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#059669' }}>{item.totalEarned} درهم</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>عربون: {item.depositEarned} درهم</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* زر تصدير التقرير المالي */}
      <button
        type="button"
        onClick={handleDownloadCSV}
        className="btn-modern-secondary"
        style={{ width: '100%', padding: 12, fontSize: 13 }}
      >
        تصدير تقرير الأرباح (CSV / Excel)
      </button>
    </div>
  );
}
