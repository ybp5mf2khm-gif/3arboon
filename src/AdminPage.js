import React, { useState } from 'react';
import { supabase } from './supabaseClient';
import './AdminPage.css';

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [adminTab, setAdminTab] = useState('providers');
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all'); // all | inactive | premium | expired
  const [updatingId, setUpdatingId] = useState(null);
  const [affiliates, setAffiliates] = useState([]);
  const [affiliateLoading, setAffiliateLoading] = useState(false);
  const [affiliateSaving, setAffiliateSaving] = useState(false);
  const [affiliateActionId, setAffiliateActionId] = useState(null);
  const [affiliateMessage, setAffiliateMessage] = useState('');
  const [affiliateEditId, setAffiliateEditId] = useState(null);
  const [affiliateEditForm, setAffiliateEditForm] = useState({ pin: '', rate: '' });
  const [promoVideos, setPromoVideos] = useState([]);
  const [promoVideosLoading, setPromoVideosLoading] = useState(false);
  const [promoVideoBusy, setPromoVideoBusy] = useState(false);
  const [promoVideoMessage, setPromoVideoMessage] = useState('');
  const [affiliateForm, setAffiliateForm] = useState({
    name: '',
    code: '',
    pin: '',
    phone: '',
    rate: '35'
  });
  const [paymentForm, setPaymentForm] = useState({
    providerId: '',
    planName: '',
    paymentAmount: ''
  });

  const callAdminRpc = async (action, targetId = null, payload = {}) => {
    const { data, error } = await supabase.rpc('admin_action_secure', {
      p_pin: pinInput.trim(),
      p_action: action,
      p_target_id: targetId,
      p_payload: payload
    });
    if (error) throw error;
    return data;
  };

  const parseAffiliateResponse = (data) => {
    let result = data;
    if (typeof result === 'string') {
      try {
        result = JSON.parse(result);
      } catch {
        throw new Error('استجابة غير صالحة من الخادم');
      }
    }

    if (result?.success === false || result?.error ||
      ['error', 'failed', 'fail'].includes(String(result?.status || '').toLowerCase())) {
      throw new Error(result.message || result.error || 'تعذر تنفيذ العملية');
    }
    return result;
  };

  const fetchAffiliates = async () => {
    setAffiliateLoading(true);
    setAffiliateMessage('');
    try {
      const { data, error } = await supabase.rpc('admin_get_affiliates_overview');
      if (error) throw error;

      const result = parseAffiliateResponse(data);
      const rows = Array.isArray(result)
        ? result
        : result?.affiliates || result?.data || [];
      if (!Array.isArray(rows)) throw new Error('صيغة قائمة المسوّقين غير صالحة');
      setAffiliates(rows);
      return true;
    } catch (err) {
      setAffiliateMessage('تعذر تحميل قائمة المسوّقين: ' + err.message);
      return false;
    } finally {
      setAffiliateLoading(false);
    }
  };

  const fetchPromoVideos = async () => {
    setPromoVideosLoading(true);
    setPromoVideoMessage('');
    try {
      const { data, error } = await supabase.storage
        .from('marketing-assets')
        .list('', { limit: 100, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw error;
      setPromoVideos((data || []).filter((file) => file.name.toLowerCase().endsWith('.mp4')));
      return true;
    } catch (err) {
      setPromoVideoMessage('تعذر تحميل مكتبة الفيديوهات: ' + err.message);
      return false;
    } finally {
      setPromoVideosLoading(false);
    }
  };

  const uploadPromoVideo = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.mp4')) {
      setPromoVideoMessage('يرجى اختيار ملف فيديو بامتداد MP4.');
      return;
    }

    setPromoVideoBusy(true);
    setPromoVideoMessage('');
    try {
      const fileName = `${Date.now()}-${file.name}`;
      const { error } = await supabase.storage
        .from('marketing-assets')
        .upload(fileName, file, { contentType: 'video/mp4' });
      if (error) throw error;
      if (await fetchPromoVideos()) setPromoVideoMessage('تم رفع الفيديو بنجاح.');
    } catch (err) {
      setPromoVideoMessage('تعذر رفع الفيديو: ' + err.message);
    } finally {
      setPromoVideoBusy(false);
    }
  };

  const deletePromoVideo = async (fileName) => {
    if (!window.confirm(`هل تريد حذف الفيديو "${fileName}"؟`)) return;
    setPromoVideoBusy(true);
    setPromoVideoMessage('');
    try {
      const { error } = await supabase.storage.from('marketing-assets').remove([fileName]);
      if (error) throw error;
      if (await fetchPromoVideos()) setPromoVideoMessage('تم حذف الفيديو بنجاح.');
    } catch (err) {
      setPromoVideoMessage('تعذر حذف الفيديو: ' + err.message);
    } finally {
      setPromoVideoBusy(false);
    }
  };

  const refreshAffiliateData = async () => {
    await Promise.all([fetchAffiliates(), fetchPromoVideos()]);
  };

  const refreshAdminData = async () => {
    await fetchProviders();
    await fetchAffiliates();
  };

  const submitAffiliate = async (event) => {
    event.preventDefault();
    setAffiliateSaving(true);
    setAffiliateMessage('');
    try {
      const { data, error } = await supabase.rpc('create_affiliate_account', {
        p_name: affiliateForm.name.trim(),
        p_code: affiliateForm.code.trim(),
        p_pin: affiliateForm.pin,
        p_phone: affiliateForm.phone.trim(),
        p_rate: Number(affiliateForm.rate)
      });
      if (error) throw error;
      parseAffiliateResponse(data);

      setAffiliateForm({ name: '', code: '', pin: '', phone: '', rate: '35' });
      if (await fetchAffiliates()) setAffiliateMessage('تم إنشاء حساب المسوّق بنجاح.');
    } catch (err) {
      setAffiliateMessage('تعذر إنشاء حساب المسوّق: ' + err.message);
    } finally {
      setAffiliateSaving(false);
    }
  };

  const recordAffiliatePayment = async (event) => {
    event.preventDefault();
    setAffiliateSaving(true);
    setAffiliateMessage('');
    try {
      const { data, error } = await supabase.rpc('record_confirmed_affiliate_payment', {
        p_provider_id: paymentForm.providerId,
        p_plan_name: paymentForm.planName.trim(),
        p_payment_amount: Number(paymentForm.paymentAmount)
      });
      if (error) throw error;
      parseAffiliateResponse(data);

      setPaymentForm({ providerId: '', planName: '', paymentAmount: '' });
      if (await fetchAffiliates()) setAffiliateMessage('تم تأكيد الدفع واحتساب العمولة.');
    } catch (err) {
      setAffiliateMessage('تعذر تسجيل الدفع: ' + err.message);
    } finally {
      setAffiliateSaving(false);
    }
  };

  const toggleAffiliateStatus = async (affiliate) => {
    setAffiliateActionId(affiliate.id);
    setAffiliateMessage('');
    try {
      const { data, error } = await supabase.rpc('admin_toggle_affiliate_status', {
        p_affiliate_id: affiliate.id,
        p_is_active: !affiliate.is_active
      });
      if (error) throw error;
      parseAffiliateResponse(data);
      await fetchAffiliates();
    } catch (err) {
      setAffiliateMessage('تعذر تحديث حالة المسوّق: ' + err.message);
    } finally {
      setAffiliateActionId(null);
    }
  };

  const markAffiliatePaid = async (affiliate) => {
    setAffiliateActionId(affiliate.id);
    setAffiliateMessage('');
    try {
      const { data, error } = await supabase.rpc('admin_mark_affiliate_paid', {
        p_affiliate_id: affiliate.id
      });
      if (error) throw error;
      parseAffiliateResponse(data);
      if (await fetchAffiliates()) setAffiliateMessage('تم تأكيد تحويل الأرباح.');
    } catch (err) {
      setAffiliateMessage('تعذر تأكيد التحويل: ' + err.message);
    } finally {
      setAffiliateActionId(null);
    }
  };

  const copyAffiliateRib = async (rib) => {
    try {
      await navigator.clipboard.writeText(String(rib));
      setAffiliateMessage('تم نسخ RIB.');
    } catch (err) {
      setAffiliateMessage('تعذر نسخ RIB: ' + err.message);
    }
  };

  const copyAffiliateWelcome = async (affiliate) => {
    const commissionRate = Number(affiliate.commission_rate);
    const termsRate = Number.isFinite(commissionRate) ? commissionRate : 35;
    const message = [
      `السلام عليكم ${affiliate.name || ''}،`,
      'مرحباً بك في برنامج المسوّقين بمنصة عربون.',
      `رابط بوابة المسوّق: ${window.location.origin}/affiliate`,
      `رمز الدخول: ${affiliate.code}`,
      `عمولتك: ${termsRate}% على المتاجر المُحالة.`
    ].join('\n');
    try {
      await navigator.clipboard.writeText(message);
      setAffiliateMessage('تم نسخ رسالة الترحيب وبيانات الدخول.');
    } catch (err) {
      setAffiliateMessage('تعذر نسخ بيانات الدخول: ' + err.message);
    }
  };

  const saveAffiliateChanges = async (event, affiliate) => {
    event.preventDefault();
    const newPin = affiliateEditForm.pin.trim();
    const newRate = affiliateEditForm.rate;
    if (newPin && !/^\d{4,6}$/.test(newPin)) {
      setAffiliateMessage('يجب أن يتكون PIN من 4 إلى 6 أرقام.');
      return;
    }
    if (!Number.isFinite(Number(newRate)) || Number(newRate) < 0) {
      setAffiliateMessage('يرجى إدخال نسبة عمولة صحيحة.');
      return;
    }

    setAffiliateActionId(affiliate.id);
    setAffiliateMessage('');
    try {
      const { data, error } = await supabase.rpc('admin_update_affiliate', {
        p_affiliate_id: affiliate.id,
        p_new_pin: newPin || null,
        p_new_rate: Number(newRate)
      });
      if (error) throw error;
      parseAffiliateResponse(data);
      setAffiliateEditId(null);
      setAffiliateEditForm({ pin: '', rate: '' });
      if (await fetchAffiliates()) setAffiliateMessage('تم تحديث بيانات المسوّق.');
    } catch (err) {
      setAffiliateMessage('تعذر تحديث بيانات المسوّق: ' + err.message);
    } finally {
      setAffiliateActionId(null);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await callAdminRpc('list');
      if (res?.status === 'locked') {
        alert(`تم إيقاف الدخول مؤقتاً. يرجى المحاولة بعد ${res.minutes_left || 15} دقيقة.`);
      } else if (res?.status === 'ok') {
        setIsAuthenticated(true);
        setProviders(Array.isArray(res.providers) ? res.providers : []);
        await fetchAffiliates();
      } else {
        alert('الرمز السري غير صحيح!');
      }
    } catch (err) {
      alert('حدث خطأ في الاتصال: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchProviders = async () => {
    setLoading(true);
    try {
      const res = await callAdminRpc('list');
      if (res?.status === 'ok') {
        setProviders(Array.isArray(res.providers) ? res.providers : []);
      }
    } catch {
      alert('حدث خطأ في الاتصال');
    }
    setLoading(false);
  };

  const toggleAccountStatus = async (id, currentStatus) => {
    const newStatus = !currentStatus;
    setUpdatingId(id);
    try {
      const res = await callAdminRpc('toggle_active', id, { is_active: newStatus });
      if (res?.status === 'ok') {
        setProviders(providers.map(p =>
          p.id === id ? { ...p, is_active: newStatus } : p
        ));
      } else {
        alert('فشل تحديث الحالة');
      }
    } catch (err) {
      alert('فشل تحديث الحالة: ' + err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const activatePlan = async (provider, planName, days = 30) => {
    const label = planName === 'premium' ? 'Premium 👑' : 'Pro ⭐';
    if (!window.confirm('تفعيل باقة ' + label + ' لمدة ' + days + ' يوماً لمشروع "' + (provider.business_name || '') + '"؟')) return;

    setUpdatingId(provider.id);
    const now = new Date();
    const currentExp = provider.plan_expires_at ? new Date(provider.plan_expires_at) : now;
    const baseDate = (!isNaN(currentExp.getTime()) && currentExp > now) ? currentExp : now;
    const newExpiry = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

    try {
      const res = await callAdminRpc('activate_plan', provider.id, {
        plan_type: planName,
        plan_expires_at: newExpiry
      });
      if (res?.status === 'ok') {
        setProviders(providers.map(p =>
          p.id === provider.id
            ? { ...p, is_active: true, plan_type: planName, plan_expires_at: newExpiry }
            : p
        ));
        alert('تم تفعيل باقة ' + label + ' بنجاح ✅');
      } else {
        alert('فشل تحديث الباقة');
      }
    } catch (err) {
      alert('فشل تحديث الباقة: ' + err.message);
    } finally {
      setUpdatingId(null);
    }
  };
  const toggleFeaturedAd = async (provider, days = 7) => {
    const isCurrentlyFeatured = Boolean(provider.is_featured) && (!provider.featured_until || new Date(provider.featured_until) > new Date());
    const enableAd = !isCurrentlyFeatured || days > 0;

    if (isCurrentlyFeatured && days === 0) {
      if (!window.confirm('إيقاف الإعلان الممول لمشروع "' + (provider.business_name || '') + '"؟')) return;
    } else {
      if (!window.confirm('تفعيل الإعلان في مقدمة صفحة الزبائن لمدة ' + days + ' أيام لمشروع "' + (provider.business_name || '') + '"؟')) return;
    }

    setUpdatingId(provider.id);
    const now = new Date();
    const newFeaturedUntil = days > 0
      ? new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()
      : null;

    try {
      const res = await callAdminRpc('toggle_featured', provider.id, {
        is_featured: days > 0,
        featured_until: newFeaturedUntil
      });
      if (res?.status === 'ok') {
        setProviders(providers.map(p =>
          p.id === provider.id
            ? { ...p, is_featured: days > 0, featured_until: newFeaturedUntil }
            : p
        ));
        alert(days > 0 ? 'تم تفعيل الإعلان الممول بنجاح' : 'تم إيقاف الإعلان الممول');
      } else {
        alert('فشل تحديث حالة الإعلان');
      }
    } catch (err) {
      alert('فشل تحديث الإعلان: ' + err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const deleteProvider = async (id, name) => {
    if (!window.confirm('هل أنت متأكد من حذف حساب "' + (name || 'هذا المشترك') + '" نهائياً؟')) return;

    try {
      const res = await callAdminRpc('delete_provider', id);
      if (res?.status === 'ok') {
        setProviders(providers.filter(p => p.id !== id));
      }
    } catch (err) {
      alert('تعذر الحذف: ' + err.message);
    }
  };


  const now = new Date();
  const isProviderExpired = (p) => {
    if (!p.plan_expires_at) return false;
    const d = new Date(p.plan_expires_at);
    return !isNaN(d.getTime()) && now > d;
  };

  const filteredProviders = providers.filter(p => {
    const term = searchTerm.toLowerCase();
    const name = String(p.full_name || p.owner_name || '').toLowerCase();
    const business = String(p.business_name || p.salon_name || '').toLowerCase();
    const phone = String(p.phone || '');
    const matchesSearch = name.includes(term) || business.includes(term) || phone.includes(term);

    if (!matchesSearch) return false;
    if (filterType === 'inactive') return !p.is_active;
    if (filterType === 'premium') return String(p.plan_type || '').toLowerCase() === 'premium';
    if (filterType === 'expired') return isProviderExpired(p);
        if (filterType === 'featured') return Boolean(p.is_featured) && (!p.featured_until || new Date(p.featured_until) > now);
    return true;
  });
  const referredProviders = providers.filter((provider) => (
    String(provider.referred_by_code || '').trim() !== ''
  ));
  if (!isAuthenticated) {
    return React.createElement(
      'div',
      { style: styles.loginContainer, className: 'admin-page admin-page--login', dir: 'rtl' },
      React.createElement(
        'div',
        { style: styles.loginBox },
        React.createElement(
          'div',
          { style: styles.loginHeader },
          React.createElement('div', { style: { fontSize: '30px', marginBottom: '6px' } }, '🛡️'),
          React.createElement('h2', { style: styles.title }, 'الإدارة الرئيسية - عربون'),
          React.createElement('p', { style: styles.subtitle }, 'أدخل الرمز السري للوصول إلى لوحة التحكم')
        ),
        React.createElement(
          'form',
          { onSubmit: handleLogin, style: { padding: '22px' } },
          React.createElement('input', {
            type: 'password',
            value: pinInput,
            onChange: (e) => setPinInput(e.target.value),
            placeholder: 'الرمز السري (PIN)',
            style: styles.input,
            required: true
          }),
          React.createElement('button', { type: 'submit', style: styles.loginBtn }, 'دخول للإدارة ✓')
        )
      )
    );
  }

  const premiumCount = providers.filter(p => String(p.plan_type || '').toLowerCase() === 'premium').length;
  const expiredCount = providers.filter(p => isProviderExpired(p)).length;
  const activeAffiliateCount = affiliates.filter((affiliate) => affiliate.is_active).length;
  const totalAffiliateReferrals = affiliates.reduce((total, affiliate) => {
    const count = Number(affiliate.referrals_count ?? affiliate.referral_count ?? 0);
    return total + (Number.isFinite(count) ? count : 0);
  }, 0);
  const totalApprovedAffiliateBalance = affiliates.reduce((total, affiliate) => {
    const balance = Number(affiliate.approved_balance || 0);
    return total + (Number.isFinite(balance) ? balance : 0);
  }, 0);
  const waBase = ['https:', '', 'wa.me'].join('/');

  return React.createElement(
    'div',
    { style: styles.container, className: 'admin-page', dir: 'rtl' },
    React.createElement(
      'div',
      { style: styles.mainCard },
      React.createElement(
        'div',
        { style: styles.header },
        React.createElement(
          'div',
          null,
          React.createElement('span', { style: styles.headerBadge }, 'عربون • الإدارة'),
          React.createElement('h1', { style: styles.headerTitle }, 'لوحة إدارة المشتركين')
        ),
        React.createElement(
          'button',
          { onClick: refreshAdminData, style: styles.refreshBtn },
          'تحديث 🔄'
        )
      ),
      React.createElement(
        'div',
        { style: styles.bodyPadding },
        React.createElement(
          'div',
          {
            role: 'tablist',
            'aria-label': 'أقسام الإدارة',
            style: { display: 'flex', gap: '10px', marginBottom: '18px' }
          },
          [
            { key: 'providers', label: 'إدارة المشتركين' },
            { key: 'affiliates', label: 'المسوّقون بالعمولة 35%' }
          ].map((tab) => React.createElement(
            'button',
            {
              key: tab.key,
              type: 'button',
              role: 'tab',
              'aria-selected': adminTab === tab.key,
              onClick: () => {
                setAdminTab(tab.key);
                if (tab.key === 'affiliates') fetchPromoVideos();
              },
              style: {
                flex: 1,
                padding: '11px 8px',
                border: adminTab === tab.key ? '1px solid #2563eb' : '1px solid var(--border)',
                borderRadius: '999px',
                backgroundColor: adminTab === tab.key ? '#2563eb' : 'var(--surface-soft)',
                color: adminTab === tab.key ? '#fff' : 'var(--text)',
                fontFamily: 'inherit',
                fontSize: '13px',
                fontWeight: '800',
                cursor: 'pointer'
              }
            },
            tab.label
          ))
        ),
        adminTab === 'providers' && React.createElement(
          React.Fragment,
          null,
        React.createElement(
          'div',
          { style: styles.statsBar },
          React.createElement(
            'div',
            { style: styles.statCard },
            React.createElement('div', { className: 'admin-stat-value' }, providers.length),
            React.createElement('div', { className: 'admin-stat-label' }, 'الكل')
          ),
          React.createElement(
            'div',
            { style: styles.statCard },
            React.createElement('div', { className: 'admin-stat-value' }, providers.filter(p => p.is_active).length),
            React.createElement('div', { className: 'admin-stat-label' }, 'نشط')
          ),
          React.createElement(
            'div',
            { style: styles.statCard },
            React.createElement('div', { className: 'admin-stat-value' }, premiumCount),
            React.createElement('div', { className: 'admin-stat-label' }, 'Premium')
          ),
          React.createElement(
            'div',
            { style: styles.statCard },
            React.createElement('div', { className: 'admin-stat-value' }, expiredCount),
            React.createElement('div', { className: 'admin-stat-label' }, 'منتهي')
          )
        ),
        React.createElement(
          'div',
          { className: 'admin-controls' },
          React.createElement('input', {
            type: 'search',
            placeholder: 'ابحث بالاسم، المشروع، أو رقم الهاتف...',
            value: searchTerm,
            onChange: (e) => setSearchTerm(e.target.value),
            style: styles.searchInput,
            className: 'admin-search'
          }),
          React.createElement(
            'div',
            { className: 'admin-filter-row', role: 'group', 'aria-label': 'تصفية المحلات' },
            [
              { key: 'all', label: 'الكل' },
              { key: 'inactive', label: 'موقوف' },
              { key: 'premium', label: 'Premium' },
              { key: 'expired', label: 'منتهي' },
              { key: 'featured', label: 'مميز' }
            ].map(f =>
              React.createElement(
                'button',
                {
                  key: f.key,
                  type: 'button',
                  onClick: () => setFilterType(f.key),
                  className: 'admin-filter-button',
                  'aria-pressed': filterType === f.key
                },
                f.label
              )
            )
          )
        ),
        loading
          ? React.createElement('p', { style: { textAlign: 'center', marginTop: '20px', color: '#2563eb', fontWeight: '700' } }, 'جاري التحميل...')
          : filteredProviders.length === 0
          ? React.createElement('p', { style: { textAlign: 'center', marginTop: '20px', color: '#64748b', background: '#f8fafc', padding: '20px', borderRadius: '12px' } }, 'لا يوجد مشتركون مطابقون')
          : React.createElement(
              'div',
              { style: styles.list, className: 'admin-provider-list' },
              filteredProviders.map((provider) => {
                const phoneStr = String(provider.phone || '').replace(/\D/g, '');
                let waPhone = phoneStr;
                if (waPhone.startsWith('0')) {
                  waPhone = '212' + waPhone.slice(1);
                } else if (waPhone && !waPhone.startsWith('212')) {
                  waPhone = '212' + waPhone;
                }

                const projectTitle = provider.business_name || provider.salon_name || 'بدون اسم مشروع';
                const ownerName = provider.full_name || provider.owner_name || '-';
                const plan = String(provider.plan_type || 'trial').toLowerCase();
                const expired = isProviderExpired(provider);

                let daysLeft = null;
                if (provider.plan_expires_at) {
                  const expDate = new Date(provider.plan_expires_at);
                  if (!isNaN(expDate.getTime())) {
                    daysLeft = Math.max(0, Math.ceil((expDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
                  }
                }

                const planLabel =
                  plan === 'premium' ? 'Premium 👑' :
                  plan === 'pro' ? 'Pro ⭐' :
                  'شهر مجاني 🎁';

                const waMsg = expired
                  ? 'مرحبا ' + ownerName + '، انتهت صلاحية اشتراك مشروعك "' + projectTitle + '" في منصة عربون. أخبرنا بالباقة التي تفضلها (Pro أو Premium) لتجديد حسابك فوراً!'
                  : 'مرحبا ' + ownerName + '، فريق منصة عربون معك! نتمنى لك التوفيق في مشروعك "' + projectTitle + '".';

                const waUrl = waBase + '/' + waPhone + '?text=' + encodeURIComponent(waMsg);
                return React.createElement(
                  'div',
                  {
                    key: provider.id,
                    className: 'admin-provider-card',
                    style: {
                      ...styles.card,
                      borderRight: plan === 'premium'
                        ? '5px solid #d97706'
                        : provider.is_active
                        ? '5px solid #16a34a'
                        : '5px solid #dc2626'
                    }
                  },
                  React.createElement(
                    'div',
                    { style: styles.cardHeader, className: 'admin-provider-card__header' },
                    React.createElement('h3', { style: styles.salonName }, projectTitle),
                    React.createElement(
                      'span',
                      {
                        style: {
                          ...styles.badge,
                          backgroundColor: provider.is_active ? '#dcfce7' : '#fee2e2',
                          color: provider.is_active ? '#166534' : '#991b1b'
                        }
                      },
                      provider.is_active ? 'نشط ✓' : 'موقوف ⏳'
                    )
                  ),
                  React.createElement(
                    'div',
                    { style: styles.planRow },
                    React.createElement(
                      'span',
                      {
                        style: {
                          fontWeight: '800',
                          fontSize: '12px',
                          color: plan === 'premium' ? '#b45309' : '#1e40af'
                        }
                      },
                      'الباقة: ' + planLabel
                    ),
                    daysLeft !== null && React.createElement(
                      'span',
                      {
                        style: {
                          fontSize: '11px',
                          fontWeight: '800',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          backgroundColor: expired ? '#fee2e2' : '#e0f2fe',
                          color: expired ? '#991b1b' : '#0369a1'
                        }
                      },
                      expired ? 'منتهية الصلاحية ⚠️' : 'متبقي ' + daysLeft + ' يوم'
                    )
                  ),
                  React.createElement('p', { style: styles.infoText }, '👤 الاسم: ' + ownerName),
                  React.createElement('p', { style: styles.infoText }, '📞 الهاتف: ' + (provider.phone || '-')),
                  React.createElement('p', { style: styles.infoText }, '🔗 الرابط: /?p=' + (provider.slug || '')),
                  provider.referred_by_code && React.createElement(
                    'p',
                    { style: { ...styles.infoText, color: '#64748b', fontSize: '12px' } },
                    `🤝 كود المسوّق: ${provider.referred_by_code}`
                  ),
                  React.createElement(
                    'div',
                    { style: styles.planActions, className: 'admin-plan-actions' },
                    React.createElement(
                      'button',
                      {
                        disabled: updatingId === provider.id,
                        onClick: () => activatePlan(provider, 'pro', 30),
                        style: { ...styles.planBtn, backgroundColor: '#2563eb' }
                      },
                      'تفعيل Pro (+30 يوم)'
                    ),
                    React.createElement(
                      'button',
                      {
                        disabled: updatingId === provider.id,
                        onClick: () => activatePlan(provider, 'premium', 30),
                        style: { ...styles.planBtn, backgroundColor: '#d97706' }
                      },
                      'تفعيل Premium 👑'
                    )
                  ),
                                    React.createElement(
                    'div',
                    { style: { display: 'flex', gap: '6px', marginTop: '6px' }, className: 'admin-feature-actions' },
                    React.createElement(
                      'button',
                      {
                        disabled: updatingId === provider.id,
                        onClick: () => toggleFeaturedAd(provider, 7),
                        style: { ...styles.planBtn, backgroundColor: '#059669' }
                      },
                      'إعلان 7 أيام'
                    ),
                    React.createElement(
                      'button',
                      {
                        disabled: updatingId === provider.id,
                        onClick: () => toggleFeaturedAd(provider, 30),
                        style: { ...styles.planBtn, backgroundColor: '#0d9488' }
                      },
                      'إعلان 30 يوم'
                    ),
                    provider.is_featured && React.createElement(
                      'button',
                      {
                        disabled: updatingId === provider.id,
                        onClick: () => toggleFeaturedAd(provider, 0),
                        style: { ...styles.planBtn, backgroundColor: '#dc2626', flex: 0.7 }
                      },
                      'إيقاف'
                    )
                  ),

                  React.createElement(
                    'div',
                    { style: styles.actions, className: 'admin-card-actions' },
                    React.createElement(
                      'button',
                      {
                        disabled: updatingId === provider.id,
                        onClick: () => toggleAccountStatus(provider.id, provider.is_active),
                        className: 'admin-status-toggle',
                        style: {
                          ...styles.actionBtn,
                          backgroundColor: provider.is_active ? '#64748b' : '#16a34a'
                        }
                      },
                      provider.is_active ? 'إيقاف الحساب ⛔' : 'تفعيل الحساب ✅'
                    ),
                    waPhone && React.createElement(
                      'a',
                      {
                        href: waUrl,
                        target: '_blank',
                        rel: 'noreferrer',
                        style: styles.whatsappBtn
                      },
                      'واتساب 💬'
                    ),
                    React.createElement(
                      'button',
                      {
                        onClick: () => deleteProvider(provider.id, projectTitle),
                        style: styles.deleteBtn
                      },
                      '🗑️'
                    )
                  )
                );
              })
            )
      ),
      adminTab === 'affiliates' && React.createElement(
        'section',
        {
          className: 'admin-affiliates',
          'aria-labelledby': 'admin-affiliates-title',
          style: { marginTop: 0, paddingTop: 0, borderTop: 'none' }
        },
          React.createElement(
            'div',
            { className: 'admin-affiliates__heading' },
            React.createElement(
              'div',
              null,
              React.createElement('span', { className: 'admin-affiliates__eyebrow' }, 'AFFILIATE PROGRAM'),
              React.createElement('h2', { id: 'admin-affiliates-title' }, 'المسوّقون بالعمولة (Affiliates)')
            ),
            React.createElement(
              'button',
              {
                type: 'button',
                className: 'admin-filter-button',
                onClick: refreshAffiliateData,
                disabled: affiliateLoading || promoVideosLoading
              },
              affiliateLoading || promoVideosLoading ? 'جاري التحديث...' : 'تحديث القائمة'
            )
          ),
          React.createElement(
            'div',
            { className: 'admin-affiliate-kpis', 'aria-label': 'ملخص أداء المسوّقين' },
            [
              { value: activeAffiliateCount, label: 'إجمالي المسوّقين النشطين' },
              { value: totalAffiliateReferrals, label: 'إجمالي المتاجر المُحالة' },
              { value: `${totalApprovedAffiliateBalance.toLocaleString('ar-MA')} درهم`, label: 'إجمالي الأرباح الجاهزة للتحويل الآن' }
            ].map((item) => React.createElement(
              'div',
              { key: item.label, className: 'admin-affiliate-kpi' },
              React.createElement('strong', null, item.value),
              React.createElement('span', null, item.label)
            ))
          ),
          affiliateMessage && React.createElement(
            'p',
            { className: 'admin-affiliate-message', role: 'status' },
            affiliateMessage
          ),
          React.createElement(
            'div',
            { className: 'admin-affiliates__forms' },
            React.createElement(
              'form',
              { className: 'admin-affiliate-card', onSubmit: submitAffiliate },
              React.createElement('h3', null, 'إنشاء مسوّق جديد'),
              React.createElement(
                'div',
                { className: 'admin-affiliate-form-grid' },
                React.createElement(
                  'label',
                  null,
                  'الاسم',
                  React.createElement('input', {
                    required: true,
                    value: affiliateForm.name,
                    onChange: (event) => setAffiliateForm({ ...affiliateForm, name: event.target.value }),
                    className: 'admin-affiliate-input',
                    autoComplete: 'name'
                  })
                ),
                React.createElement(
                  'label',
                  null,
                  'رمز الإحالة',
                  React.createElement('input', {
                    required: true,
                    value: affiliateForm.code,
                    onChange: (event) => setAffiliateForm({ ...affiliateForm, code: event.target.value }),
                    className: 'admin-affiliate-input',
                    autoComplete: 'off'
                  })
                ),
                React.createElement(
                  'label',
                  null,
                  'PIN (من 4 إلى 6 أرقام)',
                  React.createElement('input', {
                    required: true,
                    type: 'password',
                    inputMode: 'numeric',
                    pattern: '[0-9]{4,6}',
                    minLength: 4,
                    maxLength: 6,
                    value: affiliateForm.pin,
                    onChange: (event) => setAffiliateForm({ ...affiliateForm, pin: event.target.value }),
                    className: 'admin-affiliate-input',
                    autoComplete: 'new-password'
                  })
                ),
                React.createElement(
                  'label',
                  null,
                  'الهاتف',
                  React.createElement('input', {
                    type: 'tel',
                    value: affiliateForm.phone,
                    onChange: (event) => setAffiliateForm({ ...affiliateForm, phone: event.target.value }),
                    className: 'admin-affiliate-input',
                    autoComplete: 'tel'
                  })
                ),
                React.createElement(
                  'label',
                  { style: { gridColumn: '1 / -1' } },
                  'نسبة العمولة (%)',
                  React.createElement('input', {
                    type: 'number',
                    min: '0',
                    step: '0.01',
                    required: true,
                    value: affiliateForm.rate,
                    onChange: (event) => setAffiliateForm({ ...affiliateForm, rate: event.target.value }),
                    className: 'admin-affiliate-input'
                  })
                )
              ),
              React.createElement(
                'button',
                { type: 'submit', className: 'admin-affiliate-primary', disabled: affiliateSaving },
                affiliateSaving ? 'جارٍ الحفظ...' : 'إنشاء حساب المسوّق'
              )
            ),
            React.createElement(
              'form',
              { className: 'admin-affiliate-card', onSubmit: recordAffiliatePayment },
              React.createElement('h3', null, 'تسجيل دفعة متجر مؤكدة'),
              React.createElement(
                'label',
                null,
                'المتجر المُحال',
                React.createElement(
                  'select',
                  {
                    required: true,
                    value: paymentForm.providerId,
                    onChange: (event) => setPaymentForm({ ...paymentForm, providerId: event.target.value }),
                    className: 'admin-affiliate-input'
                  },
                  React.createElement('option', { value: '' }, 'اختر متجراً'),
                  referredProviders.map((provider) => React.createElement(
                    'option',
                    { key: provider.id, value: provider.id },
                    `${provider.business_name || provider.salon_name || provider.owner_name || 'متجر'} — كود: ${provider.referred_by_code}`
                  ))
                )
              ),
              referredProviders.length === 0 && React.createElement(
                'p',
                { className: 'admin-affiliate-empty' },
                'لا توجد متاجر مسجلة بكود إحالة بعد — ستظهر هنا تلقائياً فور تسجيل أي متجر عبر رابط مسوّق.'
              ),
              React.createElement(
                'div',
                {
                  style: {
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px'
                  }
                },
                [
                  { label: 'الأساسية (130 د.م)', planName: 'الباقة الأساسية شهرية', paymentAmount: '130' },
                  { label: 'Pro (199 د.م)', planName: 'باقة Pro شهرية', paymentAmount: '199' },
                  { label: 'الأساسية سنوي (1,248 د.م)', planName: 'الباقة الأساسية سنوية', paymentAmount: '1248' },
                  { label: 'Pro سنوي (1,908 د.م)', planName: 'باقة Pro سنوية', paymentAmount: '1908' }
                ].map((preset) => React.createElement(
                  'button',
                  {
                    key: preset.label,
                    type: 'button',
                    className: 'admin-affiliate-secondary',
                    onClick: () => setPaymentForm((current) => ({
                      ...current,
                      planName: preset.planName,
                      paymentAmount: preset.paymentAmount
                    }))
                  },
                  preset.label
                ))
              ),
              React.createElement(
                'div',
                { className: 'admin-affiliate-form-grid' },
                React.createElement(
                  'label',
                  null,
                  'اسم الباقة',
                  React.createElement('input', {
                    required: true,
                    value: paymentForm.planName,
                    onChange: (event) => setPaymentForm({ ...paymentForm, planName: event.target.value }),
                    className: 'admin-affiliate-input',
                    placeholder: 'باقة Pro شهرية'
                  })
                ),
                React.createElement(
                  'label',
                  null,
                  'مبلغ الدفع',
                  React.createElement('input', {
                    required: true,
                    type: 'number',
                    min: '0.01',
                    step: 'any',
                    value: paymentForm.paymentAmount,
                    onChange: (event) => setPaymentForm({ ...paymentForm, paymentAmount: event.target.value }),
                    className: 'admin-affiliate-input',
                    placeholder: '199'
                  })
                )
              ),
              React.createElement(
                'button',
                {
                  type: 'submit',
                  className: 'admin-affiliate-primary',
                  disabled: affiliateSaving || referredProviders.length === 0
                },
                'تأكيد الدفع واحتساب العمولة'
              )
            )
          ),
          React.createElement(
            'section',
            { className: 'admin-affiliate-card admin-affiliate-videos', 'aria-labelledby': 'admin-affiliate-videos-title' },
            React.createElement('h3', { id: 'admin-affiliate-videos-title' }, 'مكتبة الفيديوهات الترويجية للمسوّقين'),
            React.createElement(
              'label',
              { className: 'admin-affiliate-upload' },
              promoVideoBusy ? 'جارٍ رفع الفيديو...' : 'رفع فيديو MP4 جديد',
              React.createElement('input', {
                type: 'file',
                accept: '.mp4,video/mp4',
                onChange: uploadPromoVideo,
                disabled: promoVideoBusy,
                'aria-label': 'اختيار فيديو ترويجي بصيغة MP4'
              })
            ),
            promoVideoMessage && React.createElement('p', { className: 'admin-affiliate-message', role: 'status' }, promoVideoMessage),
            promoVideosLoading
              ? React.createElement('p', { className: 'admin-affiliate-empty' }, 'جاري تحميل الفيديوهات...')
              : promoVideos.length === 0
                ? React.createElement('p', { className: 'admin-affiliate-empty' }, 'لا توجد فيديوهات MP4 في المكتبة حالياً.')
                : React.createElement(
                  'ul',
                  { className: 'admin-affiliate-video-list' },
                  promoVideos.map((video) => React.createElement(
                    'li',
                    { key: video.name },
                    React.createElement('span', null, video.name),
                    React.createElement(
                      'button',
                      {
                        type: 'button',
                        className: 'admin-affiliate-secondary',
                        disabled: promoVideoBusy,
                        onClick: () => deletePromoVideo(video.name)
                      },
                      'حذف'
                    )
                  ))
                )
          ),
          React.createElement('h3', { className: 'admin-affiliates__table-title' }, 'نظرة عامة والتحويلات'),
          affiliateLoading
            ? React.createElement('p', { className: 'admin-affiliate-empty' }, 'جاري تحميل المسوّقين...')
            : affiliates.length === 0
            ? React.createElement('p', { className: 'admin-affiliate-empty' }, 'لا يوجد مسوّقون لعرضهم')
            : React.createElement(
                'div',
                { className: 'admin-affiliate-table-wrap' },
                React.createElement(
                  'table',
                  { className: 'admin-affiliate-table' },
                  React.createElement(
                    'thead',
                    null,
                    React.createElement(
                      'tr',
                      null,
                      ['الاسم', 'الرمز', 'الهاتف', 'RIB', 'الإحالات', 'جاهز للتحويل', 'إجمالي المدفوع', 'الحالة', 'التحويل'].map((label) => (
                        React.createElement('th', { key: label, scope: 'col' }, label)
                      ))
                    )
                  ),
                  React.createElement(
                    'tbody',
                    null,
                    affiliates.map((affiliate) => {
                      const approvedBalance = Number(affiliate.approved_balance || 0);
                      const affiliatePhone = String(affiliate.phone || '').replace(/\D/g, '');
                      const affiliateWaPhone = affiliatePhone.startsWith('0')
                        ? '212' + affiliatePhone.slice(1)
                        : affiliatePhone;
                      return React.createElement(
                        React.Fragment,
                        { key: affiliate.id },
                        React.createElement(
                        'tr',
                        null,
                        React.createElement('td', null, affiliate.name || '-'),
                        React.createElement('td', null, affiliate.code || '-'),
                        React.createElement(
                          'td',
                          null,
                          affiliate.phone || '-',
                          affiliateWaPhone && React.createElement(
                            'a',
                            {
                              href: waBase + '/' + affiliateWaPhone,
                              target: '_blank',
                              rel: 'noopener noreferrer',
                              className: 'admin-affiliate-secondary',
                              style: { display: 'inline-flex', alignItems: 'center', marginInlineStart: '6px', textDecoration: 'none' },
                              'aria-label': `مراسلة المسوّق ${affiliate.name || ''} عبر واتساب`
                            },
                            'واتساب 💬'
                          )
                        ),
                        React.createElement(
                          'td',
                          null,
                          React.createElement('span', { className: 'admin-affiliate-rib' }, affiliate.rib || '-'),
                          affiliate.rib && React.createElement(
                            'button',
                            {
                              type: 'button',
                              className: 'admin-affiliate-copy',
                              onClick: () => copyAffiliateRib(affiliate.rib),
                              'aria-label': `نسخ RIB للمسوّق ${affiliate.name || ''}`
                            },
                            'نسخ'
                          )
                        ),
                        React.createElement('td', null, affiliate.referrals_count ?? affiliate.referral_count ?? 0),
                        React.createElement(
                          'td',
                          { className: 'admin-affiliate-balance' },
                          `${approvedBalance.toLocaleString('ar-MA')} درهم`,
                          approvedBalance >= 100 && React.createElement('span', { className: 'admin-affiliate-eligible-badge' }, 'مستحق للتحويل 💰')
                        ),
                        React.createElement('td', null, `${Number(affiliate.paid_total ?? affiliate.total_paid ?? 0).toLocaleString('ar-MA')} درهم`),
                        React.createElement(
                          'td',
                          null,
                          React.createElement(
                            'button',
                            {
                              type: 'button',
                              className: 'admin-affiliate-secondary',
                              disabled: affiliateActionId === affiliate.id,
                              onClick: () => toggleAffiliateStatus(affiliate)
                            },
                            affiliate.is_active ? 'نشط — إيقاف' : 'غير نشط — تفعيل'
                          )
                        ),
                        React.createElement(
                          'td',
                          null,
                          React.createElement(
                            'div',
                            { className: 'admin-affiliate-row-actions' },
                            React.createElement(
                              'button',
                              {
                                type: 'button',
                                className: 'admin-affiliate-primary admin-affiliate-payout',
                                disabled: approvedBalance <= 0 || affiliateActionId === affiliate.id,
                                onClick: () => markAffiliatePaid(affiliate)
                              },
                              'تأكيد تحويل الأرباح (Paid)'
                            ),
                            React.createElement(
                              'button',
                              {
                                type: 'button',
                                className: 'admin-affiliate-secondary',
                                onClick: () => copyAffiliateWelcome(affiliate)
                              },
                              'نسخ بيانات الدخول 📋'
                            ),
                            React.createElement(
                              'button',
                              {
                                type: 'button',
                                className: 'admin-affiliate-secondary',
                                onClick: () => {
                                  setAffiliateEditId(affiliateEditId === affiliate.id ? null : affiliate.id);
                                  setAffiliateEditForm({
                                    pin: '',
                                    rate: String(affiliate.commission_rate ?? 35)
                                  });
                                  setAffiliateMessage('');
                                }
                              },
                              affiliateEditId === affiliate.id ? 'إغلاق' : 'تعديل ✏️'
                            )
                          )
                        )),
                        affiliateEditId === affiliate.id && React.createElement(
                          'tr',
                          { key: `edit-${affiliate.id}` },
                          React.createElement(
                            'td',
                            { colSpan: 9 },
                            React.createElement(
                              'form',
                              {
                                className: 'admin-affiliate-edit-form',
                                onSubmit: (event) => saveAffiliateChanges(event, affiliate)
                              },
                              React.createElement(
                                'label',
                                null,
                                'PIN جديد (اتركه فارغاً دون تغيير)',
                                React.createElement('input', {
                                  type: 'password',
                                  inputMode: 'numeric',
                                  pattern: '[0-9]{4,6}',
                                  minLength: 4,
                                  maxLength: 6,
                                  autoComplete: 'new-password',
                                  value: affiliateEditForm.pin,
                                  onChange: (event) => setAffiliateEditForm({ ...affiliateEditForm, pin: event.target.value }),
                                  className: 'admin-affiliate-input'
                                })
                              ),
                              React.createElement(
                                'label',
                                null,
                                'نسبة العمولة (%)',
                                React.createElement('input', {
                                  type: 'number',
                                  min: '0',
                                  step: '0.01',
                                  required: true,
                                  value: affiliateEditForm.rate,
                                  onChange: (event) => setAffiliateEditForm({ ...affiliateEditForm, rate: event.target.value }),
                                  className: 'admin-affiliate-input'
                                })
                              ),
                              React.createElement(
                                'button',
                                {
                                  type: 'submit',
                                  className: 'admin-affiliate-primary',
                                  disabled: affiliateActionId === affiliate.id
                                },
                                affiliateActionId === affiliate.id ? 'جارٍ الحفظ...' : 'حفظ التعديلات'
                              )
                            )
                          )
                        )
                      );
                    })
                  )
                )
              )
        )
      )
    )
  );
}

const styles = {
  loginContainer: { display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', backgroundColor: 'var(--page)', padding: '16px', fontFamily: "'Cairo', sans-serif" },
  loginBox: { backgroundColor: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '24px', overflow: 'hidden', boxShadow: 'var(--shadow-card)', width: '100%', maxWidth: '380px', textAlign: 'center' },
  loginHeader: { background: '#181b20', color: '#fff', padding: '24px 20px' },
  title: { margin: '0 0 6px', color: '#fff', fontSize: '20px', fontWeight: '800' },
  subtitle: { margin: 0, color: '#dbeafe', fontSize: '13px' },
  input: { width: '100%', padding: '13px', marginBottom: '15px', borderRadius: '14px', border: '1px solid var(--border)', backgroundColor: 'var(--surface-soft)', color: 'var(--text)', fontSize: '18px', letterSpacing: '6px', textAlign: 'center', boxSizing: 'border-box', fontFamily: 'inherit' },
  loginBtn: { width: '100%', padding: '13px', backgroundColor: 'var(--primary)', color: 'var(--page)', border: '1px solid var(--primary)', borderRadius: '999px', fontSize: '15px', fontWeight: '800', cursor: 'pointer', fontFamily: 'inherit' },
  container: { maxWidth: '520px', margin: '0 auto', padding: '12px', fontFamily: "'Cairo', sans-serif", minHeight: '100vh' },
  mainCard: { backgroundColor: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: '24px', overflow: 'hidden', boxShadow: 'var(--shadow-card)' },
  header: { background: '#181b20', color: '#fff', padding: '22px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  headerBadge: { background: 'rgba(255,255,255,0.18)', padding: '2px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: '700' },
  headerTitle: { fontSize: '20px', margin: '6px 0 0', color: '#fff', fontWeight: '800' },
  refreshBtn: { padding: '8px 14px', backgroundColor: 'rgba(255,255,255,0.2)', color: '#fff', border: '1px solid rgba(255,255,255,0.35)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700', fontFamily: 'inherit' },
  bodyPadding: { padding: '18px' },
  statsBar: { display: 'flex', gap: '6px', marginBottom: '12px' },
  statCard: { flex: 1, backgroundColor: 'var(--surface-soft)', border: '1px solid var(--border)', padding: '10px 4px', borderRadius: '18px', textAlign: 'center' },
  searchInput: { width: '100%', padding: '12px 14px', borderRadius: '14px', border: '1px solid var(--border)', backgroundColor: 'var(--surface-soft)', color: 'var(--text)', marginBottom: '16px', fontSize: '14px', boxSizing: 'border-box', fontFamily: 'inherit' },
  list: { display: 'flex', flexDirection: 'column', gap: '12px' },
  card: { backgroundColor: 'var(--surface-soft)', border: '1px solid var(--border)', padding: '15px', borderRadius: '22px' },
  cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' },
  salonName: { margin: 0, fontSize: '16px', color: '#0f172a', fontWeight: '800' },
  badge: { padding: '4px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' },
  planRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--surface)', color: 'var(--text)', padding: '7px 10px', borderRadius: '14px', border: '1px solid var(--border)', marginBottom: '8px' },
  infoText: { margin: '4px 0', fontSize: '13px', color: '#475569' },
  planActions: { display: 'flex', gap: '6px', marginTop: '10px' },
  planBtn: { flex: 1, padding: '9px 6px', color: '#fff', border: 'none', borderRadius: '9px', fontWeight: '800', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit' },
  actions: { display: 'flex', gap: '6px', marginTop: '8px', paddingTop: '10px', borderTop: '1px solid #e2e8f0' },
  actionBtn: { flex: 2, padding: '9px', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: '700', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit' },
  whatsappBtn: { flex: 1, padding: '9px', backgroundColor: '#25D366', color: '#fff', textDecoration: 'none', borderRadius: '10px', textAlign: 'center', fontWeight: '700', fontSize: '12px' },
  deleteBtn: { padding: '9px 11px', backgroundColor: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '14px' }
};
