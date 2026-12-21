-- =========================================================================
-- المخطط الرسمي والمعتمد لمنصة عربون (3arboon) - يمنع التعديل أو التكرار
-- =========================================================================

-- 1. جدول المتاجر ومقدمي الخدمات
CREATE TABLE public.providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  business_name text,
    business_type text DEFAULT 'صالون تجميل وحلاقة',
  slug text UNIQUE,
  owner_name text,
  email text,
  phone text,
  city text,
  bio text,
  logo_url text,
  google_maps_url text,
  latitude double precision,
  longitude double precision,
  bank_name text,
  rib text,
  payment_methods jsonb,
  working_hours jsonb,
  weekly_off jsonb,
  closed_dates jsonb,
  blocked_slots jsonb,
  buffer_minutes integer,
  portfolio_urls jsonb,
  add_ons jsonb,
  intake_question text,
  intake_question_2 text,
  happy_hour_discount integer,
  happy_hour_slots jsonb,
  plan_type text,
  plan_expires_at timestamp with time zone,
    referred_by_code text,
  referral_expires_at timestamp with time zone,
  is_active boolean DEFAULT true,
  is_featured boolean DEFAULT false,
  featured_until timestamp with time zone,
  created_at timestamp with time zone DEFAULT now()
);

-- 2. جدول الخدمات
CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid REFERENCES public.providers(id) ON DELETE CASCADE,
  title text NOT NULL,
  total_price numeric,
  deposit_amount numeric,
  duration_minutes integer
);

-- 3. جدول فريق العمل والأخصائيين (مرتبط بـ provider_id حصراً)
CREATE TABLE public.staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid REFERENCES public.providers(id) ON DELETE CASCADE,
  name text NOT NULL,
  specialty text,
  avatar_url text,
  work_start time without time zone,
  work_end time without time zone,
  pin_code text,
  pin_hash text,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now()
);

-- 4. جدول الزبائن الموحد (بديل clients)
CREATE TABLE public.customers (
  id uuid PRIMARY KEY,
  email text,
  full_name text,
  phone text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- 5. جدول الحجوزات
CREATE TABLE public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid REFERENCES public.providers(id),
  service_id uuid REFERENCES public.services(id),
  staff_id uuid REFERENCES public.staff(id),
  staff_name text,
  client_name text,
  client_phone text,
  booking_date date,
  booking_time text,
  total_price numeric,
  receipt_url text,
  receipt_hash text,
  transaction_ref text,
  status text DEFAULT 'pending',
  reminder_sent boolean DEFAULT false,
  ai_note text,
  checked_in_at timestamp with time zone,
  intake_answers jsonb,
  add_ons jsonb,
  reschedule_token uuid,
  created_at timestamp with time zone DEFAULT now()
);

-- 6. جدول التقييمات
CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid REFERENCES public.providers(id) ON DELETE CASCADE,
  client_name text,
  rating integer,
  comment text,
  created_at timestamp with time zone DEFAULT now()
);

-- 7. جدول ذاكرة الترجمة
CREATE TABLE public.translations_cache (
  source_text text,
  target_lang text,
  translated_text text,
  created_at timestamp with time zone DEFAULT now()
);
-- ---------------------------------------------------------
-- جداول نظام التسويق بالعمولة (Affiliate System - 35% لمدة سنة)
-- ---------------------------------------------------------
CREATE TABLE public.affiliates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  code text UNIQUE NOT NULL,
  pin_hash text NOT NULL,
  rib text,
  commission_rate numeric NOT NULL DEFAULT 35,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.affiliate_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliates(id) ON DELETE CASCADE,
  provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  plan_name text,
  payment_amount numeric NOT NULL,
  commission_amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'approved',
  paid_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now()
);

