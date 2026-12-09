BEGIN;

ALTER TABLE public.providers
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

UPDATE public.providers AS p
SET user_id = u.id
FROM auth.users AS u
WHERE p.user_id IS NULL
  AND p.email IS NOT NULL
  AND u.email IS NOT NULL
  AND lower(p.email) = lower(u.email)
  AND (
    SELECT count(*)
    FROM public.providers AS matching_provider
    WHERE lower(matching_provider.email) = lower(u.email)
  ) = 1
  AND (
    SELECT count(*)
    FROM auth.users AS matching_user
    WHERE lower(matching_user.email) = lower(u.email)
  ) = 1;

CREATE UNIQUE INDEX IF NOT EXISTS providers_user_id_key
  ON public.providers (user_id)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.providers
  DROP COLUMN IF EXISTS pin_code;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS checked_in_at timestamptz;

DO $$
DECLARE
  policy_row record;
BEGIN
  FOR policy_row IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('providers', 'services', 'bookings')
  LOOP
    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      policy_row.policyname,
      policy_row.schemaname,
      policy_row.tablename
    );
  END LOOP;
END
$$;

ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.providers FROM anon;
REVOKE ALL ON TABLE public.providers FROM authenticated;
GRANT SELECT (
  id, owner_name, business_name, city, slug, logo_url, google_maps_url, bio,
  phone, bank_name, rib, payment_methods, working_hours, weekly_off,
  closed_dates, portfolio_urls, latitude, longitude, is_active, is_featured,
  featured_until, plan_type, plan_expires_at
) ON TABLE public.providers TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.providers TO authenticated;

REVOKE ALL ON TABLE public.services FROM anon;
REVOKE ALL ON TABLE public.services FROM authenticated;
GRANT SELECT ON TABLE public.services TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.services TO authenticated;

REVOKE ALL ON TABLE public.bookings FROM anon;
REVOKE ALL ON TABLE public.bookings FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.bookings TO authenticated;

CREATE OR REPLACE FUNCTION public.check_booking_duplicate(
  p_receipt_hash text DEFAULT NULL,
  p_transaction_ref text DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.bookings AS b
    WHERE b.status <> 'rejected'
      AND (
        (p_receipt_hash IS NOT NULL AND b.receipt_hash = p_receipt_hash)
        OR
        (p_transaction_ref IS NOT NULL AND b.transaction_ref = p_transaction_ref)
      )
  );
$$;

REVOKE ALL ON FUNCTION public.check_booking_duplicate(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_booking_duplicate(text, text) TO anon, authenticated;

CREATE POLICY "Public can read active providers"
  ON public.providers FOR SELECT TO anon
  USING (is_active = true);

CREATE POLICY "Owners can read their provider"
  ON public.providers FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Verified owners can link their existing provider"
  ON public.providers FOR UPDATE TO authenticated
  USING (
    user_id IS NULL
    AND lower(email) = lower(auth.jwt() ->> 'email')
    AND coalesce((auth.jwt() ->> 'email_verified')::boolean, false)
  )
  WITH CHECK (
    user_id = auth.uid()
    AND lower(email) = lower(auth.jwt() ->> 'email')
    AND coalesce((auth.jwt() ->> 'email_verified')::boolean, false)
  );

CREATE POLICY "Owners can create their provider"
  ON public.providers FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND is_active = false);

CREATE POLICY "Owners can update their provider"
  ON public.providers FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE FUNCTION public.protect_provider_auth_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND current_user NOT IN ('postgres', 'service_role')
     AND (
       NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.plan_type IS DISTINCT FROM OLD.plan_type
       OR NEW.plan_expires_at IS DISTINCT FROM OLD.plan_expires_at
       OR (OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id)
     ) THEN
    RAISE EXCEPTION 'Protected provider fields cannot be changed by an owner';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_provider_auth_fields ON public.providers;
CREATE TRIGGER protect_provider_auth_fields
  BEFORE UPDATE ON public.providers
  FOR EACH ROW EXECUTE FUNCTION public.protect_provider_auth_fields();

CREATE POLICY "Public can read services of active providers"
  ON public.services FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = services.provider_id
        AND providers.is_active = true
    )
  );

CREATE POLICY "Owners can read their services"
  ON public.services FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = services.provider_id
        AND providers.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners can create their services"
  ON public.services FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = services.provider_id
        AND providers.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners can update their services"
  ON public.services FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = services.provider_id
        AND providers.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = services.provider_id
        AND providers.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners can delete their services"
  ON public.services FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = services.provider_id
        AND providers.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners can read their bookings"
  ON public.bookings FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = bookings.provider_id
        AND providers.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners can create bookings for their provider"
  ON public.bookings FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = bookings.provider_id
        AND providers.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners can update their bookings"
  ON public.bookings FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = bookings.provider_id
        AND providers.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.providers
      WHERE providers.id = bookings.provider_id
        AND providers.user_id = auth.uid()
    )
  );

COMMIT;
