BEGIN;

ALTER TABLE public.providers
  ADD COLUMN IF NOT EXISTS buffer_minutes integer NOT NULL DEFAULT 0
    CHECK (buffer_minutes IN (0, 5, 10, 15, 30)),
  ADD COLUMN IF NOT EXISTS intake_question text,
  ADD COLUMN IF NOT EXISTS intake_question_2 text,
  ADD COLUMN IF NOT EXISTS happy_hour_discount integer NOT NULL DEFAULT 0
    CHECK (happy_hour_discount BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS happy_hour_slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS blocked_slots jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS staff_members jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS add_ons jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS intake_answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS add_ons jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS total_price numeric,
  ADD COLUMN IF NOT EXISTS reschedule_token uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX IF NOT EXISTS bookings_reschedule_token_key
  ON public.bookings (reschedule_token);

GRANT SELECT (
  buffer_minutes, intake_question, intake_question_2, happy_hour_discount,
  happy_hour_slots, blocked_slots, staff_members, add_ons
) ON TABLE public.providers TO anon, authenticated;

REVOKE UPDATE ON TABLE public.bookings FROM anon, PUBLIC;

DO $$
BEGIN
  IF to_regprocedure('public.create_booking_secure(jsonb)') IS NOT NULL THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.create_booking_secure(jsonb) TO anon, authenticated';
  END IF;
END
$$;

DROP POLICY IF EXISTS "Guests can create pending bookings" ON public.bookings;
CREATE POLICY "Guests can create pending bookings"
  ON public.bookings FOR INSERT TO anon
  WITH CHECK (
    status = 'pending'
    AND length(trim(client_name)) >= 2
    AND length(regexp_replace(coalesce(client_phone, ''), '\D', '', 'g')) >= 8
    AND booking_date >= current_date
    AND receipt_url IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.providers AS p
      JOIN public.services AS s ON s.provider_id = p.id
      WHERE p.id = bookings.provider_id
        AND p.is_active = true
        AND s.id = bookings.service_id
    )
  );

GRANT INSERT (
  provider_id, service_id, client_name, client_phone, booking_date,
  booking_time, staff_id, staff_name, receipt_url, status, intake_answers,
  add_ons, total_price, reschedule_token
) ON TABLE public.bookings TO anon;

CREATE OR REPLACE FUNCTION public.enforce_booking_availability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  service_duration integer;
  preparation_buffer integer;
BEGIN
  IF NEW.status = 'rejected' THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtext(NEW.provider_id::text || ':' || NEW.booking_date::text)::bigint
  );

  SELECT coalesce(s.duration_minutes, 30), coalesce(p.buffer_minutes, 0)
    INTO service_duration, preparation_buffer
  FROM public.services AS s
  JOIN public.providers AS p ON p.id = NEW.provider_id
  WHERE s.id = NEW.service_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking service or provider was not found' USING ERRCODE = '23503';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.bookings AS existing
    LEFT JOIN public.services AS existing_service ON existing_service.id = existing.service_id
    WHERE existing.provider_id = NEW.provider_id
      AND existing.booking_date = NEW.booking_date
      AND existing.status <> 'rejected'
      AND (TG_OP = 'INSERT' OR existing.id <> NEW.id)
      AND (NEW.staff_id IS NULL OR existing.staff_id IS NULL OR existing.staff_id = NEW.staff_id)
      AND existing.booking_time < NEW.booking_time + make_interval(mins => service_duration + preparation_buffer)
      AND existing.booking_time + make_interval(
        mins => coalesce(existing_service.duration_minutes, 30) + preparation_buffer
      ) > NEW.booking_time
  ) THEN
    RAISE EXCEPTION 'Booking time conflicts with an existing appointment' USING ERRCODE = '23P01';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.providers AS p,
         jsonb_array_elements(coalesce(p.blocked_slots, '[]'::jsonb)) AS slot
    WHERE p.id = NEW.provider_id
      AND slot ->> 'date' = NEW.booking_date::text
      AND (slot ->> 'staff_id' IS NULL
        OR NEW.staff_id IS NULL
        OR slot ->> 'staff_id' = NEW.staff_id::text)
      AND NEW.booking_time < (slot ->> 'end')::time
      AND NEW.booking_time + make_interval(mins => service_duration) > (slot ->> 'start')::time
  ) THEN
    RAISE EXCEPTION 'Booking time is blocked' USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_booking_availability ON public.bookings;
CREATE TRIGGER enforce_booking_availability
  BEFORE INSERT OR UPDATE OF provider_id, service_id, staff_id, booking_date, booking_time, status
  ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_booking_availability();

CREATE OR REPLACE FUNCTION public.reschedule_booking_secure(
  p_reschedule_token uuid,
  p_booking_date date,
  p_booking_time time
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  current_booking public.bookings%ROWTYPE;
  duration_minutes integer;
  buffer_time integer;
BEGIN
  IF p_reschedule_token IS NULL
     OR p_booking_date < current_date
     OR p_booking_time IS NULL
     OR (p_booking_date = current_date AND p_booking_time <= localtime) THEN
    RETURN false;
  END IF;

  SELECT * INTO current_booking
  FROM public.bookings
  WHERE reschedule_token = p_reschedule_token
    AND status IN ('pending', 'confirmed')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT coalesce(s.duration_minutes, 30), coalesce(p.buffer_minutes, 0)
    INTO duration_minutes, buffer_time
  FROM public.services AS s
  JOIN public.providers AS p ON p.id = current_booking.provider_id
    AND p.is_active = true
  WHERE s.id = current_booking.service_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.bookings AS other_booking
    LEFT JOIN public.services AS other_service ON other_service.id = other_booking.service_id
    WHERE other_booking.provider_id = current_booking.provider_id
      AND other_booking.id <> current_booking.id
      AND other_booking.booking_date = p_booking_date
      AND other_booking.status <> 'rejected'
      AND (current_booking.staff_id IS NULL
        OR other_booking.staff_id IS NULL
        OR other_booking.staff_id = current_booking.staff_id)
      AND other_booking.booking_time < p_booking_time + make_interval(mins => duration_minutes + buffer_time)
      AND other_booking.booking_time + make_interval(
        mins => coalesce(other_service.duration_minutes, 30) + buffer_time
      ) > p_booking_time
  ) THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.providers AS p,
         jsonb_array_elements(coalesce(p.blocked_slots, '[]'::jsonb)) AS slot
    WHERE p.id = current_booking.provider_id
      AND slot ->> 'date' = p_booking_date::text
      AND (slot ->> 'staff_id' IS NULL
        OR current_booking.staff_id IS NULL
        OR slot ->> 'staff_id' = current_booking.staff_id::text)
      AND p_booking_time < (slot ->> 'end')::time
      AND p_booking_time + make_interval(mins => duration_minutes) > (slot ->> 'start')::time
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.bookings
  SET booking_date = p_booking_date,
      booking_time = p_booking_time
  WHERE id = current_booking.id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reschedule_booking_secure(uuid, date, time) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reschedule_booking_secure(uuid, date, time) TO anon, authenticated;

COMMIT;
