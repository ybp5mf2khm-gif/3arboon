CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.staff
  ADD COLUMN IF NOT EXISTS pin_hash text;

UPDATE public.staff
   SET pin_hash = extensions.crypt(pin_code, extensions.gen_salt('bf')),
       pin_code = NULL
 WHERE pin_hash IS NULL
   AND pin_code ~ '^[0-9]{4,6}$';

CREATE OR REPLACE FUNCTION public.set_staff_pin(
  p_staff_id uuid,
  p_pin text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_project_id uuid;
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RAISE EXCEPTION 'Staff PIN must contain 4 to 6 digits';
  END IF;

  SELECT s.project_id
    INTO v_project_id
    FROM public.staff AS s
   WHERE s.id = p_staff_id;

  IF v_project_id IS NULL OR NOT EXISTS (
    SELECT 1
      FROM public.providers AS p
     WHERE p.id = v_project_id
       AND p.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not authorized to update this staff member';
  END IF;

  UPDATE public.staff
     SET pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')),
         pin_code = NULL
   WHERE id = p_staff_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_staff_access(
  p_project_slug text,
  p_staff_id uuid,
  p_pin text
)
RETURNS TABLE (
  id uuid,
  project_id uuid,
  name text,
  specialty text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT s.id, s.project_id, s.name, s.specialty
    FROM public.staff AS s
    JOIN public.providers AS p ON p.id = s.project_id
   WHERE s.id = p_staff_id
     AND p.slug = p_project_slug
     AND p.is_active = true
     AND s.is_active = true
     AND s.pin_hash IS NOT NULL
     AND s.pin_hash = extensions.crypt(p_pin, s.pin_hash);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_staff_bookings_secure(
  p_staff_id uuid,
  p_pin text
)
RETURNS TABLE (
  id uuid,
  service_id uuid,
  client_name text,
  client_phone text,
  booking_date date,
  booking_time text,
  status text,
  checked_in_at timestamptz,
  intake_answers jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.staff AS s
     WHERE s.id = p_staff_id
       AND s.is_active = true
       AND s.pin_hash IS NOT NULL
       AND s.pin_hash = extensions.crypt(p_pin, s.pin_hash)
  ) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    b.id,
    b.service_id,
    b.client_name,
    b.client_phone,
    b.booking_date,
    b.booking_time,
    b.status,
    b.checked_in_at,
    b.intake_answers
    FROM public.bookings AS b
   WHERE b.staff_id = p_staff_id
     AND b.status <> 'rejected'
     AND b.booking_date >= CURRENT_DATE
   ORDER BY b.booking_date, b.booking_time;
END;
$$;

REVOKE ALL ON FUNCTION public.set_staff_pin(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verify_staff_access(text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_staff_bookings_secure(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_staff_pin(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_staff_access(text, uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_staff_bookings_secure(uuid, text) TO anon, authenticated;
